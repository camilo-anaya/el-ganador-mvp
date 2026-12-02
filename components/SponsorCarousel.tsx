'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';

export interface SponsorAdItem {
  id: string;
  tag: string;
  brand: string;
  category: string;
  title: string;
  description: string;
  coupon: string;
  ctaText: string;
  ctaLink: string;
  image: string;
  badge: string;
  paid?: boolean;
  active?: boolean;
  expiresAt?: string;
}

const VIBRANT_AD_THEMES = [
  {
    bg: 'linear-gradient(135deg, #0a2540 0%, #0052cc 38%, #007AFF 72%, #0284c7 100%)',
    border: 'rgba(56, 189, 248, 0.85)',
    shadow: '0 10px 26px rgba(0, 122, 255, 0.35)',
    tagBg: 'rgba(0, 0, 0, 0.45)',
    tagBorder: 'rgba(56, 189, 248, 0.85)',
    btnBg: 'linear-gradient(135deg, #ffffff 0%, #f1f5f9 100%)',
    btnText: '#0052cc',
    couponBg: 'rgba(0, 0, 0, 0.38)',
    couponColor: '#ffffff',
  },
  {
    bg: 'linear-gradient(135deg, #9a3412 0%, #ea580c 40%, #f59e0b 100%)',
    border: 'rgba(245, 158, 11, 0.75)',
    shadow: '0 10px 24px rgba(234, 88, 12, 0.35)',
    tagBg: 'rgba(0, 0, 0, 0.35)',
    tagBorder: '#fde68a',
    btnBg: '#ffffff',
    btnText: '#9a3412',
    couponBg: 'rgba(255, 255, 255, 0.22)',
    couponColor: '#ffffff',
  },
  {
    bg: 'linear-gradient(135deg, #0369a1 0%, #0284c7 40%, #06b6d4 100%)',
    border: 'rgba(56, 189, 248, 0.75)',
    shadow: '0 10px 24px rgba(2, 132, 199, 0.35)',
    tagBg: 'rgba(0, 0, 0, 0.35)',
    tagBorder: '#a5f3fc',
    btnBg: '#ffffff',
    btnText: '#075985',
    couponBg: 'rgba(255, 255, 255, 0.22)',
    couponColor: '#ffffff',
  },
  {
    bg: 'linear-gradient(135deg, #9f1239 0%, #e11d48 40%, #fb7185 100%)',
    border: 'rgba(251, 113, 133, 0.75)',
    shadow: '0 10px 24px rgba(225, 29, 72, 0.35)',
    tagBg: 'rgba(0, 0, 0, 0.35)',
    tagBorder: '#fecdd3',
    btnBg: '#ffffff',
    btnText: '#881337',
    couponBg: 'rgba(255, 255, 255, 0.22)',
    couponColor: '#ffffff',
  },
  {
    bg: 'linear-gradient(135deg, #1e3a8a 0%, #3b82f6 40%, #8b5cf6 100%)',
    border: 'rgba(139, 92, 246, 0.75)',
    shadow: '0 10px 24px rgba(59, 130, 246, 0.35)',
    tagBg: 'rgba(0, 0, 0, 0.35)',
    tagBorder: '#c4b5fd',
    btnBg: '#ffffff',
    btnText: '#1e3a8a',
    couponBg: 'rgba(255, 255, 255, 0.22)',
    couponColor: '#ffffff',
  },
  {
    bg: 'linear-gradient(135deg, #0a0a0c 0%, #007AFF 50%, #0056b3 100%)',
    border: 'rgba(0, 122, 255, 0.75)',
    shadow: '0 10px 24px rgba(0, 122, 255, 0.35)',
    tagBg: 'rgba(0, 0, 0, 0.45)',
    tagBorder: '#38bdf8',
    btnBg: '#ffffff',
    btnText: '#007AFF',
    couponBg: 'rgba(255, 255, 255, 0.22)',
    couponColor: '#ffffff',
  },
];

interface SponsorCarouselProps {
  baseAds: SponsorAdItem[];
  followedBrands: Record<string, boolean>;
  brandFollowerCounts: Record<string, number>;
  onSelectAd: (ad: SponsorAdItem) => void;
  onToggleFollow: (brand: string) => void;
}

function SponsorCarouselInner({
  baseAds,
  followedBrands,
  brandFollowerCounts,
  onSelectAd,
  onToggleFollow,
}: SponsorCarouselProps) {
  const [currentAdIndex, setCurrentAdIndex] = useState(0);
  const [isAdPaused, setIsAdPaused] = useState(false);
  const [customBannerAds, setCustomBannerAds] = useState<SponsorAdItem[]>([]);
  const preloadedUrlsRef = useRef<Set<string>>(new Set());

  const adTouchStartX = useRef<number | null>(null);
  const adTouchStartY = useRef<number | null>(null);
  const adIsSwiping = useRef<boolean>(false);

  useEffect(() => {
    const syncAutonomousBannerAds = async () => {
      const now = Date.now();
      let localPaid: SponsorAdItem[] = [];
      try {
        const raw = localStorage.getItem('elganador_banner_ads_v1');
        if (raw) {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed)) {
            localPaid = parsed.filter(
              (ad: SponsorAdItem) =>
                ad &&
                ad.paid === true &&
                ad.active !== false &&
                (!ad.expiresAt || new Date(ad.expiresAt).getTime() > now)
            );
            if (localPaid.length !== parsed.length) {
              localStorage.setItem('elganador_banner_ads_v1', JSON.stringify(localPaid));
            }
          }
        }
      } catch {
        localPaid = [];
      }

      let serverPaid: SponsorAdItem[] = [];
      try {
        const res = await fetch('/api/banner-ads', { cache: 'no-store' });
        if (res.ok) {
          const data = await res.json();
          if (Array.isArray(data?.ads)) {
            serverPaid = data.ads.filter(
              (ad: SponsorAdItem) =>
                ad &&
                ad.paid === true &&
                ad.active !== false &&
                (!ad.expiresAt || new Date(ad.expiresAt).getTime() > now)
            );
          }
        }
      } catch {}

      const seen = new Set(serverPaid.map((a) => a.id));
      const merged = [...serverPaid, ...localPaid.filter((a) => !seen.has(a.id))];
      setCustomBannerAds(merged);
    };

    syncAutonomousBannerAds();
    window.addEventListener('storage', syncAutonomousBannerAds);
    window.addEventListener('elganador_banner_ads_updated', syncAutonomousBannerAds);
    const expiryCheck = setInterval(() => {
      if (document.visibilityState === 'visible') {
        void syncAutonomousBannerAds();
      }
    }, 60000);
    return () => {
      window.removeEventListener('storage', syncAutonomousBannerAds);
      window.removeEventListener('elganador_banner_ads_updated', syncAutonomousBannerAds);
      clearInterval(expiryCheck);
    };
  }, []);

  const activeSponsorAds = useMemo(
    () => [baseAds[0], ...customBannerAds, ...baseAds.slice(1)],
    [baseAds, customBannerAds]
  );

  const safeAdIndex = currentAdIndex % activeSponsorAds.length;
  const currentAd = activeSponsorAds[safeAdIndex] || baseAds[0];
  const currentAdTheme = VIBRANT_AD_THEMES[safeAdIndex % VIBRANT_AD_THEMES.length];

  // Auto-rotación liviana: solo cambia si la pestaña está visible y no está pausado
  useEffect(() => {
    if (isAdPaused || activeSponsorAds.length <= 1) return;
    const interval = setInterval(() => {
      if (typeof document !== 'undefined' && document.visibilityState !== 'visible') return;
      setCurrentAdIndex((prev) => (prev + 1) % activeSponsorAds.length);
    }, 4800);
    return () => clearInterval(interval);
  }, [isAdPaused, activeSponsorAds.length]);

  // Precargar únicamente el siguiente slide, una sola vez por URL (cero fugas de memoria)
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const nextAd = activeSponsorAds[(safeAdIndex + 1) % activeSponsorAds.length];
    if (nextAd?.image && !preloadedUrlsRef.current.has(nextAd.image)) {
      preloadedUrlsRef.current.add(nextAd.image);
      const img = new Image();
      img.decoding = 'async';
      img.src = nextAd.image;
    }
  }, [safeAdIndex, activeSponsorAds]);

  const handlePrevAd = (e?: React.MouseEvent | React.TouchEvent) => {
    if (e) e.stopPropagation();
    setCurrentAdIndex((prev) => (prev - 1 + activeSponsorAds.length) % activeSponsorAds.length);
  };

  const handleNextAd = (e?: React.MouseEvent | React.TouchEvent) => {
    if (e) e.stopPropagation();
    setCurrentAdIndex((prev) => (prev + 1) % activeSponsorAds.length);
  };

  const handleAdTouchStart = (e: React.TouchEvent) => {
    setIsAdPaused(true);
    adTouchStartX.current = e.touches[0].clientX;
    adTouchStartY.current = e.touches[0].clientY;
    adIsSwiping.current = false;
  };

  const handleAdTouchEnd = (e: React.TouchEvent) => {
    setIsAdPaused(false);
    if (adTouchStartX.current === null) return;
    const touchEndX = e.changedTouches[0].clientX;
    const touchEndY = e.changedTouches[0].clientY;
    const deltaX = touchEndX - adTouchStartX.current;
    const deltaY = Math.abs(touchEndY - (adTouchStartY.current ?? touchEndY));
    if (Math.abs(deltaX) > 38 && Math.abs(deltaX) > deltaY) {
      adIsSwiping.current = true;
      if (deltaX < 0) {
        setCurrentAdIndex((prev) => (prev + 1) % activeSponsorAds.length);
      } else {
        setCurrentAdIndex((prev) => (prev - 1 + activeSponsorAds.length) % activeSponsorAds.length);
      }
    }
    adTouchStartX.current = null;
    adTouchStartY.current = null;
  };

  const isOfficial = currentAd.id === 'ad-el-ganador-oficial';

  return (
    <section
      id="estacion-patrocinadores"
      className="official-ad-showcase vibrant-sponsor-banner"
      aria-label="Carrusel Publicitario de Patrocinadores"
      style={
        {
          ['--ad-vibrant-bg' as string]: currentAdTheme.bg,
          ['--ad-vibrant-border' as string]: currentAdTheme.border,
          ['--ad-vibrant-shadow' as string]: currentAdTheme.shadow,
          background: currentAdTheme.bg,
          borderColor: currentAdTheme.border,
          boxShadow: currentAdTheme.shadow,
          cursor: 'pointer',
          transition: 'background 0.45s ease, border-color 0.45s ease',
          margin: '8px 0 14px 0',
          width: '100%',
          touchAction: 'pan-y',
        } as React.CSSProperties
      }
      onClick={() => {
        if (adIsSwiping.current) {
          adIsSwiping.current = false;
          return;
        }
        onSelectAd(currentAd);
      }}
      onMouseEnter={() => setIsAdPaused(true)}
      onMouseLeave={() => setIsAdPaused(false)}
      onTouchStart={handleAdTouchStart}
      onTouchEnd={handleAdTouchEnd}
    >
      <div
        className="carousel-ad-wrapper"
        style={{
          padding: '0 0 14px 0',
          width: '100%',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          boxSizing: 'border-box',
        }}
      >
        <div
          className="official-ad-content"
          style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            textAlign: 'center',
            gap: '8px',
            width: '100%',
          }}
        >
          {/* FOTO ÚNICA ACTIVA EN GPU (Cero pilas de 6 imágenes simultáneas en RAM Android) */}
          <div
            className="official-ad-media"
            style={{
              position: 'relative',
              width: '100%',
              height: '255px',
              borderRadius: '0px',
              overflow: 'hidden',
              background: '#000000',
              margin: '0',
            }}
          >
            <div
              key={currentAd.id}
              className={`official-ad-slide ${isOfficial ? 'is-official-brand' : ''}`}
              style={{
                position: 'absolute',
                inset: 0,
                background: isOfficial ? '#000000' : '#0a0a0c',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                overflow: 'hidden',
              }}
            >
              <img
                src={currentAd.image}
                alt={currentAd.brand}
                loading="eager"
                decoding="async"
                style={{
                  width: '100%',
                  height: '100%',
                  objectFit: isOfficial ? 'contain' : 'cover',
                  borderRadius: '0px',
                  background: 'transparent',
                  padding: isOfficial ? '8px 14px' : '0',
                }}
              />
            </div>

            {/* BADGE FLOTANTE DE PATROCINADOR VIP (Sin backdrop-filter costoso) */}
            <div
              style={{
                position: 'absolute',
                top: '10px',
                left: '10px',
                zIndex: 25,
                background: 'rgba(5, 7, 10, 0.92)',
                border: '1px solid rgba(255, 215, 0, 0.65)',
                color: '#ffd700',
                fontSize: '11px',
                fontWeight: 900,
                padding: '4px 10px',
                borderRadius: '8px',
                display: 'flex',
                alignItems: 'center',
                gap: '5px',
                letterSpacing: '0.35px',
                pointerEvents: 'none',
              }}
            >
              🔥 PATROCINADOR VIP
            </div>
          </div>

          <div
            className="official-ad-text"
            style={{
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              textAlign: 'center',
              gap: '4px',
              width: '100%',
              padding: '14px 14px 2px 14px',
              boxSizing: 'border-box',
            }}
          >
            <div className="ad-pill-and-counter" style={{ marginBottom: '1px' }}>
              <span
                className="official-ad-pill"
                style={{
                  background: currentAdTheme.tagBg,
                  border: `1px solid ${currentAdTheme.tagBorder}`,
                  color: '#ffffff',
                  fontSize: '0.68rem',
                  padding: '2px 10px',
                  borderRadius: '999px',
                  fontWeight: 800,
                }}
              >
                {currentAd.tag}
              </span>
            </div>

            <h3
              style={{
                fontSize: '1.02rem',
                fontWeight: 900,
                margin: '1px 0',
                lineHeight: 1.2,
                textAlign: 'center',
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                maxWidth: '100%',
                color: '#ffffff',
                letterSpacing: '-0.2px',
              }}
            >
              {currentAd.title}
            </h3>

            <p
              style={{
                fontSize: '0.74rem',
                lineHeight: 1.35,
                margin: 0,
                textAlign: 'center',
                height: '2.6em',
                display: '-webkit-box',
                WebkitLineClamp: 2,
                WebkitBoxOrient: 'vertical',
                overflow: 'hidden',
                opacity: 0.95,
                color: '#ffffff',
                maxWidth: '92%',
              }}
            >
              {currentAd.description}
            </p>

            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px', margin: '3px 0' }}>
              <span
                suppressHydrationWarning
                style={{
                  fontSize: '0.7rem',
                  color: '#ffffff',
                  background: 'rgba(0,0,0,0.35)',
                  padding: '2px 8px',
                  borderRadius: '6px',
                  fontWeight: 700,
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '4px',
                }}
              >
                👥 {(brandFollowerCounts[currentAd.brand] || 1580).toLocaleString()} pendientes
              </span>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onToggleFollow(currentAd.brand);
                }}
                style={{
                  padding: '2px 8px',
                  borderRadius: '6px',
                  border: '1px solid #ffffff',
                  background: followedBrands[currentAd.brand] ? '#10b981' : 'rgba(255,255,255,0.22)',
                  color: '#ffffff',
                  fontSize: '0.7rem',
                  fontWeight: 800,
                  cursor: 'pointer',
                }}
                title="Seguir empresa para recibir alertas de sus rifas y descuentos"
              >
                {followedBrands[currentAd.brand] ? '✓ Siguiendo' : '🔔 Seguir'}
              </button>
            </div>

            <div
              className="official-ad-actions"
              style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px', marginTop: '3px' }}
            >
              <button
                type="button"
                className="btn-ad-emerald"
                onClick={(e) => {
                  e.stopPropagation();
                  onSelectAd(currentAd);
                }}
                style={{
                  background: currentAdTheme.btnBg,
                  color: currentAdTheme.btnText,
                  fontWeight: 800,
                  cursor: 'pointer',
                  border: 'none',
                  fontSize: '0.78rem',
                  padding: '6px 14px',
                  borderRadius: '8px',
                }}
              >
                ⚡ Ver Vitrina & Sorteo →
              </button>
              <span
                className="ad-coupon-tag"
                style={{
                  background: currentAdTheme.couponBg,
                  color: currentAdTheme.couponColor,
                  border: '1px dashed rgba(255, 255, 255, 0.7)',
                  fontSize: '0.7rem',
                  padding: '4px 8px',
                  borderRadius: '6px',
                  fontWeight: 700,
                }}
              >
                {currentAd.coupon}
              </span>
            </div>
          </div>
        </div>

        {/* PAGINADOR DE CARRUSEL */}
        <div
          className="ad-carousel-controls ad-carousel-paginator"
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '16px',
            width: '100%',
            margin: '12px auto 4px auto',
            padding: '4px 0',
            textAlign: 'center',
            boxSizing: 'border-box',
          }}
        >
          <button
            type="button"
            onClick={handlePrevAd}
            className="ad-nav-arrow-compact"
            aria-label="Patrocinador anterior"
            title="Patrocinador anterior"
            style={{
              width: '30px',
              height: '30px',
              minWidth: '30px',
              minHeight: '30px',
              borderRadius: '50%',
              background: 'rgba(0, 0, 0, 0.45)',
              border: '1.5px solid rgba(255, 255, 255, 0.5)',
              color: '#ffffff',
              fontSize: '16px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
              padding: 0,
              margin: 0,
              lineHeight: 1,
              flexShrink: 0,
            }}
          >
            ‹
          </button>

          <div
            className="ad-dots-row"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '8px',
              margin: '0',
              padding: '5px 12px',
              background: 'rgba(0, 0, 0, 0.35)',
              borderRadius: '999px',
              border: '1px solid rgba(255, 255, 255, 0.25)',
              flexShrink: 0,
            }}
          >
            {activeSponsorAds.map((ad, idx) => (
              <button
                key={ad.id}
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setCurrentAdIndex(idx);
                }}
                className="ad-dot-btn"
                style={{
                  width: safeAdIndex === idx ? '24px' : '8px',
                  height: '8px',
                  borderRadius: '999px',
                  border: 'none',
                  padding: 0,
                  cursor: 'pointer',
                  background: safeAdIndex === idx ? '#ffd700' : 'rgba(255, 255, 255, 0.4)',
                  transition: 'width 0.25s ease, background 0.25s ease',
                }}
                aria-label={`Ver patrocinador ${idx + 1}: ${ad.brand}`}
                title={ad.brand}
              />
            ))}
          </div>

          <button
            type="button"
            onClick={handleNextAd}
            className="ad-nav-arrow-compact"
            aria-label="Siguiente patrocinador"
            title="Siguiente patrocinador"
            style={{
              width: '30px',
              height: '30px',
              minWidth: '30px',
              minHeight: '30px',
              borderRadius: '50%',
              background: 'rgba(0, 0, 0, 0.45)',
              border: '1.5px solid rgba(255, 255, 255, 0.5)',
              color: '#ffffff',
              fontSize: '16px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
              padding: 0,
              margin: 0,
              lineHeight: 1,
              flexShrink: 0,
            }}
          >
            ›
          </button>
        </div>
      </div>
    </section>
  );
}

const SponsorCarousel = React.memo(SponsorCarouselInner);
export default SponsorCarousel;
