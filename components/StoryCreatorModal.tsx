'use client';

import React, { useState, useRef } from 'react';
import type { StoredStory, StoryTextPosition } from '@/lib/storyStorage';

type DragTarget = 'badge' | 'headline' | 'caption';
type ColorTarget = 'all' | 'headline' | 'caption' | 'badge' | 'cta';

interface StoryCreatorModalProps {
  mediaUrl: string;
  avatarUrl: string;
  isVideo: boolean;
  theme: 'light' | 'dark';
  onClose: () => void;
  onChangeMedia: () => void;
  onPublish: (story: StoredStory) => Promise<void> | void;
}

const COLOR_PALETTE = [
  { color: '#ffffff', label: 'Blanco' },
  { color: '#000000', label: 'Negro' },
  { color: '#f5b82e', label: 'Oro' },
  { color: '#fde047', label: 'Amarillo' },
  { color: '#10b981', label: 'Esmeralda' },
  { color: '#22d3ee', label: 'Cian' },
  { color: '#38bdf8', label: 'Azul' },
  { color: '#6366f1', label: 'Índigo' },
  { color: '#a855f7', label: 'Púrpura' },
  { color: '#f43f5e', label: 'Rosa' },
  { color: '#ef4444', label: 'Rojo' },
  { color: '#fb923c', label: 'Naranja' },
];

const BG_OPTIONS = [
  { bg: 'rgba(0, 0, 0, 0.65)', label: 'Oscuro' },
  { bg: 'rgba(255, 255, 255, 0.88)', label: 'Claro' },
  { bg: 'rgba(180, 120, 20, 0.78)', label: 'Dorado' },
  { bg: 'rgba(2, 132, 199, 0.82)', label: 'Azul' },
  { bg: 'transparent', label: 'Sin Fondo' },
];

export default function StoryCreatorModal({
  mediaUrl,
  avatarUrl,
  isVideo,
  theme,
  onClose,
  onChangeMedia,
  onPublish,
}: StoryCreatorModalProps) {
  const isDark = theme === 'dark';

  // Contenidos editables de TODOS los textos
  const [badgeText, setBadgeText] = useState('🔥 Lanzamiento Verificado');
  const [headline, setHeadline] = useState('¡Mi Gran Oportunidad!');
  const [caption, setCaption] = useState('Participando en los sorteos legales de Colombia ✨');
  const [ctaText, setCtaText] = useState('Ver Sorteos Activos →');

  // Colores independientes de TODOS los textos
  const [badgeColor, setBadgeColor] = useState('#ffffff');
  const [headlineColor, setHeadlineColor] = useState('#ffffff');
  const [captionColor, setCaptionColor] = useState('#ffffff');
  const [ctaTextColor, setCtaTextColor] = useState('#002413');
  const [textBgColor, setTextBgColor] = useState('rgba(0, 0, 0, 0.65)');

  // Selector activo de color y texto seleccionado
  const [colorTarget, setColorTarget] = useState<ColorTarget>('all');
  const [selectedLayer, setSelectedLayer] = useState<DragTarget>('headline');
  const [textScale, setTextScale] = useState<number>(1);

  // Posiciones libres estilo Instagram (% sobre el lienzo)
  const [badgePos, setBadgePos] = useState<StoryTextPosition>({ x: 50, y: 18 });
  const [headlinePos, setHeadlinePos] = useState<StoryTextPosition>({ x: 50, y: 50 });
  const [captionPos, setCaptionPos] = useState<StoryTextPosition>({ x: 50, y: 68 });

  // Estado de arrastre interactivo
  const canvasRef = useRef<HTMLDivElement | null>(null);
  const draggingRef = useRef<{
    target: DragTarget;
    pointerId: number;
    offsetX: number;
    offsetY: number;
  } | null>(null);
  const [isDragging, setIsDragging] = useState<DragTarget | null>(null);
  const [showCenterGuide, setShowCenterGuide] = useState(false);
  const [isPublishing, setIsPublishing] = useState(false);

  const getPosForTarget = (target: DragTarget): StoryTextPosition => {
    if (target === 'badge') return badgePos;
    if (target === 'headline') return headlinePos;
    return captionPos;
  };

  const setPosForTarget = (target: DragTarget, pos: StoryTextPosition) => {
    if (target === 'badge') setBadgePos(pos);
    else if (target === 'headline') setHeadlinePos(pos);
    else setCaptionPos(pos);
  };

  const handlePointerDownLayer = (target: DragTarget, e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const currentPos = getPosForTarget(target);
    const pointerXPercent = ((e.clientX - rect.left) / rect.width) * 100;
    const pointerYPercent = ((e.clientY - rect.top) / rect.height) * 100;

    setSelectedLayer(target);
    setColorTarget(target);
    setIsDragging(target);
    draggingRef.current = {
      target,
      pointerId: e.pointerId,
      offsetX: pointerXPercent - currentPos.x,
      offsetY: pointerYPercent - currentPos.y,
    };

    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignorar si no soporta pointer capture
    }
  };

  const handlePointerMoveLayer = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = draggingRef.current;
    const canvas = canvasRef.current;
    if (!drag || !canvas) return;
    e.stopPropagation();

    const rect = canvas.getBoundingClientRect();
    let nextX = ((e.clientX - rect.left) / rect.width) * 100 - drag.offsetX;
    let nextY = ((e.clientY - rect.top) / rect.height) * 100 - drag.offsetY;

    // Límites seguros dentro de la imagen
    nextX = Math.max(8, Math.min(92, nextX));
    nextY = Math.max(10, Math.min(84, nextY));

    // Imán suave al centro horizontal estilo Instagram
    if (Math.abs(nextX - 50) < 3) {
      nextX = 50;
      setShowCenterGuide(true);
    } else {
      setShowCenterGuide(false);
    }

    setPosForTarget(drag.target, {
      x: Math.round(nextX * 10) / 10,
      y: Math.round(nextY * 10) / 10,
    });
  };

  const handlePointerUpLayer = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!draggingRef.current) return;
    try {
      e.currentTarget.releasePointerCapture(draggingRef.current.pointerId);
    } catch {
      // Ignorar
    }
    draggingRef.current = null;
    setIsDragging(null);
    setShowCenterGuide(false);
  };

  const applyColor = (color: string) => {
    if (colorTarget === 'all') {
      setBadgeColor(color);
      setHeadlineColor(color);
      setCaptionColor(color);
      setCtaTextColor(color);
    } else if (colorTarget === 'headline') {
      setHeadlineColor(color);
    } else if (colorTarget === 'caption') {
      setCaptionColor(color);
    } else if (colorTarget === 'badge') {
      setBadgeColor(color);
    } else if (colorTarget === 'cta') {
      setCtaTextColor(color);
    }
  };

  const currentActiveColor =
    colorTarget === 'headline'
      ? headlineColor
      : colorTarget === 'caption'
      ? captionColor
      : colorTarget === 'badge'
      ? badgeColor
      : colorTarget === 'cta'
      ? ctaTextColor
      : headlineColor;

  const resetPositions = () => {
    setBadgePos({ x: 50, y: 18 });
    setHeadlinePos({ x: 50, y: 50 });
    setCaptionPos({ x: 50, y: 68 });
    setTextScale(1);
  };

  const handleConfirmPublish = async () => {
    if (isPublishing) return;
    setIsPublishing(true);
    try {
      const now = Date.now();
      const newStory: StoredStory = {
        id: `story-user-${now}`,
        merchant: 'Tu Historia',
        shortName: 'Tú',
        icon: '✨',
        avatar: avatarUrl || mediaUrl,
        storyImage: mediaUrl,
        mediaType: isVideo ? 'video' : 'image',
        videoUrl: isVideo ? mediaUrl : undefined,
        badgeText: badgeText.trim(),
        headline: headline.trim(),
        caption: caption.trim(),
        timeAgo: 'Justo ahora',
        ctaText: ctaText.trim() || 'Ver Sorteos Activos →',
        textColor: headlineColor,
        headlineColor,
        captionColor,
        badgeColor,
        ctaTextColor,
        textBgColor,
        badgePos,
        headlinePos,
        captionPos,
        textScale,
        createdAt: now,
        expiresAt: now + 24 * 60 * 60 * 1000,
        isUserCreated: true,
      };
      await onPublish(newStory);
    } finally {
      setIsPublishing(false);
    }
  };

  const colorTargetTabs: { id: ColorTarget; label: string }[] = [
    { id: 'all', label: '✨ Todos' },
    { id: 'headline', label: 'Título' },
    { id: 'caption', label: 'Mensaje' },
    { id: 'badge', label: 'Etiqueta' },
    { id: 'cta', label: 'Botón' },
  ];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Estudio creador de historias"
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 10000,
        background: 'rgba(0, 0, 0, 0.9)',
        backdropFilter: 'blur(10px)',
        WebkitBackdropFilter: 'blur(10px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '12px',
        boxSizing: 'border-box',
      }}
    >
      <div
        style={{
          width: '100%',
          maxWidth: '450px',
          maxHeight: '94dvh',
          background: isDark ? '#0f172a' : '#ffffff',
          borderRadius: '24px',
          border: isDark ? '1px solid rgba(255,255,255,0.14)' : '1px solid #cbd5e1',
          boxShadow: '0 25px 60px rgba(0,0,0,0.65)',
          overflowY: 'auto',
          display: 'flex',
          flexDirection: 'column',
          boxSizing: 'border-box',
        }}
      >
        {/* Cabecera */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '14px 18px',
            borderBottom: isDark ? '1px solid rgba(255,255,255,0.08)' : '1px solid #e2e8f0',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <span style={{ fontSize: '20px' }}>📸</span>
            <div>
              <div
                style={{
                  fontSize: '15px',
                  fontWeight: 900,
                  color: isDark ? '#ffffff' : '#0f172a',
                  lineHeight: 1.2,
                }}
              >
                Editor de Historia (24h)
              </div>
              <small style={{ fontSize: '11px', color: '#007AFF', fontWeight: 700 }}>
                ✋ Arrastra los textos sobre la imagen y elige sus colores
              </small>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar editor"
            style={{
              width: '32px',
              height: '32px',
              borderRadius: '50%',
              border: 'none',
              background: isDark ? 'rgba(255,255,255,0.1)' : '#f1f5f9',
              color: isDark ? '#ffffff' : '#0f172a',
              fontSize: '16px',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            ✕
          </button>
        </div>

        {/* Cuerpo del editor */}
        <div style={{ padding: '14px 16px 18px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
          {/* LIENZO INTERACTIVO ARRASTRABLE ESTILO INSTAGRAM */}
          <div
            ref={canvasRef}
            style={{
              position: 'relative',
              width: '100%',
              height: '360px',
              borderRadius: '18px',
              overflow: 'hidden',
              background: '#000000',
              boxShadow: '0 10px 28px rgba(0,0,0,0.35)',
              userSelect: 'none',
              WebkitUserSelect: 'none',
              touchAction: 'none',
            }}
          >
            {isVideo ? (
              <video
                src={mediaUrl}
                autoPlay
                loop
                muted
                playsInline
                style={{ width: '100%', height: '100%', objectFit: 'cover', pointerEvents: 'none' }}
              />
            ) : (
              <img
                src={mediaUrl}
                alt="Vista previa de historia"
                draggable={false}
                style={{ width: '100%', height: '100%', objectFit: 'cover', pointerEvents: 'none' }}
              />
            )}

            {/* Gradiente suave para legibilidad */}
            <div
              style={{
                position: 'absolute',
                inset: 0,
                background: 'linear-gradient(180deg, rgba(0,0,0,0.28) 0%, transparent 32%, transparent 70%, rgba(0,0,0,0.58) 100%)',
                pointerEvents: 'none',
              }}
            />

            {/* Guía de centrado vertical estilo Instagram */}
            {showCenterGuide && (
              <div
                style={{
                  position: 'absolute',
                  top: 0,
                  bottom: 0,
                  left: '50%',
                  width: '2px',
                  transform: 'translateX(-50%)',
                  background: '#38bdf8',
                  boxShadow: '0 0 8px rgba(56, 189, 248, 0.9)',
                  pointerEvents: 'none',
                  zIndex: 5,
                }}
              />
            )}

            {/* Indicador superior de ayuda */}
            <div
              style={{
                position: 'absolute',
                top: '10px',
                left: '10px',
                right: '10px',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                pointerEvents: 'none',
                zIndex: 6,
              }}
            >
              <span
                style={{
                  background: 'rgba(0,0,0,0.58)',
                  color: '#ffffff',
                  fontSize: '10px',
                  fontWeight: 800,
                  padding: '3px 8px',
                  borderRadius: '99px',
                  backdropFilter: 'blur(4px)',
                }}
              >
                ✋ Toca y mueve cualquier texto
              </span>
              <span
                style={{
                  background: '#007AFF',
                  color: '#ffffff',
                  fontSize: '10px',
                  fontWeight: 800,
                  padding: '3px 8px',
                  borderRadius: '99px',
                }}
              >
                24h
              </span>
            </div>

            {/* CAPA ARRASTRABLE 1: ETIQUETA / STICKER */}
            {badgeText.trim().length > 0 && (
              <div
                onPointerDown={(e) => handlePointerDownLayer('badge', e)}
                onPointerMove={handlePointerMoveLayer}
                onPointerUp={handlePointerUpLayer}
                onPointerCancel={handlePointerUpLayer}
                className="story-custom-colored-text"
                style={{
                  position: 'absolute',
                  left: `${badgePos.x}%`,
                  top: `${badgePos.y}%`,
                  transform: `translate(-50%, -50%) scale(${textScale})`,
                  zIndex: selectedLayer === 'badge' ? 15 : 10,
                  cursor: isDragging === 'badge' ? 'grabbing' : 'grab',
                  touchAction: 'none',
                  maxWidth: '86%',
                  textAlign: 'center',
                  padding: '5px 12px',
                  borderRadius: '999px',
                  background: textBgColor === 'transparent' ? 'rgba(0,0,0,0.35)' : textBgColor,
                  border:
                    selectedLayer === 'badge'
                      ? '2px dashed #38bdf8'
                      : '1px solid rgba(255,255,255,0.28)',
                  fontSize: '11.5px',
                  fontWeight: 800,
                  whiteSpace: 'nowrap',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  ['--story-text-c' as string]: badgeColor,
                  color: badgeColor,
                  boxShadow: selectedLayer === 'badge' ? '0 0 14px rgba(56,189,248,0.55)' : '0 2px 10px rgba(0,0,0,0.35)',
                } as React.CSSProperties}
              >
                {badgeText}
              </div>
            )}

            {/* CAPA ARRASTRABLE 2: TÍTULO PRINCIPAL */}
            {headline.trim().length > 0 && (
              <div
                onPointerDown={(e) => handlePointerDownLayer('headline', e)}
                onPointerMove={handlePointerMoveLayer}
                onPointerUp={handlePointerUpLayer}
                onPointerCancel={handlePointerUpLayer}
                className="story-custom-colored-text"
                style={{
                  position: 'absolute',
                  left: `${headlinePos.x}%`,
                  top: `${headlinePos.y}%`,
                  transform: `translate(-50%, -50%) scale(${textScale})`,
                  zIndex: selectedLayer === 'headline' ? 15 : 11,
                  cursor: isDragging === 'headline' ? 'grabbing' : 'grab',
                  touchAction: 'none',
                  maxWidth: '88%',
                  textAlign: 'center',
                  padding: textBgColor === 'transparent' ? '4px 8px' : '6px 14px',
                  borderRadius: '12px',
                  background: textBgColor === 'transparent' ? 'transparent' : textBgColor,
                  border:
                    selectedLayer === 'headline'
                      ? '2px dashed #38bdf8'
                      : '1px solid transparent',
                  fontSize: '18px',
                  fontWeight: 900,
                  lineHeight: 1.2,
                  textShadow:
                    textBgColor === 'transparent'
                      ? '0 2px 10px rgba(0,0,0,0.9), 0 0 4px rgba(0,0,0,0.8)'
                      : '0 1px 4px rgba(0,0,0,0.35)',
                  ['--story-text-c' as string]: headlineColor,
                  color: headlineColor,
                  wordBreak: 'break-word',
                } as React.CSSProperties}
              >
                {headline}
              </div>
            )}

            {/* CAPA ARRASTRABLE 3: MENSAJE / DEDICATORIA */}
            {caption.trim().length > 0 && (
              <div
                onPointerDown={(e) => handlePointerDownLayer('caption', e)}
                onPointerMove={handlePointerMoveLayer}
                onPointerUp={handlePointerUpLayer}
                onPointerCancel={handlePointerUpLayer}
                className="story-custom-colored-text"
                style={{
                  position: 'absolute',
                  left: `${captionPos.x}%`,
                  top: `${captionPos.y}%`,
                  transform: `translate(-50%, -50%) scale(${textScale})`,
                  zIndex: selectedLayer === 'caption' ? 15 : 12,
                  cursor: isDragging === 'caption' ? 'grabbing' : 'grab',
                  touchAction: 'none',
                  maxWidth: '88%',
                  textAlign: 'center',
                  padding: '6px 12px',
                  borderRadius: '10px',
                  background: textBgColor,
                  border:
                    selectedLayer === 'caption'
                      ? '2px dashed #38bdf8'
                      : '1px solid transparent',
                  fontSize: '13px',
                  fontWeight: 700,
                  lineHeight: 1.35,
                  textShadow:
                    textBgColor === 'transparent'
                      ? '0 2px 8px rgba(0,0,0,0.9)'
                      : 'none',
                  ['--story-text-c' as string]: captionColor,
                  color: captionColor,
                  wordBreak: 'break-word',
                } as React.CSSProperties}
              >
                {caption}
              </div>
            )}

            {/* Vista previa del Botón CTA inferior */}
            <div
              style={{
                position: 'absolute',
                left: '14px',
                right: '14px',
                bottom: '12px',
                pointerEvents: 'none',
                zIndex: 8,
              }}
            >
              <div
                className="story-custom-colored-text"
                style={{
                  textAlign: 'center',
                  padding: '8px 14px',
                  borderRadius: '10px',
                  background: '#f5b82e',
                  fontWeight: 800,
                  fontSize: '12px',
                  ['--story-text-c' as string]: ctaTextColor,
                  color: ctaTextColor,
                } as React.CSSProperties}
              >
                {ctaText || 'Ver Sorteos Activos →'}
              </div>
            </div>
          </div>

          {/* Barra rápida: Tamaño de texto + Centrar */}
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              <span style={{ fontSize: '11.5px', fontWeight: 800, color: isDark ? '#cbd5e1' : '#475569' }}>
                Tamaño:
              </span>
              <button
                type="button"
                onClick={() => setTextScale((s) => Math.max(0.75, Math.round((s - 0.1) * 100) / 100))}
                style={{
                  padding: '4px 10px',
                  borderRadius: '8px',
                  border: isDark ? '1px solid #334155' : '1px solid #cbd5e1',
                  background: isDark ? '#1e293b' : '#f1f5f9',
                  color: isDark ? '#ffffff' : '#0f172a',
                  fontWeight: 800,
                  fontSize: '12px',
                  cursor: 'pointer',
                }}
              >
                A-
              </button>
              <span style={{ fontSize: '11px', fontWeight: 800, color: '#007AFF', minWidth: '36px', textAlign: 'center' }}>
                {Math.round(textScale * 100)}%
              </span>
              <button
                type="button"
                onClick={() => setTextScale((s) => Math.min(1.45, Math.round((s + 0.1) * 100) / 100))}
                style={{
                  padding: '4px 10px',
                  borderRadius: '8px',
                  border: isDark ? '1px solid #334155' : '1px solid #cbd5e1',
                  background: isDark ? '#1e293b' : '#f1f5f9',
                  color: isDark ? '#ffffff' : '#0f172a',
                  fontWeight: 800,
                  fontSize: '12px',
                  cursor: 'pointer',
                }}
              >
                A+
              </button>
            </div>
            <button
              type="button"
              onClick={resetPositions}
              style={{
                padding: '5px 10px',
                borderRadius: '8px',
                border: isDark ? '1px solid #334155' : '1px solid #cbd5e1',
                background: 'transparent',
                color: isDark ? '#94a3b8' : '#475569',
                fontWeight: 700,
                fontSize: '11px',
                cursor: 'pointer',
              }}
            >
              ↺ Centrar textos
            </button>
          </div>

          {/* Selector de Color para TODOS los Textos */}
          <div
            style={{
              padding: '10px 12px',
              borderRadius: '14px',
              background: isDark ? 'rgba(255,255,255,0.04)' : '#f8fafc',
              border: isDark ? '1px solid rgba(255,255,255,0.08)' : '1px solid #e2e8f0',
              display: 'flex',
              flexDirection: 'column',
              gap: '8px',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '6px' }}>
              <span style={{ fontSize: '12px', fontWeight: 800, color: isDark ? '#e2e8f0' : '#334155' }}>
                🎨 Color de los Textos
              </span>
              <div style={{ display: 'flex', gap: '4px', flexWrap: 'wrap' }}>
                {colorTargetTabs.map((tab) => {
                  const active = colorTarget === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => {
                        setColorTarget(tab.id);
                        if (tab.id === 'badge' || tab.id === 'headline' || tab.id === 'caption') {
                          setSelectedLayer(tab.id);
                        }
                      }}
                      style={{
                        padding: '4px 8px',
                        borderRadius: '999px',
                        border: active ? '1.5px solid #007AFF' : '1px solid rgba(148,163,184,0.35)',
                        background: active ? '#007AFF' : 'transparent',
                        color: active ? '#ffffff' : isDark ? '#cbd5e1' : '#475569',
                        fontSize: '10.5px',
                        fontWeight: 800,
                        cursor: 'pointer',
                      }}
                    >
                      {tab.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Paleta de 12 colores + Picker libre */}
            <div style={{ display: 'flex', gap: '7px', alignItems: 'center', flexWrap: 'wrap' }}>
              {COLOR_PALETTE.map((item) => {
                const isSelected = currentActiveColor.toLowerCase() === item.color.toLowerCase();
                return (
                  <button
                    key={item.color}
                    type="button"
                    onClick={() => applyColor(item.color)}
                    title={item.label}
                    aria-label={`Color ${item.label}`}
                    style={{
                      width: '28px',
                      height: '28px',
                      borderRadius: '50%',
                      background: item.color,
                      border: isSelected ? '3px solid #007AFF' : '2px solid rgba(148,163,184,0.5)',
                      cursor: 'pointer',
                      boxShadow: isSelected ? '0 0 8px rgba(0, 122, 255, 0.7)' : 'none',
                      transform: isSelected ? 'scale(1.15)' : 'scale(1)',
                      transition: 'transform 0.15s ease',
                    }}
                  />
                );
              })}

              {/* Selector libre de cualquier color */}
              <label
                title="Elegir cualquier color personalizado"
                style={{
                  width: '28px',
                  height: '28px',
                  borderRadius: '50%',
                  background: 'conic-gradient(red, yellow, lime, aqua, blue, magenta, red)',
                  border: '2px solid #ffffff',
                  boxShadow: '0 0 4px rgba(0,0,0,0.4)',
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  overflow: 'hidden',
                  position: 'relative',
                }}
              >
                <input
                  type="color"
                  value={currentActiveColor}
                  onChange={(e) => applyColor(e.target.value)}
                  style={{
                    opacity: 0,
                    position: 'absolute',
                    inset: 0,
                    width: '100%',
                    height: '100%',
                    cursor: 'pointer',
                  }}
                />
              </label>
            </div>

            {/* Fondo de contraste */}
            <div>
              <span
                style={{
                  fontSize: '11px',
                  fontWeight: 800,
                  color: isDark ? '#94a3b8' : '#64748b',
                  display: 'block',
                  marginBottom: '5px',
                }}
              >
                🔲 Fondo del Texto
              </span>
              <div style={{ display: 'flex', gap: '5px', flexWrap: 'wrap' }}>
                {BG_OPTIONS.map((opt) => {
                  const active = textBgColor === opt.bg;
                  return (
                    <button
                      key={opt.label}
                      type="button"
                      onClick={() => setTextBgColor(opt.bg)}
                      style={{
                        flex: '1 1 auto',
                        padding: '5px 8px',
                        borderRadius: '8px',
                        border: active ? '1.5px solid #007AFF' : '1px solid rgba(128,128,128,0.3)',
                        background: active ? (isDark ? '#1e293b' : '#e0f2fe') : 'transparent',
                        color: active ? '#007AFF' : isDark ? '#94a3b8' : '#64748b',
                        fontWeight: 700,
                        fontSize: '11px',
                        cursor: 'pointer',
                      }}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Campos editables de texto */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <div>
              <label
                style={{
                  fontSize: '11.5px',
                  fontWeight: 800,
                  color: isDark ? '#cbd5e1' : '#475569',
                  display: 'block',
                  marginBottom: '3px',
                }}
              >
                Título de la Historia
              </label>
              <input
                type="text"
                value={headline}
                onFocus={() => {
                  setSelectedLayer('headline');
                  setColorTarget('headline');
                }}
                onChange={(e) => setHeadline(e.target.value)}
                maxLength={50}
                placeholder="Ej: ¡Hoy me gano la moto!"
                style={{
                  width: '100%',
                  padding: '9px 12px',
                  borderRadius: '10px',
                  background: isDark ? '#1e293b' : '#f8fafc',
                  color: isDark ? '#ffffff' : '#0f172a',
                  border: isDark ? '1px solid #334155' : '1px solid #cbd5e1',
                  fontSize: '14px',
                  fontWeight: 700,
                  outline: 'none',
                  boxSizing: 'border-box',
                }}
              />
            </div>

            <div>
              <label
                style={{
                  fontSize: '11.5px',
                  fontWeight: 800,
                  color: isDark ? '#cbd5e1' : '#475569',
                  display: 'block',
                  marginBottom: '3px',
                }}
              >
                Mensaje o Dedicatoria
              </label>
              <input
                type="text"
                value={caption}
                onFocus={() => {
                  setSelectedLayer('caption');
                  setColorTarget('caption');
                }}
                onChange={(e) => setCaption(e.target.value)}
                maxLength={90}
                placeholder="Ej: Apoyando con mi número de la suerte 🍀"
                style={{
                  width: '100%',
                  padding: '9px 12px',
                  borderRadius: '10px',
                  background: isDark ? '#1e293b' : '#f8fafc',
                  color: isDark ? '#ffffff' : '#0f172a',
                  border: isDark ? '1px solid #334155' : '1px solid #cbd5e1',
                  fontSize: '14px',
                  fontWeight: 600,
                  outline: 'none',
                  boxSizing: 'border-box',
                }}
              />
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
              <div>
                <label
                  style={{
                    fontSize: '11px',
                    fontWeight: 800,
                    color: isDark ? '#cbd5e1' : '#475569',
                    display: 'block',
                    marginBottom: '3px',
                  }}
                >
                  Etiqueta Superior
                </label>
                <input
                  type="text"
                  value={badgeText}
                  onFocus={() => {
                    setSelectedLayer('badge');
                    setColorTarget('badge');
                  }}
                  onChange={(e) => setBadgeText(e.target.value)}
                  maxLength={32}
                  placeholder="Opcional"
                  style={{
                    width: '100%',
                    padding: '8px 10px',
                    borderRadius: '10px',
                    background: isDark ? '#1e293b' : '#f8fafc',
                    color: isDark ? '#ffffff' : '#0f172a',
                    border: isDark ? '1px solid #334155' : '1px solid #cbd5e1',
                    fontSize: '13px',
                    fontWeight: 600,
                    outline: 'none',
                    boxSizing: 'border-box',
                  }}
                />
              </div>

              <div>
                <label
                  style={{
                    fontSize: '11px',
                    fontWeight: 800,
                    color: isDark ? '#cbd5e1' : '#475569',
                    display: 'block',
                    marginBottom: '3px',
                  }}
                >
                  Texto del Botón
                </label>
                <input
                  type="text"
                  value={ctaText}
                  onFocus={() => setColorTarget('cta')}
                  onChange={(e) => setCtaText(e.target.value)}
                  maxLength={32}
                  placeholder="Ver Sorteos Activos →"
                  style={{
                    width: '100%',
                    padding: '8px 10px',
                    borderRadius: '10px',
                    background: isDark ? '#1e293b' : '#f8fafc',
                    color: isDark ? '#ffffff' : '#0f172a',
                    border: isDark ? '1px solid #334155' : '1px solid #cbd5e1',
                    fontSize: '13px',
                    fontWeight: 600,
                    outline: 'none',
                    boxSizing: 'border-box',
                  }}
                />
              </div>
            </div>
          </div>

          {/* Botones de Acción */}
          <div style={{ display: 'flex', gap: '10px', marginTop: '4px' }}>
            <button
              type="button"
              onClick={onChangeMedia}
              style={{
                flex: 1,
                padding: '12px 10px',
                borderRadius: '12px',
                border: isDark ? '1px solid #334155' : '1px solid #cbd5e1',
                background: isDark ? '#1e293b' : '#f1f5f9',
                color: isDark ? '#ffffff' : '#0f172a',
                fontWeight: 800,
                fontSize: '12.5px',
                cursor: 'pointer',
              }}
            >
              📸 Cambiar Foto
            </button>
            <button
              type="button"
              disabled={isPublishing}
              onClick={handleConfirmPublish}
              style={{
                flex: 1.5,
                padding: '12px',
                borderRadius: '12px',
                border: 'none',
                background: 'linear-gradient(135deg, #007AFF 0%, #0051d4 100%)',
                color: '#ffffff',
                fontWeight: 900,
                fontSize: '13px',
                cursor: isPublishing ? 'wait' : 'pointer',
                opacity: isPublishing ? 0.75 : 1,
                boxShadow: '0 4px 15px rgba(0, 122, 255, 0.4)',
              }}
            >
              {isPublishing ? '⏳ Guardando...' : '🚀 Publicar Historia (24h)'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
