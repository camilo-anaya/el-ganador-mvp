// app/chat-premio/page.tsx
'use client';

import React, { useState, useEffect, useRef, Suspense } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useTheme } from '@/context/ThemeContext';

interface ChatMessage {
  id: string;
  sender_role: 'client' | 'merchant';
  sender_name: string;
  message: string;
  created_at: string;
}

function formatTime(iso: string): string {
  try {
    return new Date(iso).toLocaleTimeString('es-CO', {
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
}

function ChatPremioContent() {
  const searchParams = useSearchParams();
  const { theme } = useTheme();
  const isDark = theme === 'dark';

  const roomId = searchParams.get('room') || 'general-premio';
  const prizeTitle = searchParams.get('premio') || 'Coordinación de Entrega de Premio';
  const merchantName = searchParams.get('comercio') || 'Comercio Verificado';
  const merchantWhatsapp = (searchParams.get('whatsapp') || '573001234567').replace(/\D/g, '');

  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [inputText, setInputText] = useState('');
  const [sending, setSending] = useState(false);
  const [senderRole, setSenderRole] = useState<'client' | 'merchant'>('client');
  const [senderName, setSenderName] = useState('Participante / Ganador');
  const [loading, setLoading] = useState(true);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  const storageKey = `elganador_chat_${roomId}`;

  // Detectar sesión real (cliente o comercio)
  useEffect(() => {
    fetch('/api/auth/me', { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        const acc = data?.account;
        if (!acc) return;
        if (acc.role === 'business') {
          setSenderRole('merchant');
          setSenderName(acc.business_name || acc.owner_name || merchantName);
        } else {
          setSenderRole('client');
          setSenderName(acc.owner_name || acc.email || 'Ganador Verificado');
        }
      })
      .catch(() => {});
  }, [merchantName]);

  // Cargar mensajes reales desde /api/chat-premio + sincronización cada 5 segundos
  useEffect(() => {
    let active = true;

    const loadMessages = async () => {
      try {
        const res = await fetch(`/api/chat-premio?room=${encodeURIComponent(roomId)}`, {
          cache: 'no-store',
        });
        if (res.ok) {
          const data = (await res.json()) as { messages?: ChatMessage[] };
          if (active && Array.isArray(data.messages)) {
            setMessages(data.messages);
            try {
              localStorage.setItem(storageKey, JSON.stringify(data.messages));
            } catch {}
            setLoading(false);
            return;
          }
        }
      } catch {
        // Fallback local si no hay conexión
      }

      if (active) {
        try {
          const raw = localStorage.getItem(storageKey);
          if (raw) {
            const parsed = JSON.parse(raw);
            if (Array.isArray(parsed)) setMessages(parsed);
          }
        } catch {}
        setLoading(false);
      }
    };

    loadMessages();
    const interval = setInterval(loadMessages, 5000);
    return () => {
      active = false;
      clearInterval(interval);
    };
  }, [roomId, storageKey]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    const text = inputText.trim();
    if (!text || sending) return;

    setSending(true);
    setInputText('');

    const optimistic: ChatMessage = {
      id: `local-${Date.now()}`,
      sender_role: senderRole,
      sender_name: senderName,
      message: text,
      created_at: new Date().toISOString(),
    };

    setMessages((prev) => {
      const next = [...prev, optimistic];
      try {
        localStorage.setItem(storageKey, JSON.stringify(next));
      } catch {}
      return next;
    });

    try {
      const res = await fetch('/api/chat-premio', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          roomId,
          senderRole,
          senderName,
          message: text,
        }),
      });
      if (res.ok) {
        const data = (await res.json()) as { message?: ChatMessage };
        if (data.message) {
          const saved = data.message;
          setMessages((prev) => {
            const next = prev.map((m) => (m.id === optimistic.id ? saved : m));
            try {
              localStorage.setItem(storageKey, JSON.stringify(next));
            } catch {}
            return next;
          });
        }
      }
    } catch {
      // Mantiene el mensaje guardado localmente hasta recuperar conexión
    } finally {
      setSending(false);
    }
  };

  const openDirectWhatsapp = () => {
    const msg = encodeURIComponent(
      `🏆 Hola ${merchantName}, escribo desde el Canal Oficial de Entrega de El Ganador por el premio "${prizeTitle}" (Sala: ${roomId}). Quisiera coordinar el acta y la entrega.`
    );
    window.open(`https://wa.me/${merchantWhatsapp}?text=${msg}`, '_blank', 'noopener,noreferrer');
  };

  const bgMain = isDark ? '#070b14' : '#f8fafc';
  const bgHeader = isDark ? '#000000' : '#ffffff';
  const borderCol = isDark ? 'rgba(255,255,255,0.1)' : '#e2e8f0';
  const textPrimary = isDark ? '#ffffff' : '#0f172a';
  const textSecondary = isDark ? '#94a3b8' : '#64748b';

  return (
    <div
      className="app-shell full-bleed-chat"
      style={{
        display: 'flex',
        flexDirection: 'column',
        height: '100dvh',
        minHeight: '100dvh',
        width: '100vw',
        maxWidth: '100vw',
        paddingBottom: 0,
        margin: 0,
        overflow: 'hidden',
        boxSizing: 'border-box',
        background: bgMain,
      }}
    >
      {/* CABECERA SÓLIDA DEL CHAT */}
      <header
        className="app-topbar"
        style={{
          padding: 'calc(env(safe-area-inset-top, 0px) + 12px) 14px 12px',
          width: '100%',
          boxSizing: 'border-box',
          background: bgHeader,
          backgroundColor: bgHeader,
          borderBottom: `1px solid ${borderCol}`,
          backdropFilter: 'none',
          WebkitBackdropFilter: 'none',
        }}
      >
        <div
          className="brand-cluster"
          style={{ display: 'flex', alignItems: 'center', gap: '10px', width: '100%' }}
        >
          <Link
            aria-label="Volver"
            className="profile-icon-btn"
            href="/mis-boletas"
            style={{
              color: '#007AFF',
              fontSize: '20px',
              textDecoration: 'none',
              fontWeight: 900,
              padding: '4px 8px',
            }}
          >
            ←
          </Link>
          <div style={{ flex: 1, minWidth: 0 }}>
            <span
              style={{
                display: 'block',
                fontSize: '14px',
                fontWeight: 900,
                color: textPrimary,
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
              }}
            >
              CHAT OFICIAL DE ENTREGA
            </span>
            <small
              style={{
                display: 'block',
                fontSize: '11px',
                color: textSecondary,
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
              }}
            >
              🏪 {merchantName} · {prizeTitle}
            </small>
          </div>
          <button
            type="button"
            onClick={openDirectWhatsapp}
            style={{
              background: '#16a34a',
              color: '#ffffff',
              border: 'none',
              borderRadius: '999px',
              padding: '7px 12px',
              fontSize: '11.5px',
              fontWeight: 800,
              cursor: 'pointer',
              whiteSpace: 'nowrap',
              flexShrink: 0,
            }}
          >
            💬 WhatsApp
          </button>
        </div>
      </header>

      {/* ÁREA DE MENSAJES REALES */}
      <main
        className="app-scroll-canvas"
        style={{
          flex: 1,
          width: '100%',
          maxWidth: '760px',
          margin: '0 auto',
          boxSizing: 'border-box',
          padding: '16px',
          overflowY: 'auto',
          display: 'flex',
          flexDirection: 'column',
          gap: '10px',
          WebkitOverflowScrolling: 'touch',
        }}
      >
        <div style={{ textAlign: 'center', margin: '2px 0 8px' }}>
          <span
            style={{
              background: isDark ? 'rgba(0, 122, 255, 0.16)' : '#e0f2fe',
              color: isDark ? '#38bdf8' : '#0369a1',
              padding: '6px 14px',
              borderRadius: '999px',
              fontSize: '11px',
              fontWeight: 800,
              border: isDark ? '1px solid rgba(56, 189, 248, 0.35)' : '1px solid #bae6fd',
              display: 'inline-block',
            }}
          >
            🛡️ Canal Persistente de Entrega · Trazabilidad Oficial El Ganador
          </span>
        </div>

        {loading ? (
          <div style={{ textAlign: 'center', padding: '24px', color: textSecondary, fontSize: '13px' }}>
            Cargando conversación segura...
          </div>
        ) : messages.length === 0 ? (
          <div
            style={{
              margin: '16px auto',
              maxWidth: '420px',
              padding: '18px',
              borderRadius: '16px',
              background: isDark ? '#111827' : '#ffffff',
              border: `1px solid ${borderCol}`,
              textAlign: 'center',
              color: textPrimary,
            }}
          >
            <div style={{ fontSize: '28px', marginBottom: '8px' }}>🏆</div>
            <div style={{ fontWeight: 900, fontSize: '14px', marginBottom: '6px' }}>
              Inicia la coordinación de entrega
            </div>
            <p style={{ margin: 0, fontSize: '12.5px', color: textSecondary, lineHeight: 1.5 }}>
              Escribe aquí tu ciudad, dirección o horario disponible para recibir tu premio, o toca el botón verde de{' '}
              <strong>WhatsApp</strong> arriba para contacto inmediato con el comercio.
            </p>
          </div>
        ) : (
          messages.map((msg) => {
            const isMine = msg.sender_role === senderRole;
            return (
              <div
                key={msg.id}
                style={{
                  alignSelf: isMine ? 'flex-end' : 'flex-start',
                  background: isMine
                    ? 'linear-gradient(135deg, #007AFF 0%, #0284c7 100%)'
                    : isDark
                    ? '#1e293b'
                    : '#ffffff',
                  color: isMine ? '#ffffff' : textPrimary,
                  padding: '10px 14px',
                  borderRadius: '14px',
                  maxWidth: '84%',
                  boxShadow: isDark ? '0 4px 14px rgba(0,0,0,0.3)' : '0 2px 10px rgba(15,23,42,0.08)',
                  border: isMine ? 'none' : `1px solid ${borderCol}`,
                  wordBreak: 'break-word',
                }}
              >
                <div
                  style={{
                    fontSize: '10.5px',
                    fontWeight: 800,
                    marginBottom: '4px',
                    opacity: isMine ? 0.88 : 0.72,
                  }}
                >
                  {msg.sender_role === 'merchant' ? '🏪 ' : '👤 '}
                  {msg.sender_name}
                </div>
                <p style={{ fontSize: '14px', margin: 0, lineHeight: '1.45' }}>{msg.message}</p>
                <span
                  style={{
                    display: 'block',
                    fontSize: '10px',
                    marginTop: '5px',
                    textAlign: 'right',
                    opacity: 0.72,
                  }}
                >
                  {formatTime(msg.created_at)}
                </span>
              </div>
            );
          })
        )}
        <div ref={bottomRef} />
      </main>

      {/* BARRA DE ENTRADA DE TEXTO */}
      <footer
        style={{
          padding: '10px 14px calc(env(safe-area-inset-bottom, 0px) + 12px)',
          background: bgHeader,
          borderTop: `1px solid ${borderCol}`,
          width: '100%',
          boxSizing: 'border-box',
        }}
      >
        <form
          onSubmit={handleSendMessage}
          style={{ display: 'flex', gap: '8px', width: '100%', maxWidth: '760px', margin: '0 auto' }}
        >
          <input
            type="text"
            placeholder="Escribe tu mensaje, ciudad o datos de entrega..."
            value={inputText}
            onChange={(e) => setInputText(e.target.value)}
            style={{
              flex: 1,
              padding: '11px 14px',
              background: isDark ? 'rgba(255, 255, 255, 0.08)' : '#f1f5f9',
              border: `1px solid ${borderCol}`,
              borderRadius: '12px',
              color: textPrimary,
              fontSize: '15px',
              outline: 'none',
              minWidth: 0,
            }}
          />
          <button
            type="submit"
            disabled={sending || !inputText.trim()}
            style={{
              padding: '0 18px',
              borderRadius: '12px',
              fontWeight: 900,
              background: 'linear-gradient(135deg, #007AFF 0%, #0284c7 100%)',
              color: '#ffffff',
              border: 'none',
              cursor: sending ? 'wait' : 'pointer',
              opacity: sending || !inputText.trim() ? 0.65 : 1,
              whiteSpace: 'nowrap',
            }}
          >
            {sending ? '...' : 'Enviar 📨'}
          </button>
        </form>
      </footer>
    </div>
  );
}

export default function ChatPremioPage() {
  return (
    <Suspense
      fallback={
        <div style={{ minHeight: '100dvh', display: 'grid', placeItems: 'center', fontWeight: 700 }}>
          Cargando chat seguro...
        </div>
      }
    >
      <ChatPremioContent />
    </Suspense>
  );
}
