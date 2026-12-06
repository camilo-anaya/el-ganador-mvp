'use client';

import React, { useState, useEffect, useCallback, useRef } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useTheme } from '@/context/ThemeContext';
import { generateBarcodeSvg } from '@/lib/draw-engine/ticket';
import { numberToSpanishWords } from '@/lib/draw-engine/format';
import { drawAudio } from '@/lib/draw-engine/audio';
import { scheduleExactDemoDrawAlarm } from '@/lib/nativeNotifications';

interface DemoRaffle {
  id: string;
  title: string;
  description: string;
  merchant: string;
  city: string;
  ticketPrice: number;
  priceCop: string;
  totalTickets: number;
  round?: number;
  scheduledDrawAtMs?: number | null;
  startedAtEpochMs?: number | null;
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
  const router = useRouter();
  const raffleId = String(params?.id || '').trim();
  const { theme } = useTheme();
  const isDark = theme === 'dark';

  const [raffle, setRaffle] = useState<DemoRaffle | null>(null);
  const [tickets, setTickets] = useState<DemoTicket[]>([]);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);

  // Selección de boletas del usuario (1 a 100) y datos de registro reales para el tiquete oficial
  const [selectedNumbers, setSelectedNumbers] = useState<number[]>([]);
  const [buyerName, setBuyerName] = useState('');
  const [buyerDocument, setBuyerDocument] = useState('');
  const [buyerPhone, setBuyerPhone] = useState('');
  const [buyerEmail, setBuyerEmail] = useState('');
  const [buyerCity, setBuyerCity] = useState('Bogotá D.C.');
  const [claiming, setClaiming] = useState(false);
  const [claimSuccess, setClaimSuccess] = useState<{
    round?: number;
    numbers: number[];
    hash: string;
    buyerName: string;
    buyerDocument?: string;
    buyerPhone?: string;
    buyerEmail?: string;
    buyerCity?: string;
    createdAt?: string;
  } | null>(null);
  const [showTicketModal, setShowTicketModal] = useState(false);
  const [downloadingTicket, setDownloadingTicket] = useState(false);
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

  // ⏱️ TEMPORIZADOR SINCRONIZADO MULTI-CELULAR (MÁX. 10 MIN) Y REINICIO POR RONDA
  const [serverOffsetMs, setServerOffsetMs] = useState<number>(0);
  const [nowTickMs, setNowTickMs] = useState<number>(() => Date.now());
  const [timerChoiceMins, setTimerChoiceMins] = useState<number>(5);
  const [schedulingTimer, setSchedulingTimer] = useState<boolean>(false);
  const [resettingRaffle, setResettingRaffle] = useState<boolean>(false);
  const [deletingRaffle, setDeletingRaffle] = useState<boolean>(false);
  const [confirmDeleteRaffle, setConfirmDeleteRaffle] = useState<boolean>(false);
  const [resetToast, setResetToast] = useState<string>('');
  const [notifPerm, setNotifPerm] = useState<string>('default');
  const [autoLaunchingNotice, setAutoLaunchingNotice] = useState<boolean>(false);
  const autoRedirectedKeyRef = useRef<string | null>(null);
  const lastRoundSeenRef = useRef<number | null>(null);

  const hasAnimatedWinnerRef = useRef<string | null>(null);
  const spinIntervalRef = useRef<NodeJS.Timeout | null>(null);

  // Precargar datos del comprador y tiquete propio guardado si ya apartó boleta en esta rifa
  useEffect(() => {
    try {
      const savedName = localStorage.getItem('elganador_demo_buyer_name');
      const savedDoc = localStorage.getItem('elganador_demo_buyer_doc');
      const savedPhone = localStorage.getItem('elganador_demo_buyer_phone');
      const savedEmail = localStorage.getItem('elganador_demo_buyer_email');
      const savedCity = localStorage.getItem('elganador_demo_buyer_city');
      if (savedName) setBuyerName(savedName);
      if (savedDoc) setBuyerDocument(savedDoc);
      if (savedPhone) setBuyerPhone(savedPhone);
      if (savedEmail) setBuyerEmail(savedEmail);
      if (savedCity) setBuyerCity(savedCity);
      const sessRaw = localStorage.getItem('elganador_session');
      if (!savedName && sessRaw) {
        const s = JSON.parse(sessRaw);
        if (s?.name) setBuyerName(s.name);
        if (s?.phone) setBuyerPhone(s.phone);
        if (s?.email) setBuyerEmail(s.email);
      }
      if (raffleId) {
        const savedTktRaw = localStorage.getItem(`elganador_demo_ticket_${raffleId}`);
        if (savedTktRaw) {
          const savedTkt = JSON.parse(savedTktRaw);
          if (savedTkt && Array.isArray(savedTkt.numbers) && savedTkt.numbers.length > 0) {
            setClaimSuccess(savedTkt);
          }
        }
      }
    } catch {}
  }, [raffleId]);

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
        if (typeof data.serverTime === 'number') {
          setServerOffsetMs(data.serverTime - Date.now());
        }
        const nextRaffle = data.raffle as DemoRaffle;
        const nextTickets = (Array.isArray(data.tickets) ? data.tickets : []) as DemoTicket[];
        const nextRound = Number(nextRaffle.round) || 1;

        // Si se reinició a una nueva ronda con cartón limpio, limpiar tiquete guardado de la ronda anterior
        if (lastRoundSeenRef.current !== null && lastRoundSeenRef.current !== nextRound) {
          setClaimSuccess(null);
          setShowTicketModal(false);
          setSelectedNumbers([]);
          setRevealedWinner(null);
          hasAnimatedWinnerRef.current = null;
          autoRedirectedKeyRef.current = null;
          try {
            localStorage.removeItem(`elganador_demo_ticket_${raffleId}`);
          } catch {}
        }
        lastRoundSeenRef.current = nextRound;

        // Validar si el tiquete local guardado pertenece a esta ronda vigente
        try {
          const savedTktRaw = localStorage.getItem(`elganador_demo_ticket_${raffleId}`);
          if (savedTktRaw) {
            const savedTkt = JSON.parse(savedTktRaw);
            if (savedTkt?.round && Number(savedTkt.round) !== nextRound) {
              localStorage.removeItem(`elganador_demo_ticket_${raffleId}`);
              setClaimSuccess(null);
            }
          }
        } catch {}

        setRaffle(nextRaffle);
        setTickets(nextTickets);
        setNotFound(false);

        // Quitar de la selección local cualquier número que otro participante acaba de coger
        const takenSet = new Set(nextTickets.map((t) => t.number));
        setSelectedNumbers((prev) => prev.filter((n) => !takenSet.has(n)));

        // Si el sorteo acaba de dispararse en vivo (<35s), abrir la Balotera 3D automáticamente en TODOS los celulares al mismo tiempo
        if (
          nextRaffle.status === 'drawn' &&
          nextRaffle.winnerNumber !== null &&
          nextRaffle.actaHash
        ) {
          const serverNow = typeof data.serverTime === 'number' ? data.serverTime : Date.now();
          const startedAt = Number(nextRaffle.startedAtEpochMs) || 0;
          const ageMs = startedAt > 0 ? serverNow - startedAt : 999999;

          if (
            startedAt > 0 &&
            ageMs >= -3000 &&
            ageMs < 55000 &&
            autoRedirectedKeyRef.current !== nextRaffle.actaHash &&
            typeof window !== 'undefined'
          ) {
            autoRedirectedKeyRef.current = nextRaffle.actaHash;
            setAutoLaunchingNotice(true);
            const targetUrl = `/sorteo-en-vivo?demoRaffle=${encodeURIComponent(nextRaffle.id)}&autoplay=1`;
            try {
              if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
                navigator.vibrate([250, 120, 250, 120, 500]);
              }
              if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
                const swPromise =
                  'serviceWorker' in navigator
                    ? navigator.serviceWorker.getRegistration().catch(() => undefined)
                    : Promise.resolve(undefined);
                void swPromise.then((reg) => {
                  if (reg && typeof reg.showNotification === 'function') {
                    return reg.showNotification(`🎱 ¡EL SORTEO COMENZÓ EN VIVO! (${nextRaffle.title})`, {
                      body: 'Toca aquí para abrir nuestra Balotera 3D ahora mismo y ver el ganador.',
                      icon: '/app-icon-192.png',
                      badge: '/app-icon-192.png',
                      tag: `eg-draw-${nextRaffle.id}`,
                      requireInteraction: true,
                      data: { url: targetUrl },
                    });
                  }
                  try {
                    const n = new Notification(`🎱 ¡EL SORTEO COMENZÓ EN VIVO! (${nextRaffle.title})`, {
                      body: 'Toca aquí para abrir la Balotera 3D ahora mismo y ver el ganador en tiempo real.',
                      tag: `eg-draw-${nextRaffle.id}`,
                    });
                    n.onclick = () => {
                      window.focus();
                      router.push(targetUrl);
                    };
                  } catch {}
                });
              }
            } catch {}
            // Usar navegación SPA (router.push) para conservar el desbloqueo de audio en Android/Chrome
            router.push(targetUrl);
            return;
          }

          if (hasAnimatedWinnerRef.current !== nextRaffle.actaHash) {
            hasAnimatedWinnerRef.current = nextRaffle.actaHash;
            triggerSpinAnimation(
              nextTickets,
              nextRaffle.winnerNumber,
              nextRaffle.winnerName || 'Ganador Verificado',
              nextRaffle.actaHash,
              nextRaffle.eligibleHash
            );
          }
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
    if (typeof Notification !== 'undefined') {
      setNotifPerm(Notification.permission);
    }
    if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
      navigator.serviceWorker.register('/sw.js').catch(() => {});
    }
    // Asegurar desbloqueo silencioso de audio iPhone/Android en cualquier toque natural (sin pedir botón extra)
    drawAudio.installGlobalSilentAudioPriming();
    loadRoom();
    const interval = setInterval(loadRoom, 2000);
    const onResume = () => {
      if (document.visibilityState === 'visible') {
        void loadRoom();
      }
    };
    window.addEventListener('visibilitychange', onResume);
    window.addEventListener('focus', onResume);
    window.addEventListener('pageshow', onResume);
    return () => {
      clearInterval(interval);
      window.removeEventListener('visibilitychange', onResume);
      window.removeEventListener('focus', onResume);
      window.removeEventListener('pageshow', onResume);
      if (spinIntervalRef.current) clearInterval(spinIntervalRef.current);
    };
  }, [loadRoom]);

  // Programar alarma nativa exacta en app instalada (Capacitor Android/iOS) cuando haya temporizador activo
  useEffect(() => {
    if (raffle?.status === 'open' && typeof raffle?.scheduledDrawAtMs === 'number' && raffle.scheduledDrawAtMs > Date.now()) {
      void scheduleExactDemoDrawAlarm(raffle.id, raffle.title, raffle.scheduledDrawAtMs);
    }
  }, [raffle?.id, raffle?.title, raffle?.status, raffle?.scheduledDrawAtMs]);

  // Mantener pantalla despierta (Wake Lock) + reloj 250ms + alerta exacta si se minimiza durante el temporizador
  useEffect(() => {
    if (!raffle?.scheduledDrawAtMs || raffle.status !== 'open') return;
    const t = setInterval(() => {
      setNowTickMs(Date.now());
    }, 250);

    let wakeLock: { release: () => Promise<void> } | null = null;
    const acquireWake = async () => {
      try {
        const nav = navigator as Navigator & {
          wakeLock?: { request: (type: 'screen') => Promise<{ release: () => Promise<void> }> };
        };
        if (nav.wakeLock) {
          wakeLock = await nav.wakeLock.request('screen');
        }
      } catch {}
    };
    void acquireWake();

    // Respaldo exacto por setTimeout para disparar notificación + vibración + redirección al cumplirse 00:00
    const msUntilEnd = Math.max(0, raffle.scheduledDrawAtMs - (Date.now() + serverOffsetMs));
    const exactTimeout = setTimeout(() => {
      setNowTickMs(Date.now());
      void loadRoom();
    }, msUntilEnd + 150);

    return () => {
      clearInterval(t);
      clearTimeout(exactTimeout);
      wakeLock?.release().catch(() => {});
    };
  }, [raffle?.scheduledDrawAtMs, raffle?.status, serverOffsetMs, loadRoom]);

  const requestDrawAlertPermission = async () => {
    if (typeof Notification === 'undefined') return;
    try {
      const res = await Notification.requestPermission();
      setNotifPerm(res);
    } catch {}
  };

  const syncedNowMs = nowTickMs + serverOffsetMs;
  const remainingTimerMs =
    raffle?.status === 'open' && tickets.length > 0 && typeof raffle?.scheduledDrawAtMs === 'number'
      ? Math.max(0, raffle.scheduledDrawAtMs - syncedNowMs)
      : null;

  // Al cumplirse exactamente 00:00, disparar verificación inmediata y abrir la Balotera 3D simultáneamente en todos los celulares
  useEffect(() => {
    if (
      remainingTimerMs !== null &&
      remainingTimerMs <= 0 &&
      raffle?.status === 'open' &&
      tickets.length > 0
    ) {
      const key = `timer-${raffle.id}-r${raffle.round || 1}-${raffle.scheduledDrawAtMs}`;
      if (autoRedirectedKeyRef.current !== key) {
        autoRedirectedKeyRef.current = key;
        setAutoLaunchingNotice(true);
        void (async () => {
          await loadRoom();
          router.push(`/sorteo-en-vivo?demoRaffle=${encodeURIComponent(raffle.id)}&autoplay=1`);
        })();
      }
    }
  }, [remainingTimerMs, raffle?.status, raffle?.id, raffle?.round, raffle?.scheduledDrawAtMs, tickets.length, loadRoom, router]);

  const takenMap = new Map<number, DemoTicket>();
  for (const t of tickets) {
    takenMap.set(t.number, t);
  }

  const totalTickets = raffle?.totalTickets || 100;
  const shareUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}/rifa/${raffleId}`
      : `https://www.elganador.com.co/rifa/${raffleId}`;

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
          buyerDocument: buyerDocument.trim(),
          buyerPhone: buyerPhone.trim(),
          buyerEmail: buyerEmail.trim(),
          buyerCity: buyerCity.trim() || 'Colombia',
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
      const nowLabel = new Date().toLocaleString('es-CO', {
        timeZone: 'America/Bogota',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        hour12: true,
      });
      const prevNums = claimSuccess?.buyerName === buyerName.trim() ? claimSuccess.numbers : [];
      const mergedNums = Array.from(new Set([...prevNums, ...claimedNums])).sort((a, b) => a - b);
      const nextTicketSummary = {
        round: Number(data.round || raffle.round || 1),
        numbers: mergedNums,
        hash: firstHash,
        buyerName: buyerName.trim(),
        buyerDocument: buyerDocument.trim(),
        buyerPhone: buyerPhone.trim(),
        buyerEmail: buyerEmail.trim(),
        buyerCity: buyerCity.trim() || raffle.city || 'Colombia',
        createdAt: nowLabel,
      };
      setClaimSuccess(nextTicketSummary);
      setShowTicketModal(true);
      setSelectedNumbers([]);

      // Guardar perfil del comprador + boleta con FOTO Y NOMBRE DEL ARTÍCULO en la bóveda local
      try {
        localStorage.setItem('elganador_demo_buyer_name', buyerName.trim());
        if (buyerDocument.trim()) localStorage.setItem('elganador_demo_buyer_doc', buyerDocument.trim());
        if (buyerPhone.trim()) localStorage.setItem('elganador_demo_buyer_phone', buyerPhone.trim());
        if (buyerEmail.trim()) localStorage.setItem('elganador_demo_buyer_email', buyerEmail.trim());
        if (buyerCity.trim()) localStorage.setItem('elganador_demo_buyer_city', buyerCity.trim());
        localStorage.setItem(`elganador_demo_ticket_${raffle.id}`, JSON.stringify(nextTicketSummary));
        const raw = localStorage.getItem('elganador_my_tickets');
        const myTickets = raw ? JSON.parse(raw) : [];
        myTickets.unshift({
          id: `${raffle.id}-${claimedNums.join('-')}`,
          raffleId: raffle.id,
          raffleTitle: raffle.title,
          prizeImage: raffle.image,
          merchant: raffle.merchant,
          buyerName: buyerName.trim(),
          numbers: claimedNums.map((n: number) => String(n).padStart(2, '0')),
          drawDate: 'En Vivo · Balotera 3D',
          status: 'demo_aprobada',
          hashSha256: firstHash,
          priceCop: `$ ${(claimedNums.length * raffle.ticketPrice).toLocaleString('es-CO')}`,
          sharePath: `/rifa/${raffle.id}`,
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

  const handleScheduleTimer = async (mins: number) => {
    if (!raffle || schedulingTimer) return;
    setSchedulingTimer(true);
    setFeedbackErr('');
    try {
      const res = await fetch(`/api/demo-raffle/${encodeURIComponent(raffleId)}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'schedule', durationMinutes: mins }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedbackErr(data.error || 'No pudimos programar el temporizador.');
      } else {
        autoRedirectedKeyRef.current = null;
        setAutoLaunchingNotice(false);
        await loadRoom();
      }
    } catch {
      setFeedbackErr('Error de conexión programando el temporizador.');
    } finally {
      setSchedulingTimer(false);
    }
  };

  const handleDeleteDemoRaffle = async () => {
    if (!raffle || deletingRaffle) return;
    if (!confirmDeleteRaffle) {
      setConfirmDeleteRaffle(true);
      setTimeout(() => setConfirmDeleteRaffle(false), 6000);
      return;
    }
    setDeletingRaffle(true);
    setFeedbackErr('');
    try {
      const res = await fetch(`/api/demo-raffle/${encodeURIComponent(raffleId)}`, {
        method: 'DELETE',
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setFeedbackErr(data.error || 'No pudimos eliminar la rifa.');
        setDeletingRaffle(false);
        setConfirmDeleteRaffle(false);
        return;
      }
      try {
        localStorage.removeItem(`elganador_demo_ticket_${raffleId}`);
        for (const key of ['elganador_custom_raffles', 'elganador_raffles_list']) {
          const raw = localStorage.getItem(key);
          if (raw) {
            const parsed = JSON.parse(raw);
            if (Array.isArray(parsed)) {
              localStorage.setItem(
                key,
                JSON.stringify(parsed.filter((item: { id?: string }) => String(item?.id || '') !== String(raffleId)))
              );
            }
          }
        }
        window.dispatchEvent(new Event('elganador_raffles_updated'));
      } catch {}
      router.push('/');
    } catch {
      setFeedbackErr('Error de conexión eliminando la rifa.');
      setDeletingRaffle(false);
      setConfirmDeleteRaffle(false);
    }
  };

  const handleResetDemo = async (withTimerMins = 0) => {
    if (!raffle || resettingRaffle) return;
    setResettingRaffle(true);
    setFeedbackErr('');
    try {
      const res = await fetch(`/api/demo-raffle/${encodeURIComponent(raffleId)}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'reset', durationMinutes: withTimerMins }),
      });
      const data = await res.json().catch(() => ({}));
      hasAnimatedWinnerRef.current = null;
      autoRedirectedKeyRef.current = null;
      setAutoLaunchingNotice(false);
      setRevealedWinner(null);
      setClaimSuccess(null);
      setSelectedNumbers([]);
      setShowTicketModal(false);
      try {
        localStorage.removeItem(`elganador_demo_ticket_${raffleId}`);
      } catch {}
      await loadRoom();
      setResetToast(
        data?.message ||
          `✅ ¡Boletas reiniciadas! Los ${totalTickets} números quedaron libres para volver a probar.`
      );
      setTimeout(() => setResetToast(''), 4500);
    } catch {
      setFeedbackErr('Error de conexión al reiniciar las boletas.');
    } finally {
      setResettingRaffle(false);
    }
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

  const handleDownloadTicketPng = async () => {
    if (!raffle || !claimSuccess || downloadingTicket) return;
    setDownloadingTicket(true);
    try {
      const canvas = document.createElement('canvas');
      canvas.width = 900;
      canvas.height = 1320;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      // Fondo crema / papel térmico premium
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(0, 0, 900, 1320);

      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.roundRect(36, 36, 828, 1248, 28);
      ctx.fill();

      // Banda superior dorada-azul
      const headerGrad = ctx.createLinearGradient(36, 36, 864, 170);
      headerGrad.addColorStop(0, '#0f172a');
      headerGrad.addColorStop(1, '#007AFF');
      ctx.fillStyle = headerGrad;
      ctx.beginPath();
      ctx.roundRect(36, 36, 828, 150, [28, 28, 0, 0]);
      ctx.fill();

      ctx.fillStyle = '#fbbf24';
      ctx.font = '900 22px Arial, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('★ EL GANADOR · TIQUETE OFICIAL DE BOLETA ★', 450, 92);
      ctx.fillStyle = '#ffffff';
      ctx.font = '700 20px Arial, sans-serif';
      ctx.fillText(`${raffle.merchant} · ${raffle.city}`, 450, 134);
      ctx.fillStyle = '#93c5fd';
      ctx.font = '700 16px Arial, sans-serif';
      ctx.fillText(`Rifa #${raffle.id.toUpperCase()} · Cartón del 01 al ${totalTickets}`, 450, 166);

      // Cargar foto del artículo que se está jugando
      let yCursor = 212;
      ctx.fillStyle = '#0284c7';
      ctx.font = '900 18px Arial, sans-serif';
      ctx.fillText('🎁 ARTÍCULO QUE SE ESTÁ JUGANDO', 450, yCursor);
      yCursor += 20;

      try {
        const img = new Image();
        img.crossOrigin = 'anonymous';
        await new Promise<void>((resolve, reject) => {
          img.onload = () => resolve();
          img.onerror = () => reject(new Error('img'));
          img.src = raffle.image;
        });
        ctx.save();
        ctx.beginPath();
        ctx.roundRect(96, yCursor, 708, 340, 20);
        ctx.clip();
        const scale = Math.max(708 / img.naturalWidth, 340 / img.naturalHeight);
        const dw = img.naturalWidth * scale;
        const dh = img.naturalHeight * scale;
        ctx.drawImage(img, 96 + (708 - dw) / 2, yCursor + (340 - dh) / 2, dw, dh);
        ctx.restore();
        ctx.strokeStyle = '#cbd5e1';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.roundRect(96, yCursor, 708, 340, 20);
        ctx.stroke();
        yCursor += 380;
      } catch {
        yCursor += 20;
      }

      // Título del artículo
      ctx.fillStyle = '#0f172a';
      ctx.font = '900 32px Arial, sans-serif';
      const titleClean = raffle.title.length > 42 ? raffle.title.slice(0, 42) + '…' : raffle.title;
      ctx.fillText(titleClean, 450, yCursor);
      yCursor += 34;

      if (raffle.description) {
        ctx.fillStyle = '#475569';
        ctx.font = '600 18px Arial, sans-serif';
        const descClean = raffle.description.length > 68 ? raffle.description.slice(0, 68) + '…' : raffle.description;
        ctx.fillText(descClean, 450, yCursor);
        yCursor += 38;
      } else {
        yCursor += 14;
      }

      // Caja de números de boleta
      ctx.fillStyle = '#eff6ff';
      ctx.strokeStyle = '#007AFF';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.roundRect(96, yCursor, 708, 175, 20);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#0369a1';
      ctx.font = '900 18px Arial, sans-serif';
      ctx.fillText('TU(S) NÚMERO(S) DE BOLETA OFICIAL', 450, yCursor + 40);

      const numsLabel = claimSuccess.numbers.map((n) => `#${String(n).padStart(2, '0')}`).join('  ·  ');
      ctx.fillStyle = '#0f172a';
      ctx.font = numsLabel.length > 18 ? '900 44px Arial, sans-serif' : '900 66px Arial, sans-serif';
      ctx.fillText(numsLabel, 450, yCursor + 118);

      ctx.fillStyle = '#047857';
      ctx.font = '800 18px Arial, sans-serif';
      ctx.fillText(
        `Valor boleta: ${raffle.priceCop} COP · Total (${claimSuccess.numbers.length}): $ ${(claimSuccess.numbers.length * raffle.ticketPrice).toLocaleString('es-CO')} COP (Demo)`,
        450,
        yCursor + 156
      );
      yCursor += 210;

      // Datos del titular
      ctx.textAlign = 'left';
      ctx.fillStyle = '#334155';
      ctx.font = '700 22px Arial, sans-serif';
      ctx.fillText(`👤 Titular: ${claimSuccess.buyerName}`, 104, yCursor);
      yCursor += 38;
      if (claimSuccess.buyerPhone) {
        ctx.fillText(`📱 WhatsApp: ${claimSuccess.buyerPhone}`, 104, yCursor);
        yCursor += 38;
      }
      ctx.fillText(`🕒 Emisión: ${claimSuccess.createdAt || new Date().toLocaleString('es-CO')}`, 104, yCursor);
      yCursor += 44;

      // Sello SHA-256
      ctx.fillStyle = '#f8fafc';
      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(96, yCursor, 708, 92, 14);
      ctx.fill();
      ctx.stroke();
      ctx.textAlign = 'center';
      ctx.fillStyle = '#0f172a';
      ctx.font = '900 16px Arial, sans-serif';
      ctx.fillText('🔒 SELLO CRIPTOGRÁFICO DE AUTENTICIDAD SHA-256', 450, yCursor + 34);
      ctx.fillStyle = '#0369a1';
      ctx.font = '700 16px monospace';
      ctx.fillText((claimSuccess.hash || 'VERIFICADO').slice(0, 48), 450, yCursor + 66);

      const link = document.createElement('a');
      link.download = `Tiquete-ElGanador-${raffle.id}.png`;
      link.href = canvas.toDataURL('image/png');
      link.click();
    } catch {
      window.print();
    } finally {
      setDownloadingTicket(false);
    }
  };

  const handleShareMyTicketWhatsapp = () => {
    if (!raffle || !claimSuccess) return;
    const numsStr = claimSuccess.numbers.map((n) => `#${String(n).padStart(2, '0')}`).join(', ');
    const msg = `🎟️ ¡Ya tengo mi tiquete oficial en EL GANADOR!\n\n🎁 Artículo en juego: *${raffle.title}*\n🏪 Organiza: ${raffle.merchant}\n👤 Titular: ${claimSuccess.buyerName}\n🔢 Boleta(s): *${numsStr}* (del 01 al ${totalTickets})\n🔐 SHA-256: ${claimSuccess.hash.slice(0, 20)}...\n\n👉 Mira la rifa y sigue nuestra Balotera 3D en vivo:\n${shareUrl}`;
    window.open(`https://wa.me/?text=${encodeURIComponent(msg)}`, '_blank', 'noopener,noreferrer');
  };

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

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', flexWrap: 'wrap' }}>
              <button
                type="button"
                disabled={deletingRaffle}
                onClick={handleDeleteDemoRaffle}
                style={{
                  padding: '7px 12px',
                  borderRadius: '10px',
                  border: confirmDeleteRaffle ? '1.5px solid #ef4444' : `1px solid ${isDark ? 'rgba(239,68,68,0.45)' : '#fecaca'}`,
                  background: confirmDeleteRaffle ? '#ef4444' : isDark ? 'rgba(239,68,68,0.12)' : '#fef2f2',
                  color: confirmDeleteRaffle ? '#ffffff' : isDark ? '#fca5a5' : '#b91c1c',
                  fontWeight: 800,
                  fontSize: '11.5px',
                  cursor: deletingRaffle ? 'wait' : 'pointer',
                }}
              >
                {deletingRaffle
                  ? '⏳ Borrando rifa...'
                  : confirmDeleteRaffle
                  ? '⚠️ Toca de nuevo para confirmar borrado'
                  : '🗑️ Borrar Rifa Manualmente'}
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

        {/* 1B. ACCESO DIRECTO AL TIQUETE OFICIAL DEL INVERSIONISTA (CON ARTÍCULO EN JUEGO) */}
        {claimSuccess && (
          <section
            style={{
              background:
                revealedWinner && claimSuccess.numbers.includes(revealedWinner.number)
                  ? 'linear-gradient(135deg, rgba(245,184,46,0.28) 0%, rgba(16,185,129,0.28) 100%)'
                  : isDark
                  ? 'linear-gradient(135deg, rgba(16,185,129,0.18) 0%, rgba(0,122,255,0.18) 100%)'
                  : 'linear-gradient(135deg, #ecfdf5 0%, #eff6ff 100%)',
              borderRadius: '18px',
              border:
                revealedWinner && claimSuccess.numbers.includes(revealedWinner.number)
                  ? '2px solid #f5b82e'
                  : '1.5px solid #10b981',
              padding: '14px 16px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: '10px',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flex: '1 1 220px' }}>
              <img
                src={raffle.image}
                alt={raffle.title}
                style={{ width: '52px', height: '52px', borderRadius: '12px', objectFit: 'cover', border: '1.5px solid #10b981' }}
              />
              <div>
                <div style={{ fontSize: '11px', fontWeight: 900, color: revealedWinner && claimSuccess.numbers.includes(revealedWinner.number) ? '#f59e0b' : '#10b981' }}>
                  {revealedWinner && claimSuccess.numbers.includes(revealedWinner.number)
                    ? '🏆 ¡GANASTE ESTE ARTÍCULO!'
                    : '🎫 TU TIQUETE OFICIAL ESTÁ LISTO'}
                </div>
                <div style={{ fontSize: '14px', fontWeight: 900, color: textMain }}>
                  {claimSuccess.numbers.map((n) => `#${String(n).padStart(2, '0')}`).join(', ')} · {raffle.title}
                </div>
                <div style={{ fontSize: '11.5px', color: textSub }}>
                  Titular: <strong>{claimSuccess.buyerName}</strong>
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setShowTicketModal(true)}
              style={{
                padding: '10px 14px',
                borderRadius: '11px',
                border: 'none',
                background: 'linear-gradient(135deg, #10b981 0%, #007AFF 100%)',
                color: '#ffffff',
                fontWeight: 900,
                fontSize: '12.5px',
                cursor: 'pointer',
                whiteSpace: 'nowrap',
              }}
            >
              🎫 Abrir Tiquete Oficial
            </button>
          </section>
        )}

        {/* 1C. TEMPORIZADOR SINCRONIZADO MULTI-CELULAR (5 A 10 MIN MÁXIMO) */}
        {raffle.status === 'open' && (
          <section
            style={{
              background:
                remainingTimerMs !== null && remainingTimerMs <= 10000
                  ? 'linear-gradient(135deg, #b91c1c 0%, #ea580c 100%)'
                  : remainingTimerMs !== null
                  ? 'linear-gradient(135deg, #0f172a 0%, #1d4ed8 100%)'
                  : cardBg,
              color: remainingTimerMs !== null ? '#ffffff' : textMain,
              borderRadius: '20px',
              border:
                remainingTimerMs !== null
                  ? '2px solid #f59e0b'
                  : `1px solid ${border}`,
              padding: '16px',
              display: 'flex',
              flexDirection: 'column',
              gap: '10px',
              boxShadow:
                remainingTimerMs !== null
                  ? '0 12px 30px rgba(245, 158, 11, 0.28)'
                  : 'none',
            }}
          >
            {autoLaunchingNotice ? (
              <div style={{ textAlign: 'center', padding: '10px 4px' }}>
                <div style={{ fontSize: '18px', fontWeight: 950, color: '#fde047' }}>
                  🎱 ¡TIEMPO CUMPLIDO! ABRIENDO BALOTERA 3D EN VIVO...
                </div>
                <div style={{ fontSize: '12.5px', opacity: 0.9, marginTop: '4px' }}>
                  Iniciando el sorteo sincronizado en todos los celulares al mismo tiempo...
                </div>
              </div>
            ) : tickets.length === 0 ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '6px' }}>
                  <div style={{ fontSize: '13.5px', fontWeight: 900 }}>
                    ⏳ Temporizador en Espera (Sin boletas aún)
                  </div>
                  <span style={{ fontSize: '11px', fontWeight: 800, color: '#007AFF' }}>
                    Ronda #{raffle.round || 1}
                  </span>
                </div>
                <p style={{ margin: 0, fontSize: '11.5px', color: textSub, lineHeight: 1.45 }}>
                  El temporizador sincronizado (1 a 10 min) se habilitará automáticamente en cuanto se tome la primera boleta del cartón. Comparte el link para que los participantes escojan su número.
                </p>
              </div>
            ) : remainingTimerMs !== null ? (
              <div style={{ textAlign: 'center', display: 'flex', flexDirection: 'column', gap: '8px', alignItems: 'center' }}>
                <div style={{ fontSize: '11.5px', fontWeight: 900, letterSpacing: '0.08em', color: '#fde047', textTransform: 'uppercase' }}>
                  {remainingTimerMs <= 10000
                    ? '🚨 ¡ATENCIÓN! LA BALOTERA 3D SE ABRE EN TODOS LOS CELULARES EN:'
                    : `⏱️ TEMPORIZADOR EN VIVO · RONDA #${raffle.round || 1}`}
                </div>
                <div
                  style={{
                    fontSize: '46px',
                    fontWeight: 950,
                    fontFamily: 'monospace',
                    letterSpacing: '0.06em',
                    lineHeight: 1,
                    color: '#ffffff',
                    textShadow: '0 4px 18px rgba(0,0,0,0.45)',
                  }}
                >
                  {String(Math.floor(remainingTimerMs / 60000)).padStart(2, '0')}:
                  {String(Math.floor((remainingTimerMs % 60000) / 1000)).padStart(2, '0')}
                </div>
                <div style={{ fontSize: '12px', color: '#e2e8f0', maxWidth: '460px', lineHeight: 1.4 }}>
                  {tickets.length === 0 && remainingTimerMs <= 0
                    ? 'El tiempo terminó sin boletas tomadas. Coge al menos 1 boleta y activa otro temporizador.'
                    : 'Al llegar a 00:00 se abrirá y jugará automáticamente nuestra Balotera 3D al mismo tiempo en todos los celulares.'}
                </div>
                <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', justifyContent: 'center', marginTop: '2px' }}>
                  {notifPerm !== 'granted' && (
                    <button
                      type="button"
                      onClick={requestDrawAlertPermission}
                      style={{
                        padding: '7px 12px',
                        borderRadius: '9px',
                        border: '1px solid rgba(52,211,153,0.7)',
                        background: 'rgba(16,185,129,0.28)',
                        color: '#6ee7b7',
                        fontWeight: 900,
                        fontSize: '11.5px',
                        cursor: 'pointer',
                      }}
                    >
                      🔔 Activar Alerta si minimizo
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={schedulingTimer}
                    onClick={() => handleScheduleTimer(0)}
                    style={{
                      padding: '7px 12px',
                      borderRadius: '9px',
                      border: '1px solid rgba(255,255,255,0.35)',
                      background: 'rgba(0,0,0,0.28)',
                      color: '#ffffff',
                      fontWeight: 800,
                      fontSize: '11.5px',
                      cursor: 'pointer',
                    }}
                  >
                    ⏹️ Cancelar Temporizador
                  </button>
                  <button
                    type="button"
                    disabled={schedulingTimer}
                    onClick={() => handleScheduleTimer(1)}
                    style={{
                      padding: '7px 12px',
                      borderRadius: '9px',
                      border: '1px solid rgba(253,224,71,0.55)',
                      background: 'rgba(245,158,11,0.25)',
                      color: '#fde047',
                      fontWeight: 800,
                      fontSize: '11.5px',
                      cursor: 'pointer',
                    }}
                  >
                    ⚡ Cambiar a 1 min
                  </button>
                </div>
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '6px' }}>
                  <div style={{ fontSize: '13.5px', fontWeight: 900 }}>
                    ⏱️ Temporizador Sincronizado (Máx. 10 min)
                  </div>
                  <span style={{ fontSize: '11px', fontWeight: 800, color: '#007AFF' }}>
                    Ronda #{raffle.round || 1}
                  </span>
                </div>
                <p style={{ margin: 0, fontSize: '11.5px', color: textSub, lineHeight: 1.4 }}>
                  Programa el tiempo para que todos cojan su boleta; al llegar a <strong>00:00</strong> se abrirá y jugará la Balotera 3D automáticamente en todos los celulares al mismo tiempo.
                </p>
                <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                  {[1, 2, 3, 5, 7, 10].map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setTimerChoiceMins(m)}
                      style={{
                        padding: '7px 12px',
                        borderRadius: '999px',
                        border: timerChoiceMins === m ? '1.5px solid #f59e0b' : `1px solid ${border}`,
                        background: timerChoiceMins === m ? '#f59e0b' : 'transparent',
                        color: timerChoiceMins === m ? '#0f172a' : textSub,
                        fontWeight: 900,
                        fontSize: '12px',
                        cursor: 'pointer',
                      }}
                    >
                      {m} min
                    </button>
                  ))}
                  <button
                    type="button"
                    disabled={schedulingTimer}
                    onClick={() => handleScheduleTimer(timerChoiceMins)}
                    style={{
                      flex: 1,
                      minWidth: '155px',
                      padding: '8px 14px',
                      borderRadius: '10px',
                      border: 'none',
                      background: 'linear-gradient(135deg, #f59e0b 0%, #ef4444 100%)',
                      color: '#ffffff',
                      fontWeight: 900,
                      fontSize: '12px',
                      cursor: 'pointer',
                    }}
                  >
                    {schedulingTimer ? '⏳ Activando...' : `▶️ Iniciar ${timerChoiceMins} min en Todos`}
                  </button>
                </div>
              </div>
            )}
          </section>
        )}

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
              <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', justifyContent: 'center' }}>
                <button
                  type="button"
                  disabled={resettingRaffle}
                  onClick={() => handleResetDemo(0)}
                  style={{
                    padding: '11px 16px',
                    borderRadius: '11px',
                    border: 'none',
                    background: 'linear-gradient(135deg, #10b981 0%, #007AFF 100%)',
                    color: '#ffffff',
                    fontWeight: 900,
                    fontSize: '12.5px',
                    cursor: 'pointer',
                  }}
                >
                  {resettingRaffle
                    ? '⏳ Limpiando cartón...'
                    : `🔄 Reiniciar Rifa (Limpiar 1–${totalTickets})`}
                </button>
                <button
                  type="button"
                  disabled={resettingRaffle}
                  onClick={() => handleResetDemo(5)}
                  style={{
                    padding: '11px 14px',
                    borderRadius: '11px',
                    border: '1px solid rgba(253,224,71,0.55)',
                    background: 'rgba(245,158,11,0.22)',
                    color: '#fde047',
                    fontWeight: 900,
                    fontSize: '12px',
                    cursor: 'pointer',
                  }}
                >
                  ⏱️ Reiniciar + 5 min
                </button>
                <Link
                  href="/subir-rifa"
                  style={{
                    padding: '11px 14px',
                    borderRadius: '11px',
                    border: '1px solid rgba(255,255,255,0.3)',
                    background: 'rgba(255,255,255,0.12)',
                    color: '#ffffff',
                    fontWeight: 800,
                    fontSize: '12px',
                    textDecoration: 'none',
                  }}
                >
                  ➕ Crear Nueva Rifa
                </Link>
              </div>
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
                onClick={() => {
                  drawAudio.primeForIphone();
                }}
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
                  Toca uno o varios números disponibles (se actualiza en vivo cada 2.5 seg)
                </small>
              </div>
              <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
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
                <button
                  type="button"
                  disabled={resettingRaffle || tickets.length === 0}
                  onClick={() => handleResetDemo(0)}
                  title="Limpia todas las boletas vendidas en esta rifa para volver a probar desde cero"
                  style={{
                    padding: '7px 12px',
                    borderRadius: '10px',
                    border: tickets.length === 0 ? `1px solid ${border}` : '1.5px solid #f59e0b',
                    background:
                      tickets.length === 0
                        ? 'transparent'
                        : isDark
                        ? 'rgba(245,158,11,0.16)'
                        : '#fffbeb',
                    color:
                      tickets.length === 0
                        ? textSub
                        : isDark
                        ? '#fcd34d'
                        : '#b45309',
                    fontWeight: 800,
                    fontSize: '12px',
                    cursor: tickets.length === 0 || resettingRaffle ? 'not-allowed' : 'pointer',
                    opacity: tickets.length === 0 ? 0.6 : 1,
                  }}
                >
                  {resettingRaffle ? '⏳ Limpiando...' : '🔄 Reiniciar Boletas'}
                </button>
              </div>
            </div>

            {resetToast && (
              <div
                style={{
                  padding: '9px 12px',
                  borderRadius: '10px',
                  background: isDark ? 'rgba(16,185,129,0.2)' : '#ecfdf5',
                  border: '1.5px solid #10b981',
                  color: isDark ? '#6ee7b7' : '#065f46',
                  fontSize: '12px',
                  fontWeight: 800,
                }}
              >
                {resetToast}
              </div>
            )}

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

            {/* Formulario realista de registro para emitir el tiquete oficial */}
            <form onSubmit={handleClaimTickets} style={{ display: 'flex', flexDirection: 'column', gap: '9px', marginTop: '4px' }}>
              <div style={{ display: 'grid', gridTemplateColumns: '1.2fr 0.8fr', gap: '8px' }}>
                <input
                  type="text"
                  required
                  maxLength={50}
                  value={buyerName}
                  onChange={(e) => setBuyerName(e.target.value)}
                  placeholder="Nombre completo *"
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
                  type="text"
                  maxLength={25}
                  value={buyerDocument}
                  onChange={(e) => setBuyerDocument(e.target.value)}
                  placeholder="Cédula C.C."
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
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 0.85fr', gap: '8px' }}>
                <input
                  type="tel"
                  maxLength={20}
                  value={buyerPhone}
                  onChange={(e) => setBuyerPhone(e.target.value)}
                  placeholder="Celular / WhatsApp"
                  style={{
                    width: '100%',
                    padding: '10px 11px',
                    borderRadius: '11px',
                    background: inputBg,
                    color: textMain,
                    border: `1px solid ${border}`,
                    fontSize: '13.5px',
                    outline: 'none',
                    boxSizing: 'border-box',
                  }}
                />
                <input
                  type="email"
                  maxLength={70}
                  value={buyerEmail}
                  onChange={(e) => setBuyerEmail(e.target.value)}
                  placeholder="Correo electrónico"
                  style={{
                    width: '100%',
                    padding: '10px 11px',
                    borderRadius: '11px',
                    background: inputBg,
                    color: textMain,
                    border: `1px solid ${border}`,
                    fontSize: '13.5px',
                    outline: 'none',
                    boxSizing: 'border-box',
                  }}
                />
                <input
                  type="text"
                  maxLength={35}
                  value={buyerCity}
                  onChange={(e) => setBuyerCity(e.target.value)}
                  placeholder="Ciudad"
                  style={{
                    width: '100%',
                    padding: '10px 11px',
                    borderRadius: '11px',
                    background: inputBg,
                    color: textMain,
                    border: `1px solid ${border}`,
                    fontSize: '13.5px',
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
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap', marginBottom: '10px' }}>
            <div style={{ fontSize: '14px', fontWeight: 900 }}>
              👥 Participantes Registrados en Vivo ({tickets.length})
            </div>
            {tickets.length > 0 && (
              <button
                type="button"
                disabled={resettingRaffle}
                onClick={() => handleResetDemo(0)}
                style={{
                  padding: '6px 11px',
                  borderRadius: '9px',
                  border: '1px solid rgba(245,158,11,0.55)',
                  background: isDark ? 'rgba(245,158,11,0.14)' : '#fffbeb',
                  color: isDark ? '#fcd34d' : '#b45309',
                  fontWeight: 800,
                  fontSize: '11.5px',
                  cursor: 'pointer',
                }}
              >
                {resettingRaffle ? '⏳ Reiniciando...' : '🗑️ Limpiar y Reiniciar Boletas'}
              </button>
            )}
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

      {/* 🎫 MODAL DE TIQUETE DIGITAL OFICIAL (CON FOTO Y NOMBRE DEL ARTÍCULO QUE SE JUEGA) */}
      {showTicketModal && claimSuccess && (
        <div
          onClick={() => setShowTicketModal(false)}
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 9999,
            background: 'rgba(2, 6, 23, 0.86)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '14px',
            overflowY: 'auto',
          }}
        >
          <div
            className="eg-ticket-black-ink"
            onClick={(e) => e.stopPropagation()}
            style={{
              width: '100%',
              maxWidth: '430px',
              background: '#fffdf5',
              color: '#000000',
              WebkitTextFillColor: '#000000',
              borderRadius: '20px',
              overflow: 'hidden',
              boxShadow: '0 25px 60px rgba(0,0,0,0.65)',
              border:
                revealedWinner && claimSuccess.numbers.includes(revealedWinner.number)
                  ? '3px solid #f5b82e'
                  : '2px solid #0f172a',
              margin: 'auto',
            }}
          >
            {/* Cabecera del Tiquete Oficial */}
            <div
              className="eg-ticket-keep-white"
              style={{
                background:
                  revealedWinner && claimSuccess.numbers.includes(revealedWinner.number)
                    ? 'linear-gradient(135deg, #92400e 0%, #d97706 100%)'
                    : 'linear-gradient(135deg, #090d16 0%, #0f172a 100%)',
                color: '#ffffff',
                padding: '14px 16px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '8px',
                borderBottom: '3px solid #f5b82e',
              }}
            >
              <div>
                <div className="eg-ticket-keep-gold" style={{ fontSize: '10.5px', fontWeight: 900, letterSpacing: '0.07em', color: '#fde047' }}>
                  {revealedWinner && claimSuccess.numbers.includes(revealedWinner.number)
                    ? '🏆 ¡BOLETA GANADORA OFICIAL ADJUDICADA!'
                    : '★ EL GANADOR S.A.S. · TIQUETE OFICIAL ★'}
                </div>
                <div style={{ fontSize: '13.5px', fontWeight: 900, marginTop: '2px' }}>
                  {raffle.merchant} · {raffle.city}
                </div>
                <div style={{ fontSize: '10px', opacity: 0.85, marginTop: '1px' }}>
                  NIT: 901.842.109-4 · Folio DEMO-{raffle.id.slice(-4).toUpperCase()}-R{raffle.round || 1}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowTicketModal(false)}
                aria-label="Cerrar tiquete"
                style={{
                  background: 'rgba(255,255,255,0.2)',
                  color: '#ffffff',
                  border: 'none',
                  borderRadius: '999px',
                  width: '32px',
                  height: '32px',
                  fontSize: '16px',
                  fontWeight: 900,
                  cursor: 'pointer',
                  flexShrink: 0,
                }}
              >
                ✕
              </button>
            </div>

            {/* Cuerpo del Tiquete en TINTA NEGRA PURA (#000000) sobre papel térmico crema */}
            <div style={{ padding: '14px 15px', display: 'flex', flexDirection: 'column', gap: '11px', background: '#fffdf5' }}>
              {/* 1. ARTÍCULO QUE SE ESTÁ JUGANDO */}
              <div
                style={{
                  borderRadius: '12px',
                  border: '1.5px solid #0f172a',
                  background: '#ffffff',
                  overflow: 'hidden',
                }}
              >
                <div
                  className="eg-ticket-keep-white"
                  style={{
                    background: '#0f172a',
                    color: '#ffffff',
                    fontSize: '10.5px',
                    fontWeight: 900,
                    padding: '5px 10px',
                    letterSpacing: '0.06em',
                    textTransform: 'uppercase',
                  }}
                >
                  🎁 1. ARTÍCULO QUE SE ESTÁ JUGANDO
                </div>
                <img
                  src={raffle.image}
                  alt={raffle.title}
                  style={{ width: '100%', height: '148px', objectFit: 'cover', display: 'block', borderBottom: '1px solid #cbd5e1' }}
                />
                <div style={{ padding: '9px 11px', background: '#ffffff' }}>
                  <div style={{ fontSize: '15.5px', fontWeight: 950, color: '#000000', WebkitTextFillColor: '#000000', lineHeight: 1.25 }}>
                    {raffle.title}
                  </div>
                  {raffle.description && (
                    <p style={{ margin: '4px 0 0', fontSize: '11px', color: '#000000', WebkitTextFillColor: '#000000', lineHeight: 1.35 }}>
                      {raffle.description}
                    </p>
                  )}
                </div>
              </div>

              {/* 2. NÚMERO(S) OFICIAL(ES) DE BOLETA */}
              <div
                style={{
                  borderRadius: '12px',
                  background: '#fefce8',
                  border: '2px dashed #000000',
                  padding: '10px 12px',
                  textAlign: 'center',
                }}
              >
                <div style={{ fontSize: '10px', fontWeight: 900, color: '#000000', WebkitTextFillColor: '#000000', letterSpacing: '0.06em' }}>
                  BOLETA OFICIAL ASIGNADA · SERIE DEL 01 AL {totalTickets} ({totalTickets} BOLETAS)
                </div>
                <div style={{ fontSize: '30px', fontWeight: 950, color: '#000000', WebkitTextFillColor: '#000000', margin: '3px 0', letterSpacing: '0.04em' }}>
                  {claimSuccess.numbers.map((n) => `#${String(n).padStart(2, '0')}`).join('  ·  ')}
                </div>
                <div style={{ fontSize: '11px', fontWeight: 900, color: '#000000', WebkitTextFillColor: '#000000', textTransform: 'uppercase' }}>
                  {claimSuccess.numbers.map((n) => numberToSpanishWords(String(n).padStart(2, '0'))).join(' · ')}
                </div>
                <div style={{ fontSize: '11.5px', fontWeight: 800, color: '#000000', WebkitTextFillColor: '#000000', marginTop: '4px' }}>
                  Valor unitario: {raffle.priceCop} COP · Total ({claimSuccess.numbers.length}): $ {(claimSuccess.numbers.length * raffle.ticketPrice).toLocaleString('es-CO')} COP
                </div>
              </div>

              {/* 3. DATOS DEL COMPRADOR (REALES, IDÉNTICOS AL REGISTRO Y EN TINTA NEGRA) */}
              <div
                style={{
                  borderRadius: '12px',
                  border: '1.5px solid #0f172a',
                  background: '#ffffff',
                  padding: '10px 11px',
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    borderBottom: '1px dashed #94a3b8',
                    paddingBottom: '6px',
                    marginBottom: '8px',
                    fontSize: '11px',
                    fontWeight: 900,
                    color: '#000000',
                    WebkitTextFillColor: '#000000',
                  }}
                >
                  <span>2. DATOS DEL COMPRADOR</span>
                  <span>✅ TITULAR REGISTRADO</span>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '7px 10px', fontSize: '11.5px' }}>
                  <div>
                    <div style={{ fontSize: '10px', fontWeight: 700, opacity: 0.72 }}>Comprador</div>
                    <strong style={{ fontSize: '12px', fontWeight: 900 }}>{claimSuccess.buyerName}</strong>
                  </div>
                  <div>
                    <div style={{ fontSize: '10px', fontWeight: 700, opacity: 0.72 }}>Documento C.C.</div>
                    <strong style={{ fontSize: '12px', fontWeight: 900 }}>
                      {claimSuccess.buyerDocument
                        ? claimSuccess.buyerDocument.toUpperCase().startsWith('C.C.')
                          ? claimSuccess.buyerDocument
                          : `C.C. ${claimSuccess.buyerDocument}`
                        : 'C.C. Registrada en Sala'}
                    </strong>
                  </div>
                  <div>
                    <div style={{ fontSize: '10px', fontWeight: 700, opacity: 0.72 }}>Celular / WhatsApp</div>
                    <strong style={{ fontSize: '12px', fontWeight: 900 }}>
                      {claimSuccess.buyerPhone || 'Verificado en vivo'}
                    </strong>
                  </div>
                  <div>
                    <div style={{ fontSize: '10px', fontWeight: 700, opacity: 0.72 }}>Ciudad</div>
                    <strong style={{ fontSize: '12px', fontWeight: 900 }}>
                      {claimSuccess.buyerCity || raffle.city || 'Colombia'}
                    </strong>
                  </div>
                  <div style={{ gridColumn: '1 / -1' }}>
                    <div style={{ fontSize: '10px', fontWeight: 700, opacity: 0.72 }}>Correo electrónico</div>
                    <strong style={{ fontSize: '12px', fontWeight: 900, wordBreak: 'break-all' }}>
                      {claimSuccess.buyerEmail || `${claimSuccess.buyerName.toLowerCase().replace(/[^a-z0-9]+/g, '.').slice(0, 16)}@elganador.co`}
                    </strong>
                  </div>
                  <div>
                    <div style={{ fontSize: '10px', fontWeight: 700, opacity: 0.72 }}>Fecha de Emisión</div>
                    <strong style={{ fontSize: '11px', fontWeight: 800 }}>
                      {claimSuccess.createdAt || new Date().toLocaleString('es-CO')}
                    </strong>
                  </div>
                  <div>
                    <div style={{ fontSize: '10px', fontWeight: 700, opacity: 0.72 }}>Medio / Modalidad</div>
                    <strong style={{ fontSize: '11px', fontWeight: 800 }}>
                      Simulación Demo · Sin Cobro
                    </strong>
                  </div>
                </div>
              </div>

              {/* 4. CÓDIGO DE BARRAS + QR + SELLO SHA-256 */}
              <div
                style={{
                  borderRadius: '12px',
                  border: '1px solid #cbd5e1',
                  background: '#ffffff',
                  padding: '9px 10px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '7px',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                  <div
                    style={{ flex: 1, overflow: 'hidden' }}
                    dangerouslySetInnerHTML={{
                      __html: generateBarcodeSvg(
                        `DEMO-${raffle.id.slice(-4).toUpperCase()}-R${raffle.round || 1}-${claimSuccess.numbers[0] || 1}`,
                        240,
                        48
                      ),
                    }}
                  />
                  <img
                    src={`https://api.qrserver.com/v1/create-qr-code/?size=110x110&data=${encodeURIComponent(shareUrl)}`}
                    alt="QR de verificación del tiquete"
                    style={{ width: '66px', height: '66px', borderRadius: '6px', border: '1px solid #0f172a', flexShrink: 0 }}
                  />
                </div>
                <div style={{ fontSize: '10px', wordBreak: 'break-all', borderTop: '1px dashed #cbd5e1', paddingTop: '6px' }}>
                  <strong>🔒 Sello SHA-256: </strong>
                  <code>{claimSuccess.hash}</code>
                </div>
              </div>

              {/* ACCIONES DEL INVERSIONISTA DESDE EL CELULAR */}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
                <button
                  type="button"
                  className="eg-ticket-keep-white"
                  disabled={downloadingTicket}
                  onClick={handleDownloadTicketPng}
                  style={{
                    padding: '11px 10px',
                    borderRadius: '11px',
                    border: 'none',
                    background: '#0f172a',
                    color: '#ffffff',
                    fontWeight: 900,
                    fontSize: '12px',
                    cursor: 'pointer',
                  }}
                >
                  {downloadingTicket ? '⏳ Generando...' : '📥 Guardar Tiquete'}
                </button>
                <button
                  type="button"
                  className="eg-ticket-keep-white"
                  onClick={handleShareMyTicketWhatsapp}
                  style={{
                    padding: '11px 10px',
                    borderRadius: '11px',
                    border: 'none',
                    background: '#16a34a',
                    color: '#ffffff',
                    fontWeight: 900,
                    fontSize: '12px',
                    cursor: 'pointer',
                  }}
                >
                  💬 Enviar WhatsApp
                </button>
              </div>

              <Link
                href={`/sorteo-en-vivo?demoRaffle=${encodeURIComponent(raffle.id)}`}
                className="eg-ticket-keep-white"
                style={{
                  display: 'block',
                  width: '100%',
                  textAlign: 'center',
                  padding: '12px',
                  borderRadius: '12px',
                  background: 'linear-gradient(135deg, #ef4444 0%, #dc2626 100%)',
                  color: '#ffffff',
                  fontWeight: 900,
                  fontSize: '13px',
                  textDecoration: 'none',
                  boxSizing: 'border-box',
                }}
              >
                🎱 Ir a Nuestra Balotera 3D en Vivo →
              </Link>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
