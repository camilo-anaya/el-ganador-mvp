'use client';

import React, { useState } from 'react';

interface CalendarReminderProps {
  drawTitle?: string;
  ticketNumbers?: (string | number)[];
  drawDate?: string | Date;
  customLocationUrl?: string;
}

export default function CalendarReminderButton({
  drawTitle = 'Sorteo Oficial El Ganador',
  ticketNumbers = [],
  drawDate,
  customLocationUrl = 'https://el-ganador-mvp.vercel.app/sorteo-en-vivo',
}: CalendarReminderProps) {
  const [downloadSuccess, setDownloadSuccess] = useState(false);

  // Determinar la fecha objetivo (si no hay fecha especificada, programar para el próximo sábado a las 8:00 PM hora Colombia)
  const targetDate = React.useMemo(() => {
    if (drawDate) {
      const d = new Date(drawDate);
      if (!isNaN(d.getTime())) return d;
    }
    const now = new Date();
    const dayOfWeek = now.getDay();
    // Próximo sábado (día 6) o hoy si es sábado antes de las 8pm
    let daysUntilSaturday = (6 - dayOfWeek + 7) % 7;
    if (daysUntilSaturday === 0 && now.getHours() >= 20) {
      daysUntilSaturday = 7;
    }
    const sat = new Date(now.getFullYear(), now.getMonth(), now.getDate() + daysUntilSaturday, 20, 0, 0);
    return sat;
  }, [drawDate]);

  // Formato iCalendar UTC: YYYYMMDDTHHmmssZ
  const formatDateToICS = (date: Date) => {
    return date.toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z';
  };

  const startTimeICS = formatDateToICS(targetDate);
  const endTimeICS = formatDateToICS(new Date(targetDate.getTime() + 60 * 60 * 1000)); // +1 hora

  const ticketsFormatted = ticketNumbers.length > 0
    ? ticketNumbers.map((n) => `#${n}`).join(', ')
    : 'Verificadas en tu cuenta';

  const eventTitle = `🔴 Sorteo en Vivo: ${drawTitle} - EL GANADOR`;
  const eventDescription = `¡Recordatorio de tu sorteo en EL GANADOR!\n\nTus números y balotas oficiales son: ${ticketsFormatted}.\n\nTransmisión oficial en vivo con balotera 3D y notaría criptográfica en:\n${customLocationUrl}\n\n¡Muchos éxitos!`;

  // 1. URL directa para Google Calendar (Android / Navegadores)
  const googleCalendarUrl = `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${encodeURIComponent(
    eventTitle
  )}&dates=${startTimeICS}/${endTimeICS}&details=${encodeURIComponent(
    eventDescription
  )}&location=${encodeURIComponent(customLocationUrl)}`;

  // 2. Generador de archivo .ICS (Apple Calendar para iPhone/iPad/Mac y Android)
  const handleDownloadICS = (isApple: boolean = false) => {
    const icsContent = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//El Ganador Colombia//Rifas y Sorteos Oficiales//ES',
      'CALSCALE:GREGORIAN',
      'METHOD:PUBLISH',
      'BEGIN:VEVENT',
      `UID:el-ganador-${Date.now()}@elganador.co`,
      `DTSTAMP:${startTimeICS}`,
      `DTSTART:${startTimeICS}`,
      `DTEND:${endTimeICS}`,
      `SUMMARY:${eventTitle}`,
      `DESCRIPTION:${eventDescription.replace(/\n/g, '\\n')}`,
      `LOCATION:${customLocationUrl}`,
      'STATUS:CONFIRMED',
      'BEGIN:VALARM',
      'TRIGGER:-PT30M',
      'ACTION:DISPLAY',
      'DESCRIPTION:¡Tu sorteo en El Ganador comienza en 30 minutos!',
      'END:VALARM',
      'BEGIN:VALARM',
      'TRIGGER:-PT5M',
      'ACTION:DISPLAY',
      'DESCRIPTION:🔴 ¡La balotera 3D de El Ganador está por girar!',
      'END:VALARM',
      'END:VEVENT',
      'END:VCALENDAR',
    ].join('\r\n');

    const blob = new Blob([icsContent], { type: 'text/calendar;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `sorteo-el-ganador-${Date.now()}.ics`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);

    setDownloadSuccess(true);
    setTimeout(() => setDownloadSuccess(false), 4000);
  };

  return (
    <div
      style={{
        width: '100%',
        background: 'linear-gradient(135deg, rgba(15, 23, 42, 0.95), rgba(2, 6, 23, 0.98))',
        border: '1.5px solid rgba(56, 189, 248, 0.4)',
        borderRadius: '14px',
        padding: '14px 16px',
        color: '#f8fafc',
        boxSizing: 'border-box',
        margin: '10px 0',
        display: 'flex',
        flexDirection: 'column',
        gap: '10px',
        boxShadow: '0 4px 16px rgba(0, 0, 0, 0.35)',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
        <span style={{ fontSize: '18px' }}>⏰</span>
        <div>
          <strong style={{ fontSize: '13px', display: 'block', color: '#38bdf8' }}>
            Agendar Recordatorio para el Día del Sorteo
          </strong>
          <small style={{ fontSize: '11px', color: '#94a3b8' }}>
            Recibe una alerta automática en tu celular antes de que comience el juego
          </small>
        </div>
      </div>

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))',
          gap: '8px',
          marginTop: '2px',
        }}
      >
        {/* BOTÓN GOOGLE CALENDAR (ANDROID / PC) */}
        <a
          href={googleCalendarUrl}
          target="_blank"
          rel="noopener noreferrer"
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '6px',
            padding: '8px 12px',
            background: 'rgba(255, 255, 255, 0.08)',
            border: '1px solid rgba(56, 189, 248, 0.35)',
            borderRadius: '10px',
            color: '#ffffff',
            fontSize: '12px',
            fontWeight: '700',
            textDecoration: 'none',
            transition: 'all 0.2s ease',
          }}
          title="Agregar recordatorio a Google Calendar (Android y PC)"
        >
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none">
            <rect width="24" height="24" rx="4" fill="#4285F4" />
            <path d="M17 11h-4V7h-2v4H7v2h4v4h2v-4h4v-2z" fill="#fff" />
          </svg>
          <span>Google Calendar</span>
        </a>

        {/* BOTÓN APPLE CALENDAR (IPHONE / IPAD / MAC) */}
        <button
          type="button"
          onClick={() => handleDownloadICS(true)}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '6px',
            padding: '8px 12px',
            background: 'rgba(255, 255, 255, 0.08)',
            border: '1px solid rgba(255, 255, 255, 0.25)',
            borderRadius: '10px',
            color: '#ffffff',
            fontSize: '12px',
            fontWeight: '700',
            cursor: 'pointer',
            transition: 'all 0.2s ease',
          }}
          title="Agregar a Apple Calendar (iPhone, iPad, Mac)"
        >
          <span style={{ fontSize: '14px' }}>🍏</span>
          <span>Apple (iPhone)</span>
        </button>

        {/* BOTÓN DESCARGAR .ICS UNIVERSAL (ANDROID / OUTLOOK) */}
        <button
          type="button"
          onClick={() => handleDownloadICS(false)}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '6px',
            padding: '8px 12px',
            background: 'rgba(255, 255, 255, 0.08)',
            border: '1px solid rgba(255, 255, 255, 0.25)',
            borderRadius: '10px',
            color: '#ffffff',
            fontSize: '12px',
            fontWeight: '700',
            cursor: 'pointer',
            transition: 'all 0.2s ease',
          }}
          title="Descargar archivo de calendario .ICS para Android y Outlook"
        >
          <span>📥</span>
          <span>Descargar .ICS</span>
        </button>
      </div>

      {downloadSuccess && (
        <span style={{ fontSize: '11px', color: '#4ade80', textAlign: 'center', fontWeight: 'bold' }}>
          ✓ Archivo de calendario listo. ¡Ábrelo para guardar el recordatorio en tu teléfono!
        </span>
      )}
    </div>
  );
}
