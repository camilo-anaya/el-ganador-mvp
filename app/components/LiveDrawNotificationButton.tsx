"use client";

import { useEffect, useState } from "react";

interface Props {
  drawTitle?: string;
  variant?: "pill" | "button";
}

export default function LiveDrawNotificationButton({
  drawTitle = "Sorteo Oficial El Ganador",
  variant = "button"
}: Props) {
  const [permission, setPermission] = useState<NotificationPermission>("default");
  const [isSupported, setIsSupported] = useState(false);
  const [notice, setNotice] = useState("");

  useEffect(() => {
    if (typeof window !== "undefined" && "Notification" in window) {
      setIsSupported(true);
      setPermission(Notification.permission);
    }
  }, []);

  const requestNotification = async () => {
    if (!isSupported) {
      alert("Tu navegador no soporta notificaciones push directas. Te recomendamos usar Chrome, Edge o Safari.");
      return;
    }

    try {
      const res = await Notification.requestPermission();
      setPermission(res);

      if (res === "granted") {
        setNotice("¡Alertas activadas! Te avisaremos al iniciar la balotera 3D.");

        // Disparar notificación de confirmación inmediata
        try {
          new Notification("🔔 Notificaciones activadas - El Ganador", {
            body: `Te avisaremos en tiempo real cuando empiece el sorteo de ${drawTitle}.`,
            icon: "/app-icon-192.png?v=6",
            badge: "/app-icon-192.png?v=6",
          });
        } catch {}

        setTimeout(() => setNotice(""), 4000);
      } else if (res === "denied") {
        setNotice("Notificaciones bloqueadas en tu navegador. Puedes habilitarlas en el candado de la URL.");
        setTimeout(() => setNotice(""), 4000);
      }
    } catch (e) {
      console.error("Error al solicitar permisos de notificación:", e);
    }
  };

  if (!isSupported) return null;

  if (permission === "granted") {
    return (
      <div style={{
        display: "inline-flex",
        alignItems: "center",
        gap: "6px",
        background: "rgba(16, 185, 129, 0.12)",
        border: "1px solid rgba(16, 185, 129, 0.35)",
        borderRadius: "999px",
        padding: "5px 12px",
        fontSize: "11px",
        fontWeight: "700",
        color: "#6ee7b7",
        width: "fit-content",
        margin: "0 auto"
      }}>
        <span>🔔</span>
        <span>Alertas del sorteo activas</span>
      </div>
    );
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "4px", width: "100%" }}>
      <button
        type="button"
        onClick={requestNotification}
        style={{
          width: "100%",
          display: "inline-flex",
          alignItems: "center",
          justifyContent: "center",
          gap: "8px",
          background: "linear-gradient(135deg, rgba(234, 179, 8, 0.15) 0%, rgba(202, 138, 4, 0.2) 100%)",
          border: "1.2px solid rgba(234, 179, 8, 0.45)",
          color: "#fde047",
          padding: variant === "pill" ? "6px 12px" : "11px 16px",
          borderRadius: variant === "pill" ? "999px" : "12px",
          fontWeight: "800",
          fontSize: variant === "pill" ? "11px" : "13px",
          cursor: "pointer",
          boxShadow: "0 2px 8px rgba(0, 0, 0, 0.15)",
          transition: "all 0.15s ease"
        }}
      >
        <span>🔔</span>
        <span>Activar Alerta al Iniciar Sorteo en Vivo</span>
      </button>
      {notice && (
        <span style={{ fontSize: "11px", color: notice.includes("activadas") ? "#86efac" : "#fca5a5", textAlign: "center", marginTop: "2px" }}>
          {notice}
        </span>
      )}
    </div>
  );
}
