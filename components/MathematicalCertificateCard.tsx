'use client';

import React, { useState } from 'react';
import NativeTransparencyModal, { TransparencyTab } from '@/components/NativeTransparencyModal';

function triggerHaptic(ms = 15) {
  if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") {
    try { navigator.vibrate(ms); } catch {}
  }
}

export default function MathematicalCertificateCard({
  defaultOpen = false,
  initialTab = 'matematico'
}: {
  defaultOpen?: boolean;
  initialTab?: TransparencyTab;
}) {
  const [isOpen, setIsOpen] = useState(defaultOpen);

  const handleOpen = (e: React.MouseEvent | React.TouchEvent) => {
    e.preventDefault();
    e.stopPropagation();
    triggerHaptic(15);
    setIsOpen(true);
  };

  return (
    <>
      <div
        className="math-cert-card-trigger"
        style={{
          marginTop: '6px',
          marginBottom: '6px',
          borderRadius: '10px',
          border: '1.5px solid #d4af37',
          background: 'linear-gradient(135deg, rgba(15, 23, 42, 0.98) 0%, rgba(10, 16, 28, 0.99) 100%)',
          color: '#ffffff',
          overflow: 'hidden',
          boxShadow: '0 4px 14px rgba(0, 0, 0, 0.35)',
          width: '100%',
          boxSizing: 'border-box',
        }}
      >
        <button
          type="button"
          onClick={handleOpen}
          onTouchStart={() => triggerHaptic(12)}
          style={{
            width: '100%',
            padding: '10px 12px',
            background: 'none',
            border: 'none',
            color: '#ffffff',
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '8px',
            textAlign: 'left',
            boxSizing: 'border-box',
            WebkitTapHighlightColor: 'transparent',
            touchAction: 'manipulation',
          }}
          title="Abrir Ventana Nativa de Certificación Matemática y Legal"
          aria-haspopup="dialog"
          aria-expanded={isOpen}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', pointerEvents: 'none' }}>
            <span style={{ fontSize: '18px', flexShrink: 0 }}>📐</span>
            <div style={{ pointerEvents: 'none' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '5px', flexWrap: 'wrap' }}>
                <strong style={{ fontSize: '11px', color: '#f5d47a', letterSpacing: '-0.1px', fontWeight: 900 }}>
                  CERTIFICADO MATEMÁTICO
                </strong>
                <span
                  style={{
                    fontSize: '8.5px',
                    background: 'rgba(16, 185, 129, 0.2)',
                    border: '1px solid #10b981',
                    color: '#10b981',
                    padding: '1px 4px',
                    borderRadius: '4px',
                    fontWeight: 900,
                    letterSpacing: '0.2px',
                  }}
                >
                  100% SIN SESGO
                </span>
              </div>
              <span style={{ fontSize: '10px', color: '#94a3b8', display: 'block', marginTop: '1px', fontWeight: 600 }}>
                Coljuegos · GLI-19 · NIST SP 800-22
              </span>
            </div>
          </div>
          <span
            style={{
              fontSize: '10px',
              color: '#fef08a',
              fontWeight: 900,
              flexShrink: 0,
              pointerEvents: 'none',
              padding: '3px 8px',
              background: 'rgba(245, 212, 122, 0.18)',
              borderRadius: '6px',
              border: '1px solid rgba(245, 212, 122, 0.4)',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '3px',
            }}
          >
            Ventana ⚡
          </span>
        </button>
      </div>

      <NativeTransparencyModal
        isOpen={isOpen}
        initialTab={initialTab}
        onClose={() => setIsOpen(false)}
      />
    </>
  );
}
