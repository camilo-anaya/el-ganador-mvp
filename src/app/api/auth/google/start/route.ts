import { randomBytes } from "node:crypto";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const STATE_COOKIE = "el_ganador_oauth_state";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const clientId = (process.env.GOOGLE_CLIENT_ID || "").trim();
  const clientSecret = (process.env.GOOGLE_CLIENT_SECRET || "").trim();
  const directEnabled = Boolean(clientId && clientSecret);

  if (url.searchParams.get("check") === "1") {
    return NextResponse.json({ directEnabled });
  }

  const role = url.searchParams.get("role") === "business" ? "business" : "customer";
  const origin = (process.env.NEXT_PUBLIC_APP_URL || process.env.APP_URL || url.origin).replace(/\/$/, "");

  if (!directEnabled) {
    return NextResponse.redirect(new URL(`/ingreso?oauth_error=google_not_configured`, origin));
  }

  const state = randomBytes(24).toString("base64url");
  const redirectUri = `${origin}/api/auth/google/callback`;

  const googleAuthUrl = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  googleAuthUrl.searchParams.set("client_id", clientId);
  googleAuthUrl.searchParams.set("redirect_uri", redirectUri);
  googleAuthUrl.searchParams.set("response_type", "code");
  googleAuthUrl.searchParams.set("scope", "openid email profile");
  googleAuthUrl.searchParams.set("access_type", "online");
  googleAuthUrl.searchParams.set("prompt", "select_account");
  googleAuthUrl.searchParams.set("state", state);

  const response = NextResponse.redirect(googleAuthUrl.toString());
  const isHttps = origin.startsWith("https://") || process.env.VERCEL === "1";

  response.cookies.set(STATE_COOKIE, JSON.stringify({ state, role }), {
    httpOnly: true,
    sameSite: "lax",
    secure: isHttps,
    path: "/",
    maxAge: 600, // 10 minutos
  });

  return response;
}
