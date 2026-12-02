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
  const [showStepsModal, setShowStepsModal] = useState(false);
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [isIos, setIsIos] = useState(false);
  const [isAndroid, setIsAndroid] = useState(false);
  const [isInAppBrowser, setIsInAppBrowser] = useState(false);
  const [isInstalled, setIsInstalled] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;

    const isStandaloneMode =
      window.matchMedia("(display-mode: standalone)").matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone === true;

    if (isStandaloneMode) {
      try {
        localStorage.setItem("elganador_pwa_installed", "1");
      } catch {}
      setIsInstalled(true);
      setShowBanner(false);
      return;
    }

    const markedInstalled = localStorage.getItem("elganador_pwa_installed") === "1";

    const ua = window.navigator.userAgent.toLowerCase();
    const iosDevice = /iphone|ipad|ipod/.test(ua);
    const androidDevice = /android/.test(ua);
    const inApp = /whatsapp|instagram|fban|fbav|fb_iab|tiktok|bytedance|snapchat|line\/|; wv\)/.test(ua);

    setIsIos(iosDevice);
    setIsAndroid(androidDevice);
    setIsInAppBrowser(inApp);

    const dismissedTime = localStorage.getItem("elganador_pwa_dismissed");
    const recentlyDismissed =
      Boolean(dismissedTime) && Date.now() - Number(dismissedTime) < 24 * 60 * 60 * 1000;

    let promptCaptured = false;

    // 1. Recoger inmediatamente si el <script> del <head> ya capturó beforeinstallprompt antes de hidratar
    const syncEarlyPrompt = () => {
      const early = window.__elganadorDeferredInstallPrompt;
      if (early) {
        promptCaptured = true;
        setDeferredPrompt(early);
        setIsInstalled(false);
        setShowBanner(true);
      }
    };

    syncEarlyPrompt();

    const handleBeforeInstall = (e: Event) => {
      e.preventDefault();
      promptCaptured = true;
      try {
        localStorage.removeItem("elganador_pwa_installed");
      } catch {}
      const evt = e as BeforeInstallPromptEvent;
      window.__elganadorDeferredInstallPrompt = evt;
      setDeferredPrompt(evt);
      setIsInstalled(false);
      setShowBanner(true);
    };

    const handleAppInstalled = () => {
      window.__elganadorDeferredInstallPrompt = null;
      setDeferredPrompt(null);
      setShowBanner(false);
      setShowStepsModal(false);
      setIsInstalled(true);
      try {
        localStorage.setItem("elganador_pwa_installed", "1");
      } catch {}
    };

    window.addEventListener("beforeinstallprompt", handleBeforeInstall);
    window.addEventListener("elganador:pwa-ready", syncEarlyPrompt);
    window.addEventListener("appinstalled", handleAppInstalled);
    window.addEventListener("elganador:pwa-installed", handleAppInstalled);

    // Fallback: si en 2.5s no disparó beforeinstallprompt (iOS, WebView de cámara/WhatsApp o Chrome sin prompt), mostrar banner con guía activa
    let fallbackTimer: ReturnType<typeof setTimeout> | null = null;
    if (!markedInstalled && !recentlyDismissed && (iosDevice || androidDevice)) {
      fallbackTimer = setTimeout(() => {
        if (!promptCaptured) {
          setShowBanner(true);
        }
      }, 2200);
    }

    return () => {
      window.removeEventListener("beforeinstallprompt", handleBeforeInstall);
      window.removeEventListener("elganador:pwa-ready", syncEarlyPrompt);
      window.removeEventListener("appinstalled", handleAppInstalled);
      window.removeEventListener("elganador:pwa-installed", handleAppInstalled);
      if (fallbackTimer) clearTimeout(fallbackTimer);
    };
  }, []);

  const handleInstallClick = async () => {
    const promptEvt = deferredPrompt || window.__elganadorDeferredInstallPrompt;
    if (promptEvt) {
      try {
        await promptEvt.prompt();
        const choice = await promptEvt.userChoice;
        if (choice.outcome === "accepted") {
          setShowBanner(false);
          setShowStepsModal(false);
          setIsInstalled(true);
          try {
            localStorage.setItem("elganador_pwa_installed", "1");
          } catch {}
        }
        window.__elganadorDeferredInstallPrompt = null;
        setDeferredPrompt(null);
        return;
      } catch (e) {
        console.error("Error al disparar instalación PWA:", e);
      }
    }
    // Si el navegador actual bloqueó el prompt automático (ej. WebView de cámara/WhatsApp o iOS), abrir guía visual clara
    setShowStepsModal(true);
  };

  const handleCopyUrl = async () => {
    try {
      await navigator.clipboard.writeText(window.location.origin);
      setCopiedUrl(true);
      setTimeout(() => setCopiedUrl(false), 2500);
    } catch {}
  };

  const handleDismiss = () => {
    setShowBanner(false);
    setShowStepsModal(false);
    try {
      localStorage.setItem("elganador_pwa_dismissed", String(Date.now()));
    } catch {}
  };

  if (isInstalled || (!showBanner && !showStepsModal)) return null;

  return (
    <>
      {showBanner && (
        <div
          className="pwa-install-banner"
          style={{
            position: "fixed",
            bottom: "calc(82px + env(safe-area-inset-bottom, 0px))",
            left: "50%",
            transform: "translateX(-50%)",
            width: "calc(100% - 28px)",
            maxWidth: "420px",
            background: "linear-gradient(135deg, #0284c7 0%, #0369a1 100%)",
            border: "1.5px solid rgba(255, 255, 255, 0.45)",
            borderRadius: "16px",
            padding: "11px 13px",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: "10px",
            boxShadow: "0 8px 22px rgba(2, 132, 199, 0.45)",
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
            <div style={{ fontSize: "11px", color: "#ffffff", marginTop: "2px", lineHeight: "1.3", opacity: 0.96 }}>
              {deferredPrompt ? (
                <span>Toca <strong>Instalar</strong> para agregar la app oficial en 1 toque.</span>
              ) : isIos ? (
                <span>Toca <strong>Instalar</strong> para ver cómo agregarla a tu iPhone.</span>
              ) : isInAppBrowser ? (
                <span>Ábrela en <strong>Google Chrome</strong> para instalarla como app.</span>
              ) : (
                <span>Toca <strong>Instalar</strong> para agregar la app a tu pantalla.</span>
              )}
            </div>
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: "6px", flexShrink: 0 }}>
            <button
              type="button"
              onClick={handleInstallClick}
              className="pwa-install-btn"
              style={{
                background: "#ffffff",
                color: "#0284c7",
                border: "none",
                borderRadius: "999px",
                padding: "8px 14px",
                fontSize: "12px",
                fontWeight: 900,
                cursor: "pointer",
                whiteSpace: "nowrap",
              }}
            >
              Instalar
            </button>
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
      )}

      {showStepsModal && (
        <div
          onClick={() => setShowStepsModal(false)}
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(0, 0, 0, 0.72)",
            zIndex: 100000,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: "20px",
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              width: "100%",
              maxWidth: "360px",
              background: "#0f172a",
              color: "#ffffff",
              borderRadius: "20px",
              border: "1px solid rgba(56, 189, 248, 0.45)",
              padding: "20px",
              boxShadow: "0 18px 40px rgba(0, 0, 0, 0.65)",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: "12px" }}>
              <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                <img src="/app-icon-192.png" alt="El Ganador" width={36} height={36} style={{ borderRadius: "10px" }} />
                <strong style={{ fontSize: "15px", color: "#ffffff" }}>Instalar El Ganador</strong>
              </div>
              <button
                type="button"
                onClick={() => setShowStepsModal(false)}
                style={{ background: "rgba(255,255,255,0.12)", border: "none", color: "#fff", width: "28px", height: "28px", borderRadius: "50%", cursor: "pointer", fontWeight: 700 }}
              >
                ✕
              </button>
            </div>

            {isIos ? (
              <ol style={{ margin: "0 0 14px", paddingLeft: "18px", fontSize: "13px", lineHeight: 1.55, color: "#e2e8f0" }}>
                <li>Toca el botón <strong>Compartir</strong> en la barra inferior de Safari.</li>
                <li>Desliza hacia abajo y elige <strong>«Agregar a pantalla de inicio»</strong>.</li>
                <li>Toca <strong>Agregar</strong> arriba a la derecha.</li>
              </ol>
            ) : isInAppBrowser ? (
              <ol style={{ margin: "0 0 14px", paddingLeft: "18px", fontSize: "13px", lineHeight: 1.55, color: "#e2e8f0" }}>
                <li>Estás dentro de un navegador interno (WhatsApp / Cámara / Instagram), que bloquea la instalación directa.</li>
                <li>Toca los <strong>3 puntos (⋮)</strong> arriba a la derecha y elige <strong>«Abrir en Chrome»</strong>.</li>
                <li>Ya en Chrome, toca <strong>«Instalar»</strong> en la ventana azul o <strong>⋮ → Instalar aplicación</strong>.</li>
              </ol>
            ) : (
              <ol style={{ margin: "0 0 14px", paddingLeft: "18px", fontSize: "13px", lineHeight: 1.55, color: "#e2e8f0" }}>
                <li>Toca el menú de <strong>3 puntos (⋮)</strong> arriba a la derecha de Chrome.</li>
                <li>Selecciona <strong>«Instalar aplicación»</strong> o <strong>«Agregar a la pantalla principal»</strong>.</li>
                <li>Confirma tocando <strong>Instalar</strong> y ¡listo!</li>
              </ol>
            )}

            <div style={{ display: "flex", gap: "8px" }}>
              {isAndroid && (
                <button
                  type="button"
                  onClick={handleCopyUrl}
                  style={{
                    flex: 1,
                    background: "#0284c7",
                    color: "#ffffff",
                    border: "none",
                    borderRadius: "10px",
                    padding: "10px 12px",
                    fontSize: "12.5px",
                    fontWeight: 800,
                    cursor: "pointer",
                  }}
                >
                  {copiedUrl ? "✅ Enlace copiado" : "📋 Copiar enlace"}
                </button>
              )}
              <button
                type="button"
                onClick={() => setShowStepsModal(false)}
                style={{
                  flex: 1,
                  background: "rgba(255,255,255,0.14)",
                  color: "#ffffff",
                  border: "none",
                  borderRadius: "10px",
                  padding: "10px 12px",
                  fontSize: "12.5px",
                  fontWeight: 800,
                  cursor: "pointer",
                }}
              >
                Entendido
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
