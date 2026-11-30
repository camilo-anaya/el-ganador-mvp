"use client";

import { useState } from "react";

interface Props {
  title: string;
  ticketNumbers?: (number | string)[];
  url?: string;
  buttonText?: string;
}

export default function SocialShareModal({
  title,
  ticketNumbers,
  url = "https://el-ganador-mvp.vercel.app",
  buttonText = "🚀 Compartir en Redes"
}: Props) {
  const [isOpen, setIsOpen] = useState(false);
  const [copied, setCopied] = useState(false);

  const numbersText = ticketNumbers && ticketNumbers.length > 0
    ? ` Mis balotas oficiales son: ${ticketNumbers.map(n => `#${n}`).join(", ")}.`
    : "";

  const shareText = `🎟️ ¡Participando por ${title} en El Ganador!${numbersText} ¡Asegura tu número antes de que se agoten! 🍀`;

  const handleShareClick = async () => {
    // Si el navegador soporta el Share Sheet nativo de iOS / Android
    if (typeof navigator !== "undefined" && navigator.share) {
      try {
        await navigator.share({
          title: `El Ganador - ${title}`,
          text: shareText,
          url: url,
        });
        return;
      } catch (err: any) {
        if (err.name !== "AbortError") {
          setIsOpen(true);
        }
        return;
      }
    }
    // Si es desktop o no soporta navigator.share, abrir modal
    setIsOpen(true);
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(`${shareText}\n${url}`);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {}
  };

  const whatsappUrl = `https://api.whatsapp.com/send?text=${encodeURIComponent(`${shareText}\n${url}`)}`;
  const facebookUrl = `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(url)}&quote=${encodeURIComponent(shareText)}`;
  const twitterUrl = `https://twitter.com/intent/tweet?text=${encodeURIComponent(shareText)}&url=${encodeURIComponent(url)}`;
  const telegramUrl = `https://t.me/share/url?url=${encodeURIComponent(url)}&text=${encodeURIComponent(shareText)}`;

  return (
    <>
      <button
        type="button"
        onClick={handleShareClick}
        style={{
          width: "100%",
          display: "inline-flex",
          alignItems: "center",
          justifyContent: "center",
          gap: "8px",
          background: "linear-gradient(135deg, rgba(245, 184, 46, 0.15) 0%, rgba(197, 139, 31, 0.22) 100%)",
          border: "1.2px solid rgba(245, 184, 46, 0.45)",
          color: "#fde68a",
          padding: "11px 16px",
          borderRadius: "12px",
          fontWeight: "800",
          fontSize: "13px",
          cursor: "pointer",
          boxShadow: "0 2px 8px rgba(0, 0, 0, 0.2)",
          transition: "transform 0.15s ease"
        }}
      >
        <span>🚀</span>
        <span>{buttonText}</span>
      </button>

      {/* Modal para computadores o navegadores sin Web Share API */}
      {isOpen && (
        <div
          onClick={() => setIsOpen(false)}
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(0, 0, 0, 0.75)",
            backdropFilter: "blur(6px)",
            zIndex: 999999,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: "16px"
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              width: "100%",
              maxWidth: "360px",
              background: "linear-gradient(145deg, #042417 0%, #021a10 100%)",
              border: "1.5px solid rgba(226, 176, 74, 0.5)",
              borderRadius: "20px",
              padding: "20px",
              color: "#ffffff",
              boxShadow: "0 20px 50px rgba(0, 0, 0, 0.8)",
              textAlign: "center"
            }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "12px" }}>
              <span style={{ fontSize: "16px", fontWeight: "900", color: "#fde68a" }}>
                Compartir Sorteo
              </span>
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                style={{ background: "none", border: "none", color: "#94a3b8", fontSize: "18px", cursor: "pointer", padding: "4px" }}
              >
                ✕
              </button>
            </div>

            <p style={{ fontSize: "12px", color: "#cbd5e1", marginBottom: "16px", lineHeight: "1.4" }}>
              Invita a tus amigos a participar por este gran premio y multiplica las posibilidades:
            </p>

            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "10px", marginBottom: "16px" }}>
              <a
                href={whatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: "6px",
                  background: "#25D366",
                  color: "#ffffff",
                  padding: "10px",
                  borderRadius: "10px",
                  fontSize: "12px",
                  fontWeight: "800",
                  textDecoration: "none"
                }}
              >
                WhatsApp
              </a>

              <a
                href={facebookUrl}
                target="_blank"
                rel="noopener noreferrer"
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: "6px",
                  background: "#1877F2",
                  color: "#ffffff",
                  padding: "10px",
                  borderRadius: "10px",
                  fontSize: "12px",
                  fontWeight: "800",
                  textDecoration: "none"
                }}
              >
                Facebook
              </a>

              <a
                href={twitterUrl}
                target="_blank"
                rel="noopener noreferrer"
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: "6px",
                  background: "#000000",
                  border: "1px solid #334155",
                  color: "#ffffff",
                  padding: "10px",
                  borderRadius: "10px",
                  fontSize: "12px",
                  fontWeight: "800",
                  textDecoration: "none"
                }}
              >
                X (Twitter)
              </a>

              <a
                href={telegramUrl}
                target="_blank"
                rel="noopener noreferrer"
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: "6px",
                  background: "#229ED9",
                  color: "#ffffff",
                  padding: "10px",
                  borderRadius: "10px",
                  fontSize: "12px",
                  fontWeight: "800",
                  textDecoration: "none"
                }}
              >
                Telegram
              </a>
            </div>

            <button
              type="button"
              onClick={handleCopy}
              style={{
                width: "100%",
                background: copied ? "rgba(16, 185, 129, 0.25)" : "rgba(255, 255, 255, 0.08)",
                border: copied ? "1.2px solid #10b981" : "1.2px solid rgba(255, 255, 255, 0.2)",
                color: copied ? "#6ee7b7" : "#f1f5f9",
                padding: "10px",
                borderRadius: "10px",
                fontSize: "12px",
                fontWeight: "700",
                cursor: "pointer",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                gap: "6px"
              }}
            >
              <span>{copied ? "✓ ¡Enlace copiado al portapapeles!" : "🔗 Copiar enlace para compartir"}</span>
            </button>
          </div>
        </div>
      )}
    </>
  );
}
