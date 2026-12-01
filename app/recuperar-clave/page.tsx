'use client';

import React, { useState, Suspense } from 'react';
import Link from 'next/link';
import { useSearchParams, useRouter } from 'next/navigation';
import { useTheme } from '@/context/ThemeContext';

function RecuperarClaveContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const { theme } = useTheme();
  const isDark = theme === 'dark';

  const initialToken = searchParams.get('token') || '';
  const initialEmail = searchParams.get('email') || '';

  const [step, setStep] = useState<'request' | 'reset'>(initialToken ? 'reset' : 'request');
  const [email, setEmail] = useState(initialEmail);
  const [code, setCode] = useState('');
  const [token] = useState(initialToken);
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const handleRequestReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    if (!email.trim() || !email.includes('@')) {
      setFeedback({ type: 'err', text: 'Ingresa tu correo electrónico registrado.' });
      return;
    }
    setBusy(true);
    try {
      const res = await fetch('/api/auth/forgot-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email.trim() }),
      });
      const data = (await res.json()) as { ok?: boolean; message?: string; error?: string };
      if (!res.ok) {
        setFeedback({ type: 'err', text: data.error || 'No pudimos enviar el correo.' });
      } else {
        setFeedback({
          type: 'ok',
          text:
            data.message ||
            'Enviamos un enlace y código de 6 dígitos a tu correo electrónico.',
        });
        setStep('reset');
      }
    } catch {
      setFeedback({ type: 'err', text: 'Error de conexión. Inténtalo nuevamente.' });
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);

    if (newPassword.length < 8) {
      setFeedback({ type: 'err', text: 'La nueva contraseña debe tener mínimo 8 caracteres.' });
      return;
    }
    if (newPassword !== confirmPassword) {
      setFeedback({ type: 'err', text: 'Las contraseñas no coinciden.' });
      return;
    }
    if (!token && (!email.trim() || !/^\d{6}$/.test(code.trim()))) {
      setFeedback({ type: 'err', text: 'Ingresa tu correo y el código de 6 dígitos enviado.' });
      return;
    }

    setBusy(true);
    try {
      const res = await fetch('/api/auth/reset-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          token: token || undefined,
          email: email.trim(),
          code: code.trim(),
          newPassword,
        }),
      });
      const data = (await res.json()) as { ok?: boolean; message?: string; error?: string };
      if (!res.ok) {
        setFeedback({ type: 'err', text: data.error || 'No se pudo actualizar la contraseña.' });
      } else {
        setFeedback({
          type: 'ok',
          text: data.message || '✅ ¡Contraseña actualizada! Redirigiendo al inicio de sesión...',
        });
        setTimeout(() => router.push('/ingreso'), 2200);
      }
    } catch {
      setFeedback({ type: 'err', text: 'Error de conexión al guardar tu contraseña.' });
    } finally {
      setBusy(false);
    }
  };

  const bg = isDark ? '#070b14' : '#f8fafc';
  const cardBg = isDark ? '#111827' : '#ffffff';
  const border = isDark ? 'rgba(255,255,255,0.12)' : '#e2e8f0';
  const textMain = isDark ? '#ffffff' : '#0f172a';
  const textSub = isDark ? '#94a3b8' : '#475569';
  const inputBg = isDark ? '#1e293b' : '#f8fafc';

  return (
    <div
      style={{
        minHeight: '100dvh',
        background: bg,
        color: textMain,
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '20px 16px',
        boxSizing: 'border-box',
      }}
    >
      <div
        style={{
          width: '100%',
          maxWidth: '430px',
          background: cardBg,
          borderRadius: '22px',
          border: `1px solid ${border}`,
          boxShadow: isDark ? '0 20px 50px rgba(0,0,0,0.55)' : '0 14px 36px rgba(15,23,42,0.08)',
          padding: '26px 22px',
          boxSizing: 'border-box',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '18px' }}>
          <Link
            href="/ingreso"
            style={{
              color: '#007AFF',
              fontSize: '13px',
              fontWeight: 800,
              textDecoration: 'none',
            }}
          >
            ← Volver al ingreso
          </Link>
          <span
            style={{
              fontSize: '11px',
              fontWeight: 800,
              padding: '4px 10px',
              borderRadius: '999px',
              background: isDark ? 'rgba(2,132,199,0.2)' : '#e0f2fe',
              color: isDark ? '#38bdf8' : '#0369a1',
            }}
          >
            🔐 Seguridad
          </span>
        </div>

        <h1 style={{ margin: '0 0 6px', fontSize: '21px', fontWeight: 900, color: textMain }}>
          {step === 'request' ? '¿Olvidaste tu contraseña?' : 'Crear nueva contraseña'}
        </h1>
        <p style={{ margin: '0 0 18px', fontSize: '13px', color: textSub, lineHeight: 1.5 }}>
          {step === 'request'
            ? 'Ingresa tu correo registrado y te enviaremos un enlace seguro junto con un código de 6 dígitos.'
            : token
            ? 'Enlace de recuperación detectado. Define ahora tu nueva contraseña segura.'
            : 'Ingresa el código de 6 dígitos que enviamos a tu correo y elige tu nueva contraseña.'}
        </p>

        {feedback && (
          <div
            style={{
              marginBottom: '14px',
              padding: '11px 14px',
              borderRadius: '12px',
              fontSize: '12.5px',
              fontWeight: 700,
              lineHeight: 1.4,
              background:
                feedback.type === 'ok'
                  ? isDark
                    ? 'rgba(16,185,129,0.18)'
                    : '#ecfdf5'
                  : isDark
                  ? 'rgba(239,68,68,0.18)'
                  : '#fef2f2',
              border:
                feedback.type === 'ok'
                  ? '1px solid #10b981'
                  : '1px solid #ef4444',
              color:
                feedback.type === 'ok'
                  ? isDark
                    ? '#6ee7b7'
                    : '#065f46'
                  : isDark
                  ? '#fca5a5'
                  : '#991b1b',
            }}
          >
            {feedback.text}
          </div>
        )}

        {step === 'request' ? (
          <form onSubmit={handleRequestReset} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            <div>
              <label style={{ display: 'block', fontSize: '12px', fontWeight: 800, marginBottom: '5px', color: textSub }}>
                Correo electrónico registrado
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="tucorreo@ejemplo.com"
                style={{
                  width: '100%',
                  padding: '12px 14px',
                  borderRadius: '12px',
                  background: inputBg,
                  color: textMain,
                  border: `1px solid ${border}`,
                  fontSize: '15px',
                  outline: 'none',
                  boxSizing: 'border-box',
                }}
              />
            </div>

            <button
              type="submit"
              disabled={busy}
              style={{
                width: '100%',
                padding: '13px',
                borderRadius: '12px',
                border: 'none',
                background: 'linear-gradient(135deg, #007AFF 0%, #0284c7 100%)',
                color: '#ffffff',
                fontWeight: 900,
                fontSize: '14px',
                cursor: busy ? 'wait' : 'pointer',
                marginTop: '4px',
              }}
            >
              {busy ? 'Enviando código...' : 'Enviar código de recuperación →'}
            </button>

            <button
              type="button"
              onClick={() => setStep('reset')}
              style={{
                background: 'transparent',
                border: 'none',
                color: '#007AFF',
                fontSize: '12.5px',
                fontWeight: 800,
                cursor: 'pointer',
                marginTop: '4px',
              }}
            >
              Ya tengo un código de 6 dígitos
            </button>
          </form>
        ) : (
          <form onSubmit={handleConfirmReset} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            {!token && (
              <>
                <div>
                  <label style={{ display: 'block', fontSize: '12px', fontWeight: 800, marginBottom: '5px', color: textSub }}>
                    Correo electrónico
                  </label>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="tucorreo@ejemplo.com"
                    style={{
                      width: '100%',
                      padding: '11px 14px',
                      borderRadius: '12px',
                      background: inputBg,
                      color: textMain,
                      border: `1px solid ${border}`,
                      fontSize: '15px',
                      outline: 'none',
                      boxSizing: 'border-box',
                    }}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '12px', fontWeight: 800, marginBottom: '5px', color: textSub }}>
                    Código de 6 dígitos
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    required
                    value={code}
                    onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
                    placeholder="Ej: 482910"
                    style={{
                      width: '100%',
                      padding: '11px 14px',
                      borderRadius: '12px',
                      background: inputBg,
                      color: textMain,
                      border: `1px solid ${border}`,
                      fontSize: '18px',
                      fontWeight: 900,
                      letterSpacing: '4px',
                      textAlign: 'center',
                      outline: 'none',
                      boxSizing: 'border-box',
                    }}
                  />
                </div>
              </>
            )}

            <div>
              <label style={{ display: 'block', fontSize: '12px', fontWeight: 800, marginBottom: '5px', color: textSub }}>
                Nueva contraseña (mín. 8 caracteres)
              </label>
              <div style={{ position: 'relative' }}>
                <input
                  type={showPass ? 'text' : 'password'}
                  required
                  minLength={8}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="••••••••"
                  style={{
                    width: '100%',
                    padding: '11px 44px 11px 14px',
                    borderRadius: '12px',
                    background: inputBg,
                    color: textMain,
                    border: `1px solid ${border}`,
                    fontSize: '15px',
                    outline: 'none',
                    boxSizing: 'border-box',
                  }}
                />
                <button
                  type="button"
                  onClick={() => setShowPass((v) => !v)}
                  style={{
                    position: 'absolute',
                    right: '10px',
                    top: '50%',
                    transform: 'translateY(-50%)',
                    background: 'transparent',
                    border: 'none',
                    color: textSub,
                    fontSize: '15px',
                    cursor: 'pointer',
                  }}
                >
                  {showPass ? '🙈' : '👁️'}
                </button>
              </div>
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '12px', fontWeight: 800, marginBottom: '5px', color: textSub }}>
                Confirmar nueva contraseña
              </label>
              <input
                type={showPass ? 'text' : 'password'}
                required
                minLength={8}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="••••••••"
                style={{
                  width: '100%',
                  padding: '11px 14px',
                  borderRadius: '12px',
                  background: inputBg,
                  color: textMain,
                  border: `1px solid ${border}`,
                  fontSize: '15px',
                  outline: 'none',
                  boxSizing: 'border-box',
                }}
              />
            </div>

            <button
              type="submit"
              disabled={busy}
              style={{
                width: '100%',
                padding: '13px',
                borderRadius: '12px',
                border: 'none',
                background: 'linear-gradient(135deg, #10b981 0%, #059669 100%)',
                color: '#ffffff',
                fontWeight: 900,
                fontSize: '14px',
                cursor: busy ? 'wait' : 'pointer',
                marginTop: '4px',
              }}
            >
              {busy ? 'Actualizando contraseña...' : '✅ Guardar nueva contraseña'}
            </button>

            {!token && (
              <button
                type="button"
                onClick={() => {
                  setStep('request');
                  setFeedback(null);
                }}
                style={{
                  background: 'transparent',
                  border: 'none',
                  color: textSub,
                  fontSize: '12px',
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                ← Solicitar un nuevo código
              </button>
            )}
          </form>
        )}
      </div>
    </div>
  );
}

export default function RecuperarClavePage() {
  return (
    <Suspense
      fallback={
        <div style={{ minHeight: '100dvh', display: 'grid', placeItems: 'center', fontWeight: 700 }}>
          Cargando recuperación segura...
        </div>
      }
    >
      <RecuperarClaveContent />
    </Suspense>
  );
}
