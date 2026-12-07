// middleware.ts
// 1. Modo Mantenimiento Privado (bloquea público general y buscadores Google;
//    permite acceso exclusivo a socios/inversionistas con clave o link privado ?acceso=...)
// 2. Separa en el borde las dos superficies de la app:
//    • Cliente      → "/" y rutas del comprador
//    • Empresarial  → "/empresario/*"
import { NextResponse, type NextRequest } from 'next/server';

const SURFACE_COOKIE = 'elganador_surface';
const VIP_ACCESS_COOKIE = 'elganador_vip_access';
const VIP_COOKIE_PREFIX = 'v3:';
const VIP_IDLE_TIMEOUT_MS = 30 * 60 * 1000; // 30 min de inactividad máxima + cookie de sesión (se borra al cerrar el navegador)
const MAINTENANCE_ENABLED = process.env.MAINTENANCE_MODE !== 'false';
const VIP_ACCESS_CODE = (process.env.VIP_ACCESS_CODE || 'elganador2026777').trim().toLowerCase();

function makeVipSessionCookieValue(): string {
  return `${VIP_COOKIE_PREFIX}${Date.now() + VIP_IDLE_TIMEOUT_MS}`;
}

function isVipCookieValid(raw?: string): boolean {
  if (!raw || !raw.startsWith(VIP_COOKIE_PREFIX)) return false;
  const expMs = Number(raw.slice(VIP_COOKIE_PREFIX.length));
  return Number.isFinite(expMs) && Date.now() < expMs;
}

/** Rutas que pertenecen SOLO a la superficie cliente privada. */
const CLIENT_ONLY_PREFIXES = [
  '/favoritos',
  '/perfil',
  '/cuenta',
  '/pago',
  '/chat-premio',
  '/novedades',
];

/** Rutas empresariales antiguas que ahora viven bajo /empresario. */
const LEGACY_BUSINESS_REDIRECTS: Record<string, string> = {
  '/publicidad': '/empresario/publicidad',
  '/crear-rifa': '/empresario/crear-rifa',
  '/marco-legal': '/empresario/marco-legal',
};

function isClientOnly(pathname: string) {
  return CLIENT_ONLY_PREFIXES.some((p) => pathname === p || pathname.startsWith(`${p}/`));
}

export function middleware(req: NextRequest) {
  const { pathname, searchParams } = req.nextUrl;

  // 0) MODO MANTENIMIENTO PRIVADO (oculta la app del público y de Google)
  if (MAINTENANCE_ENABLED) {
    // Permitir salir del modo VIP para comprobar la vista de mantenimiento (?salir_vip=1)
    if (searchParams.get('salir_vip') === '1') {
      const clean = req.nextUrl.clone();
      clean.pathname = '/mantenimiento';
      clean.search = '';
      const res = NextResponse.redirect(clean);
      res.cookies.delete(VIP_ACCESS_COOKIE);
      res.headers.set('X-Robots-Tag', 'noindex, nofollow, noarchive');
      return res;
    }

    // Desbloqueo privado para el fundador o inversionistas invitados (?acceso=... o ?vip=...)
    const providedCode = (searchParams.get('acceso') || searchParams.get('vip') || '').trim().toLowerCase();
    if (providedCode) {
      if (providedCode === VIP_ACCESS_CODE) {
        const target = req.nextUrl.clone();
        target.searchParams.delete('acceso');
        target.searchParams.delete('vip');
        if (target.pathname === '/mantenimiento') {
          target.pathname = '/';
        }
        const res = NextResponse.redirect(target);
        // Cookie de sesión pura (SIN maxAge/expires): se elimina automáticamente al cerrar el navegador,
        // más candado deslizante de 30 min de inactividad para navegadores móviles que dejan pestañas en segundo plano.
        res.cookies.set(VIP_ACCESS_COOKIE, makeVipSessionCookieValue(), {
          httpOnly: true,
          sameSite: 'lax',
          secure: req.nextUrl.protocol === 'https:' || process.env.VERCEL === '1',
          path: '/',
        });
        res.headers.set('X-Robots-Tag', 'noindex, nofollow, noarchive');
        return res;
      }
      const errUrl = req.nextUrl.clone();
      errUrl.pathname = '/mantenimiento';
      errUrl.search = '?err=1';
      const res = NextResponse.redirect(errUrl);
      res.headers.set('X-Robots-Tag', 'noindex, nofollow, noarchive');
      return res;
    }

    const hasVipAccess = isVipCookieValid(req.cookies.get(VIP_ACCESS_COOKIE)?.value);

    if (!hasVipAccess) {
      if (pathname === '/mantenimiento') {
        const res = NextResponse.next();
        res.cookies.delete(VIP_ACCESS_COOKIE);
        res.headers.set('X-Robots-Tag', 'noindex, nofollow, noarchive');
        return res;
      }
      // Reescribir cualquier URL pública (incluyendo Googlebot) a la pantalla de Mantenimiento
      const maintUrl = req.nextUrl.clone();
      maintUrl.pathname = '/mantenimiento';
      maintUrl.search = '';
      const res = NextResponse.rewrite(maintUrl);
      res.cookies.delete(VIP_ACCESS_COOKIE);
      res.headers.set('X-Robots-Tag', 'noindex, nofollow, noarchive');
      res.headers.set('Cache-Control', 'no-store, max-age=0');
      return res;
    }
  }

  const surface = req.cookies.get(SURFACE_COOKIE)?.value;

  // 1) URLs empresariales heredadas → ruta nueva (conserva query string)
  const legacyTarget = LEGACY_BUSINESS_REDIRECTS[pathname];
  if (legacyTarget) {
    const url = req.nextUrl.clone();
    url.pathname = legacyTarget;
    const res = NextResponse.redirect(url);
    if (MAINTENANCE_ENABLED) res.headers.set('X-Robots-Tag', 'noindex, nofollow, noarchive');
    return res;
  }

  // 2) Superficie empresarial: solo con sesión empresarial
  if (pathname === '/empresario' || pathname.startsWith('/empresario/')) {
    if (pathname === '/empresario/marco-legal' || pathname.startsWith('/empresario/marco-legal/')) {
      const res = NextResponse.next();
      if (MAINTENANCE_ENABLED) res.headers.set('X-Robots-Tag', 'noindex, nofollow, noarchive');
      return res;
    }

    if (surface !== 'business') {
      const url = req.nextUrl.clone();
      url.pathname = '/ingreso';
      url.search = '?mode=login&role=business';
      const res = NextResponse.redirect(url);
      if (MAINTENANCE_ENABLED) res.headers.set('X-Robots-Tag', 'noindex, nofollow, noarchive');
      return res;
    }
    const res = NextResponse.next();
    if (MAINTENANCE_ENABLED) res.headers.set('X-Robots-Tag', 'noindex, nofollow, noarchive');
    return res;
  }

  // 3) Superficie cliente: una sesión empresarial nunca navega aquí
  if (surface === 'business' && isClientOnly(pathname)) {
    const url = req.nextUrl.clone();
    url.pathname = '/empresario';
    url.search = '';
    const res = NextResponse.redirect(url);
    if (MAINTENANCE_ENABLED) res.headers.set('X-Robots-Tag', 'noindex, nofollow, noarchive');
    return res;
  }

  const res = NextResponse.next();
  if (MAINTENANCE_ENABLED) {
    res.headers.set('X-Robots-Tag', 'noindex, nofollow, noarchive');
    // Renovar ventana deslizante de 30 min mientras navegas activamente (sigue siendo cookie de sesión)
    res.cookies.set(VIP_ACCESS_COOKIE, makeVipSessionCookieValue(), {
      httpOnly: true,
      sameSite: 'lax',
      secure: req.nextUrl.protocol === 'https:' || process.env.VERCEL === '1',
      path: '/',
    });
  } else if (pathname !== '/') {
    // Incluso al salir de mantenimiento, evitar que Google indexe subpáginas sueltas (privacidad, ingreso, etc.):
    // así siempre aparece UN SOLO resultado principal limpio (https://www.elganador.com.co)
    res.headers.set('X-Robots-Tag', 'noindex, follow');
  }
  return res;
}

export const config = {
  matcher: [
    '/((?!api|_next/static|_next/image|favicon.ico|assets|.*\\.(?:png|jpg|jpeg|gif|svg|webp|ico|mp4|webm|json|webmanifest|txt|xml|js|css|map)$).*)',
  ],
};
