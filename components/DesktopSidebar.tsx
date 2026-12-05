'use client';

// components/DesktopSidebar.tsx
// Navegación de escritorio EXCLUSIVA de la superficie CLIENTE.
// La navegación empresarial vive en components/business/BusinessSidebar.tsx.

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { performLogout } from '@/lib/logout';
import { readSurface } from '@/lib/auth-role';
import MathematicalCertificateCard from '@/components/MathematicalCertificateCard';
import { useTheme } from '@/context/ThemeContext';

export default function DesktopSidebar() {
  const pathname = usePathname();
  const [isBusiness, setIsBusiness] = useState(false);
  const { theme, toggleTheme } = useTheme();

  useEffect(() => {
    setIsBusiness(readSurface() === 'business');
  }, []);

  return (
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
          <Link
            href="/subir-rifa"
            className={`toc-link ${pathname === '/subir-rifa' ? 'active' : ''}`}
            style={{
              background: 'linear-gradient(135deg, #10b981 0%, #007AFF 100%)',
              color: '#ffffff',
              fontWeight: 900,
              marginBottom: '4px',
            }}
          >
            <span>🎁</span> Subir Rifa en Vivo (1–100)
          </Link>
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
            onClick={toggleTheme}
            className="toc-link"
            style={{
              width: '100%',
              background: 'transparent',
              border: 'none',
              color: 'inherit',
              cursor: 'pointer',
              textAlign: 'left',
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
            }}
          >
            <span>{theme === 'dark' ? '☀️' : '🌙'}</span>
            <span>{theme === 'dark' ? 'Modo Claro' : 'Modo Oscuro'}</span>
          </button>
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

      {/* Bloque 3: Normatividad y Transparencia Legal */}
      <div className="toc-section">
        <span className="toc-heading">⚖️ TRANSPARENCIA Y LEY</span>
        <nav className="toc-nav-list">
          {/* 1. MARCO LEGAL & COLJUEGOS - PÁGINA OFICIAL */}
          <Link
            href="/empresario/marco-legal"
            className={`toc-link ${pathname === '/empresario/marco-legal' ? 'active' : ''}`}
          >
            <span>📜</span> Marco Legal &amp; Coljuegos
          </Link>

          {/* 2. CÁLCULO MATEMÁTICO */}
          <Link
            href="/certificado-matematico"
            className={`toc-link ${pathname === '/certificado-matematico' ? 'active' : ''}`}
          >
            <span>📐</span> Cálculo Matemático
          </Link>

          {/* 3. TÉRMINOS Y CONDICIONES */}
          <Link
            href="/terminos"
            className={`toc-link ${pathname === '/terminos' ? 'active' : ''}`}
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
  );
}
