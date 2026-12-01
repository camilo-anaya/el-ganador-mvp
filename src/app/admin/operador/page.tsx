'use client';

import React, { useEffect, useState, useCallback } from 'react';
import Link from 'next/link';
import { useTheme } from '@/context/ThemeContext';

interface OperatorDraw {
  id: string;
  title: string;
  category: string;
  unit_price: number;
  total_tickets: number;
  published: number;
  scheduled_at: string | null;
  created_at: string;
  business_name: string | null;
  sold_count: number;
  reserved_count: number;
  review_status: string;
  sales_closed: boolean;
  sales_closed_at: string | null;
  eligible_count: number | null;
  eligible_hash: string | null;
  winner_ticket: string | null;
  winner_name: string | null;
  acta_hash: string | null;
  drawn_at: string | null;
  operator_notes: string | null;
}

interface OperatorMerchant {
  id: string;
  display_name: string;
  email: string;
  business_name: string;
  business_city: string;
  category: string;
  tax_id: string;
  plan: string;
  account_status: string;
  created_at: string;
  kyb_status: string;
  kyb_notes: string | null;
}

interface AuditLogEntry {
  id: string;
  actor: string;
  entity_type: string;
  entity_id: string;
  action: string;
  details_json: string;
  entry_hash: string;
  created_at: string;
}

const STATUS_BADGE: Record<string, { label: string; bg: string; color: string }> = {
  pending_review: { label: '⏳ Pendiente de Revisión', bg: '#fef3c7', color: '#92400e' },
  approved: { label: '✅ Aprobada / En Venta', bg: '#dcfce7', color: '#166534' },
  changes_requested: { label: '📝 Requiere Ajustes', bg: '#ffedd5', color: '#9a3412' },
  rejected: { label: '🚫 Rechazada', bg: '#fee2e2', color: '#991b1b' },
  sales_closed: { label: '🔒 Ventas Cerradas (Congelada)', bg: '#e0f2fe', color: '#075985' },
  drawn: { label: '🏆 Sorteo Oficial Inmutable', bg: '#f3e8ff', color: '#6b21a8' },
  pending: { label: '⏳ KYB Pendiente', bg: '#fef3c7', color: '#92400e' },
  verified: { label: '✅ Comercio Verificado', bg: '#dcfce7', color: '#166534' },
  suspended: { label: '🚫 Suspendido', bg: '#fee2e2', color: '#991b1b' },
};

export default function OperatorConsolePage() {
  const { theme } = useTheme();
  const isDark = theme === 'dark';

  const [tab, setTab] = useState<'draws' | 'merchants' | 'audit'>('draws');
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [operatorInfo, setOperatorInfo] = useState<{ email: string; name: string } | null>(null);
  const [draws, setDraws] = useState<OperatorDraw[]>([]);
  const [merchants, setMerchants] = useState<OperatorMerchant[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);
  const [toast, setToast] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const notify = (type: 'ok' | 'err', text: string) => {
    setToast({ type, text });
    setTimeout(() => setToast(null), 5000);
  };

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/admin/operator', { cache: 'no-store' });
      const data = await res.json();
      if (!res.ok) {
        notify('err', data.error || 'No pudimos cargar el panel del operador.');
        return;
      }
      setOperatorInfo(data.operator || null);
      setDraws(Array.isArray(data.draws) ? data.draws : []);
      setMerchants(Array.isArray(data.merchants) ? data.merchants : []);
      setAuditLogs(Array.isArray(data.auditLogs) ? data.auditLogs : []);
    } catch {
      notify('err', 'Error de conexión con el servidor de operador.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const runAction = async (payload: Record<string, unknown>, key: string, successMsg: string) => {
    setBusyId(key);
    try {
      const res = await fetch('/api/admin/operator', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        notify('err', data.error || 'No se pudo completar la acción.');
        return;
      }
      notify('ok', successMsg);
      await loadData();
    } catch {
      notify('err', 'Error de red ejecutando la acción.');
    } finally {
      setBusyId(null);
    }
  };

  const bg = isDark ? '#070b14' : '#f8fafc';
  const cardBg = isDark ? '#111827' : '#ffffff';
  const border = isDark ? 'rgba(255,255,255,0.1)' : '#e2e8f0';
  const textMain = isDark ? '#ffffff' : '#0f172a';
  const textSub = isDark ? '#94a3b8' : '#475569';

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
          padding: 'calc(env(safe-area-inset-top, 0px) + 12px) 18px 12px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '12px',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <Link
            href="/admin"
            style={{
              color: '#007AFF',
              fontWeight: 900,
              fontSize: '18px',
              textDecoration: 'none',
            }}
          >
            ←
          </Link>
          <div>
            <div style={{ fontSize: '15px', fontWeight: 900, color: textMain }}>
              🛡️ Control de Operador · SOLVIO
            </div>
            <small style={{ fontSize: '11.5px', color: textSub }}>
              Aprobación de Rifas, Verificación KYB, Cierre de Ventas y Actas Inmutables
              {operatorInfo ? ` · ${operatorInfo.email}` : ''}
            </small>
          </div>
        </div>
        <button
          type="button"
          onClick={loadData}
          style={{
            padding: '7px 12px',
            borderRadius: '10px',
            border: `1px solid ${border}`,
            background: cardBg,
            color: textMain,
            fontSize: '12px',
            fontWeight: 800,
            cursor: 'pointer',
          }}
        >
          🔄 Actualizar
        </button>
      </header>

      <main style={{ maxWidth: '1060px', margin: '0 auto', padding: '18px 16px' }}>
        {toast && (
          <div
            style={{
              marginBottom: '14px',
              padding: '12px 16px',
              borderRadius: '12px',
              fontWeight: 800,
              fontSize: '13px',
              background: toast.type === 'ok' ? '#ecfdf5' : '#fef2f2',
              border: toast.type === 'ok' ? '1px solid #10b981' : '1px solid #ef4444',
              color: toast.type === 'ok' ? '#065f46' : '#991b1b',
            }}
          >
            {toast.text}
          </div>
        )}

        {/* Pestañas */}
        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginBottom: '18px' }}>
          {[
            { id: 'draws' as const, label: `🎟️ Rifas y Sorteos (${draws.length})` },
            { id: 'merchants' as const, label: `🏪 Comercios KYB (${merchants.length})` },
            { id: 'audit' as const, label: `📜 Bitácora SHA-256 (${auditLogs.length})` },
          ].map((item) => {
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                style={{
                  padding: '10px 16px',
                  borderRadius: '12px',
                  border: active ? '1.5px solid #007AFF' : `1px solid ${border}`,
                  background: active ? '#007AFF' : cardBg,
                  color: active ? '#ffffff' : textMain,
                  fontWeight: 800,
                  fontSize: '13px',
                  cursor: 'pointer',
                }}
              >
                {item.label}
              </button>
            );
          })}
        </div>

        {loading ? (
          <div style={{ padding: '40px', textAlign: 'center', color: textSub, fontWeight: 700 }}>
            Cargando registros del operador...
          </div>
        ) : tab === 'draws' ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
            {draws.length === 0 ? (
              <div
                style={{
                  padding: '32px',
                  borderRadius: '16px',
                  background: cardBg,
                  border: `1px solid ${border}`,
                  textAlign: 'center',
                  color: textSub,
                }}
              >
                Aún no hay rifas registradas en la base de datos.
              </div>
            ) : (
              draws.map((d) => {
                const badge = STATUS_BADGE[d.review_status] || STATUS_BADGE.pending_review;
                const isLocked = d.review_status === 'drawn';
                return (
                  <article
                    key={d.id}
                    style={{
                      background: cardBg,
                      border: `1px solid ${border}`,
                      borderRadius: '18px',
                      padding: '18px',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '12px',
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '10px', flexWrap: 'wrap' }}>
                      <div>
                        <div style={{ fontSize: '16px', fontWeight: 900, color: textMain }}>{d.title}</div>
                        <div style={{ fontSize: '12px', color: textSub, marginTop: '3px' }}>
                          🏪 {d.business_name || 'Comercio'} · {d.category} · ID: <code>{d.id}</code>
                        </div>
                        <div style={{ fontSize: '12.5px', color: textSub, marginTop: '4px' }}>
                          Boleta: <strong>${Number(d.unit_price || 0).toLocaleString('es-CO')} COP</strong> · Vendidas:{' '}
                          <strong style={{ color: '#10b981' }}>{d.sold_count}</strong> / {d.total_tickets} (Reservadas: {d.reserved_count})
                        </div>
                      </div>
                      <span
                        style={{
                          padding: '5px 12px',
                          borderRadius: '999px',
                          background: badge.bg,
                          color: badge.color,
                          fontSize: '11.5px',
                          fontWeight: 800,
                        }}
                      >
                        {badge.label}
                      </span>
                    </div>

                    {/* Snapshot congelado y Resultado Inmutable */}
                    {d.eligible_hash && (
                      <div
                        style={{
                          padding: '10px 12px',
                          borderRadius: '10px',
                          background: isDark ? 'rgba(2,132,199,0.12)' : '#f0f9ff',
                          border: '1px solid rgba(2,132,199,0.3)',
                          fontSize: '11.5px',
                          wordBreak: 'break-all',
                        }}
                      >
                        <strong>🔒 Padrón Congelado ({d.eligible_count} boletas vendidas):</strong>{' '}
                        <code>{d.eligible_hash}</code>
                      </div>
                    )}

                    {d.winner_ticket && (
                      <div
                        style={{
                          padding: '12px 14px',
                          borderRadius: '12px',
                          background: isDark ? 'rgba(147,51,234,0.18)' : '#faf5ff',
                          border: '1.5px solid #9333ea',
                          fontSize: '12.5px',
                          wordBreak: 'break-all',
                        }}
                      >
                        <div style={{ fontWeight: 900, fontSize: '14px', marginBottom: '4px' }}>
                          🏆 GANADOR OFICIAL INMUTABLE: Balota #{d.winner_ticket} · {d.winner_name}
                        </div>
                        <div>
                          <strong>Sello Acta SHA-256:</strong> <code>{d.acta_hash}</code>
                        </div>
                      </div>
                    )}

                    {/* Botones de Control del Operador */}
                    {!isLocked && (
                      <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', paddingTop: '4px' }}>
                        <button
                          type="button"
                          disabled={busyId === `${d.id}-approve`}
                          onClick={() =>
                            runAction(
                              { action: 'review_draw', drawId: d.id, decision: 'approved', notes: 'Aprobada por operador' },
                              `${d.id}-approve`,
                              `✅ Rifa "${d.title}" aprobada y habilitada en vitrina.`
                            )
                          }
                          style={{
                            padding: '8px 13px',
                            borderRadius: '10px',
                            border: 'none',
                            background: '#10b981',
                            color: '#ffffff',
                            fontWeight: 800,
                            fontSize: '12px',
                            cursor: 'pointer',
                          }}
                        >
                          ✅ Aprobar y Publicar
                        </button>

                        <button
                          type="button"
                          disabled={busyId === `${d.id}-changes`}
                          onClick={() => {
                            const notes = window.prompt('Indica qué ajustes debe realizar el comercio:', 'Verificar soporte de propiedad del premio');
                            if (notes === null) return;
                            runAction(
                              { action: 'review_draw', drawId: d.id, decision: 'changes_requested', notes },
                              `${d.id}-changes`,
                              `📝 Rifa pausada con solicitud de ajustes.`
                            );
                          }}
                          style={{
                            padding: '8px 13px',
                            borderRadius: '10px',
                            border: `1px solid ${border}`,
                            background: isDark ? '#1e293b' : '#fff7ed',
                            color: isDark ? '#fdba74' : '#9a3412',
                            fontWeight: 800,
                            fontSize: '12px',
                            cursor: 'pointer',
                          }}
                        >
                          📝 Pedir Ajustes
                        </button>

                        <button
                          type="button"
                          disabled={busyId === `${d.id}-close` || d.sales_closed}
                          onClick={() => {
                            if (!window.confirm(`¿Cerrar ventas oficialmente de "${d.title}" y congelar el padrón de ${d.sold_count} boletas vendidas? Nadie podrá comprar más boletas.`)) return;
                            runAction(
                              { action: 'close_sales', drawId: d.id },
                              `${d.id}-close`,
                              `🔒 Ventas cerradas y padrón congelado con SHA-256.`
                            );
                          }}
                          style={{
                            padding: '8px 13px',
                            borderRadius: '10px',
                            border: 'none',
                            background: d.sales_closed ? '#64748b' : '#0284c7',
                            color: '#ffffff',
                            fontWeight: 800,
                            fontSize: '12px',
                            cursor: d.sales_closed ? 'not-allowed' : 'pointer',
                          }}
                        >
                          {d.sales_closed ? '🔒 Ventas ya Cerradas' : '🔒 Cerrar Ventas y Congelar'}
                        </button>

                        {d.sales_closed && (
                          <button
                            type="button"
                            disabled={busyId === `${d.id}-draw`}
                            onClick={() => {
                              if (!window.confirm(`⚠️ ACCIÓN IRREVERSIBLE: ¿Ejecutar el sorteo oficial inmutable en servidor para "${d.title}" sobre las boletas vendidas congeladas?`)) return;
                              runAction(
                                { action: 'execute_official_draw', drawId: d.id },
                                `${d.id}-draw`,
                                `🏆 ¡Sorteo oficial ejecutado y sellado con acta SHA-256!`
                              );
                            }}
                            style={{
                              padding: '8px 14px',
                              borderRadius: '10px',
                              border: 'none',
                              background: 'linear-gradient(135deg, #7c3aed 0%, #4f46e5 100%)',
                              color: '#ffffff',
                              fontWeight: 900,
                              fontSize: '12px',
                              cursor: 'pointer',
                            }}
                          >
                            🏆 Ejecutar Sorteo Oficial Inmutable
                          </button>
                        )}
                      </div>
                    )}
                  </article>
                );
              })
            )}
          </div>
        ) : tab === 'merchants' ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            {merchants.map((m) => {
              const badge = STATUS_BADGE[m.kyb_status] || STATUS_BADGE.pending;
              return (
                <article
                  key={m.id}
                  style={{
                    background: cardBg,
                    border: `1px solid ${border}`,
                    borderRadius: '16px',
                    padding: '16px',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '10px',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '10px', flexWrap: 'wrap' }}>
                    <div>
                      <div style={{ fontSize: '15.5px', fontWeight: 900 }}>{m.business_name || m.display_name}</div>
                      <div style={{ fontSize: '12px', color: textSub }}>
                        📧 {m.email} · 📍 {m.business_city || 'Colombia'} · NIT/Doc: <strong>{m.tax_id || 'Pendiente'}</strong> · Plan: <strong>{m.plan}</strong>
                      </div>
                      {m.kyb_notes && (
                        <div style={{ fontSize: '11.5px', color: '#f59e0b', marginTop: '4px' }}>
                          Nota operador: {m.kyb_notes}
                        </div>
                      )}
                    </div>
                    <span
                      style={{
                        padding: '5px 12px',
                        borderRadius: '999px',
                        background: badge.bg,
                        color: badge.color,
                        fontSize: '11.5px',
                        fontWeight: 800,
                      }}
                    >
                      {badge.label}
                    </span>
                  </div>

                  <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                    <button
                      type="button"
                      disabled={busyId === `${m.id}-verify`}
                      onClick={() =>
                        runAction(
                          { action: 'review_merchant', accountId: m.id, kybStatus: 'verified', notes: 'Documentación KYB aprobada' },
                          `${m.id}-verify`,
                          `✅ Comercio "${m.business_name || m.email}" verificado.`
                        )
                      }
                      style={{
                        padding: '8px 13px',
                        borderRadius: '10px',
                        border: 'none',
                        background: '#10b981',
                        color: '#ffffff',
                        fontWeight: 800,
                        fontSize: '12px',
                        cursor: 'pointer',
                      }}
                    >
                      ✅ Verificar KYB
                    </button>
                    <button
                      type="button"
                      disabled={busyId === `${m.id}-adj`}
                      onClick={() => {
                        const notes = window.prompt('Motivo de ajuste KYB:', 'Adjuntar RUT actualizado');
                        if (notes === null) return;
                        runAction(
                          { action: 'review_merchant', accountId: m.id, kybStatus: 'changes_requested', notes },
                          `${m.id}-adj`,
                          `📝 Solicitud de ajustes enviada.`
                        );
                      }}
                      style={{
                        padding: '8px 13px',
                        borderRadius: '10px',
                        border: `1px solid ${border}`,
                        background: 'transparent',
                        color: textMain,
                        fontWeight: 800,
                        fontSize: '12px',
                        cursor: 'pointer',
                      }}
                    >
                      📝 Pedir Ajustes
                    </button>
                    <button
                      type="button"
                      disabled={busyId === `${m.id}-susp`}
                      onClick={() => {
                        const notes = window.prompt('Motivo de suspensión del comercio:', 'Incumplimiento de requisitos');
                        if (notes === null) return;
                        runAction(
                          { action: 'review_merchant', accountId: m.id, kybStatus: 'suspended', notes },
                          `${m.id}-susp`,
                          `🚫 Comercio suspendido.`
                        );
                      }}
                      style={{
                        padding: '8px 13px',
                        borderRadius: '10px',
                        border: 'none',
                        background: '#ef4444',
                        color: '#ffffff',
                        fontWeight: 800,
                        fontSize: '12px',
                        cursor: 'pointer',
                      }}
                    >
                      🚫 Suspender
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            {auditLogs.length === 0 ? (
              <div
                style={{
                  padding: '32px',
                  borderRadius: '16px',
                  background: cardBg,
                  border: `1px solid ${border}`,
                  textAlign: 'center',
                  color: textSub,
                }}
              >
                La bitácora inmutable registrará aquí cada aprobación, cierre de ventas y sorteo oficial ejecutado.
              </div>
            ) : (
              auditLogs.map((log) => (
                <div
                  key={log.id}
                  style={{
                    background: cardBg,
                    border: `1px solid ${border}`,
                    borderRadius: '14px',
                    padding: '14px',
                    fontSize: '12px',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '6px', marginBottom: '4px' }}>
                    <strong style={{ color: '#007AFF' }}>{log.action}</strong>
                    <span style={{ color: textSub }}>{new Date(log.created_at).toLocaleString('es-CO')}</span>
                  </div>
                  <div style={{ color: textMain }}>
                    Actor: <strong>{log.actor}</strong> · Entidad: <code>{log.entity_type}:{log.entity_id}</code>
                  </div>
                  <div style={{ color: textSub, marginTop: '4px', wordBreak: 'break-all' }}>
                    Detalles: <code>{log.details_json}</code>
                  </div>
                  <div style={{ color: '#10b981', marginTop: '4px', fontSize: '11px', wordBreak: 'break-all' }}>
                    SHA-256: <code>{log.entry_hash}</code>
                  </div>
                </div>
              ))
            )}
          </div>
        )}
      </main>
    </div>
  );
}
