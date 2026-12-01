import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { hashPassword } from "../../../../lib/auth";
import { query } from "../../../../lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Datos inválidos." }, { status: 400 });
  }

  const token = typeof body.token === "string" ? body.token.trim() : "";
  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  const code = typeof body.code === "string" ? body.code.trim() : "";
  const newPassword = typeof body.newPassword === "string" ? body.newPassword : "";

  if (newPassword.length < 8) {
    return NextResponse.json(
      { error: "La nueva contraseña debe tener al menos 8 caracteres." },
      { status: 400 }
    );
  }

  if (!token && (!email || !/^\d{6}$/.test(code))) {
    return NextResponse.json(
      { error: "Proporciona el enlace de recuperación o tu correo junto con el código de 6 dígitos." },
      { status: 400 }
    );
  }

  try {
    const nowIso = new Date().toISOString();
    let record:
      | { token_hash: string; account_id: string; email: string; expires_at: string; used_at: string | null }
      | undefined;

    if (token) {
      const tokenHash = createHash("sha256").update(token).digest("hex");
      const { rows } = await query<{
        token_hash: string;
        account_id: string;
        email: string;
        expires_at: string;
        used_at: string | null;
      }>(
        `SELECT token_hash, account_id, email, expires_at, used_at
         FROM password_reset_tokens
         WHERE token_hash = $1 LIMIT 1`,
        [tokenHash]
      );
      record = rows[0];
    } else {
      const codeHash = createHash("sha256").update(`${email}:${code}`).digest("hex");
      const { rows } = await query<{
        token_hash: string;
        account_id: string;
        email: string;
        expires_at: string;
        used_at: string | null;
      }>(
        `SELECT token_hash, account_id, email, expires_at, used_at
         FROM password_reset_tokens
         WHERE LOWER(email) = $1 AND code_hash = $2 AND used_at IS NULL
         ORDER BY created_at DESC LIMIT 1`,
        [email, codeHash]
      );
      record = rows[0];
    }

    if (!record || record.used_at || record.expires_at <= nowIso) {
      return NextResponse.json(
        { error: "El código o enlace es inválido o ya expiró. Solicita uno nuevo." },
        { status: 400 }
      );
    }

    const { salt, hash } = hashPassword(newPassword);
    const cleanEmail = record.email.trim().toLowerCase();

    // Verificar si la cuenta ya existe en business_accounts; si no (ej. cuenta Google o nueva), crearla activada
    const existingAcc = await query<{ id: string }>(
      `SELECT id FROM business_accounts WHERE LOWER(email) = $1 LIMIT 1`,
      [cleanEmail]
    );

    let finalAccountId = existingAcc.rows[0]?.id;
    if (finalAccountId) {
      await query(
        `UPDATE business_accounts SET password_salt = $1, password_hash = $2, account_status = 'active' WHERE id = $3`,
        [salt, hash, finalAccountId]
      );
    } else {
      finalAccountId = `usr-${Date.now()}`;
      const displayName = cleanEmail.split("@")[0] || "Usuario El Ganador";
      await query(
        `INSERT INTO business_accounts (
          id, role, display_name, email, password_salt, password_hash,
          business_name, business_city, business_description, category,
          plan, created_at, entity_type, legal_name, tax_id, identity_number,
          business_phone, business_address, business_photo_url, account_status, plan_expires_at
        ) VALUES (
          $1, 'customer', $2, $3, $4, $5,
          '', 'Colombia', '', '',
          'cliente', $6, 'natural', $2, '', '',
          '', '', '', 'active', NULL
        )`,
        [finalAccountId, displayName, cleanEmail, salt, hash, nowIso]
      );
    }

    await query(
      `UPDATE password_reset_tokens SET used_at = $1 WHERE token_hash = $2`,
      [nowIso, record.token_hash]
    );

    // Invalidar sesiones previas por seguridad
    await query(`DELETE FROM business_sessions WHERE account_id = $1`, [finalAccountId]).catch(() => {});

    return NextResponse.json({
      ok: true,
      message: "✅ ¡Contraseña actualizada con éxito! Ya puedes iniciar sesión con tu nueva clave.",
    });
  } catch (err) {
    console.error("POST /api/auth/reset-password error:", err);
    return NextResponse.json(
      { error: "No pudimos actualizar tu contraseña. Verifica tu código e inténtalo de nuevo." },
      { status: 500 }
    );
  }
}
