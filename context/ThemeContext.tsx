'use client';

import React, { createContext, useContext, useEffect, useState } from 'react';

export type ThemeMode = 'light' | 'dark';
export type ThemePreference = 'system' | 'light' | 'dark';

interface ThemeContextType {
  theme: ThemeMode;
  themePreference: ThemePreference;
  setThemePreference: (pref: ThemePreference) => void;
  toggleTheme: () => void;
  isMobile: boolean;
}

const ThemeContext = createContext<ThemeContextType>({
  theme: 'light',
  themePreference: 'system',
  setThemePreference: () => {},
  toggleTheme: () => {},
  isMobile: false,
});

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [theme, setTheme] = useState<ThemeMode>('light');
  const [themePreference, setThemePreferenceState] = useState<ThemePreference>('system');
  const [isMobile, setIsMobile] = useState<boolean>(false);

  // Helper para aplicar el tema de forma integral y atómica
  const applyThemeToDOM = (mode: ThemeMode) => {
    if (typeof document === 'undefined') return;

    const html = document.documentElement;
    const body = document.body;

    html.setAttribute('data-theme', mode);
    html.style.colorScheme = mode;
    body.setAttribute('data-theme', mode);
    body.style.colorScheme = mode;

    if (mode === 'dark') {
      html.classList.add('dark');
      html.classList.remove('light');
      body.classList.add('dark', 'dark-mode');
      body.classList.remove('light');
    } else {
      html.classList.remove('dark');
      html.classList.add('light');
      body.classList.remove('dark', 'dark-mode');
      body.classList.add('light');
    }

    // Actualiza dinámicamente la etiqueta <meta name="theme-color"> en Android / iOS
    const metaThemeColors = document.querySelectorAll('meta[name="theme-color"]');
    metaThemeColors.forEach((meta) => {
      meta.removeAttribute('media');
      meta.setAttribute('content', mode === 'dark' ? '#000000' : '#ffffff');
    });

    // Sincroniza la barra de estado en Android e iOS mediante Capacitor (solo en nativo real)
    try {
      const cap = (window as unknown as {
        Capacitor?: {
          isNativePlatform?: () => boolean;
          getPlatform?: () => string;
          Plugins?: {
            StatusBar?: {
              setStyle: (opts: { style: string }) => Promise<void>;
              setBackgroundColor?: (opts: { color: string }) => Promise<void>;
            };
          };
        };
      }).Capacitor;
      const isNative = cap?.isNativePlatform ? cap.isNativePlatform() : false;
      const isNotWeb = cap?.getPlatform ? cap.getPlatform() !== 'web' : false;
      const statusBar = cap?.Plugins?.StatusBar;
      if (statusBar && isNative && isNotWeb) {
        statusBar.setStyle({ style: mode === 'dark' ? 'DARK' : 'LIGHT' }).catch(() => {});
        statusBar.setBackgroundColor?.({ color: mode === 'dark' ? '#000000' : '#ffffff' }).catch(() => {});
      }
    } catch {
      // Ignorar en entorno web estándar
    }
  };

  useEffect(() => {
    // 1. Detección precisa de dispositivo móvil (App nativa Capacitor o navegador móvil)
    const checkIsMobile = (): boolean => {
      if (typeof window === 'undefined') return false;
      const cap = (window as unknown as {
        Capacitor?: {
          isNativePlatform?: () => boolean;
          getPlatform?: () => string;
        };
      }).Capacitor;
      if (cap?.isNativePlatform?.()) return true;
      if (cap?.getPlatform?.() === 'android' || cap?.getPlatform?.() === 'ios') return true;

      const ua = navigator.userAgent || '';
      const isMobileUA = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(ua);
      const isNarrowTouch =
        window.matchMedia('(max-width: 1024px)').matches &&
        ('ontouchstart' in window || navigator.maxTouchPoints > 0);
      return isMobileUA || isNarrowTouch;
    };

    setIsMobile(checkIsMobile());

    // 2. Cargar preferencia guardada (predeterminado: 'system' → lee el tema nativo del teléfono)
    const readSavedPref = (): ThemePreference => {
      try {
        localStorage.removeItem('elganador_theme_preference');
        const stored = localStorage.getItem('elganador_theme_pref_v2') as ThemePreference | null;
        if (stored === 'light' || stored === 'dark' || stored === 'system') {
          return stored;
        }
      } catch {}
      return 'system';
    };

    const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');

    const resolveAndApply = (pref: ThemePreference, systemIsDark: boolean) => {
      const resolvedMode: ThemeMode =
        pref === 'light' ? 'light' : pref === 'dark' ? 'dark' : systemIsDark ? 'dark' : 'light';
      setThemePreferenceState(pref);
      setTheme(resolvedMode);
      applyThemeToDOM(resolvedMode);
    };

    // Ejecución inicial inmediata leyendo el tema nativo del teléfono
    resolveAndApply(readSavedPref(), mediaQuery.matches);

    // Detección en tiempo real cuando el usuario cambia el tema en Android / iOS / PC
    const onMediaChange = (e: MediaQueryListEvent) => {
      const currentPref = readSavedPref();
      if (currentPref === 'system') {
        resolveAndApply('system', e.matches);
      }
    };

    // Resincronizar también al volver de los Ajustes del celular
    const onVisibilityOrFocus = () => {
      if (document.visibilityState === 'visible') {
        const currentPref = readSavedPref();
        if (currentPref === 'system') {
          resolveAndApply('system', window.matchMedia('(prefers-color-scheme: dark)').matches);
        }
      }
    };

    if (typeof mediaQuery.addEventListener === 'function') {
      mediaQuery.addEventListener('change', onMediaChange);
    } else if (typeof mediaQuery.addListener === 'function') {
      mediaQuery.addListener(onMediaChange);
    }
    document.addEventListener('visibilitychange', onVisibilityOrFocus);
    window.addEventListener('focus', onVisibilityOrFocus);

    return () => {
      if (typeof mediaQuery.removeEventListener === 'function') {
        mediaQuery.removeEventListener('change', onMediaChange);
      } else if (typeof mediaQuery.removeListener === 'function') {
        mediaQuery.removeListener(onMediaChange);
      }
      document.removeEventListener('visibilitychange', onVisibilityOrFocus);
      window.removeEventListener('focus', onVisibilityOrFocus);
    };
  }, []);

  const setThemePreference = (pref: ThemePreference) => {
    setThemePreferenceState(pref);
    try {
      localStorage.setItem('elganador_theme_pref_v2', pref);
    } catch {}

    const mediaQuery = typeof window !== 'undefined' ? window.matchMedia('(prefers-color-scheme: dark)') : null;
    const systemIsDark = mediaQuery ? mediaQuery.matches : false;

    const targetMode: ThemeMode =
      pref === 'light' ? 'light' : pref === 'dark' ? 'dark' : systemIsDark ? 'dark' : 'light';

    setTheme(targetMode);
    applyThemeToDOM(targetMode);
  };

  const toggleTheme = () => {
    const nextMode = theme === 'dark' ? 'light' : 'dark';
    setThemePreference(nextMode);
  };

  return (
    <ThemeContext.Provider value={{ theme, themePreference, setThemePreference, toggleTheme, isMobile }}>
      {children}
    </ThemeContext.Provider>
  );
}

export const useTheme = () => useContext(ThemeContext);
