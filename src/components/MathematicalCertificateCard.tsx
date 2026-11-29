'use client';

import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import Link from 'next/link';

function triggerHaptic(ms = 15) {
  if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") {
    try { navigator.vibrate(ms); } catch {}
  }
}

export default function MathematicalCertificateCard({ defaultOpen = false }: { defaultOpen?: boolean }) {
  const [isModalOpen, setIsModalOpen] = useState(defaultOpen);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  // Bloquear scroll de la página de fondo cuando el modal esté abierto
  useEffect(() => {
    if (isModalOpen) {
      const originalOverflow = document.body.style.overflow;
      document.body.style.overflow = 'hidden';

      const handleKeyDown = (e: KeyboardEvent) => {
        if (e.key === 'Escape') {
          setIsModalOpen(false);
        }
      };

      window.addEventListener('keydown', handleKeyDown);
      return () => {
        document.body.style.overflow = originalOverflow;
        window.removeEventListener('keydown', handleKeyDown);
      };
    }
  }, [isModalOpen]);

  const handleOpenModal = (e: React.MouseEvent | React.TouchEvent) => {
    e.preventDefault();
    e.stopPropagation();
    triggerHaptic(15);
    setIsModalOpen(true);
  };

  const handleCloseModal = (e?: React.MouseEvent | React.TouchEvent) => {
    if (e) {
      e.preventDefault();
      e.stopPropagation();
    }
    triggerHaptic(10);
    setIsModalOpen(false);
  };

  // Botón compacto en el menú
  const menuTriggerButton = (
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
        onClick={handleOpenModal}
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
        title="Abrir ventana del Certificado Matemático y Criptográfico"
        aria-haspopup="dialog"
        aria-expanded={isModalOpen}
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
            fontSize: '10.5px',
            color: '#f5d47a',
            fontWeight: 800,
            flexShrink: 0,
            pointerEvents: 'none',
            padding: '3px 8px',
            background: 'rgba(245, 212, 122, 0.12)',
            borderRadius: '6px',
            border: '1px solid rgba(245, 212, 122, 0.35)',
            display: 'inline-flex',
            alignItems: 'center',
            gap: '3px',
          }}
        >
          Abrir ↗
        </span>
      </button>
    </div>
  );

  // Ventana modal que se proyecta en document.body para no romper el menú
  const modalContent = isModalOpen && (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="math-cert-title"
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 999999,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '16px',
        backgroundColor: 'rgba(2, 6, 23, 0.85)',
        backdropFilter: 'blur(10px)',
        WebkitBackdropFilter: 'blur(10px)',
        animation: 'fadeIn 0.2s ease-out',
        boxSizing: 'border-box',
      }}
      onClick={handleCloseModal}
    >
      <div
        style={{
          width: '100%',
          maxWidth: '560px',
          maxHeight: '90vh',
          backgroundColor: '#0b1329',
          borderRadius: '16px',
          border: '2px solid #d4af37',
          boxShadow: '0 25px 60px rgba(0, 0, 0, 0.85), 0 0 30px rgba(212, 175, 55, 0.25)',
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
          color: '#f8fafc',
          boxSizing: 'border-box',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* ENCABEZADO FIJO DE LA VENTANA */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '16px 20px',
            background: 'linear-gradient(90deg, #0d1b38 0%, #081124 100%)',
            borderBottom: '1px solid rgba(212, 175, 55, 0.35)',
            boxSizing: 'border-box',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <span style={{ fontSize: '26px' }}>🛡️</span>
            <div>
              <h2
                id="math-cert-title"
                style={{
                  margin: 0,
                  fontSize: '14px',
                  fontWeight: 900,
                  color: '#f5d47a',
                  letterSpacing: '0.3px',
                }}
              >
                CERTIFICADO MATEMÁTICO &amp; CRIPTOGRÁFICO
              </h2>
              <span style={{ fontSize: '11px', color: '#94a3b8', display: 'block', marginTop: '2px' }}>
                Estándar Oficial Coljuegos · GLI-19 · NIST SP 800-22
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={handleCloseModal}
            style={{
              background: 'rgba(239, 68, 68, 0.15)',
              border: '1px solid rgba(239, 68, 68, 0.4)',
              color: '#fca5a5',
              padding: '6px 12px',
              borderRadius: '8px',
              fontWeight: 800,
              fontSize: '12px',
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '4px',
            }}
            title="Cerrar ventana"
          >
            ✕ Cerrar
          </button>
        </div>

        {/* CONTENIDO SCROLLEABLE DE LA VENTANA */}
        <div
          style={{
            padding: '20px',
            overflowY: 'auto',
            display: 'flex',
            flexDirection: 'column',
            gap: '14px',
            fontSize: '13px',
            lineHeight: 1.5,
            boxSizing: 'border-box',
          }}
        >
          {/* BANNER DE GARANTÍA */}
          <div
            style={{
              background: 'rgba(16, 185, 129, 0.12)',
              border: '1.5px solid #10b981',
              borderRadius: '12px',
              padding: '12px 14px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '10px',
              flexWrap: 'wrap',
            }}
          >
            <div>
              <strong style={{ color: '#34d399', fontSize: '13px', display: 'block' }}>
                ✓ EQUIPROBABILIDAD MATEMÁTICA PURA
              </strong>
              <span style={{ color: '#cbd5e1', fontSize: '11.5px' }}>
                Cero ventajas algorítmicas, sesgo cero y descarte de módulo estricto de 64 bits.
              </span>
            </div>
            <span
              style={{
                background: '#10b981',
                color: '#064e3b',
                fontWeight: 900,
                fontSize: '11px',
                padding: '4px 8px',
                borderRadius: '6px',
              }}
            >
              0.000000% SESGO
            </span>
          </div>

          {/* 1. DISTRIBUCIÓN UNIFORME */}
          <div
            style={{
              background: '#070c1a',
              padding: '14px',
              borderRadius: '12px',
              border: '1px solid rgba(255, 255, 255, 0.08)',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
              <span style={{ color: '#f5d47a', fontWeight: 800, fontSize: '13px' }}>
                1. Equiprobabilidad Absoluta (U[1, N]):
              </span>
              <span style={{ color: '#10b981', fontWeight: 900, fontSize: '11.5px', background: 'rgba(16, 185, 129, 0.15)', padding: '2px 7px', borderRadius: '5px' }}>
                100% Imparcial
              </span>
            </div>
            <p style={{ margin: 0, fontSize: '12px', color: '#cbd5e1', lineHeight: 1.5 }}>
              Cada balota o tiquete cuenta con exactamente la misma probabilidad teórica y práctica de resultar ganador:
              <code style={{ display: 'inline-block', background: '#0f172a', color: '#38bdf8', padding: '1px 6px', borderRadius: '4px', margin: '0 4px', fontFamily: 'monospace' }}>
                P(X = k) = 1 / N
              </code>.
              No existen factores de retención, enfriamiento de números ni ventajas de usuario.
            </p>
          </div>

          {/* 2. DESCARTE DE MÓDULO 64-BIT GLI-19 */}
          <div
            style={{
              background: '#070c1a',
              padding: '14px',
              borderRadius: '12px',
              border: '1px solid rgba(255, 255, 255, 0.08)',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
              <span style={{ color: '#38bdf8', fontWeight: 800, fontSize: '13px' }}>
                2. Algoritmo GLI-19 &amp; Descarte de Módulo 64-bit:
              </span>
              <span style={{ color: '#10b981', fontWeight: 900, fontSize: '11.5px', background: 'rgba(16, 185, 129, 0.15)', padding: '2px 7px', borderRadius: '5px' }}>
                0.000000% Sesgo
              </span>
            </div>
            <p style={{ margin: '0 0 6px 0', fontSize: '12px', color: '#cbd5e1', lineHeight: 1.5 }}>
              Muestreo criptográfico con descarte de sesgo residual de 64 bits bajo el estándar técnico internacional de juegos de azar GLI-19:
            </p>
            <code style={{ display: 'block', background: '#020617', color: '#38bdf8', padding: '8px 12px', borderRadius: '8px', fontSize: '11px', fontFamily: 'monospace', border: '1px solid rgba(56, 189, 248, 0.25)' }}>
              L = 2⁶⁴ − (2⁶⁴ mod N)
            </code>
            <small style={{ color: '#94a3b8', fontSize: '11px', display: 'block', marginTop: '6px' }}>
              Cualquier entero aleatorio extraído por encima del umbral de módulo es descartado de inmediato para evitar la distorsión matemática que afecta a los sistemas tradicionales.
            </small>
          </div>

          {/* 3. BONDAD DE AJUSTE NIST SP 800-22 */}
          <div
            style={{
              background: '#070c1a',
              padding: '14px',
              borderRadius: '12px',
              border: '1px solid rgba(255, 255, 255, 0.08)',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
              <span style={{ color: '#f1f5f9', fontWeight: 800, fontSize: '13px' }}>
                3. Batería de Pruebas NIST SP 800-22:
              </span>
              <span style={{ color: '#10b981', fontWeight: 900, fontSize: '11.5px', background: 'rgba(16, 185, 129, 0.15)', padding: '2px 7px', borderRadius: '5px' }}>
                98.4% Aprobada
              </span>
            </div>
            <div style={{ height: '6px', background: '#1e293b', borderRadius: '99px', overflow: 'hidden', margin: '8px 0' }}>
              <div style={{ width: '98.4%', height: '100%', background: 'linear-gradient(90deg, #10b981 0%, #34d399 100%)', borderRadius: '99px' }} />
            </div>
            <p style={{ margin: 0, fontSize: '12px', color: '#cbd5e1', lineHeight: 1.5 }}>
              Aleatoriedad pura e independencia estadística verificada (entropía de Shannon, prueba monobit, rachas de bits y transformada espectral de Fourier) según criterios del laboratorio acreditado ISO 17025.
            </p>
          </div>

          {/* ENLACES Y ACCIONES LEGALES */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px', marginTop: '4px' }}>
            <Link
              href="/empresario/marco-legal?tab=certificacion"
              onClick={handleCloseModal}
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                textAlign: 'center',
                padding: '11px 12px',
                borderRadius: '10px',
                background: '#007AFF',
                color: '#ffffff',
                fontWeight: 800,
                fontSize: '12px',
                textDecoration: 'none',
                boxShadow: '0 4px 14px rgba(0, 122, 255, 0.35)',
              }}
            >
              📜 Marco Legal &amp; ISO 17025 →
            </Link>
            <Link
              href="/verificar"
              onClick={handleCloseModal}
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                textAlign: 'center',
                padding: '11px 12px',
                borderRadius: '10px',
                background: 'rgba(255, 255, 255, 0.08)',
                border: '1px solid rgba(255, 255, 255, 0.25)',
                color: '#f8fafc',
                fontWeight: 700,
                fontSize: '12px',
                textDecoration: 'none',
              }}
            >
              🔍 Verificador Notarial
            </Link>
          </div>
        </div>

        {/* PIE DEL MODAL */}
        <div
          style={{
            padding: '12px 20px',
            background: '#070c1a',
            borderTop: '1px solid rgba(255, 255, 255, 0.08)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            boxSizing: 'border-box',
          }}
        >
          <span style={{ fontSize: '11px', color: '#64748b' }}>
            El Ganador · República de Colombia · Ley 643 de 2001
          </span>
          <button
            type="button"
            onClick={handleCloseModal}
            style={{
              background: '#1e293b',
              border: '1px solid #334155',
              color: '#f8fafc',
              padding: '6px 16px',
              borderRadius: '8px',
              fontWeight: 700,
              fontSize: '12px',
              cursor: 'pointer',
            }}
          >
            Entendido
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <>
      {menuTriggerButton}
      {mounted && typeof document !== 'undefined' && createPortal(modalContent, document.body)}
    </>
  );
}
