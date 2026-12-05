'use client';

import React, { useState, useRef } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useTheme } from '@/context/ThemeContext';

async function compressPrizePhoto(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const rawUrl = typeof reader.result === 'string' ? reader.result : '';
      if (!rawUrl) {
        reject(new Error('No se pudo leer la imagen.'));
        return;
      }
      const img = new Image();
      img.onload = () => {
        try {
          const maxDim = 1080;
          let w = img.naturalWidth || img.width;
          let h = img.naturalHeight || img.height;
          if (w > maxDim || h > maxDim) {
            const ratio = Math.min(maxDim / w, maxDim / h);
            w = Math.max(1, Math.round(w * ratio));
            h = Math.max(1, Math.round(h * ratio));
          }
          const canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            resolve(rawUrl);
            return;
          }
          ctx.drawImage(img, 0, 0, w, h);
          resolve(canvas.toDataURL('image/jpeg', 0.8));
        } catch {
          resolve(rawUrl);
        }
      };
      img.onerror = () => resolve(rawUrl);
      img.src = rawUrl;
    };
    reader.onerror = () => reject(new Error('No se pudo cargar la foto.'));
    reader.readAsDataURL(file);
  });
}

export default function SubirRifaDemoPage() {
  const router = useRouter();
  const { theme } = useTheme();
  const isDark = theme === 'dark';

  const cameraRef = useRef<HTMLInputElement | null>(null);
  const galleryRef = useRef<HTMLInputElement | null>(null);

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [merchant, setMerchant] = useState('El Ganador · Demo Oficial');
  const [city, setCity] = useState('Colombia');
  const [ticketPrice, setTicketPrice] = useState<number>(10000);
  const [totalTickets, setTotalTickets] = useState<number>(100);
  const [timerMinutes, setTimerMinutes] = useState<number>(5);
  const [photoUrl, setPhotoUrl] = useState<string>('');
  const [photoLoading, setPhotoLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const handlePhotoSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setErrorMsg('');
    setPhotoLoading(true);
    try {
      const compressed = await compressPrizePhoto(file);
      setPhotoUrl(compressed);
    } catch {
      setErrorMsg('No pudimos procesar esa foto. Intenta tomarla o seleccionarla nuevamente.');
    } finally {
      setPhotoLoading(false);
    }
  };

  const handlePublish = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    if (title.trim().length < 3) {
      setErrorMsg('Escribe el nombre del premio (mínimo 3 caracteres).');
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch('/api/demo-raffle', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: title.trim(),
          description: description.trim() || `Sorteo interactivo demo de 1 a ${totalTickets} boletas verificables con SHA-256.`,
          merchant: merchant.trim() || 'El Ganador · Demo Oficial',
          city: city.trim() || 'Colombia',
          ticketPrice,
          totalTickets,
          timerMinutes,
          imageUrl: photoUrl || '/galeria-premios-el-ganador-realista.jpg',
        }),
      });

      const data = await res.json();
      if (!res.ok || !data?.raffle?.id) {
        setErrorMsg(data.error || 'No pudimos publicar la rifa. Inténtalo nuevamente.');
        setSubmitting(false);
        return;
      }

      // Sincronizar también en vitrina local para aparición instantánea
      try {
        const raw = localStorage.getItem('elganador_custom_raffles');
        const list = raw ? JSON.parse(raw) : [];
        const newEntry = {
          id: data.raffle.id,
          title: data.raffle.title,
          merchant: data.raffle.merchant,
          city: data.raffle.city,
          priceCop: data.raffle.priceCop,
          soldPercent: 0,
          timeLabel: '🔴 En Vivo Hoy (Demo)',
          category: 'tech',
          image: data.raffle.image,
          stage: 'closing_soon',
          description: data.raffle.description,
          ballotGrid: data.raffle.totalTickets,
          sharePath: `/rifa/${data.raffle.id}`,
          isLiveDemoRoom: true,
        };
        localStorage.setItem('elganador_custom_raffles', JSON.stringify([newEntry, ...list].slice(0, 12)));
        window.dispatchEvent(new Event('elganador_raffles_updated'));
      } catch {}

      router.push(`/rifa/${data.raffle.id}?creador=1`);
    } catch {
      setErrorMsg('Error de conexión al publicar la rifa.');
      setSubmitting(false);
    }
  };

  const bg = isDark ? '#070b14' : '#f8fafc';
  const cardBg = isDark ? '#111827' : '#ffffff';
  const border = isDark ? 'rgba(255,255,255,0.12)' : '#e2e8f0';
  const textMain = isDark ? '#ffffff' : '#0f172a';
  const textSub = isDark ? '#94a3b8' : '#475569';
  const inputBg = isDark ? '#1e293b' : '#f8fafc';

  return (
    <div style={{ minHeight: '100dvh', background: bg, color: textMain, paddingBottom: '48px' }}>
      {/* Cabecera Sólida */}
      <header
        style={{
          position: 'sticky',
          top: 0,
          zIndex: 50,
          background: isDark ? '#000000' : '#ffffff',
          borderBottom: `1px solid ${border}`,
          padding: 'calc(env(safe-area-inset-top, 0px) + 12px) 16px 12px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '10px',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <Link
            href="/"
            style={{ color: '#007AFF', fontWeight: 900, fontSize: '20px', textDecoration: 'none', padding: '2px 6px' }}
          >
            ←
          </Link>
          <div>
            <div style={{ fontSize: '15px', fontWeight: 900, color: textMain }}>
              🚀 Subir Rifa en Vivo (1 a 100)
            </div>
            <small style={{ fontSize: '11px', color: '#007AFF', fontWeight: 700 }}>
              Prueba de Oro · Crea, pasa el link y juega en vivo al instante
            </small>
          </div>
        </div>
        <span
          style={{
            padding: '4px 10px',
            borderRadius: '999px',
            background: isDark ? 'rgba(245,158,11,0.2)' : '#fef3c7',
            color: isDark ? '#fcd34d' : '#92400e',
            fontSize: '10.5px',
            fontWeight: 800,
          }}
        >
          🧪 DEMO
        </span>
      </header>

      <main style={{ maxWidth: '540px', margin: '0 auto', padding: '16px' }}>
        <form
          onSubmit={handlePublish}
          style={{
            background: cardBg,
            borderRadius: '20px',
            border: `1px solid ${border}`,
            padding: '18px',
            display: 'flex',
            flexDirection: 'column',
            gap: '14px',
            boxShadow: isDark ? '0 18px 40px rgba(0,0,0,0.5)' : '0 10px 30px rgba(15,23,42,0.06)',
          }}
        >
          {/* 1. FOTO DEL PREMIO (CÁMARA + GALERÍA) */}
          <div>
            <label style={{ display: 'block', fontSize: '12.5px', fontWeight: 900, marginBottom: '8px', color: textMain }}>
              1. Foto del Premio (Cámara o Galería)
            </label>

            <input
              ref={cameraRef}
              type="file"
              accept="image/*"
              capture="environment"
              style={{ display: 'none' }}
              onChange={handlePhotoSelect}
            />
            <input
              ref={galleryRef}
              type="file"
              accept="image/*"
              style={{ display: 'none' }}
              onChange={handlePhotoSelect}
            />

            <div
              style={{
                position: 'relative',
                width: '100%',
                height: '220px',
                borderRadius: '16px',
                overflow: 'hidden',
                background: isDark ? '#0f172a' : '#f1f5f9',
                border: `2px dashed ${photoUrl ? '#007AFF' : border}`,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                marginBottom: '10px',
              }}
            >
              {photoLoading ? (
                <div style={{ fontWeight: 800, color: '#007AFF', fontSize: '13px' }}>⏳ Optimizando foto HD...</div>
              ) : photoUrl ? (
                <>
                  <img
                    src={photoUrl}
                    alt="Foto del premio"
                    style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                  />
                  <button
                    type="button"
                    onClick={() => setPhotoUrl('')}
                    style={{
                      position: 'absolute',
                      top: '10px',
                      right: '10px',
                      background: 'rgba(0,0,0,0.72)',
                      color: '#ffffff',
                      border: 'none',
                      borderRadius: '999px',
                      padding: '5px 10px',
                      fontSize: '11px',
                      fontWeight: 800,
                      cursor: 'pointer',
                    }}
                  >
                    ✕ Quitar
                  </button>
                </>
              ) : (
                <div style={{ textAlign: 'center', padding: '16px', color: textSub }}>
                  <div style={{ fontSize: '34px', marginBottom: '6px' }}>📸</div>
                  <div style={{ fontSize: '13px', fontWeight: 800, color: textMain }}>
                    Toma una foto real del premio ahora
                  </div>
                  <small style={{ fontSize: '11.5px' }}>
                    O selecciona una foto desde tu galería (si no subes foto se usa la oficial)
                  </small>
                </div>
              )}
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
              <button
                type="button"
                onClick={() => cameraRef.current?.click()}
                style={{
                  padding: '11px 12px',
                  borderRadius: '12px',
                  border: 'none',
                  background: 'linear-gradient(135deg, #007AFF 0%, #0284c7 100%)',
                  color: '#ffffff',
                  fontWeight: 800,
                  fontSize: '13px',
                  cursor: 'pointer',
                }}
              >
                📷 Tomar Foto
              </button>
              <button
                type="button"
                onClick={() => galleryRef.current?.click()}
                style={{
                  padding: '11px 12px',
                  borderRadius: '12px',
                  border: `1.5px solid #007AFF`,
                  background: isDark ? 'rgba(0,122,255,0.12)' : '#eff6ff',
                  color: isDark ? '#38bdf8' : '#0369a1',
                  fontWeight: 800,
                  fontSize: '13px',
                  cursor: 'pointer',
                }}
              >
                🖼️ Galería
              </button>
            </div>
          </div>

          {/* 2. DATOS DEL PREMIO */}
          <div>
            <label style={{ display: 'block', fontSize: '12.5px', fontWeight: 900, marginBottom: '5px', color: textMain }}>
              2. Nombre del Premio *
            </label>
            <input
              type="text"
              required
              maxLength={90}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Ej: iPhone 16 Pro · Prueba Inversionistas"
              style={{
                width: '100%',
                padding: '12px 14px',
                borderRadius: '12px',
                background: inputBg,
                color: textMain,
                border: `1px solid ${border}`,
                fontSize: '15px',
                fontWeight: 700,
                outline: 'none',
                boxSizing: 'border-box',
              }}
            />
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1.2fr 0.8fr', gap: '10px' }}>
            <div>
              <label style={{ display: 'block', fontSize: '12px', fontWeight: 800, marginBottom: '4px', color: textSub }}>
                Comercio / Organizador
              </label>
              <input
                type="text"
                maxLength={50}
                value={merchant}
                onChange={(e) => setMerchant(e.target.value)}
                style={{
                  width: '100%',
                  padding: '10px 12px',
                  borderRadius: '10px',
                  background: inputBg,
                  color: textMain,
                  border: `1px solid ${border}`,
                  fontSize: '14px',
                  fontWeight: 600,
                  outline: 'none',
                  boxSizing: 'border-box',
                }}
              />
            </div>
            <div>
              <label style={{ display: 'block', fontSize: '12px', fontWeight: 800, marginBottom: '4px', color: textSub }}>
                Ciudad
              </label>
              <input
                type="text"
                maxLength={35}
                value={city}
                onChange={(e) => setCity(e.target.value)}
                style={{
                  width: '100%',
                  padding: '10px 12px',
                  borderRadius: '10px',
                  background: inputBg,
                  color: textMain,
                  border: `1px solid ${border}`,
                  fontSize: '14px',
                  fontWeight: 600,
                  outline: 'none',
                  boxSizing: 'border-box',
                }}
              />
            </div>
          </div>

          {/* 3. CARTÓN DE 1 A 100 */}
          <div>
            <label style={{ display: 'block', fontSize: '12.5px', fontWeight: 900, marginBottom: '6px', color: textMain }}>
              3. Cantidad de Boletas del Cartón (1 a {totalTickets})
            </label>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '8px' }}>
              {[10, 25, 50, 100].map((qty) => {
                const active = totalTickets === qty;
                return (
                  <button
                    key={qty}
                    type="button"
                    onClick={() => setTotalTickets(qty)}
                    style={{
                      padding: '10px 6px',
                      borderRadius: '10px',
                      border: active ? '2px solid #007AFF' : `1px solid ${border}`,
                      background: active ? '#007AFF' : inputBg,
                      color: active ? '#ffffff' : textMain,
                      fontWeight: 900,
                      fontSize: '13px',
                      cursor: 'pointer',
                    }}
                  >
                    1 – {qty}
                  </button>
                );
              })}
            </div>
          </div>

          {/* 4. VALOR DEMO DE LA BOLETA */}
          <div>
            <label style={{ display: 'block', fontSize: '12.5px', fontWeight: 900, marginBottom: '6px', color: textMain }}>
              4. Valor Simbólico por Boleta (COP)
            </label>
            <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', marginBottom: '8px' }}>
              {[5000, 10000, 20000, 50000].map((p) => {
                const active = ticketPrice === p;
                return (
                  <button
                    key={p}
                    type="button"
                    onClick={() => setTicketPrice(p)}
                    style={{
                      padding: '6px 12px',
                      borderRadius: '999px',
                      border: active ? '1.5px solid #10b981' : `1px solid ${border}`,
                      background: active ? '#10b981' : 'transparent',
                      color: active ? '#ffffff' : textSub,
                      fontWeight: 800,
                      fontSize: '12px',
                      cursor: 'pointer',
                    }}
                  >
                    ${p.toLocaleString('es-CO')}
                  </button>
                );
              })}
            </div>
            <input
              type="number"
              min={1000}
              step={1000}
              value={ticketPrice}
              onChange={(e) => setTicketPrice(Math.max(1000, Number(e.target.value) || 1000))}
              style={{
                width: '100%',
                padding: '10px 12px',
                borderRadius: '10px',
                background: inputBg,
                color: textMain,
                border: `1px solid ${border}`,
                fontSize: '15px',
                fontWeight: 800,
                outline: 'none',
                boxSizing: 'border-box',
              }}
            />
          </div>

          {/* 5. TEMPORIZADOR SINCRONIZADO PARA SORTEO AUTOMÁTICO (MÁX. 10 MIN) */}
          <div>
            <label style={{ display: 'block', fontSize: '12.5px', fontWeight: 900, marginBottom: '6px', color: textMain }}>
              5. Temporizador de Juego Automático (1 a 10 min)
            </label>
            <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', marginBottom: '6px' }}>
              {[
                { mins: 0, label: 'Manual' },
                { mins: 1, label: '⚡ 1 min' },
                { mins: 2, label: '2 min' },
                { mins: 3, label: '3 min' },
                { mins: 5, label: '⏱️ 5 min' },
                { mins: 7, label: '7 min' },
                { mins: 10, label: '10 min (Máx)' },
              ].map((opt) => {
                const active = timerMinutes === opt.mins;
                return (
                  <button
                    key={opt.mins}
                    type="button"
                    onClick={() => setTimerMinutes(opt.mins)}
                    style={{
                      padding: '7px 12px',
                      borderRadius: '999px',
                      border: active ? '1.5px solid #f59e0b' : `1px solid ${border}`,
                      background: active ? 'linear-gradient(135deg, #f59e0b 0%, #ef4444 100%)' : 'transparent',
                      color: active ? '#ffffff' : textSub,
                      fontWeight: 800,
                      fontSize: '12px',
                      cursor: 'pointer',
                    }}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
            <small style={{ fontSize: '11px', color: textSub, lineHeight: 1.4, display: 'block' }}>
              {timerMinutes > 0
                ? `Al cumplirse ${timerMinutes} min, la Balotera 3D se abrirá y jugará automáticamente al mismo tiempo en todos los celulares conectados.`
                : 'Sin cuenta regresiva automática: tú inicias el temporizador o la Balotera cuando quieras.'}
            </small>
          </div>

          <div>
            <label style={{ display: 'block', fontSize: '12px', fontWeight: 800, marginBottom: '4px', color: textSub }}>
              Descripción breve (Opcional)
            </label>
            <textarea
              rows={2}
              maxLength={280}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Ej: Sorteo en vivo durante nuestra reunión de demostración..."
              style={{
                width: '100%',
                padding: '10px 12px',
                borderRadius: '10px',
                background: inputBg,
                color: textMain,
                border: `1px solid ${border}`,
                fontSize: '14px',
                outline: 'none',
                resize: 'vertical',
                boxSizing: 'border-box',
              }}
            />
          </div>

          {errorMsg && (
            <div
              style={{
                padding: '10px 12px',
                borderRadius: '10px',
                background: isDark ? 'rgba(239,68,68,0.18)' : '#fef2f2',
                border: '1px solid #ef4444',
                color: isDark ? '#fca5a5' : '#991b1b',
                fontSize: '12.5px',
                fontWeight: 700,
              }}
            >
              ⚠️ {errorMsg}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting || photoLoading}
            style={{
              width: '100%',
              padding: '14px 18px',
              borderRadius: '14px',
              border: 'none',
              background: 'linear-gradient(135deg, #10b981 0%, #059669 100%)',
              color: '#ffffff',
              fontSize: '15px',
              fontWeight: 900,
              cursor: submitting ? 'wait' : 'pointer',
              boxShadow: '0 8px 24px rgba(16, 185, 129, 0.35)',
              marginTop: '4px',
            }}
          >
            {submitting ? '⏳ Creando Rifa y Link...' : `🚀 Publicar Rifa (1–${totalTickets}) y Obtener Link →`}
          </button>
        </form>
      </main>
    </div>
  );
}
