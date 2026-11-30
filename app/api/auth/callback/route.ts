import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { createSession, hashPassword } from "../../../../lib/auth";
import { query } from "../../../../lib/db";
import { randomBytes } from "node:crypto";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const requestUrl = new URL(request.url);
  const code = requestUrl.searchParams.get("code");
  const role = requestUrl.searchParams.get("role") === "business" ? "business" : "customer";
  const origin = requestUrl.origin;

  if (code) {
    try {
      const supabase = createClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL || "https://reabawvvduiibgjhqrbo.supabase.co",
        process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || ""
      );

      const { data, error } = await supabase.auth.exchangeCodeForSession(code);
      if (!error && data?.session?.user) {
        const user = data.session.user;
        const email = (user.email || "").trim().toLowerCase();
        const name = (user.user_metadata?.full_name || user.user_metadata?.name || user.user_metadata?.given_name || (role === "business" ? "Comercio Aliado" : "Usuario El Ganador")).trim();
        const avatarUrl = user.user_metadata?.avatar_url || user.user_metadata?.picture || `https://api.dicebear.com/7.x/bottts/svg?seed=${encodeURIComponent(email || name)}`;

        if (email) {
          const existing = await query("SELECT * FROM business_accounts WHERE email = $1", [email]);
          let account = existing.rows[0] as Record<string, unknown> | undefined;

          if (!account) {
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

            const created = await query("SELECT * FROM business_accounts WHERE id = $1", [id]);
            account = created.rows[0];
          } else {
            await query("UPDATE business_accounts SET account_status = 'active' WHERE id = $1", [String(account.id)]);
          }

          const targetUrl = new URL(role === "business" ? "/admin" : "/", origin);
          const response = NextResponse.redirect(targetUrl);
          return await createSession(response, String(account.id), String(account.role || role));
        }
      }
    } catch (e) {
      console.error("Error en exchangeCodeForSession:", e);
    }
  }

  // Redirigir a la página de callback del cliente si no hubo código o como fallback
  return NextResponse.redirect(new URL(`/auth/callback${requestUrl.search}`, origin));
}
