import { createHash, randomBytes, randomInt } from "node:crypto";
import { NextResponse } from "next/server";
import { query } from "../../../../lib/db";
import { sendPasswordResetEmail } from "../../../../lib/email";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

let resetTableReady = false;

async function ensureResetTable() {
  if (resetTableReady) return;
  await query(`
    CREATE TABLE IF NOT EXISTS password_reset_tokens (
      token_hash TEXT PRIMARY KEY,
      account_id TEXT NOT NULL,
      email TEXT NOT NULL,
      code_hash TEXT NOT NULL,
      expires_at TEXT NOT NULL,
      used_at TEXT,
      created_at TEXT NOT NULL
    )
  `);
  resetTableReady = true;
}

export async function POST(request: Request) {
  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Datos inválidos." }, { status: 400 });
  }

  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  if (!email || !email.includes("@")) {
    return NextResponse.json({ error: "Ingresa un correo electrónico válido." }, { status: 400 });
  }

  try {
    await ensureResetTable();

    const { rows } = await query<{ id: string; display_name: string; email: string }>(
      `SELECT id, display_name, email FROM business_accounts WHERE LOWER(email) = $1 LIMIT 1`,
      [email]
    );

    const account = rows[0];
    const targetAccountId = account?.id || `usr-reset-${Date.now()}`;
    const targetName = account?.display_name || email.split("@")[0] || "Usuario";

    const rawToken = randomBytes(32).toString("base64url");
    const tokenHash = createHash("sha256").update(rawToken).digest("hex");
    const code = String(randomInt(100000, 999999));
    const codeHash = createHash("sha256").update(`${email}:${code}`).digest("hex");

    const now = new Date();
    const expiresAt = new Date(now.getTime() + 30 * 60 * 1000).toISOString();

    await query(
      `INSERT INTO password_reset_tokens (token_hash, account_id, email, code_hash, expires_at, used_at, created_at)
       VALUES ($1, $2, $3, $4, $5, NULL, $6)`,
      [tokenHash, targetAccountId, email, codeHash, expiresAt, now.toISOString()]
    );

    const baseUrl = (process.env.NEXT_PUBLIC_APP_URL || process.env.APP_URL || new URL(request.url).origin).replace(/\/$/, "");
    const resetUrl = `${baseUrl}/recuperar-clave?token=${encodeURIComponent(rawToken)}&email=${encodeURIComponent(email)}`;

    const mailResult = await sendPasswordResetEmail({
      to: email,
      name: targetName,
      resetUrl,
      code,
    });

    if (!mailResult.sent) {
      const detail = mailResult.error || "Verifica RESEND_API_KEY y EMAIL_FROM en Vercel.";
      return NextResponse.json(
        {
          ok: false,
          emailDelivered: false,
          error: `No se pudo enviar el correo: ${detail}`,
        },
        { status: 502 }
      );
    }

    return NextResponse.json({
      ok: true,
      emailDelivered: true,
      message: "✅ ¡Correo enviado! Revisa tu bandeja de entrada (o Spam) e ingresa el código de 6 dígitos.",
    });
  } catch (err) {
    console.error("POST /api/auth/forgot-password error:", err);
    return NextResponse.json({ error: "No pudimos procesar la solicitud de recuperación." }, { status: 500 });
  }
}
