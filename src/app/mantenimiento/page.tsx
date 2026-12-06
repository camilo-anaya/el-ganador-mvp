'use client';

import React, { useEffect, useState } from 'react';

export default function MantenimientoPage() {
  const [showVipInput, setShowVipInput] = useState(false);
  const [vipCode, setVipCode] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      if (params.get('err') === '1') {
        setShowVipInput(true);
        setErrorMsg('Clave privada incorrecta. Verifica con el equipo de El Ganador.');
      }
    }
  }, []);

  const handleVipSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = vipCode.trim();
    if (!cleaned) {
      setErrorMsg('Ingresa tu clave de invitado autorizado.');
      return;
    }
    setErrorMsg('');
    window.location.href = `/?acceso=${encodeURIComponent(cleaned)}`;
  };

  return (
    <main
      style={{
        minHeight: '100dvh',
        background:
          'radial-gradient(circle at top center, #13223b 0%, #070b14 55%, #03050a 100%)',
        color: '#f8fafc',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '24px 18px',
        fontFamily:
          '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif',
      }}
    >
      <div
        style={{
          width: '100%',
          maxWidth: '460px',
          background: 'rgba(15, 23, 42, 0.86)',
          border: '1px solid rgba(245, 184, 46, 0.35)',
          borderRadius: '24px',
          padding: '32px 24px',
          textAlign: 'center',
          boxShadow: '0 24px 60px rgba(0, 0, 0, 0.65)',
          backdropFilter: 'blur(12px)',
        }}
      >
        <div
          style={{
            width: '72px',
            height: '72px',
            margin: '0 auto 16px',
            borderRadius: '20px',
            background: 'linear-gradient(135deg, #f5b82e 0%, #d97706 100%)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            fontSize: '34px',
            boxShadow: '0 10px 28px rgba(245, 184, 46, 0.35)',
          }}
        >
          🏆
        </div>

        <div
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '6px',
            padding: '5px 12px',
            borderRadius: '999px',
            background: 'rgba(245, 184, 46, 0.14)',
            border: '1px solid rgba(245, 184, 46, 0.45)',
            color: '#fde047',
            fontSize: '11px',
            fontWeight: 900,
            letterSpacing: '0.06em',
            textTransform: 'uppercase',
            marginBottom: '14px',
          }}
        >
          🚧 EN MANTENIMIENTO · PRÓXIMO LANZAMIENTO
        </div>

        <h1
          style={{
            margin: '0 0 10px',
            fontSize: '26px',
            fontWeight: 950,
            letterSpacing: '-0.02em',
            color: '#ffffff',
            lineHeight: 1.15,
          }}
        >
          EL GANADOR
        </h1>

        <p
          style={{
            margin: '0 0 18px',
            fontSize: '14.5px',
            color: '#cbd5e1',
            lineHeight: 1.55,
          }}
        >
          Nuestra plataforma oficial en Colombia se encuentra actualmente en{' '}
          <strong style={{ color: '#ffffff' }}>
            mantenimiento y fase privada de certificación
          </strong>
          . Muy pronto estaremos abiertos al público.
        </p>

        <div
          style={{
            padding: '12px 14px',
            borderRadius: '14px',
            background: 'rgba(30, 41, 59, 0.72)',
            border: '1px solid rgba(148, 163, 184, 0.2)',
            fontSize: '12px',
            color: '#94a3b8',
            lineHeight: 1.5,
            marginBottom: '18px',
          }}
        >
          🔒 Acceso restringido exclusivamente a equipo técnico, aliados comerciales e
          inversionistas autorizados.
        </div>

        {!showVipInput ? (
          <button
            type="button"
            onClick={() => setShowVipInput(true)}
            style={{
              background: 'transparent',
              border: '1px solid rgba(148, 163, 184, 0.35)',
              color: '#cbd5e1',
              borderRadius: '12px',
              padding: '9px 14px',
              fontSize: '12px',
              fontWeight: 700,
              cursor: 'pointer',
            }}
          >
            🔐 Acceso privado (Socios / Invitados)
          </button>
        ) : (
          <form
            onSubmit={handleVipSubmit}
            style={{
              display: 'flex',
              flexDirection: 'column',
              gap: '8px',
              marginTop: '6px',
            }}
          >
            <input
              type="password"
              value={vipCode}
              onChange={(e) => setVipCode(e.target.value)}
              placeholder="Ingresa la clave privada de acceso"
              autoComplete="off"
              style={{
                width: '100%',
                padding: '11px 13px',
                borderRadius: '11px',
                background: '#0f172a',
                border: '1px solid rgba(245, 184, 46, 0.45)',
                color: '#ffffff',
                fontSize: '14px',
                fontWeight: 700,
                textAlign: 'center',
                outline: 'none',
                boxSizing: 'border-box',
              }}
            />
            {errorMsg && (
              <div style={{ fontSize: '12px', color: '#fca5a5', fontWeight: 700 }}>
                {errorMsg}
              </div>
            )}
            <div style={{ display: 'flex', gap: '8px' }}>
              <button
                type="button"
                onClick={() => {
                  setShowVipInput(false);
                  setVipCode('');
                  setErrorMsg('');
                }}
                style={{
                  flex: 1,
                  padding: '10px',
                  borderRadius: '10px',
                  background: 'rgba(148, 163, 184, 0.16)',
                  border: 'none',
                  color: '#cbd5e1',
                  fontSize: '12.5px',
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                Cancelar
              </button>
              <button
                type="submit"
                style={{
                  flex: 2,
                  padding: '10px',
                  borderRadius: '10px',
                  background: 'linear-gradient(135deg, #f5b82e 0%, #d97706 100%)',
                  border: 'none',
                  color: '#0f172a',
                  fontSize: '13px',
                  fontWeight: 900,
                  cursor: 'pointer',
                }}
              >
                Entrar a Vista Privada →
              </button>
            </div>
          </form>
        )}

        <div
          style={{
            marginTop: '22px',
            paddingTop: '14px',
            borderTop: '1px solid rgba(148, 163, 184, 0.16)',
            fontSize: '11px',
            color: '#64748b',
          }}
        >
          © 2026 El Ganador · www.elganador.com.co · Colombia
        </div>
      </div>
    </main>
  );
}
