'use client';

import React from 'react';
import Link from 'next/link';

export default function MathematicalCertificateCard() {
  return (
    <Link
      href="/certificado-matematico"
      target="_blank"
      rel="noopener noreferrer"
      className="math-cert-card-link"
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        padding: '10px 12px',
        borderRadius: '10px',
        background: 'linear-gradient(135deg, rgba(15, 23, 42, 0.98) 0%, rgba(10, 16, 28, 0.99) 100%)',
        border: '1.5px solid #d4af37',
        color: '#f5d47a',
        fontWeight: 800,
        textDecoration: 'none',
        margin: '6px 0',
        boxShadow: '0 4px 14px rgba(0, 0, 0, 0.35)',
        width: '100%',
        boxSizing: 'border-box',
      }}
      title="Abrir Certificado Matemático y Criptográfico en una nueva ventana"
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
        <span style={{ fontSize: '18px' }}>📐</span>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '5px' }}>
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
          background: 'rgba(245, 212, 122, 0.2)',
          border: '1px solid #d4af37',
          padding: '3px 7px',
          borderRadius: '5px',
          fontWeight: 900,
          color: '#fef08a',
          whiteSpace: 'nowrap',
        }}
      >
        Nueva Ventana ↗
      </span>
    </Link>
  );
}
