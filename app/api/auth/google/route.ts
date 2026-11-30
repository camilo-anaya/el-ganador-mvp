import { randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { createSession, hashPassword } from "../../../../lib/auth";
import { query } from "../../../../lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const body = await request.json() as {
      role?: string;
      email?: string;
      name?: string;
      businessName?: string;
      avatarUrl?: string;
      plan?: string;
    };

    const role = body.role === "business" ? "business" : "customer";
    const email = (body.email || "").trim().toLowerCase();
    const name = (body.name || (role === "business" ? "Empresario Aliado" : "Usuario El Ganador")).trim();
    const businessName = (body.businessName || name).trim();
    const avatarUrl = body.avatarUrl || `https://api.dicebear.com/7.x/bottts/svg?seed=${encodeURIComponent(email || name)}`;
    const plan = body.plan || (role === "business" ? "basico" : "cliente");

    if (!email || !email.includes("@")) {
      return NextResponse.json({ error: "Correo electrónico de Google no válido." }, { status: 400 });
    }

    // Check if account already exists
    const existing = await query("SELECT * FROM business_accounts WHERE email = $1", [email]);
    let account = existing.rows[0] as Record<string, unknown> | undefined;

    if (!account) {
      // Create new account with Google
      const id = `${role === "business" ? "biz" : "usr"}-${Date.now()}`;
      const now = new Date().toISOString();
      const dummyPassword = randomBytes(24).toString("hex");
      const { salt, hash } = hashPassword(dummyPassword);

      await query(
        `INSERT INTO business_accounts (
          id, role, display_name, email, password_salt, password_hash,
          business_name, business_city, business_description, category,
          plan, created_at, entity_type, legal_name, tax_id, identity_number,
          business_phone, business_address, business_photo_url, account_status, plan_expires_at
        ) VALUES (
          $1, $2, $3, $4, $5, $6,
          $7, $8, $9, $10,
          $11, $12, $13, $14, $15, $16,
          $17, $18, $19, 'active', NULL
        )`,
        [
          id,
          role,
          name,
          email,
          salt,
          hash,
          role === "business" ? businessName : "",
          "Colombia",
          role === "business" ? "Comercio registrado con Google" : "",
          role === "business" ? "General" : "",
          plan,
          now,
          "natural",
          name,
          "",
          "",
          "",
          "",
          avatarUrl,
        ]
      );

      const created = await query("SELECT * FROM business_accounts WHERE id = $1", [id]);
      account = created.rows[0];
    } else {
      // If account exists, ensure it is active
      await query("UPDATE business_accounts SET account_status = 'active' WHERE id = $1", [String(account.id)]);
    }

    const { password_salt: _s, password_hash: _h, ...safeAccount } = account as Record<string, unknown>;

    const response = NextResponse.json({
      success: true,
      message: `¡Bienvenido, ${name}! Sesión iniciada con Google.`,
      account: safeAccount,
    });

    return await createSession(response, String(account.id), role);
  } catch (error) {
    console.error("Error en autenticación Google:", error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Error al autenticar con Google." },
      { status: 500 }
    );
  }
}
