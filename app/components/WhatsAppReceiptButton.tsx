"use client";

import { useState } from "react";

interface Props {
  drawTitle: string;
  ticketNumbers: (number | string)[];
  totalAmount?: number | string;
  reference?: string;
  drawDate?: string;
  buyerName?: string;
  variant?: "receipt" | "share";
}

export default function WhatsAppReceiptButton({
  drawTitle,
  ticketNumbers,
  totalAmount,
  reference,
  drawDate,
  buyerName,
  variant = "receipt"
}: Props) {
  const [copied, setCopied] = useState(false);

  const formattedNumbers = ticketNumbers.map(n => `#${n}`).join(", ");
  const formattedAmount = totalAmount
    ? typeof totalAmount === "number"
      ? `$${totalAmount.toLocaleString("es-CO")} COP`
      : totalAmount
    : "";

  const receiptMessage = variant === "receipt"
    ? `🎟️ *COMPROBANTE OFICIAL DE COMPRA - EL GANADOR*
━━━━━━━━━━━━━━━━━━━━━━━━━━
🏆 *Sorteo:* ${drawTitle}
🔢 *Tus Balotas Oficiales:* ${formattedNumbers}
${formattedAmount ? `💰 *Valor Pagado:* ${formattedAmount}\n` : ""}${reference ? `🛡️ *Referencia Wompi:* ${reference}\n` : ""}${drawDate ? `📅 *Fecha del Juego:* ${drawDate}\n` : ""}${buyerName ? `👤 *Titular:* ${buyerName}\n` : ""}━━━━━━━━━━━━━━━━━━━━━━━━━━
🔴 *Transmisión en Vivo:*
https://el-ganador-mvp.vercel.app/sorteo-en-vivo

*Operación regulada bajo la Ley 643 de 2001. ¡Mucha suerte! 🍀*`
    : `🎟️ *¡Ya tengo mis números de la suerte en El Ganador!* 🍀
Sorteo: *${drawTitle}*
Mis balotas: *${formattedNumbers}*

¿Te animas a participar? Consigue tus números aquí antes de que se agoten:
https://el-ganador-mvp.vercel.app`;

  const whatsappUrl = `https://api.whatsapp.com/send?text=${encodeURIComponent(receiptMessage)}`;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(receiptMessage);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {}
  };

  return (
    <div style={{ display: "flex", gap: "8px", width: "100%" }}>
      <a
        href={whatsappUrl}
        target="_blank"
        rel="noopener noreferrer"
        style={{
          flex: 1,
          display: "inline-flex",
          alignItems: "center",
          justifyContent: "center",
          gap: "8px",
          background: "linear-gradient(135deg, #25D366 0%, #128C7E 100%)",
          color: "#ffffff",
          padding: "11px 16px",
          borderRadius: "12px",
          fontWeight: "800",
          fontSize: "13px",
          textDecoration: "none",
          boxShadow: "0 3px 12px rgba(37, 211, 102, 0.35)",
          transition: "transform 0.15s ease",
          textAlign: "center"
        }}
      >
        <svg width="17" height="17" viewBox="0 0 24 24" fill="currentColor">
          <path d="M12.031 6.172c-3.181 0-5.767 2.586-5.768 5.766-.001 1.298.38 2.27 1.019 3.287l-.582 2.128 2.182-.573c.978.58 1.911.928 3.145.929 3.178 0 5.767-2.587 5.768-5.766.001-3.187-2.575-5.77-5.764-5.771zm3.392 8.244c-.144.405-.837.774-1.17.824-.299.045-.677.063-1.092-.069-.252-.08-.575-.187-.988-.365-1.739-.751-2.874-2.502-2.961-2.617-.087-.116-.708-.94-.708-1.793s.448-1.273.607-1.446c.159-.173.346-.217.462-.217l.332.006c.106.005.249-.04.39.298.144.347.491 1.2.534 1.287.043.087.072.188.014.304-.058.116-.087.188-.173.289l-.26.304c-.087.086-.177.18-.076.354.101.174.449.741.964 1.201.662.591 1.221.774 1.394.86s.275.072.376-.043c.101-.116.433-.506.549-.68.116-.173.231-.145.39-.087s1.011.477 1.184.564.289.13.332.202c.045.072.045.419-.1.824zm-3.423-14.416c-6.627 0-12 5.373-12 12 0 2.159.57 4.184 1.564 5.938l-1.564 5.713 5.861-1.538c1.701.928 3.654 1.455 5.729 1.455 6.627 0 12-5.373 12-12 0-6.627-5.373-12-12-12z"/>
        </svg>
        <span>{variant === "receipt" ? "Enviar Comprobante a WhatsApp" : "Compartir en WhatsApp"}</span>
      </a>

      <button
        type="button"
        onClick={handleCopy}
        style={{
          background: copied ? "rgba(16, 185, 129, 0.2)" : "rgba(255, 255, 255, 0.08)",
          border: copied ? "1.2px solid #10b981" : "1.2px solid rgba(255, 255, 255, 0.18)",
          color: copied ? "#6ee7b7" : "#cbd5e1",
          borderRadius: "12px",
          padding: "0 12px",
          fontSize: "12px",
          fontWeight: "700",
          cursor: "pointer",
          display: "flex",
          alignItems: "center",
          gap: "4px",
          flexShrink: 0
        }}
        title="Copiar texto del comprobante"
      >
        <span>{copied ? "✓ Copiado" : "📋 Copiar"}</span>
      </button>
    </div>
  );
}
