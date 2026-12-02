'use client';

export interface ActiveClientSession {
  loggedIn: boolean;
  role: 'buyer' | 'business';
  name: string;
  email: string;
  phone: string;
  city: string;
}

const POST_LOGIN_KEY = 'elganador_post_login_return';

const EMPTY_SESSION: ActiveClientSession = {
  loggedIn: false,
  role: 'buyer',
  name: '',
  email: '',
  phone: '',
  city: '',
};

const DEMO_PLACEHOLDER_EMAILS = new Set([
  'carlos@elganador.co',
  'demo@elganador.co',
]);

export function readClientSessionSync(): ActiveClientSession {
  if (typeof window === 'undefined') return EMPTY_SESSION;
  try {
    const raw = localStorage.getItem('elganador_session');
    const explicitFlag = localStorage.getItem('elganador_logged_in') === 'true';
    if (raw) {
      const parsed = JSON.parse(raw);
      const email = String(parsed?.email || '').trim().toLowerCase();
      const isFakeDemo = DEMO_PLACEHOLDER_EMAILS.has(email) && !explicitFlag;
      if (parsed?.loggedIn === true && email && !isFakeDemo) {
        return {
          loggedIn: true,
          role: parsed.role === 'business' ? 'business' : 'buyer',
          name: String(parsed.name || parsed.display_name || email.split('@')[0]),
          email,
          phone: String(parsed.phone || ''),
          city: String(parsed.city || ''),
        };
      }
    }
    if (explicitFlag) {
      const email = (localStorage.getItem('elganador_user_email') || '').trim().toLowerCase();
      const name = (localStorage.getItem('elganador_user_name') || '').trim();
      const role = localStorage.getItem('elganador_role') === 'business' ? 'business' : 'buyer';
      if (email) {
        return {
          loggedIn: true,
          role,
          name: name || email.split('@')[0],
          email,
          phone: '',
          city: '',
        };
      }
    }
  } catch {}
  return EMPTY_SESSION;
}

/** Verifica primero cookie HttpOnly real en /api/auth/me y sincroniza con localStorage. */
export async function fetchActiveSession(): Promise<ActiveClientSession> {
  const local = readClientSessionSync();
  if (typeof window === 'undefined') return local;

  try {
    const res = await fetch('/api/auth/me', { cache: 'no-store', credentials: 'include' });
    if (res.ok) {
      const data = await res.json();
      const acc = data?.account;
      if (acc && acc.email) {
        const synced: ActiveClientSession = {
          loggedIn: true,
          role: acc.role === 'business' ? 'business' : 'buyer',
          name: String(acc.display_name || acc.business_name || acc.email.split('@')[0]),
          email: String(acc.email).trim().toLowerCase(),
          phone: String(acc.phone || acc.business_phone || ''),
          city: String(acc.city || acc.business_city || ''),
        };
        try {
          localStorage.setItem('elganador_logged_in', 'true');
          localStorage.setItem('elganador_role', synced.role);
          localStorage.setItem('elganador_user_name', synced.name);
          localStorage.setItem('elganador_user_email', synced.email);
          localStorage.setItem('elganador_session', JSON.stringify(synced));
        } catch {}
        return synced;
      }
    }
  } catch {}

  return local;
}

export function savePostLoginReturn(path: string) {
  if (typeof window === 'undefined') return;
  if (!path || !path.startsWith('/') || path.startsWith('//')) return;
  const payload = JSON.stringify({ path, ts: Date.now() });
  try {
    sessionStorage.setItem(POST_LOGIN_KEY, payload);
    localStorage.setItem(POST_LOGIN_KEY, payload);
  } catch {}
}

export function consumePostLoginReturn(fallback = '/'): string {
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = sessionStorage.getItem(POST_LOGIN_KEY) || localStorage.getItem(POST_LOGIN_KEY);
    sessionStorage.removeItem(POST_LOGIN_KEY);
    localStorage.removeItem(POST_LOGIN_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      const path = String(parsed?.path || '');
      const ts = Number(parsed?.ts || 0);
      // Válido durante 20 minutos para completar el flujo de login/Google OAuth
      if (path.startsWith('/') && !path.startsWith('//') && Date.now() - ts < 20 * 60 * 1000) {
        return path;
      }
    }
  } catch {}
  return fallback;
}
