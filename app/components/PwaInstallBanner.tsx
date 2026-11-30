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
      className="pwa-install-banner"
      style={{
        position: "fixed",
        bottom: "16px",
        left: "50%",
        transform: "translateX(-50%)",
        width: "calc(100% - 32px)",
        maxWidth: "420px",
        background: "linear-gradient(135deg, #0284c7 0%, #0369a1 100%)",
        border: "1.5px solid rgba(255, 255, 255, 0.4)",
        borderRadius: "16px",
        padding: "12px 14px",
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        gap: "12px",
        boxShadow: "0 10px 30px rgba(2, 132, 199, 0.5), 0 4px 14px rgba(0, 0, 0, 0.25)",
        zIndex: 99999,
        backdropFilter: "blur(12px)",
        color: "#ffffff",
        animation: "pwaSlideUp 0.35s cubic-bezier(0.16, 1, 0.3, 1)",
      }}
    >
      <style>{`
        @keyframes pwaSlideUp {
          from { transform: translate(-50%, 40px); opacity: 0; }
          to { transform: translate(-50%, 0); opacity: 1; }
        }
        .pwa-install-banner,
        .pwa-install-banner span,
        .pwa-install-banner strong,
        .pwa-install-banner div {
          color: #ffffff !important;
          -webkit-text-fill-color: #ffffff !important;
        }
        .pwa-install-banner .pwa-install-btn {
          color: #0284c7 !important;
          -webkit-text-fill-color: #0284c7 !important;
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
          border: "1px solid rgba(255, 255, 255, 0.5)",
          flexShrink: 0,
        }}
      />

      {/* Texto Descriptivo */}
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontSize: "13px", fontWeight: 900, color: "#ffffff", display: "flex", alignItems: "center", gap: "6px" }}>
          <span>Instalar El Ganador</span>
          <span style={{ fontSize: "9px", background: "rgba(255, 255, 255, 0.25)", color: "#ffffff", border: "1px solid rgba(255, 255, 255, 0.5)", padding: "1px 5px", borderRadius: "4px", fontWeight: 900 }}>OFICIAL</span>
        </div>
        <div style={{ fontSize: "11px", color: "#ffffff", marginTop: "2px", lineHeight: "1.3", opacity: 0.95 }}>
          {isIos ? (
            <span>Toca <strong>Compartir ⎋</strong> y luego <strong>«Agregar a Inicio» ⊞</strong></span>
          ) : (
            <span>Accede a tus boletas y sorteos en vivo en 1 toque.</span>
          )}
        </div>
      </div>

      {/* Botón de Acción o Cerrar */}
      <div style={{ display: "flex", alignItems: "center", gap: "8px", flexShrink: 0 }}>
        {!isIos && deferredPrompt && (
          <button
            type="button"
            onClick={handleInstallClick}
            className="pwa-install-btn"
            style={{
              background: "#ffffff",
              color: "#0284c7",
              border: "none",
              borderRadius: "999px",
              padding: "7px 14px",
              fontSize: "12px",
              fontWeight: 900,
              cursor: "pointer",
              boxShadow: "0 2px 8px rgba(0, 0, 0, 0.2)",
              whiteSpace: "nowrap",
            }}
          >
            Instalar
          </button>
        )}
        <button
          type="button"
          onClick={handleDismiss}
          style={{
            background: "rgba(255, 255, 255, 0.2)",
            border: "none",
            borderRadius: "50%",
            width: "28px",
            height: "28px",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            color: "#ffffff",
            fontSize: "14px",
            fontWeight: "700",
            cursor: "pointer",
            padding: 0,
            flexShrink: 0,
          }}
          aria-label="Cerrar aviso de instalación"
        >
          ✕
        </button>
      </div>
    </div>
  );
}
