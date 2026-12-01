import { randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { createSession, hashPassword } from "../../../../../lib/auth";
import { query } from "../../../../../lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const STATE_COOKIE = "el_ganador_oauth_state";

function parseCookieValue(cookieHeader: string, name: string): string {
  const found = cookieHeader
    .split(";")
    .map((p) => p.trim())
    .find((p) => p.startsWith(`${name}=`));
  if (!found) return "";
  try {
    return decodeURIComponent(found.slice(name.length + 1));
  } catch {
    return "";
  }
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const origin = (process.env.NEXT_PUBLIC_APP_URL || process.env.APP_URL || url.origin).replace(/\/$/, "");
  const code = url.searchParams.get("code") || "";
  const stateParam = url.searchParams.get("state") || "";
  const oauthError = url.searchParams.get("error") || "";

  if (oauthError || !code || !stateParam) {
    return NextResponse.redirect(new URL(`/ingreso?oauth_error=${encodeURIComponent(oauthError || "cancelled")}`, origin));
  }

  const rawCookie = parseCookieValue(request.headers.get("cookie") || "", STATE_COOKIE);
  let savedState = "";
  let role: "customer" | "business" = "customer";
  try {
    const parsed = JSON.parse(rawCookie) as { state?: string; role?: string };
    savedState = parsed.state || "";
    role = parsed.role === "business" ? "business" : "customer";
  } catch {
    return NextResponse.redirect(new URL("/ingreso?oauth_error=invalid_state", origin));
  }

  if (!savedState || savedState !== stateParam) {
    return NextResponse.redirect(new URL("/ingreso?oauth_error=state_mismatch", origin));
  }

  const clientId = (process.env.GOOGLE_CLIENT_ID || "").trim();
  const clientSecret = (process.env.GOOGLE_CLIENT_SECRET || "").trim();
  const redirectUri = `${origin}/api/auth/google/callback`;

  if (!clientId || !clientSecret) {
    return NextResponse.redirect(new URL("/ingreso?oauth_error=google_not_configured", origin));
  }

  try {
    // 1. Intercambiar el código de autorización directo con Google OAuth 2.0
    const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        code,
        client_id: clientId,
        client_secret: clientSecret,
        redirect_uri: redirectUri,
        grant_type: "authorization_code",
      }),
      cache: "no-store",
    });

    const tokenJson = (await tokenRes.json().catch(() => ({}))) as {
      access_token?: string;
      error?: string;
    };

    if (!tokenRes.ok || !tokenJson.access_token) {
      console.error("Google OAuth token exchange failed:", tokenJson);
      return NextResponse.redirect(new URL("/ingreso?oauth_error=token_failed", origin));
    }

    // 2. Obtener perfil verificado directo de Google
    const userRes = await fetch("https://www.googleapis.com/oauth2/v3/userinfo", {
      headers: { Authorization: `Bearer ${tokenJson.access_token}` },
      cache: "no-store",
    });

    const userJson = (await userRes.json().catch(() => ({}))) as {
      email?: string;
      name?: string;
      given_name?: string;
      picture?: string;
    };

    const email = (userJson.email || "").trim().toLowerCase();
    if (!email || !email.includes("@")) {
      return NextResponse.redirect(new URL("/ingreso?oauth_error=no_email", origin));
    }

    const name = (userJson.name || userJson.given_name || email.split("@")[0] || "Usuario El Ganador").trim();
    const avatarUrl =
      userJson.picture ||
      `https://api.dicebear.com/7.x/bottts/svg?seed=${encodeURIComponent(email)}`;

    // 3. Crear o activar cuenta en base de datos
    const existing = await query<{ id: string; role: string }>(
      "SELECT id, role FROM business_accounts WHERE LOWER(email) = $1 LIMIT 1",
      [email]
    );

    let accountId = existing.rows[0]?.id;

    if (!accountId) {
      accountId = `${role === "business" ? "biz" : "usr"}-${Date.now()}`;
      const now = new Date().toISOString();
      const { salt, hash } = hashPassword(randomBytes(24).toString("hex"));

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
          accountId,
          role,
          name,
          email,
          salt,
          hash,
          role === "business" ? name : "",
          "Colombia",
          role === "business" ? "Comercio verificado con Google" : "",
          role === "business" ? "General" : "",
          role === "business" ? "basico" : "cliente",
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
    } else {
      await query(
        `UPDATE business_accounts
         SET account_status = 'active',
             display_name = COALESCE(NULLIF(display_name, ''), $1),
             business_photo_url = COALESCE(NULLIF(business_photo_url, ''), $2)
         WHERE id = $3`,
        [name, avatarUrl, accountId]
      );
    }

    // Vincular compras previas con este correo
    await query(
      `UPDATE participations SET buyer_account_id = $1 WHERE LOWER(buyer_email) = $2 AND buyer_account_id IS NULL`,
      [accountId, email]
    ).catch(() => {});

    const targetUrl = new URL(`/auth/callback?direct=1&role=${role}`, origin);
    const response = NextResponse.redirect(targetUrl);
    response.cookies.set(STATE_COOKIE, "", { path: "/", maxAge: 0 });

    return await createSession(response, accountId, role);
  } catch (err) {
    console.error("Google OAuth direct callback error:", err);
    return NextResponse.redirect(new URL("/ingreso?oauth_error=server_error", origin));
  }
}
