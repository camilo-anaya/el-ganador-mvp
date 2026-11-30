'use client';

import React from 'react';
import Link from 'next/link';

export default function MathematicalCertificateCard() {
  return (
    <Link
      href="/certificado-matematico"
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: '10px',
        padding: '10px 12px',
        borderRadius: '10px',
        textDecoration: 'none',
        color: 'inherit',
        fontWeight: 600,
      }}
      title="Ir a Cálculo Matemático"
    >
      <span>📐</span> Cálculo Matemático
    </Link>
  );
}
