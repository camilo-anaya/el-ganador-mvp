"use client";

import { useEffect, useState } from "react";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
}

declare global {
  interface Window {
    __elganadorDeferredInstallPrompt?: BeforeInstallPromptEvent | null;
  }
}

export default function PwaInstallBanner() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [showBanner, setShowBanner] = useState(false);
  const [isIos, setIsIos] = useState(false);
  const [isAndroid, setIsAndroid] = useState(false);
  const [isInAppBrowser, setIsInAppBrowser] = useState(false);
  const [isStandalone, setIsStandalone] = useState(false);
  const [showManualHint, setShowManualHint] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;

    const isApp =
      window.matchMedia("(display-mode: standalone)").matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone === true;

    if (isApp) {
      setIsStandalone(true);
      return;
    }

    const ua = window.navigator.userAgent.toLowerCase();
    const iosDevice = /iphone|ipad|ipod/.test(ua);
    const androidDevice = /android/.test(ua);
    const inApp = /whatsapp|instagram|fban|fbav|fb_iab|tiktok|bytedance|snapchat|line\//.test(ua);

    setIsIos(iosDevice);
    setIsAndroid(androidDevice);
    setIsInAppBrowser(inApp);

    const dismissedTime = localStorage.getItem("elganador_pwa_dismissed");
    const recentlyDismissed =
      Boolean(dismissedTime) && Date.now() - Number(dismissedTime) < 3 * 24 * 60 * 60 * 1000;

    let promptCaptured = false;

    if (window.__elganadorDeferredInstallPrompt) {
      promptCaptured = true;
      setDeferredPrompt(window.__elganadorDeferredInstallPrompt);
      if (!recentlyDismissed) setShowBanner(true);
    }

    const handleBeforeInstall = (e: Event) => {
      e.preventDefault();
      promptCaptured = true;
      const evt = e as BeforeInstallPromptEvent;
      window.__elganadorDeferredInstallPrompt = evt;
      setDeferredPrompt(evt);
      setShowManualHint(false);
      if (!recentlyDismissed) {
        setShowBanner(true);
      }
    };

    const handleAppInstalled = () => {
      window.__elganadorDeferredInstallPrompt = null;
      setDeferredPrompt(null);
      setShowBanner(false);
      setIsStandalone(true);
    };

    const handleManualTrigger = async () => {
      const promptEvt = window.__elganadorDeferredInstallPrompt;
      if (promptEvt) {
        try {
          await promptEvt.prompt();
          const choice = await promptEvt.userChoice;
          if (choice.outcome === "accepted") {
            setShowBanner(false);
          }
          window.__elganadorDeferredInstallPrompt = null;
          setDeferredPrompt(null);
          return;
        } catch (err) {
          console.error("Error al disparar instalación PWA:", err);
        }
      }
      setShowManualHint(true);
      setShowBanner(true);
    };

    window.addEventListener("beforeinstallprompt", handleBeforeInstall);
    window.addEventListener("appinstalled", handleAppInstalled);
    window.addEventListener("elganador:open-install", handleManualTrigger);

    let fallbackTimer: ReturnType<typeof setTimeout> | null = null;
    if (!recentlyDismissed && (iosDevice || androidDevice)) {
      fallbackTimer = setTimeout(() => {
        if (!promptCaptured) {
          setShowManualHint(true);
          setShowBanner(true);
        }
      }, iosDevice ? 2500 : 3500);
    }

    return () => {
      window.removeEventListener("beforeinstallprompt", handleBeforeInstall);
      window.removeEventListener("appinstalled", handleAppInstalled);
      window.removeEventListener("elganador:open-install", handleManualTrigger);
      if (fallbackTimer) clearTimeout(fallbackTimer);
    };
  }, []);

  const handleInstallClick = async () => {
    const promptEvt = deferredPrompt || window.__elganadorDeferredInstallPrompt;
    if (!promptEvt) {
      setShowManualHint(true);
      return;
    }
    try {
      await promptEvt.prompt();
      const choice = await promptEvt.userChoice;
      if (choice.outcome === "accepted") {
        setShowBanner(false);
      }
      window.__elganadorDeferredInstallPrompt = null;
      setDeferredPrompt(null);
    } catch (e) {
      console.error("Error al disparar instalación PWA:", e);
      setShowManualHint(true);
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
        bottom: "calc(76px + env(safe-area-inset-bottom, 0px))",
        left: "50%",
        transform: "translateX(-50%)",
        width: "calc(100% - 28px)",
        maxWidth: "420px",
        background: "linear-gradient(135deg, #0284c7 0%, #0369a1 100%)",
        border: "1.5px solid rgba(255, 255, 255, 0.4)",
        borderRadius: "16px",
        padding: "11px 13px",
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        gap: "10px",
        boxShadow: "0 8px 22px rgba(2, 132, 199, 0.42)",
        zIndex: 9999,
        color: "#ffffff",
      }}
    >
      <style>{`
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

      <img
        src="/app-icon-192.png"
        alt="El Ganador"
        width={38}
        height={38}
        decoding="async"
        style={{
          width: "38px",
          height: "38px",
          borderRadius: "10px",
          objectFit: "cover",
          border: "1px solid rgba(255, 255, 255, 0.5)",
          flexShrink: 0,
        }}
      />

      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontSize: "13px", fontWeight: 900, color: "#ffffff", display: "flex", alignItems: "center", gap: "6px" }}>
          <span>Instalar El Ganador</span>
          <span style={{ fontSize: "9px", background: "rgba(255, 255, 255, 0.25)", color: "#ffffff", border: "1px solid rgba(255, 255, 255, 0.5)", padding: "1px 5px", borderRadius: "4px", fontWeight: 900 }}>APP</span>
        </div>
        <div style={{ fontSize: "11px", color: "#ffffff", marginTop: "2px", lineHeight: "1.32", opacity: 0.96 }}>
          {isIos ? (
            <span>Toca <strong>Compartir</strong> y luego <strong>«Agregar a Inicio»</strong>.</span>
          ) : deferredPrompt ? (
            <span>Instala la app oficial en tu Android en 1 toque.</span>
          ) : isInAppBrowser ? (
            <span>Abre este enlace en <strong>Google Chrome</strong> (menú <strong>⋮</strong> → <strong>Abrir en Chrome</strong>) para instalarla.</span>
          ) : isAndroid || showManualHint ? (
            <span>En Chrome toca el menú <strong>⋮</strong> arriba a la derecha y elige <strong>«Instalar aplicación»</strong>.</span>
          ) : (
            <span>Accede a tus boletas y sorteos en vivo en 1 toque.</span>
          )}
        </div>
      </div>

      <div style={{ display: "flex", alignItems: "center", gap: "6px", flexShrink: 0 }}>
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
              padding: "7px 13px",
              fontSize: "12px",
              fontWeight: 900,
              cursor: "pointer",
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
            fontWeight: 700,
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
