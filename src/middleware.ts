// middleware.ts
// 1. Modo Mantenimiento Privado (bloquea público general y buscadores Google;
//    permite acceso exclusivo a socios/inversionistas con clave o link privado ?acceso=...)
// 2. Separa en el borde las dos superficies de la app:
//    • Cliente      → "/" y rutas del comprador
//    • Empresarial  → "/empresario/*"
import { NextResponse, type NextRequest } from 'next/server';

const SURFACE_COOKIE = 'elganador_surface';
const VIP_ACCESS_COOKIE = 'elganador_vip_access';
const VIP_COOKIE_VERSION = 'v2';
const MAINTENANCE_ENABLED = process.env.MAINTENANCE_MODE !== 'false';
const VIP_ACCESS_CODE = (process.env.VIP_ACCESS_CODE || 'elganador2026777').trim().toLowerCase();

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
        res.cookies.set(VIP_ACCESS_COOKIE, VIP_COOKIE_VERSION, {
          httpOnly: true,
          sameSite: 'lax',
          secure: req.nextUrl.protocol === 'https:' || process.env.VERCEL === '1',
          path: '/',
          maxAge: 60 * 60 * 24 * 7, // 7 días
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

    const hasVipAccess = req.cookies.get(VIP_ACCESS_COOKIE)?.value === VIP_COOKIE_VERSION;

    if (!hasVipAccess) {
      if (pathname === '/mantenimiento') {
        const res = NextResponse.next();
        res.headers.set('X-Robots-Tag', 'noindex, nofollow, noarchive');
        return res;
      }
      // Reescribir cualquier URL pública (incluyendo Googlebot) a la pantalla de Mantenimiento
      const maintUrl = req.nextUrl.clone();
      maintUrl.pathname = '/mantenimiento';
      maintUrl.search = '';
      const res = NextResponse.rewrite(maintUrl);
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
  }
  return res;
}

export const config = {
  matcher: [
    '/((?!api|_next/static|_next/image|favicon.ico|assets|.*\\.(?:png|jpg|jpeg|gif|svg|webp|ico|mp4|webm|json|webmanifest|txt|xml|js|css|map)$).*)',
  ],
};
