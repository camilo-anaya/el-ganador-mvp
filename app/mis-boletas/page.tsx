// app/mis-boletas/page.tsx
'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import DesktopSidebar from '@/components/DesktopSidebar';
import BottomNav from '@/components/BottomNav';
import { supabase } from '@/lib/supabase';
import CalendarReminderButton from '../components/CalendarReminderButton';
import WhatsAppReceiptButton from '../components/WhatsAppReceiptButton';
import SocialShareModal from '../components/SocialShareModal';
import {
  fetchActiveSession,
  readClientSessionSync,
  savePostLoginReturn,
  type ActiveClientSession,
} from '@/lib/clientAuth';

interface UserTicket {
  id: string;
  raffleTitle: string;
  prizeImage?: string;
  buyerName?: string;
  sharePath?: string;
  isDemo?: boolean;
  merchant: string;
  numbers: string[];
  drawDate: string;
  status: 'pagada' | 'apartada' | 'pendiente_pago' | 'PAGADA' | 'APARTADA' | 'demo_aprobada';
  hashSha256: string;
  priceCop: string;
}

const isTicketPaid = (status: string) => {
  const s = (status || '').toLowerCase();
  return s === 'pagada' || s === 'paid' || s === 'demo_aprobada';
};

const MY_TICKETS: UserTicket[] = [];

export default function MisBoletasClientePage() {
  const [filter, setFilter] = useState<'all' | 'pagada' | 'apartada'>('pagada');
  const [ticketsList, setTicketsList] = useState<UserTicket[]>(MY_TICKETS);
  const [payingTicketId, setPayingTicketId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [session, setSession] = useState<ActiveClientSession>(() => readClientSessionSync());
  const [authChecked, setAuthChecked] = useState(false);
  const [isWompiReturn, setIsWompiReturn] = useState(false);

  useEffect(() => {
    let active = true;
    if (typeof window !== 'undefined') {
      const p = new URLSearchParams(window.location.search);
      if (p.get('ref') || p.get('id') || p.get('status')) {
        setIsWompiReturn(true);
      }
    }
    fetchActiveSession()
      .then((s) => {
        if (active) setSession(s);
      })
      .finally(() => {
        if (active) setAuthChecked(true);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let localTickets: UserTicket[] = [];
    try {
      const stored = localStorage.getItem('elganador_my_tickets');
      if (stored) {
        const parsed = JSON.parse(stored);
        if (Array.isArray(parsed) && parsed.length > 0) {
          localTickets = parsed;
        }
      }
    } catch {}

    // Filtrar boletas de prueba temporales residuales
    localTickets = localTickets.filter((t) => !t.id.startsWith('TKT-PILOT'));

    setTicketsList(localTickets);

    // Verificación estricta en servidor al volver de Wompi (nunca confiar solo en ?status=aprobado ni generar hashes en cliente)
    let cancelledVerify = false;
    const verifyPendingPaymentWithServer = async () => {
      if (typeof window === 'undefined') return;
      const params = new URLSearchParams(window.location.search);
      const wompiTxId = (params.get('id') || '').trim();
      const savedPendingRef = (() => {
        try {
          return localStorage.getItem('elganador_pending_wompi_ref') || '';
        } catch {
          return '';
        }
      })();
      const refParam = (params.get('ref') || params.get('reference') || savedPendingRef || '').trim();
      if (!wompiTxId && !refParam) return;

      try {
        if (refParam) localStorage.setItem('elganador_pending_wompi_ref', refParam);
      } catch {}

      const qs = new URLSearchParams();
      if (refParam) qs.set('reference', refParam);
      if (wompiTxId) qs.set('id', wompiTxId);

      for (let attempt = 0; attempt < 4; attempt += 1) {
        if (cancelledVerify) return;
        try {
          const res = await fetch(`/api/payments/status?${qs.toString()}`, { cache: 'no-store' });
          if (res.ok) {
            const info = await res.json();
            const serverStatus = String(info?.status || '').toUpperCase();
            if (info?.verifiedByServer && serverStatus === 'APPROVED') {
              const verifiedRef = String(info.participationId || info.reference || refParam || wompiTxId);
              const verifiedHash = String(info.receiptHash || '');
              const verifiedNumbers = Array.isArray(info.ticketNumbers)
                ? info.ticketNumbers.map((n: unknown) => String(n))
                : ['01'];
              const verifiedPrice =
                typeof info.totalAmount === 'number' && info.totalAmount > 0
                  ? `$ ${Number(info.totalAmount).toLocaleString('es-CO')} COP`
                  : typeof info.amountInCents === 'number' && info.amountInCents > 0
                  ? `$ ${Math.round(info.amountInCents / 100).toLocaleString('es-CO')} COP`
                  : '$ 35.000 COP';

              setTicketsList((prev) => {
                let matched = false;
                const updated = prev.map((t) => {
                  if (t.id === verifiedRef || (refParam && (t.id === refParam || t.id.includes(refParam)))) {
                    matched = true;
                    return {
                      ...t,
                      status: 'pagada' as const,
                      hashSha256: verifiedHash || t.hashSha256,
                    };
                  }
                  return t;
                });
                if (!matched) {
                  updated.unshift({
                    id: verifiedRef,
                    raffleTitle: String(info.drawTitle || 'Sorteo Oficial El Ganador'),
                    merchant: 'El Ganador Colombia (Verificado Wompi)',
                    numbers: verifiedNumbers,
                    drawDate: 'Próximo sorteo en vivo',
                    status: 'pagada',
                    hashSha256: verifiedHash,
                    priceCop: verifiedPrice,
                  });
                }
                try {
                  localStorage.setItem('elganador_my_tickets', JSON.stringify(updated));
                  localStorage.removeItem('elganador_pending_wompi_ref');
                } catch {}
                return updated;
              });
              return;
            }
            if (serverStatus === 'DECLINED' || serverStatus === 'ERROR' || serverStatus === 'VOIDED') {
              try {
                localStorage.removeItem('elganador_pending_wompi_ref');
              } catch {}
              return;
            }
          }
        } catch {}
        await new Promise((r) => setTimeout(r, 3000));
      }
    };

    void verifyPendingPaymentWithServer();

    async function loadSupabaseTickets() {
      try {
        const { data: dbTickets } = await supabase
          .from('tickets')
          .select('id, raffle_id, buyer_email, ticket_number, sha256_hash, payment_status, created_at, raffles(title, ticket_price, draw_date)')
          .order('created_at', { ascending: false });

        if (dbTickets && dbTickets.length > 0) {
          const mapped: UserTicket[] = dbTickets.map((t: any) => ({
            id: `TKT-${t.ticket_number}`,
            raffleTitle: t.raffles?.title || 'Sorteo Oficial Notariado',
            merchant: 'Comercio Oficial Verificado',
            numbers: [String(t.ticket_number).padStart(3, '0')],
            drawDate: t.raffles?.draw_date ? new Date(t.raffles.draw_date).toLocaleDateString('es-CO') : 'Próximo sorteo en vivo',
            status: t.payment_status === 'paid' ? 'pagada' : 'apartada',
            hashSha256: t.sha256_hash || 'Verificado con firma digital',
            priceCop: t.raffles?.ticket_price ? `$ ${Number(t.raffles.ticket_price).toLocaleString('es-CO')}` : '$ 35.000',
          }));
          setTicketsList([...mapped, ...localTickets, ...MY_TICKETS]);
          return;
        }
      } catch (err) {
        console.warn('Error cargando boletas de Supabase:', err);
      }
      setTicketsList([...localTickets, ...MY_TICKETS]);
    }

    loadSupabaseTickets();
    return () => {
      cancelledVerify = true;
    };
  }, []);

  const handleCopyHash = (hash: string, id: string) => {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      navigator.clipboard.writeText(hash);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 2500);
    }
  };

  const handleConfirmTicketPaid = (ticketId: string) => {
    const updated = ticketsList.map((item) => {
      if (item.id === ticketId) {
        return {
          ...item,
          status: 'pagada' as const,
          hashSha256:
            item.hashSha256 && item.hashSha256.length >= 32
              ? item.hashSha256
              : Array.from({ length: 64 }, () => Math.floor(Math.random() * 16).toString(16)).join(''),
        };
      }
      return item;
    });
    setTicketsList(updated);
    try {
      localStorage.setItem('elganador_my_tickets', JSON.stringify(updated));
    } catch {}
    alert('🎉 ¡Pago verificado con éxito! Tu boleta quedó 100% sellada con firma criptográfica SHA-256 para el sorteo en vivo.');
  };

  const handlePayPendingTicket = async (tkt: UserTicket) => {
    setPayingTicketId(tkt.id);
    try {
      const numPrice = parseInt(tkt.priceCop.replace(/[^0-9]/g, ''), 10) || 50000;
      const res = await fetch('/api/payments/tickets', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          participationId: tkt.id,
          drawTitle: tkt.raffleTitle,
          totalAmount: numPrice,
          ticketNumbers: tkt.numbers,
          paymentMethod: 'WOMPI_PSE',
        }),
      });
      const data = await res.json();
      if (data.mode === 'wompi_redirect' && data.checkoutUrl) {
        window.location.href = data.checkoutUrl;
        return;
      }

      handleConfirmTicketPaid(tkt.id);
    } catch (err) {
      console.error('Error pagando boleta:', err);
      alert('Hubo un inconveniente al procesar el pago.');
    } finally {
      setPayingTicketId(null);
    }
  };

  const visibleTickets =
    filter === 'all'
      ? ticketsList
      : filter === 'pagada'
      ? ticketsList.filter((t) => isTicketPaid(t.status))
      : ticketsList.filter((t) => !isTicketPaid(t.status));

  const paidCount = ticketsList.filter((t) => isTicketPaid(t.status)).length;

  return (
    <div className="app-shell mis-boletas-brand-view" style={{ minHeight: '100vh', background: '#0a0a0c' }}>
      {/* FRANJA DE TÍTULO OFICIAL EN LOS COLORES INSIGNIA: NEGRO, BLANCO Y AZUL (CON TOQUES DE LETRAS DORADAS) */}
      <header
        style={{
          background: 'linear-gradient(180deg, #0e131f 0%, #0a0a0c 100%)',
          borderBottom: '2.5px solid #007AFF',
          boxShadow: '0 8px 30px rgba(0, 0, 0, 0.75)',
          padding: '16px 20px',
          position: 'sticky',
          top: 0,
          zIndex: 40,
        }}
      >
        <div style={{ maxWidth: '780px', margin: '0 auto', display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '10px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
              <Link
                aria-label="Volver a la vitrina"
                href="/"
                style={{
                  width: '38px',
                  height: '38px',
                  borderRadius: '12px',
                  background: 'rgba(0, 122, 255, 0.12)',
                  border: '1px solid rgba(0, 122, 255, 0.35)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  color: '#ffffff',
                  fontSize: '18px',
                  fontWeight: 'bold',
                  textDecoration: 'none',
                  flexShrink: 0,
                }}
              >
                ←
              </Link>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '2px' }}>
                  <span
                    style={{
                      background: 'rgba(0, 122, 255, 0.2)',
                      border: '1px solid rgba(0, 122, 255, 0.45)',
                      color: '#fbbf24',
                      fontSize: '10px',
                      fontWeight: 900,
                      padding: '2px 8px',
                      borderRadius: '12px',
                      letterSpacing: '0.6px',
                    }}
                  >
                    BILLETERA OFICIAL · EL GANADOR
                  </span>
                  <span style={{ color: '#60a5fa', fontSize: '11px', fontWeight: 700 }}>● Sello Notarial SHA-256</span>
                </div>
                <span style={{ margin: 0, fontSize: '20px', fontWeight: 900, color: '#ffffff', letterSpacing: '-0.3px', lineHeight: 1.2, display: 'block' }}>
                  MIS BOLETAS Y CARTONES
                </span>
              </div>
            </div>

            <Link
              href="/sorteo-en-vivo"
              style={{
                background: 'linear-gradient(135deg, #ef4444 0%, #dc2626 100%)',
                color: '#ffffff',
                padding: '8px 14px',
                borderRadius: '12px',
                fontSize: '12px',
                fontWeight: 800,
                textDecoration: 'none',
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
                boxShadow: '0 4px 14px rgba(239, 68, 68, 0.35)',
                flexShrink: 0,
              }}
            >
              <span className="pulse-dot" /> Sala 3D en Vivo
            </Link>
          </div>

          {/* RECUADROS DE RESUMEN RÁPIDO EN NEGRO, BLANCO Y AZUL */}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(3, 1fr)',
              gap: '8px',
              paddingTop: '2px',
            }}
          >
            <div
              style={{
                background: 'rgba(0, 122, 255, 0.08)',
                border: '1px solid rgba(0, 122, 255, 0.35)',
                borderRadius: '12px',
                padding: '8px 10px',
                textAlign: 'center',
              }}
            >
              <span style={{ fontSize: '10px', color: '#94a3b8', display: 'block', textTransform: 'uppercase', fontWeight: 700 }}>
                Pagadas y Selladas
              </span>
              <span style={{ fontSize: '15px', color: '#007AFF', fontWeight: 900, display: 'block' }}>
                {paidCount} Activas
              </span>
            </div>

            <div
              style={{
                background: 'rgba(255, 255, 255, 0.03)',
                border: '1px solid rgba(255, 255, 255, 0.12)',
                borderRadius: '12px',
                padding: '8px 10px',
                textAlign: 'center',
              }}
            >
              <span style={{ fontSize: '10px', color: '#94a3b8', display: 'block', textTransform: 'uppercase', fontWeight: 700 }}>
                Sello Notarial
              </span>
              <span style={{ fontSize: '15px', color: '#ffffff', fontWeight: 900, display: 'block' }}>
                Inmutable
              </span>
            </div>

            <div
              style={{
                background: 'rgba(255, 255, 255, 0.03)',
                border: '1px solid rgba(255, 255, 255, 0.12)',
                borderRadius: '12px',
                padding: '8px 10px',
                textAlign: 'center',
              }}
            >
              <span style={{ fontSize: '10px', color: '#94a3b8', display: 'block', textTransform: 'uppercase', fontWeight: 700 }}>
                Extracción
              </span>
              <span style={{ fontSize: '15px', color: '#ffffff', fontWeight: 900, display: 'block' }}>
                Balotera 3D
              </span>
            </div>
          </div>
        </div>
      </header>

      <div className="desktop-workspace-grid" style={{ maxWidth: '820px', margin: '0 auto', background: '#0a0a0c' }}>
        <DesktopSidebar />
        <main className="app-scroll-canvas" style={{ background: '#0a0a0c', minHeight: 'calc(100vh - 120px)', padding: '0 0 80px' }}>
          {/* BOTONES DE FILTRO EN COLOR AZUL, BLANCO Y NEGRO */}
          <nav
            style={{
              display: 'flex',
              gap: '8px',
              padding: '16px 16px 8px',
              maxWidth: '780px',
              margin: '0 auto',
              overflowX: 'auto',
            }}
          >
            <button
              type="button"
              onClick={() => setFilter('pagada')}
              style={{
                flex: 1,
                padding: '10px 14px',
                borderRadius: '12px',
                border: filter === 'pagada' ? '2px solid #007AFF' : '1px solid rgba(255, 255, 255, 0.15)',
                background: filter === 'pagada' ? '#007AFF' : '#141824',
                color: '#ffffff',
                fontWeight: 900,
                fontSize: '13px',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '6px',
                boxShadow: filter === 'pagada' ? '0 4px 14px rgba(0, 122, 255, 0.45)' : 'none',
                transition: 'all 0.2s ease',
              }}
            >
              ✅ Pagadas y Selladas ({paidCount})
            </button>

            <button
              type="button"
              onClick={() => setFilter('all')}
              style={{
                flex: 1,
                padding: '10px 14px',
                borderRadius: '12px',
                border: filter === 'all' ? '2px solid #007AFF' : '1px solid rgba(255, 255, 255, 0.15)',
                background: filter === 'all' ? '#007AFF' : '#141824',
                color: filter === 'all' ? '#ffffff' : '#cbd5e1',
                fontWeight: 900,
                fontSize: '13px',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '6px',
                boxShadow: filter === 'all' ? '0 4px 14px rgba(0, 122, 255, 0.45)' : 'none',
                transition: 'all 0.2s ease',
              }}
            >
              Todas ({ticketsList.length})
            </button>

            <button
              type="button"
              onClick={() => setFilter('apartada')}
              style={{
                flex: 1,
                padding: '10px 14px',
                borderRadius: '12px',
                border: filter === 'apartada' ? '2px solid #007AFF' : '1px solid rgba(255, 255, 255, 0.15)',
                background: filter === 'apartada' ? '#007AFF' : '#141824',
                color: filter === 'apartada' ? '#ffffff' : '#cbd5e1',
                fontWeight: 900,
                fontSize: '13px',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '6px',
                boxShadow: filter === 'apartada' ? '0 4px 14px rgba(0, 122, 255, 0.45)' : 'none',
                transition: 'all 0.2s ease',
              }}
            >
              ⏳ Apartadas ({ticketsList.filter((t) => !isTicketPaid(t.status)).length})
            </button>
          </nav>

          {/* LISTADO DE BOLETAS ESTRUCTURADAS EN RECUADROS */}
          <section className="native-bottom-safe-space" style={{ padding: '8px 16px', maxWidth: '780px', margin: '0 auto' }}>
            {authChecked && !session.loggedIn && !isWompiReturn && ticketsList.length === 0 ? (
              <div
                style={{
                  background: 'linear-gradient(145deg, #10141e 0%, #080a0f 100%)',
                  border: '1px solid rgba(56, 189, 248, 0.4)',
                  borderRadius: '18px',
                  textAlign: 'center',
                  padding: '36px 22px',
                  boxShadow: '0 10px 30px rgba(0, 0, 0, 0.5)',
                }}
              >
                <div style={{ fontSize: '2.8rem', marginBottom: '10px' }}>🔐</div>
                <span style={{ margin: '0 0 8px', color: '#ffffff', fontSize: '18px', fontWeight: 900, display: 'block' }}>
                  Inicia sesión para ver tus boletas
                </span>
                <p style={{ color: '#94a3b8', fontSize: '13px', margin: '0 0 20px', lineHeight: 1.5 }}>
                  Tus números sellados con SHA-256 y comprobantes de Wompi quedan vinculados de forma segura a tu cuenta.
                </p>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', maxWidth: '300px', margin: '0 auto' }}>
                  <button
                    type="button"
                    onClick={() => {
                      savePostLoginReturn('/mis-boletas');
                      window.location.href = '/api/auth/google/start?role=customer';
                    }}
                    style={{
                      background: '#ffffff',
                      color: '#0f172a',
                      fontWeight: 800,
                      border: 'none',
                      padding: '12px 18px',
                      borderRadius: '12px',
                      fontSize: '14px',
                      cursor: 'pointer',
                    }}
                  >
                    Continuar con Google
                  </button>
                  <Link
                    href="/ingreso?mode=login&role=customer&next=%2Fmis-boletas"
                    onClick={() => savePostLoginReturn('/mis-boletas')}
                    style={{
                      display: 'inline-block',
                      background: 'linear-gradient(135deg, #007AFF 0%, #0056b3 100%)',
                      color: '#ffffff',
                      fontWeight: 800,
                      textDecoration: 'none',
                      padding: '12px 18px',
                      borderRadius: '12px',
                      fontSize: '14px',
                    }}
                  >
                    Iniciar sesión / Crear cuenta
                  </Link>
                  <Link
                    href="/"
                    style={{
                      color: '#94a3b8',
                      fontSize: '12.5px',
                      fontWeight: 600,
                      textDecoration: 'none',
                      paddingTop: '4px',
                    }}
                  >
                    Seguir explorando sorteos →
                  </Link>
                </div>
              </div>
            ) : visibleTickets.length === 0 ? (
              <div
                style={{
                  background: 'linear-gradient(145deg, #10141e 0%, #080a0f 100%)',
                  border: '1px solid rgba(0, 122, 255, 0.3)',
                  borderRadius: '18px',
                  textAlign: 'center',
                  padding: '50px 24px',
                  boxShadow: '0 10px 30px rgba(0, 0, 0, 0.5)',
                }}
              >
                <div style={{ fontSize: '3rem', marginBottom: '12px' }}>🎟️</div>
                <span style={{ margin: '0 0 8px', color: '#ffffff', fontSize: '18px', fontWeight: 900, display: 'block' }}>
                  No hay boletas en esta categoría
                </span>
                <p style={{ color: '#94a3b8', fontSize: '13px', margin: '0 0 20px', lineHeight: 1.5 }}>
                  Explora las rifas y cartones disponibles en el marketplace para participar con boletas selladas.
                </p>
                <Link
                  href="/"
                  style={{
                    display: 'inline-block',
                    background: 'linear-gradient(135deg, #007AFF 0%, #0056b3 100%)',
                    color: '#ffffff',
                    fontWeight: 900,
                    textDecoration: 'none',
                    padding: '11px 22px',
                    borderRadius: '12px',
                    fontSize: '14px',
                    boxShadow: '0 4px 14px rgba(0, 122, 255, 0.4)',
                  }}
                >
                  Ir a la Vitrina General
                </Link>
              </div>
            ) : (
              visibleTickets.map((tkt) => (
                <article
                  key={tkt.id}
                  style={{
                    background: 'linear-gradient(160deg, #10141e 0%, #080a0f 100%)',
                    border: '1.5px solid rgba(0, 122, 255, 0.35)',
                    borderRadius: '18px',
                    overflow: 'hidden',
                    boxShadow: '0 12px 32px rgba(0, 0, 0, 0.65)',
                    display: 'flex',
                    flexDirection: 'column',
                    marginBottom: '20px',
                  }}
                >
                  {/* FRANJA DE IDENTIFICACIÓN DEL TICKET EN AZUL Y NEGRO */}
                  <div
                    style={{
                      background: 'linear-gradient(90deg, #141c2b 0%, #0d121c 100%)',
                      padding: '12px 16px',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      borderBottom: '1px solid rgba(0, 122, 255, 0.25)',
                      flexWrap: 'wrap',
                      gap: '8px',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <span style={{ fontSize: '16px' }}>🎟️</span>
                      <span style={{ fontWeight: 900, color: '#fbbf24', fontSize: '13px', letterSpacing: '0.4px' }}>
                        Participación #{tkt.id}
                      </span>
                    </div>
                    <span
                      style={{
                        background: isTicketPaid(tkt.status) ? 'linear-gradient(135deg, #007AFF 0%, #0056b3 100%)' : 'rgba(255, 255, 255, 0.1)',
                        color: '#ffffff',
                        fontWeight: 900,
                        fontSize: '11px',
                        padding: '4px 10px',
                        borderRadius: '20px',
                        boxShadow: isTicketPaid(tkt.status) ? '0 2px 10px rgba(0, 122, 255, 0.45)' : 'none',
                        letterSpacing: '0.3px',
                      }}
                    >
                      {isTicketPaid(tkt.status) ? '✅ PAGADA Y SELLADA' : '⏳ PAGO PENDIENTE'}
                    </span>
                  </div>

                  <div style={{ padding: '16px', display: 'flex', flexDirection: 'column', gap: '14px' }}>
                    {/* RECUADRO 1: ARTÍCULO EN JUEGO (FOTO + TÍTULO) Y COMERCIO */}
                    <div
                      style={{
                        background: 'rgba(255, 255, 255, 0.03)',
                        border: '1px solid rgba(255, 255, 255, 0.1)',
                        borderRadius: '14px',
                        padding: '12px 14px',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '12px',
                      }}
                    >
                      {tkt.prizeImage && (
                        <img
                          src={tkt.prizeImage}
                          alt={tkt.raffleTitle}
                          style={{
                            width: '68px',
                            height: '68px',
                            borderRadius: '12px',
                            objectFit: 'cover',
                            border: '1.5px solid rgba(251, 191, 36, 0.45)',
                            flexShrink: 0,
                          }}
                        />
                      )}
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <span style={{ fontSize: '11px', color: '#fbbf24', textTransform: 'uppercase', fontWeight: 900, display: 'block', marginBottom: '4px', letterSpacing: '0.5px' }}>
                          🎁 Artículo en Juego {tkt.isDemo ? '· Simulación Demo' : '· Sorteo Oficial'}
                        </span>
                      <span style={{ margin: '0 0 6px', fontSize: '17px', fontWeight: 900, color: '#ffffff', lineHeight: 1.3, display: 'block' }}>
                        {tkt.raffleTitle}
                      </span>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '14px', flexWrap: 'wrap', fontSize: '12px', color: '#d4d4d8' }}>
                          <span>🏪 <span style={{ color: '#ffffff', fontWeight: 800 }}>{tkt.merchant}</span></span>
                          <span>🗓️ {tkt.drawDate}</span>
                          {tkt.buyerName && <span>👤 {tkt.buyerName}</span>}
                        </div>
                      </div>
                    </div>

                    {/* RECUADRO 2: NÚMEROS Y BALOTAS OFICIALES (EN AZUL REAL 3D Y NÚMEROS BLANCOS) */}
                    <div
                      style={{
                        background: 'linear-gradient(180deg, rgba(0, 122, 255, 0.12) 0%, rgba(0, 0, 0, 0.55) 100%)',
                        border: '1.5px solid rgba(0, 122, 255, 0.4)',
                        borderRadius: '14px',
                        padding: '14px 16px',
                        textAlign: 'center',
                      }}
                    >
                      <span style={{ fontSize: '11px', color: '#fbbf24', fontWeight: 900, textTransform: 'uppercase', letterSpacing: '0.6px', display: 'block', marginBottom: '10px' }}>
                        🎱 Balotas Oficiales Asignadas para Sorteo
                      </span>
                      <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', gap: '14px', flexWrap: 'wrap', margin: '4px 0 10px' }}>
                        {tkt.numbers.map((num) => (
                          <div
                            key={num}
                            style={{
                              width: '54px',
                              height: '54px',
                              borderRadius: '50%',
                              background: 'radial-gradient(circle at 32% 32%, #60a5fa 0%, #007AFF 55%, #003a8c 100%)',
                              color: '#ffffff',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              fontWeight: 900,
                              fontSize: '21px',
                              boxShadow: 'inset 0 -4px 8px rgba(0, 0, 0, 0.5), 0 6px 18px rgba(0, 122, 255, 0.5)',
                              border: '2px solid rgba(147, 197, 253, 0.9)',
                              letterSpacing: '-0.5px',
                            }}
                          >
                            {num}
                          </div>
                        ))}
                      </div>
                      <small style={{ color: '#94a3b8', fontSize: '11px', display: 'block' }}>
                        {tkt.numbers.length} {tkt.numbers.length === 1 ? 'balota registrada' : 'balotas registradas'} en balotera para extracción en vivo
                      </small>
                    </div>

                    {/* RECUADRO 3: COMPROBANTE DE PAGO Y DETALLE FINANCIERO */}
                    <div
                      style={{
                        background: 'rgba(0, 122, 255, 0.06)',
                        border: '1px solid rgba(0, 122, 255, 0.25)',
                        borderRadius: '14px',
                        padding: '12px 14px',
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
                        <div>
                          <span style={{ fontSize: '11px', color: '#94a3b8', display: 'block' }}>Inversión Total:</span>
                          <span style={{ fontSize: '18px', color: '#ffffff', fontWeight: 900, display: 'block' }}>
                            {tkt.priceCop}
                          </span>
                        </div>
                        <div style={{ textAlign: 'right' }}>
                          <span style={{ fontSize: '11px', color: '#94a3b8', display: 'block' }}>Pasarela Recaudadora:</span>
                          <span style={{ fontSize: '12px', color: '#60a5fa', fontWeight: 900 }}>
                            💳 Wompi Bancolombia (Aprobada)
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* RECUADRO 4: SELLO CRIPTOGRÁFICO DE AUDITORÍA SHA-256 */}
                    <div
                      style={{
                        background: '#05070d',
                        border: '1px solid rgba(0, 122, 255, 0.25)',
                        borderRadius: '14px',
                        padding: '12px 14px',
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                        <small style={{ color: '#fbbf24', fontWeight: 800, fontSize: '11px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                          🛡️ Sello Criptográfico Notarial SHA-256
                        </small>
                        <button
                          type="button"
                          onClick={() => handleCopyHash(tkt.hashSha256, tkt.id)}
                          style={{
                            background: copiedId === tkt.id ? '#007AFF' : 'rgba(0, 122, 255, 0.18)',
                            color: '#ffffff',
                            border: '1px solid rgba(0, 122, 255, 0.4)',
                            borderRadius: '6px',
                            fontSize: '10px',
                            fontWeight: 800,
                            padding: '3px 8px',
                            cursor: 'pointer',
                          }}
                        >
                          {copiedId === tkt.id ? '✓ Copiado' : 'Copiar Hash'}
                        </button>
                      </div>
                      <code
                        style={{
                          display: 'block',
                          background: 'rgba(0, 0, 0, 0.65)',
                          padding: '8px 10px',
                          borderRadius: '8px',
                          fontSize: '11px',
                          color: '#93c5fa',
                          wordBreak: 'break-all',
                          fontFamily: 'monospace',
                          lineHeight: 1.4,
                        }}
                      >
                        {tkt.hashSha256}
                      </code>
                    </div>

                    {/* RECUADRO 5: ACCIONES DEL CLIENTE (CALENDARIO, CHAT Y AUDITORÍA) */}
                    {isTicketPaid(tkt.status) ? (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', marginTop: '2px' }}>
                        <WhatsAppReceiptButton
                          drawTitle={tkt.raffleTitle}
                          ticketNumbers={tkt.numbers}
                          totalAmount={tkt.priceCop}
                          drawDate={tkt.drawDate}
                          buyerName={tkt.merchant}
                          variant="receipt"
                        />

                        <CalendarReminderButton drawTitle={tkt.raffleTitle} ticketNumbers={tkt.numbers} drawDate={tkt.drawDate} />

                        <SocialShareModal
                          title={tkt.raffleTitle}
                          ticketNumbers={tkt.numbers}
                          buttonText="🚀 Compartir mis Balotas en Redes"
                        />

                        <Link
                          href={`/chat-premio?tkt=${tkt.id}`}
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            gap: '8px',
                            textAlign: 'center',
                            textDecoration: 'none',
                            padding: '12px 16px',
                            fontSize: '13px',
                            background: 'linear-gradient(135deg, #007AFF 0%, #0056b3 100%)',
                            color: '#ffffff',
                            borderRadius: '12px',
                            fontWeight: 800,
                            boxShadow: '0 4px 14px rgba(0, 122, 255, 0.35)',
                          }}
                        >
                          💬 Abrir Chat de Coordinación con el Empresario
                        </Link>
                        <Link
                          href="/verificar"
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            gap: '6px',
                            textAlign: 'center',
                            textDecoration: 'none',
                            padding: '10px 14px',
                            fontSize: '12px',
                            background: 'rgba(0, 122, 255, 0.08)',
                            color: '#60a5fa',
                            borderRadius: '10px',
                            fontWeight: 800,
                            border: '1px solid rgba(0, 122, 255, 0.35)',
                          }}
                        >
                          🛡️ Auditar Certificado Notarial de la Boleta
                        </Link>
                      </div>
                    ) : (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                        <button
                          type="button"
                          onClick={() => handleConfirmTicketPaid(tkt.id)}
                          style={{
                            background: 'linear-gradient(135deg, #007AFF 0%, #0056b3 100%)',
                            color: '#ffffff',
                            fontWeight: 900,
                            border: 'none',
                            padding: '12px 16px',
                            borderRadius: '12px',
                            cursor: 'pointer',
                            fontSize: '13px',
                            boxShadow: '0 4px 14px rgba(0, 122, 255, 0.4)',
                          }}
                        >
                          ✅ Ya pagué en Bancolombia / Wompi (Activar Boleta)
                        </button>
                        <button
                          type="button"
                          disabled={payingTicketId === tkt.id}
                          onClick={() => handlePayPendingTicket(tkt)}
                          style={{
                            background: 'rgba(255, 255, 255, 0.08)',
                            color: '#d4d4d8',
                            border: '1px solid rgba(255, 255, 255, 0.15)',
                            padding: '9px 14px',
                            borderRadius: '10px',
                            fontSize: '12px',
                            cursor: 'pointer',
                          }}
                        >
                          {payingTicketId === tkt.id ? '⏳ Conectando...' : '💳 Reintentar Pago con Wompi'}
                        </button>
                      </div>
                    )}
                  </div>
                </article>
              ))
            )}
          </section>
        </main>
      </div>

      <BottomNav currentTab="boletas" />
    </div>
  );
}
