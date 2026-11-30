"use client";

import { useEffect, useState } from "react";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
}

export default function PwaInstallBanner() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [showBanner, setShowBanner] = useState(false);
  const [isIos, setIsIos] = useState(false);
  const [isStandalone, setIsStandalone] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;

    // Verificar si ya está corriendo como app instalada (standalone)
    const isApp = window.matchMedia("(display-mode: standalone)").matches ||
      (window.navigator as any).standalone === true;

    if (isApp) {
      setIsStandalone(true);
      return;
    }

    // Comprobar si el usuario ya descartó el banner recientemente (3 días)
    const dismissedTime = localStorage.getItem("elganador_pwa_dismissed");
    if (dismissedTime && Date.now() - Number(dismissedTime) < 3 * 24 * 60 * 60 * 1000) {
      return;
    }

    // Detectar iOS Safari
    const ua = window.navigator.userAgent.toLowerCase();
    const isIosDevice = /iphone|ipad|ipod/.test(ua);
    setIsIos(isIosDevice);

    if (isIosDevice) {
      // En iOS mostramos la guía si no está instalada
      const timer = setTimeout(() => setShowBanner(true), 2500);
      return () => clearTimeout(timer);
    }

    // En Android / Chrome / Edge capturar evento nativo
    const handleBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
      setShowBanner(true);
    };

    window.addEventListener("beforeinstallprompt", handleBeforeInstall);

    return () => {
      window.removeEventListener("beforeinstallprompt", handleBeforeInstall);
    };
  }, []);

  const handleInstallClick = async () => {
    if (!deferredPrompt) return;
    try {
      await deferredPrompt.prompt();
      const choice = await deferredPrompt.userChoice;
      if (choice.outcome === "accepted") {
        setShowBanner(false);
      }
      setDeferredPrompt(null);
    } catch (e) {
      console.error("Error al disparar instalación PWA:", e);
    }
  };

  const handleDismiss = () => {
    setShowBanner(false);
    try {
      localStorage.setItem("elganador_pwa_dismissed", String(Date.now()));
    } catch {}
  };

  if (isStandalone || !showBanner) return null;

  return (
    <div
      style={{
        position: "fixed",
        bottom: "16px",
        left: "50%",
        transform: "translateX(-50%)",
        width: "calc(100% - 32px)",
        maxWidth: "420px",
        background: "linear-gradient(135deg, rgba(3, 40, 26, 0.97) 0%, rgba(2, 24, 15, 0.98) 100%)",
        border: "1.2px solid rgba(226, 176, 74, 0.55)",
        borderRadius: "16px",
        padding: "12px 14px",
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        gap: "12px",
        boxShadow: "0 10px 30px rgba(0, 0, 0, 0.65), 0 0 15px rgba(226, 176, 74, 0.2)",
        zIndex: 99999,
        backdropFilter: "blur(12px)",
        animation: "pwaSlideUp 0.35s cubic-bezier(0.16, 1, 0.3, 1)",
      }}
    >
      <style>{`
        @keyframes pwaSlideUp {
          from { transform: translate(-50%, 40px); opacity: 0; }
          to { transform: translate(-50%, 0); opacity: 1; }
        }
      `}</style>

      {/* Ícono de la App */}
      <img
        src="/app-icon-192.png?v=6"
        alt="El Ganador"
        style={{
          width: "40px",
          height: "40px",
          borderRadius: "10px",
          objectFit: "cover",
          boxShadow: "0 2px 8px rgba(0,0,0,0.3)",
          flexShrink: 0
        }}
      />

      {/* Texto Descriptivo */}
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontSize: "12.5px", fontWeight: "900", color: "#fde68a", display: "flex", alignItems: "center", gap: "6px" }}>
          <span>Instalar El Ganador</span>
          <span style={{ fontSize: "9px", background: "rgba(16, 185, 129, 0.2)", color: "#6ee7b7", padding: "1px 5px", borderRadius: "4px" }}>OFICIAL</span>
        </div>
        <div style={{ fontSize: "11px", color: "#cbd5e1", marginTop: "2px", lineHeight: "1.3" }}>
          {isIos ? (
            <span>Toca <strong>Compartir ⎋</strong> y luego <strong>«Agregar a Inicio» ⊞</strong></span>
          ) : (
            <span>Accede a tus boletas y sorteos en vivo en 1 toque.</span>
          )}
        </div>
      </div>

      {/* Botón de Acción o Cerrar */}
      <div style={{ display: "flex", alignItems: "center", gap: "6px", flexShrink: 0 }}>
        {!isIos && deferredPrompt && (
          <button
            type="button"
            onClick={handleInstallClick}
            style={{
              background: "linear-gradient(135deg, #f5b82e 0%, #c58b1f 100%)",
              color: "#0f172a",
              border: "none",
              borderRadius: "999px",
              padding: "7px 13px",
              fontSize: "11.5px",
              fontWeight: "900",
              cursor: "pointer",
              boxShadow: "0 2px 8px rgba(245, 184, 46, 0.4)",
              whiteSpace: "nowrap"
            }}
          >
            Instalar
          </button>
        )}
        <button
          type="button"
          onClick={handleDismiss}
          style={{
            background: "none",
            border: "none",
            color: "#94a3b8",
            fontSize: "16px",
            fontWeight: "700",
            cursor: "pointer",
            padding: "4px 6px"
          }}
          aria-label="Cerrar aviso de instalación"
        >
          ✕
        </button>
      </div>
    </div>
  );
}
