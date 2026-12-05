'use client';

import React, { useState, useEffect, useCallback, useRef } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useTheme } from '@/context/ThemeContext';

interface DemoRaffle {
  id: string;
  title: string;
  description: string;
  merchant: string;
  city: string;
  ticketPrice: number;
  priceCop: string;
  totalTickets: number;
  image: string;
  status: 'open' | 'drawn' | string;
  winnerNumber: number | null;
  winnerName: string | null;
  winnerPhone: string | null;
  eligibleHash: string | null;
  actaHash: string | null;
  drawnAt: string | null;
}

interface DemoTicket {
  id: string;
  number: number;
  buyerName: string;
  buyerPhone: string;
  buyerEmail: string;
  ticketHash: string;
  createdAt: string;
}

export default function LiveDemoRaffleRoomPage() {
  const params = useParams();
  const raffleId = String(params?.id || '').trim();
  const { theme } = useTheme();
  const isDark = theme === 'dark';

  const [raffle, setRaffle] = useState<DemoRaffle | null>(null);
  const [tickets, setTickets] = useState<DemoTicket[]>([]);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);

  // Selección de boletas del usuario (1 a 100)
  const [selectedNumbers, setSelectedNumbers] = useState<number[]>([]);
  const [buyerName, setBuyerName] = useState('');
  const [buyerPhone, setBuyerPhone] = useState('');
  const [claiming, setClaiming] = useState(false);
  const [claimSuccess, setClaimSuccess] = useState<{ numbers: number[]; hash: string; buyerName: string } | null>(null);
  const [feedbackErr, setFeedbackErr] = useState('');

  // Compartir link / QR
  const [copiedLink, setCopiedLink] = useState(false);
  const [showQr, setShowQr] = useState(false);

  // Animación de Balotera en Vivo al Jugar la Rifa
  const [isSpinning, setIsSpinning] = useState(false);
  const [rollingNumber, setRollingNumber] = useState<number>(1);
  const [rollingName, setRollingName] = useState<string>('');
  const [countdown, setCountdown] = useState<number>(3);
  const [revealedWinner, setRevealedWinner] = useState<{
    number: number;
    name: string;
    actaHash: string;
    eligibleHash?: string | null;
  } | null>(null);
  const [drawingBusy, setDrawingBusy] = useState(false);

  const hasAnimatedWinnerRef = useRef<string | null>(null);
  const spinIntervalRef = useRef<NodeJS.Timeout | null>(null);

  // Precargar nombre si el usuario tiene sesión guardada
  useEffect(() => {
    try {
      const savedName = localStorage.getItem('elganador_demo_buyer_name');
      if (savedName) setBuyerName(savedName);
      const sessRaw = localStorage.getItem('elganador_session');
      if (!savedName && sessRaw) {
        const s = JSON.parse(sessRaw);
        if (s?.name) setBuyerName(s.name);
        if (s?.phone) setBuyerPhone(s.phone);
      }
    } catch {}
  }, []);

  const triggerSpinAnimation = useCallback(
    (
      pool: DemoTicket[],
      winnerNum: number,
      winnerNam: string,
      actaHash: string,
      eligibleHash?: string | null
    ) => {
      if (spinIntervalRef.current) clearInterval(spinIntervalRef.current);
      setIsSpinning(true);
      setRevealedWinner(null);
      setCountdown(3);

      const candidates = pool.length > 0 ? pool : [{ id: 'w', number: winnerNum, buyerName: winnerNam, buyerPhone: '', buyerEmail: '', ticketHash: '', createdAt: '' }];
      let step = 0;

      spinIntervalRef.current = setInterval(() => {
        step += 1;
        const pick = candidates[step % candidates.length];
        setRollingNumber(pick.number);
        setRollingName(pick.buyerName);
        if (step === 12) setCountdown(2);
        if (step === 24) setCountdown(1);
        if (step >= 36) {
          if (spinIntervalRef.current) clearInterval(spinIntervalRef.current);
          setRollingNumber(winnerNum);
          setRollingName(winnerNam);
          setIsSpinning(false);
          setRevealedWinner({
            number: winnerNum,
            name: winnerNam,
            actaHash,
            eligibleHash,
          });
        }
      }, 95);
    },
    []
  );

  const loadRoom = useCallback(async () => {
    if (!raffleId) return;
    try {
      const res = await fetch(`/api/demo-raffle/${encodeURIComponent(raffleId)}`, { cache: 'no-store' });
      if (res.status === 404) {
        setNotFound(true);
        setLoading(false);
        return;
      }
      const data = await res.json();
      if (res.ok && data?.raffle) {
        const nextRaffle = data.raffle as DemoRaffle;
        const nextTickets = (Array.isArray(data.tickets) ? data.tickets : []) as DemoTicket[];
        setRaffle(nextRaffle);
        setTickets(nextTickets);
        setNotFound(false);

        // Quitar de la selección local cualquier número que otro participante acaba de coger
        const takenSet = new Set(nextTickets.map((t) => t.number));
        setSelectedNumbers((prev) => prev.filter((n) => !takenSet.has(n)));

        // Si el sorteo ya fue jugado en otro celular, disparar animación de revelación sincronizada
        if (
          nextRaffle.status === 'drawn' &&
          nextRaffle.winnerNumber !== null &&
          nextRaffle.actaHash &&
          hasAnimatedWinnerRef.current !== nextRaffle.actaHash
        ) {
          hasAnimatedWinnerRef.current = nextRaffle.actaHash;
          triggerSpinAnimation(
            nextTickets,
            nextRaffle.winnerNumber,
            nextRaffle.winnerName || 'Ganador Verificado',
            nextRaffle.actaHash,
            nextRaffle.eligibleHash
          );
        } else if (nextRaffle.status === 'open') {
          hasAnimatedWinnerRef.current = null;
          setRevealedWinner(null);
        }
      }
    } catch {
      // Ignorar fallo transitorio de red
    } finally {
      setLoading(false);
    }
  }, [raffleId, triggerSpinAnimation]);

  useEffect(() => {
    loadRoom();
    const interval = setInterval(loadRoom, 3000);
    return () => {
      clearInterval(interval);
      if (spinIntervalRef.current) clearInterval(spinIntervalRef.current);
    };
  }, [loadRoom]);

  const takenMap = new Map<number, DemoTicket>();
  for (const t of tickets) {
    takenMap.set(t.number, t);
  }

  const totalTickets = raffle?.totalTickets || 100;
  const shareUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}/rifa/${raffleId}`
      : `https://el-ganador-mvp.vercel.app/rifa/${raffleId}`;

  const toggleNumber = (num: number) => {
    if (takenMap.has(num) || raffle?.status === 'drawn') return;
    setFeedbackErr('');
    setSelectedNumbers((prev) =>
      prev.includes(num) ? prev.filter((n) => n !== num) : [...prev, num].slice(0, 10)
    );
  };

  const pickRandomNumber = () => {
    if (raffle?.status === 'drawn') return;
    const available: number[] = [];
    for (let i = 1; i <= totalTickets; i++) {
      if (!takenMap.has(i) && !selectedNumbers.includes(i)) available.push(i);
    }
    if (available.length === 0) return;
    const rand = available[Math.floor(Math.random() * available.length)];
    setSelectedNumbers((prev) => [...prev, rand].slice(0, 10));
    setFeedbackErr('');
  };

  const handleClaimTickets = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!raffle || claiming) return;
    setFeedbackErr('');

    if (selectedNumbers.length === 0) {
      setFeedbackErr(`Toca al menos una boleta disponible del 1 al ${totalTickets}.`);
      return;
    }
    if (buyerName.trim().length < 2) {
      setFeedbackErr('Escribe tu nombre para quedar registrado en el sorteo en vivo.');
      return;
    }

    setClaiming(true);
    try {
      const res = await fetch(`/api/demo-raffle/${encodeURIComponent(raffleId)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          numbers: selectedNumbers,
          buyerName: buyerName.trim(),
          buyerPhone: buyerPhone.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedbackErr(data.error || 'No se pudo apartar la boleta.');
        await loadRoom();
        return;
      }

      const firstHash = data.tickets?.[0]?.ticketHash || '';
      const claimedNums = (data.tickets || []).map((t: { number: number }) => t.number);
      setClaimSuccess({
        numbers: claimedNums,
        hash: firstHash,
        buyerName: buyerName.trim(),
      });
      setSelectedNumbers([]);

      // Guardar nombre + boleta en la bóveda local (/mis-boletas)
      try {
        localStorage.setItem('elganador_demo_buyer_name', buyerName.trim());
        const raw = localStorage.getItem('elganador_my_tickets');
        const myTickets = raw ? JSON.parse(raw) : [];
        myTickets.unshift({
          id: `${raffle.id}-${claimedNums.join('-')}`,
          raffleTitle: raffle.title,
          merchant: raffle.merchant,
          numbers: claimedNums.map((n: number) => String(n).padStart(2, '0')),
          drawDate: 'En Vivo · Demo',
          status: 'demo_aprobada',
          hashSha256: firstHash,
          priceCop: `$ ${(claimedNums.length * raffle.ticketPrice).toLocaleString('es-CO')}`,
          isDemo: true,
        });
        localStorage.setItem('elganador_my_tickets', JSON.stringify(myTickets));
      } catch {}

      await loadRoom();
    } catch {
      setFeedbackErr('Error de conexión. Inténtalo nuevamente.');
    } finally {
      setClaiming(false);
    }
  };

  const handlePlayLiveNow = async () => {
    if (!raffle || drawingBusy) return;
    if (tickets.length === 0) {
      setFeedbackErr('Primero debe haber al menos 1 boleta tomada del 1 al 100 para jugar la rifa en vivo.');
      return;
    }
    setFeedbackErr('');
    setDrawingBusy(true);
    try {
      const res = await fetch(`/api/demo-raffle/${encodeURIComponent(raffleId)}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'draw' }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedbackErr(data.error || 'No pudimos ejecutar el sorteo.');
        return;
      }
      hasAnimatedWinnerRef.current = data.actaHash;
      triggerSpinAnimation(
        tickets,
        Number(data.winnerNumber),
        data.winnerName || 'Ganador Verificado',
        data.actaHash,
        data.eligibleHash
      );
      await loadRoom();
    } catch {
      setFeedbackErr('Error de conexión ejecutando el sorteo en vivo.');
    } finally {
      setDrawingBusy(false);
    }
  };

  const handleResetDemo = async () => {
    if (!raffle) return;
    if (!window.confirm('¿Reabrir esta rifa para volver a jugarla en vivo con las boletas actuales?')) return;
    try {
      await fetch(`/api/demo-raffle/${encodeURIComponent(raffleId)}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'reset' }),
      });
      hasAnimatedWinnerRef.current = null;
      setRevealedWinner(null);
      await loadRoom();
    } catch {}
  };

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2500);
    } catch {
      window.prompt('Copia este enlace para compartir:', shareUrl);
    }
  };

  const handleShareWhatsapp = () => {
    const msg = encodeURIComponent(
      `🎟️ ¡Entra y coge tu boleta gratis de prueba (1 al ${totalTickets}) para el sorteo en vivo "${raffle?.title || 'El Ganador'}"! La jugamos en vivo en minutos y vemos al ganador al instante:\n\n${shareUrl}`
    );
    window.open(`https://wa.me/?text=${msg}`, '_blank', 'noopener,noreferrer');
  };

  const bg = isDark ? '#070b14' : '#f8fafc';
  const cardBg = isDark ? '#111827' : '#ffffff';
  const border = isDark ? 'rgba(255,255,255,0.12)' : '#e2e8f0';
  const textMain = isDark ? '#ffffff' : '#0f172a';
  const textSub = isDark ? '#94a3b8' : '#475569';
  const inputBg = isDark ? '#1e293b' : '#f8fafc';

  if (loading) {
    return (
      <div style={{ minHeight: '100dvh', background: bg, color: textMain, display: 'grid', placeItems: 'center', fontWeight: 800 }}>
        🎱 Cargando sala de rifa en vivo...
      </div>
    );
  }

  if (notFound || !raffle) {
    return (
      <div style={{ minHeight: '100dvh', background: bg, color: textMain, display: 'grid', placeItems: 'center', padding: '24px', textAlign: 'center' }}>
        <div style={{ maxWidth: '400px', background: cardBg, border: `1px solid ${border}`, borderRadius: '20px', padding: '24px' }}>
          <div style={{ fontSize: '40px', marginBottom: '10px' }}>🎟️</div>
          <h2 style={{ margin: '0 0 8px' }}>Rifa no encontrada</h2>
          <p style={{ color: textSub, fontSize: '13.5px', marginBottom: '16px' }}>
            Este enlace puede haber expirado o aún no se ha guardado. Crea una nueva rifa demo en 10 segundos.
          </p>
          <Link
            href="/subir-rifa"
            style={{
              display: 'inline-block',
              padding: '12px 20px',
              borderRadius: '12px',
              background: '#007AFF',
              color: '#ffffff',
              fontWeight: 900,
              textDecoration: 'none',
            }}
          >
            🚀 Crear Nueva Rifa (1–100)
          </Link>
        </div>
      </div>
    );
  }

  const pct = Math.min(100, Math.round((tickets.length / totalTickets) * 100));

  return (
    <div style={{ minHeight: '100dvh', background: bg, color: textMain, paddingBottom: '56px' }}>
      {/* Cabecera Sólida */}
      <header
        style={{
          position: 'sticky',
          top: 0,
          zIndex: 50,
          background: isDark ? '#000000' : '#ffffff',
          borderBottom: `1px solid ${border}`,
          padding: 'calc(env(safe-area-inset-top, 0px) + 10px) 14px 10px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '8px',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', minWidth: 0 }}>
          <Link href="/" style={{ color: '#007AFF', fontWeight: 900, fontSize: '20px', textDecoration: 'none', padding: '2px 6px' }}>
            ←
          </Link>
          <div style={{ minWidth: 0 }}>
            <div style={{ fontSize: '14px', fontWeight: 900, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
              {raffle.title}
            </div>
            <small style={{ fontSize: '11px', color: textSub }}>
              🏪 {raffle.merchant} · 📍 {raffle.city}
            </small>
          </div>
        </div>
        <Link
          href="/subir-rifa"
          style={{
            padding: '6px 11px',
            borderRadius: '999px',
            background: '#007AFF',
            color: '#ffffff',
            fontSize: '11px',
            fontWeight: 800,
            textDecoration: 'none',
            whiteSpace: 'nowrap',
            flexShrink: 0,
          }}
        >
          ＋ Nueva Rifa
        </Link>
      </header>

      <main style={{ maxWidth: '680px', margin: '0 auto', padding: '14px', display: 'flex', flexDirection: 'column', gap: '14px' }}>
        {/* 1. TARJETA DEL PREMIO + PROGRESO + COMPARTIR LINK/QR */}
        <section
          style={{
            background: cardBg,
            borderRadius: '20px',
            border: `1px solid ${border}`,
            overflow: 'hidden',
            boxShadow: isDark ? '0 16px 36px rgba(0,0,0,0.45)' : '0 8px 24px rgba(15,23,42,0.06)',
          }}
        >
          <div style={{ position: 'relative', width: '100%', height: '220px', background: '#000' }}>
            <img src={raffle.image} alt={raffle.title} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
            <div
              style={{
                position: 'absolute',
                top: '12px',
                left: '12px',
                padding: '5px 10px',
                borderRadius: '999px',
                background: raffle.status === 'drawn' ? '#7c3aed' : '#dc2626',
                color: '#ffffff',
                fontSize: '11px',
                fontWeight: 900,
                boxShadow: '0 4px 12px rgba(0,0,0,0.4)',
              }}
            >
              {raffle.status === 'drawn' ? '🏆 SORTEO FINALIZADO' : '🔴 DEMO EN VIVO · 1 A ' + totalTickets}
            </div>
            <div
              style={{
                position: 'absolute',
                bottom: '10px',
                right: '12px',
                padding: '5px 12px',
                borderRadius: '999px',
                background: 'rgba(0,0,0,0.78)',
                color: '#fde047',
                fontSize: '13px',
                fontWeight: 900,
              }}
            >
              {raffle.priceCop} COP (Demo Gratis)
            </div>
          </div>

          <div style={{ padding: '14px 16px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
            <div>
              <h1 style={{ margin: '0 0 4px', fontSize: '18px', fontWeight: 900, color: textMain }}>{raffle.title}</h1>
              {raffle.description && (
                <p style={{ margin: 0, fontSize: '12.5px', color: textSub, lineHeight: 1.45 }}>{raffle.description}</p>
              )}
            </div>

            {/* Barra de progreso */}
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12px', fontWeight: 800, marginBottom: '5px' }}>
                <span style={{ color: '#10b981' }}>🎟️ {tickets.length} boletas tomadas</span>
                <span style={{ color: textSub }}>
                  {totalTickets - tickets.length} disponibles ({pct}%)
                </span>
              </div>
              <div style={{ width: '100%', height: '8px', borderRadius: '999px', background: isDark ? '#1e293b' : '#e2e8f0', overflow: 'hidden' }}>
                <div style={{ width: `${pct}%`, height: '100%', background: 'linear-gradient(90deg, #007AFF, #10b981)', transition: 'width 0.35s ease' }} />
              </div>
            </div>

            {/* Botones de Compartir Link con Inversionistas / Amigos */}
            <div style={{ display: 'grid', gridTemplateColumns: '1.2fr 1fr 0.9fr', gap: '8px' }}>
              <button
                type="button"
                onClick={handleShareWhatsapp}
                style={{
                  padding: '10px 8px',
                  borderRadius: '11px',
                  border: 'none',
                  background: '#16a34a',
                  color: '#ffffff',
                  fontWeight: 800,
                  fontSize: '12px',
                  cursor: 'pointer',
                }}
              >
                💬 WhatsApp
              </button>
              <button
                type="button"
                onClick={handleCopyLink}
                style={{
                  padding: '10px 8px',
                  borderRadius: '11px',
                  border: `1.5px solid #007AFF`,
                  background: isDark ? 'rgba(0,122,255,0.14)' : '#eff6ff',
                  color: isDark ? '#38bdf8' : '#0369a1',
                  fontWeight: 800,
                  fontSize: '12px',
                  cursor: 'pointer',
                }}
              >
                {copiedLink ? '✅ ¡Copiado!' : '📋 Copiar Link'}
              </button>
              <button
                type="button"
                onClick={() => setShowQr((v) => !v)}
                style={{
                  padding: '10px 8px',
                  borderRadius: '11px',
                  border: `1px solid ${border}`,
                  background: inputBg,
                  color: textMain,
                  fontWeight: 800,
                  fontSize: '12px',
                  cursor: 'pointer',
                }}
              >
                📱 {showQr ? 'Ocultar QR' : 'Ver QR'}
              </button>
            </div>

            {showQr && (
              <div
                style={{
                  textAlign: 'center',
                  padding: '14px',
                  borderRadius: '14px',
                  background: '#ffffff',
                  border: '1px solid #cbd5e1',
                }}
              >
                <img
                  src={`https://api.qrserver.com/v1/create-qr-code/?size=200x200&data=${encodeURIComponent(shareUrl)}`}
                  alt="Código QR para unirse a la rifa"
                  width={180}
                  height={180}
                  style={{ display: 'block', margin: '0 auto 8px' }}
                />
                <div style={{ fontSize: '11.5px', fontWeight: 800, color: '#0f172a' }}>
                  Escanea con cualquier celular para coger tu boleta del 1 al {totalTickets}
                </div>
              </div>
            )}
          </div>
        </section>

        {/* 2. ESCENARIO EN VIVO: BALOTERA ANIMADA Y GANADOR OFICIAL */}
        <section
          style={{
            background: isSpinning || revealedWinner
              ? 'linear-gradient(145deg, #0f172a 0%, #1e1b4b 55%, #064e3b 100%)'
              : cardBg,
            color: isSpinning || revealedWinner ? '#ffffff' : textMain,
            borderRadius: '20px',
            border: isSpinning || revealedWinner ? '2px solid #f5b82e' : `1px solid ${border}`,
            padding: '18px 16px',
            textAlign: 'center',
            boxShadow: isSpinning || revealedWinner ? '0 18px 45px rgba(245, 184, 46, 0.25)' : 'none',
          }}
        >
          {isSpinning ? (
            <div>
              <div style={{ fontSize: '12px', fontWeight: 900, letterSpacing: '1.2px', color: '#fde047', textTransform: 'uppercase' }}>
                🎱 BALOTERA CRIPTOGRÁFICA EN VIVO · {countdown}...
              </div>
              <div
                style={{
                  width: '126px',
                  height: '126px',
                  margin: '16px auto',
                  borderRadius: '50%',
                  background: 'radial-gradient(circle at 30% 30%, #fef08a 0%, #f59e0b 55%, #b45309 100%)',
                  color: '#0f172a',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontSize: '46px',
                  fontWeight: 900,
                  boxShadow: '0 0 36px rgba(245, 184, 46, 0.85), inset 0 -6px 14px rgba(0,0,0,0.35)',
                  border: '4px solid #ffffff',
                }}
              >
                #{String(rollingNumber).padStart(2, '0')}
              </div>
              <div style={{ fontSize: '15px', fontWeight: 800, color: '#e2e8f0' }}>
                {rollingName || 'Girando balotas vendidas...'}
              </div>
            </div>
          ) : revealedWinner ? (
            <div>
              <div style={{ fontSize: '12px', fontWeight: 900, letterSpacing: '1.2px', color: '#4ade80', textTransform: 'uppercase' }}>
                🎉 ¡TENEMOS GANADOR OFICIAL VERIFICADO!
              </div>
              <div
                style={{
                  width: '132px',
                  height: '132px',
                  margin: '14px auto',
                  borderRadius: '50%',
                  background: 'radial-gradient(circle at 30% 30%, #fef08a 0%, #f5b82e 55%, #b45309 100%)',
                  color: '#0f172a',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontSize: '48px',
                  fontWeight: 900,
                  boxShadow: '0 0 42px rgba(245, 184, 46, 0.9)',
                  border: '4px solid #ffffff',
                }}
              >
                #{String(revealedWinner.number).padStart(2, '0')}
              </div>
              <div style={{ fontSize: '22px', fontWeight: 900, color: '#ffffff', marginBottom: '4px' }}>
                🏆 {revealedWinner.name}
              </div>
              <div style={{ fontSize: '12px', color: '#cbd5e1', marginBottom: '12px' }}>
                Premio: <strong>{raffle.title}</strong> · Seleccionado entre {tickets.length} boletas tomadas con CSPRNG
              </div>
              <div
                style={{
                  padding: '10px 12px',
                  borderRadius: '10px',
                  background: 'rgba(0,0,0,0.38)',
                  border: '1px solid rgba(255,255,255,0.18)',
                  fontSize: '10.5px',
                  color: '#93c5fd',
                  wordBreak: 'break-all',
                  textAlign: 'left',
                  marginBottom: '12px',
                }}
              >
                <div>
                  <strong>🛡️ Acta Inmutable SHA-256:</strong> <code>{revealedWinner.actaHash}</code>
                </div>
                {revealedWinner.eligibleHash && (
                  <div style={{ marginTop: '4px' }}>
                    <strong>🔒 Padrón Congelado SHA-256:</strong> <code>{revealedWinner.eligibleHash}</code>
                  </div>
                )}
              </div>
              <button
                type="button"
                onClick={handleResetDemo}
                style={{
                  padding: '9px 16px',
                  borderRadius: '10px',
                  border: '1px solid rgba(255,255,255,0.3)',
                  background: 'rgba(255,255,255,0.12)',
                  color: '#ffffff',
                  fontWeight: 800,
                  fontSize: '12px',
                  cursor: 'pointer',
                }}
              >
                🔄 Reabrir Demo para Otra Prueba
              </button>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', alignItems: 'center' }}>
              <div style={{ fontSize: '14.5px', fontWeight: 900 }}>
                🔴 Jugar Esta Rifa en Nuestra Balotera 3D en Vivo
              </div>
              <p style={{ margin: 0, fontSize: '12px', color: textSub, maxWidth: '460px' }}>
                Cuando todos hayan cogido su boleta del 1 al {totalTickets}, abre nuestra Balotera 3D oficial conectada en tiempo real a esta rifa: al jugarla mostrará el número y el nombre real del ganador en vivo en todos los celulares.
              </p>
              <Link
                href={`/sorteo-en-vivo?demoRaffle=${encodeURIComponent(raffle.id)}`}
                style={{
                  display: 'inline-block',
                  width: '100%',
                  maxWidth: '400px',
                  padding: '14px 18px',
                  borderRadius: '14px',
                  textDecoration: 'none',
                  textAlign: 'center',
                  background: 'linear-gradient(135deg, #ef4444 0%, #dc2626 55%, #b91c1c 100%)',
                  color: '#ffffff',
                  fontSize: '14.5px',
                  fontWeight: 900,
                  boxShadow: '0 8px 24px rgba(220, 38, 38, 0.42)',
                  boxSizing: 'border-box',
                }}
              >
                🎱 ABRIR EN NUESTRA BALOTERA 3D Y JUGAR ({tickets.length} {tickets.length === 1 ? 'boleta' : 'boletas'}) →
              </Link>
              <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', justifyContent: 'center' }}>
                <Link
                  href={`/sorteo-en-vivo?demoRaffle=${encodeURIComponent(raffle.id)}&viewer=1`}
                  style={{
                    padding: '8px 13px',
                    borderRadius: '10px',
                    border: `1px solid ${border}`,
                    background: isDark ? 'rgba(0,122,255,0.16)' : '#eff6ff',
                    color: isDark ? '#38bdf8' : '#0369a1',
                    fontSize: '12px',
                    fontWeight: 800,
                    textDecoration: 'none',
                  }}
                >
                  📺 Ver Balotera en Vivo (Espectador)
                </Link>
                <button
                  type="button"
                  disabled={drawingBusy || tickets.length === 0}
                  onClick={handlePlayLiveNow}
                  style={{
                    padding: '8px 13px',
                    borderRadius: '10px',
                    border: `1px solid ${border}`,
                    background: 'transparent',
                    color: tickets.length === 0 ? textSub : textMain,
                    fontSize: '12px',
                    fontWeight: 800,
                    cursor: tickets.length === 0 ? 'not-allowed' : 'pointer',
                  }}
                >
                  {drawingBusy ? '⏳ Sorteando...' : '⚡ Sorteo Rápido Aquí'}
                </button>
              </div>
            </div>
          )}
        </section>

        {/* 3. CARTÓN INTERACTIVO 1 AL 100 PARA COGER BOLETA */}
        {raffle.status !== 'drawn' && (
          <section
            style={{
              background: cardBg,
              borderRadius: '20px',
              border: `1px solid ${border}`,
              padding: '16px',
              display: 'flex',
              flexDirection: 'column',
              gap: '12px',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
              <div>
                <div style={{ fontSize: '14.5px', fontWeight: 900 }}>🎟️ Escoge tu Boleta (1 al {totalTickets})</div>
                <small style={{ fontSize: '11.5px', color: textSub }}>
                  Toca uno o varios números disponibles (se actualiza en vivo cada 3 seg)
                </small>
              </div>
              <button
                type="button"
                onClick={pickRandomNumber}
                style={{
                  padding: '7px 12px',
                  borderRadius: '10px',
                  border: '1.5px solid #007AFF',
                  background: isDark ? 'rgba(0,122,255,0.14)' : '#eff6ff',
                  color: isDark ? '#38bdf8' : '#0369a1',
                  fontWeight: 800,
                  fontSize: '12px',
                  cursor: 'pointer',
                }}
              >
                🎲 Número al Azar
              </button>
            </div>

            {/* Cuadrícula de números 01..100 */}
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fill, minmax(46px, 1fr))',
                gap: '6px',
              }}
            >
              {Array.from({ length: totalTickets }, (_, i) => i + 1).map((num) => {
                const taken = takenMap.get(num);
                const selected = selectedNumbers.includes(num);
                const label = String(num).padStart(2, '0');

                return (
                  <button
                    key={num}
                    type="button"
                    disabled={Boolean(taken)}
                    onClick={() => toggleNumber(num)}
                    title={taken ? `Tomada por ${taken.buyerName}` : `Elegir balota #${label}`}
                    style={{
                      padding: '9px 2px',
                      borderRadius: '9px',
                      border: selected
                        ? '2px solid #007AFF'
                        : taken
                        ? '1px solid rgba(239, 68, 68, 0.35)'
                        : `1px solid ${border}`,
                      background: selected
                        ? '#007AFF'
                        : taken
                        ? isDark
                          ? 'rgba(239, 68, 68, 0.22)'
                          : '#fee2e2'
                        : inputBg,
                      color: selected
                        ? '#ffffff'
                        : taken
                        ? isDark
                          ? '#fca5a5'
                          : '#991b1b'
                        : textMain,
                      fontWeight: 900,
                      fontSize: '13px',
                      cursor: taken ? 'not-allowed' : 'pointer',
                      textDecoration: taken ? 'line-through' : 'none',
                      opacity: taken ? 0.72 : 1,
                    }}
                  >
                    {label}
                  </button>
                );
              })}
            </div>

            {/* Formulario súper rápido para apartar boleta */}
            <form onSubmit={handleClaimTickets} style={{ display: 'flex', flexDirection: 'column', gap: '10px', marginTop: '4px' }}>
              <div style={{ display: 'grid', gridTemplateColumns: '1.2fr 0.8fr', gap: '8px' }}>
                <input
                  type="text"
                  required
                  maxLength={50}
                  value={buyerName}
                  onChange={(e) => setBuyerName(e.target.value)}
                  placeholder="Tu Nombre completo *"
                  style={{
                    width: '100%',
                    padding: '11px 12px',
                    borderRadius: '11px',
                    background: inputBg,
                    color: textMain,
                    border: `1px solid ${border}`,
                    fontSize: '14px',
                    fontWeight: 700,
                    outline: 'none',
                    boxSizing: 'border-box',
                  }}
                />
                <input
                  type="tel"
                  maxLength={20}
                  value={buyerPhone}
                  onChange={(e) => setBuyerPhone(e.target.value)}
                  placeholder="WhatsApp (opc.)"
                  style={{
                    width: '100%',
                    padding: '11px 12px',
                    borderRadius: '11px',
                    background: inputBg,
                    color: textMain,
                    border: `1px solid ${border}`,
                    fontSize: '14px',
                    outline: 'none',
                    boxSizing: 'border-box',
                  }}
                />
              </div>

              {feedbackErr && (
                <div
                  style={{
                    padding: '9px 12px',
                    borderRadius: '10px',
                    background: isDark ? 'rgba(239,68,68,0.18)' : '#fef2f2',
                    border: '1px solid #ef4444',
                    color: isDark ? '#fca5a5' : '#991b1b',
                    fontSize: '12px',
                    fontWeight: 700,
                  }}
                >
                  ⚠️ {feedbackErr}
                </div>
              )}

              {claimSuccess && (
                <div
                  style={{
                    padding: '11px 14px',
                    borderRadius: '12px',
                    background: isDark ? 'rgba(16,185,129,0.18)' : '#ecfdf5',
                    border: '1.5px solid #10b981',
                    color: isDark ? '#6ee7b7' : '#065f46',
                    fontSize: '12.5px',
                    fontWeight: 800,
                  }}
                >
                  ✅ ¡Listo, {claimSuccess.buyerName}! Ya estás participando con{' '}
                  <strong>{claimSuccess.numbers.map((n) => `#${String(n).padStart(2, '0')}`).join(', ')}</strong>.
                  <div style={{ fontSize: '10.5px', opacity: 0.85, marginTop: '3px', wordBreak: 'break-all' }}>
                    Sello SHA-256: <code>{claimSuccess.hash.slice(0, 28)}...</code>
                  </div>
                </div>
              )}

              <button
                type="submit"
                disabled={claiming || selectedNumbers.length === 0}
                style={{
                  width: '100%',
                  padding: '13px 16px',
                  borderRadius: '13px',
                  border: 'none',
                  background:
                    selectedNumbers.length === 0
                      ? '#64748b'
                      : 'linear-gradient(135deg, #007AFF 0%, #0284c7 100%)',
                  color: '#ffffff',
                  fontSize: '14.5px',
                  fontWeight: 900,
                  cursor: selectedNumbers.length === 0 ? 'not-allowed' : 'pointer',
                  boxShadow: selectedNumbers.length > 0 ? '0 6px 20px rgba(0, 122, 255, 0.35)' : 'none',
                }}
              >
                {claiming
                  ? '⏳ Sellando boleta SHA-256...'
                  : selectedNumbers.length === 0
                  ? 'Toca uno o más números arriba para participar'
                  : `🎟️ Coger ${selectedNumbers.map((n) => `#${String(n).padStart(2, '0')}`).join(', ')} (Demo Sin Cobro)`}
              </button>
            </form>
          </section>
        )}

        {/* 4. PARTICIPANTES EN VIVO */}
        <section
          style={{
            background: cardBg,
            borderRadius: '20px',
            border: `1px solid ${border}`,
            padding: '16px',
          }}
        >
          <div style={{ fontSize: '14px', fontWeight: 900, marginBottom: '10px' }}>
            👥 Participantes Registrados en Vivo ({tickets.length})
          </div>
          {tickets.length === 0 ? (
            <div style={{ fontSize: '12.5px', color: textSub }}>
              Aún nadie ha tomado boleta. Comparte el link o QR arriba para que los asistentes escojan su número del 1 al {totalTickets}.
            </div>
          ) : (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
              {tickets.map((t) => {
                const isWinner = revealedWinner?.number === t.number;
                return (
                  <div
                    key={t.id}
                    style={{
                      padding: '6px 11px',
                      borderRadius: '999px',
                      background: isWinner
                        ? '#f5b82e'
                        : isDark
                        ? '#1e293b'
                        : '#f1f5f9',
                      color: isWinner ? '#0f172a' : textMain,
                      border: isWinner ? '2px solid #fbbf24' : `1px solid ${border}`,
                      fontSize: '12px',
                      fontWeight: 800,
                    }}
                  >
                    {isWinner ? '🏆 ' : ''}#{String(t.number).padStart(2, '0')} · {t.buyerName}
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
