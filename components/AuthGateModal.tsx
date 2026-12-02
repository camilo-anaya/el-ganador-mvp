'use client';

import React from 'react';
import Link from 'next/link';
import { useTheme } from '@/context/ThemeContext';
import { savePostLoginReturn } from '@/lib/clientAuth';

interface AuthGateModalProps {
  open: boolean;
  title?: string;
  subtitle?: string;
  returnPath?: string;
  onClose: () => void;
}

export default function AuthGateModal({
  open,
  title = 'Inicia sesión para participar',
  subtitle = 'Crea tu cuenta gratis en segundos para sellar tus números con SHA-256 y recibir tu comprobante oficial de Wompi.',
  returnPath = '/',
  onClose,
}: AuthGateModalProps) {
  const { theme } = useTheme();
  if (!open) return null;

  const isDark = theme === 'dark';
  const safeReturn = returnPath.startsWith('/') && !returnPath.startsWith('//') ? returnPath : '/';

  const handleGoogleContinue = () => {
    savePostLoginReturn(safeReturn);
    window.location.href = `/api/auth/google/start?role=customer`;
  };

  const handleEmailNavigate = () => {
    savePostLoginReturn(safeReturn);
  };

  return (
    <div
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={title}
      style={{
        position: 'fixed',
        inset: 0,
        backgroundColor: 'rgba(0, 0, 0, 0.72)',
        zIndex: 100000,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '18px',
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          width: '100%',
          maxWidth: '390px',
          borderRadius: '22px',
          background: isDark ? '#0f172a' : '#ffffff',
          color: isDark ? '#f8fafc' : '#0f172a',
          border: isDark ? '1px solid rgba(56, 189, 248, 0.35)' : '1px solid #e2e8f0',
          boxShadow: '0 20px 44px rgba(0, 0, 0, 0.45)',
          padding: '22px 20px 18px',
          position: 'relative',
        }}
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Cerrar"
          style={{
            position: 'absolute',
            top: '14px',
            right: '14px',
            width: '30px',
            height: '30px',
            borderRadius: '50%',
            border: 'none',
            background: isDark ? 'rgba(255,255,255,0.1)' : '#f1f5f9',
            color: isDark ? '#f8fafc' : '#334155',
            fontWeight: 800,
            cursor: 'pointer',
          }}
        >
          ✕
        </button>

        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '10px' }}>
          <img
            src="/app-icon-192.png"
            alt="El Ganador"
            width={42}
            height={42}
            style={{ borderRadius: '12px', flexShrink: 0 }}
          />
          <div>
            <span
              style={{
                display: 'inline-block',
                fontSize: '10px',
                fontWeight: 900,
                letterSpacing: '0.4px',
                padding: '2px 7px',
                borderRadius: '999px',
                background: isDark ? 'rgba(2, 132, 199, 0.25)' : '#e0f2fe',
                color: isDark ? '#38bdf8' : '#0369a1',
                marginBottom: '3px',
              }}
            >
              COMPRA PROTEGIDA SHA-256
            </span>
            <h3 style={{ margin: 0, fontSize: '17px', fontWeight: 900, lineHeight: 1.2 }}>
              {title}
            </h3>
          </div>
        </div>

        <p
          style={{
            margin: '0 0 16px',
            fontSize: '13px',
            lineHeight: 1.45,
            color: isDark ? '#cbd5e1' : '#475569',
          }}
        >
          {subtitle}
        </p>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
          <button
            type="button"
            onClick={handleGoogleContinue}
            style={{
              width: '100%',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '10px',
              padding: '12px 16px',
              borderRadius: '12px',
              border: '1px solid #cbd5e1',
              background: '#ffffff',
              color: '#0f172a',
              fontSize: '14px',
              fontWeight: 800,
              cursor: 'pointer',
              boxShadow: '0 2px 8px rgba(0,0,0,0.08)',
            }}
          >
            <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true">
              <path fill="#FFC107" d="M43.6 20.1H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 8 3l5.7-5.7C34 6 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.6-.4-3.9z" />
              <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 8 3l5.7-5.7C34 6 29.3 4 24 4c-7.7 0-14.3 4.3-17.7 10.7z" />
              <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z" />
              <path fill="#1976D2" d="M43.6 20.1H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.6-.4-3.9z" />
            </svg>
            Continuar con Google
          </button>

          <Link
            href={`/ingreso?mode=register&role=customer&next=${encodeURIComponent(safeReturn)}`}
            onClick={handleEmailNavigate}
            style={{
              width: '100%',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '8px',
              padding: '12px 16px',
              borderRadius: '12px',
              background: '#007AFF',
              color: '#ffffff',
              fontSize: '14px',
              fontWeight: 800,
              textDecoration: 'none',
              boxSizing: 'border-box',
            }}
          >
            Crear cuenta con correo
          </Link>

          <Link
            href={`/ingreso?mode=login&role=customer&next=${encodeURIComponent(safeReturn)}`}
            onClick={handleEmailNavigate}
            style={{
              width: '100%',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              padding: '10px 14px',
              borderRadius: '12px',
              border: isDark ? '1px solid rgba(255,255,255,0.16)' : '1px solid #cbd5e1',
              background: 'transparent',
              color: isDark ? '#e2e8f0' : '#0f172a',
              fontSize: '13px',
              fontWeight: 700,
              textDecoration: 'none',
              boxSizing: 'border-box',
            }}
          >
            Ya tengo cuenta · Iniciar sesión
          </Link>

          <button
            type="button"
            onClick={onClose}
            style={{
              marginTop: '2px',
              background: 'transparent',
              border: 'none',
              color: isDark ? '#94a3b8' : '#64748b',
              fontSize: '12.5px',
              fontWeight: 600,
              cursor: 'pointer',
              padding: '6px',
            }}
          >
            Seguir explorando sin registro
          </button>
        </div>
      </div>
    </div>
  );
}
