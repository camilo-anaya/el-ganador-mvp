'use client';

// components/DesktopSidebar.tsx
// Navegación de escritorio EXCLUSIVA de la superficie CLIENTE.
// La navegación empresarial vive en components/business/BusinessSidebar.tsx.

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { performLogout } from '@/lib/logout';
import { readSurface } from '@/lib/auth-role';
import NativeTransparencyModal, { TransparencyTab } from '@/components/NativeTransparencyModal';

export default function DesktopSidebar() {
  const pathname = usePathname();
  const [isBusiness, setIsBusiness] = useState(false);
  const [transparencyTab, setTransparencyTab] = useState<TransparencyTab | null>(null);

  useEffect(() => {
    setIsBusiness(readSurface() === 'business');
  }, []);

  return (
    <>
      <aside className="desktop-toc-sidebar" aria-label="Tabla de contenido y navegación rápida">
        {isBusiness && (
          <div className="toc-section" style={{ background: 'rgba(56, 189, 248, 0.08)', borderRadius: '12px', padding: '10px', border: '1px solid rgba(56, 189, 248, 0.25)', marginBottom: '14px' }}>
            <span className="toc-heading" style={{ color: '#38bdf8' }}>💼 MI PORTAL EMPRESARIAL</span>
            <nav className="toc-nav-list">
              <Link
                href="/empresario"
                className="toc-link"
                style={{ color: '#38bdf8', fontWeight: 800, background: 'rgba(56, 189, 248, 0.12)' }}
              >
                <span>🏪</span> Volver a Mi Tienda / Panel
              </Link>
            </nav>
          </div>
        )}
        {/* Bloque 1: Navegación general de la vitrina */}
        <div className="toc-section">
          <span className="toc-heading">📌 ACCESOS Y VITRINA</span>
          <nav className="toc-nav-list">
            <Link href="/" className={`toc-link ${pathname === '/' ? 'active' : ''}`}>
              <span>🏠</span> Inicio / Vitrina
            </Link>
            <Link href="/favoritos" className={`toc-link ${pathname === '/favoritos' ? 'active' : ''}`}>
              <span>⭐</span> Mis Favoritos
            </Link>
            <Link
              href="/sorteo-en-vivo"
              className={`toc-link ${pathname === '/sorteo-en-vivo' ? 'active' : ''}`}
            >
              <span>🔴</span> Sorteo en Vivo (Ruleta / Balotas)
            </Link>
            <a href="/#estacion-historias" className="toc-link sub-link">
              <span>📖</span> Historias de Comercios
            </a>
            <a href="/#estacion-en-vivo" className="toc-link sub-link">
              <span>⚡</span> Sorteo en Juego
            </a>
            <a href="/#estacion-urgentes" className="toc-link sub-link">
              <span>🔥</span> Por Agotarse
            </a>
            <a href="/#estacion-proximos" className="toc-link sub-link">
              <span>📅</span> Próximos Sorteos
            </a>
          </nav>
        </div>

        {/* Bloque 2: Cuenta y Participación */}
        <div className="toc-section">
          <span className="toc-heading">👤 MI CUENTA Y ACTIVIDAD</span>
          <nav className="toc-nav-list">
            <Link
              href="/favoritos"
              className={`toc-link ${pathname === '/favoritos' ? 'active' : ''}`}
            >
              <span>💖</span> Tiendas y Rifas Guardadas
            </Link>
            <Link
              href="/mis-boletas"
              className={`toc-link ${pathname === '/mis-boletas' ? 'active' : ''}`}
            >
              <span>🎟️</span> Mis Boletas Compradas
            </Link>
            <Link
              href="/perfil"
              className={`toc-link ${pathname === '/perfil' ? 'active' : ''}`}
            >
              <span>⚙️</span> Mi Perfil y Seguridad
            </Link>
            <button
              type="button"
              onClick={() => void performLogout()}
              className="toc-link"
              style={{
                width: '100%',
                background: 'rgba(239, 68, 68, 0.1)',
                border: '1px solid rgba(239, 68, 68, 0.3)',
                color: '#ef4444',
                fontWeight: 800,
                cursor: 'pointer',
                textAlign: 'left',
                marginTop: '6px',
              }}
            >
              <span>🚪</span> Cerrar Sesión
            </button>
          </nav>
        </div>

        {/* Bloque 3: Normatividad y Transparencia Legal (DESPLIEGUE EN VENTANA NATIVA) */}
        <div className="toc-section">
          <span className="toc-heading">⚖️ TRANSPARENCIA Y LEY</span>
          <nav className="toc-nav-list">
            {/* 1. CERTIFICADO MATEMÁTICO */}
            <button
              type="button"
              onClick={() => setTransparencyTab('matematico')}
              className="toc-link"
              style={{
                width: '100%',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                background: 'rgba(212, 175, 55, 0.12)',
                border: '1.5px solid rgba(212, 175, 55, 0.45)',
                color: '#f5d47a',
                fontWeight: 800,
                borderRadius: '8px',
                padding: '9px 12px',
                margin: '3px 0',
                cursor: 'pointer',
                textAlign: 'left',
                boxShadow: '0 2px 8px rgba(0, 0, 0, 0.25)',
              }}
              title="Abrir Certificado Matemático en Ventana Nativa"
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <span style={{ fontSize: '16px' }}>📐</span>
                <span style={{ fontSize: '12.5px' }}>Certificado Matemático</span>
              </div>
              <span style={{ fontSize: '10px', background: 'rgba(212, 175, 55, 0.25)', border: '1px solid #d4af37', padding: '2px 6px', borderRadius: '4px', fontWeight: 900, color: '#fef08a' }}>
                Ventana ⚡
              </span>
            </button>

            {/* 2. MARCO LEGAL & COLJUEGOS */}
            <button
              type="button"
              onClick={() => setTransparencyTab('legal')}
              className="toc-link"
              style={{
                width: '100%',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                background: 'rgba(0, 122, 255, 0.08)',
                border: '1px solid rgba(0, 122, 255, 0.35)',
                color: '#38bdf8',
                fontWeight: 700,
                borderRadius: '8px',
                padding: '8px 12px',
                margin: '3px 0',
                cursor: 'pointer',
                textAlign: 'left',
              }}
              title="Abrir Marco Legal y Coljuegos en Ventana Nativa"
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <span style={{ fontSize: '16px' }}>📜</span>
                <span style={{ fontSize: '12.5px' }}>Marco Legal &amp; Coljuegos</span>
              </div>
              <span style={{ fontSize: '10px', background: 'rgba(0, 122, 255, 0.2)', border: '1px solid #007AFF', padding: '2px 6px', borderRadius: '4px', fontWeight: 800, color: '#bae6fd' }}>
                Ver Ley
              </span>
            </button>

            {/* 3. VERIFICADOR NOTARIAL */}
            <button
              type="button"
              onClick={() => setTransparencyTab('verificador')}
              className="toc-link"
              style={{
                width: '100%',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                background: 'rgba(16, 185, 129, 0.08)',
                border: '1px solid rgba(16, 185, 129, 0.35)',
                color: '#34d399',
                fontWeight: 700,
                borderRadius: '8px',
                padding: '8px 12px',
                margin: '3px 0',
                cursor: 'pointer',
                textAlign: 'left',
              }}
              title="Abrir Verificador Notarial en Ventana Nativa"
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <span style={{ fontSize: '16px' }}>🔍</span>
                <span style={{ fontSize: '12.5px' }}>Verificador Notarial</span>
              </div>
              <span style={{ fontSize: '10px', background: 'rgba(16, 185, 129, 0.2)', border: '1px solid #10b981', padding: '2px 6px', borderRadius: '4px', fontWeight: 800, color: '#a7f3d0' }}>
                En Vivo 🟢
              </span>
            </button>

            <Link
              href="/terminos"
              className={`toc-link ${pathname === '/terminos' ? 'active' : ''}`}
              style={{ marginTop: '4px' }}
            >
              <span>📄</span> Términos y Condiciones
            </Link>
          </nav>
        </div>

        <div className="toc-pro-summary">
          <strong>⚡ Modo Escritorio Activo</strong>
          <p>Explora sorteos, sigue tiendas y gestiona tus boletas con vista extendida en PC/Tablet.</p>
        </div>
      </aside>

      {/* VENTANA NATIVA MODAL FLOTANTE */}
      <NativeTransparencyModal
        isOpen={transparencyTab !== null}
        initialTab={transparencyTab || 'matematico'}
        onClose={() => setTransparencyTab(null)}
      />
    </>
  );
}
