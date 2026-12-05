/**
 * lib/nativeNotifications.ts - Notificaciones locales nativas (Android / iOS) vía Capacitor.
 * En navegador web todas las funciones son no-op seguras.
 * Nota: son avisos LOCALES del dispositivo. Push remotos entre usuarios requieren backend (FCM/APNs).
 */
import { Capacitor } from "@capacitor/core";

const CHANNEL_ID = "el-ganador";

export function isNativeApp(): boolean {
  return typeof window !== "undefined" && Capacitor.isNativePlatform() && Capacitor.getPlatform() !== "web";
}

export async function ensureNativeNotificationPermission(): Promise<boolean> {
  if (!isNativeApp()) return false;
  try {
    const { LocalNotifications } = await import("@capacitor/local-notifications");
    const current = await LocalNotifications.checkPermissions();
    if (current.display === "granted") return true;
    if (current.display === "denied") return false;
    const requested = await LocalNotifications.requestPermissions();
    return requested.display === "granted";
  } catch {
    return false;
  }
}

/**
 * Programa el recordatorio "Sala 3D en Vivo" 15 min antes del sorteo.
 * Devuelve false si la fecha no es válida o ya pasó (no se programa nada).
 */
export async function scheduleLiveDrawReminder(drawTitle: string, drawAt: Date | string | number | null | undefined): Promise<boolean> {
  if (!drawAt) return false;
  const when = new Date(drawAt);
  if (Number.isNaN(when.getTime())) return false;
  const reminderAt = new Date(when.getTime() - 15 * 60 * 1000);
  if (reminderAt.getTime() <= Date.now()) return false;
  return showNativeNotification({
    title: "🔴 Tu sorteo empieza en 15 minutos",
    body: `${drawTitle}: entra a la Sala 3D en Vivo y prepara tus balotas.`,
    at: reminderAt,
    url: "/sorteo-en-vivo",
  });
}

/**
 * Programa alarma nativa exacta (allowWhileIdle + máxima importancia) al cumplirse el temporizador
 * de una rifa en vivo. En app nativa instalada (Android/iOS), al tocar abre directo la Balotera 3D.
 */
export async function scheduleExactDemoDrawAlarm(
  raffleId: string,
  raffleTitle: string,
  drawAtMs: number
): Promise<boolean> {
  if (!isNativeApp() || !drawAtMs || drawAtMs <= Date.now()) return false;
  const targetUrl = `/sorteo-en-vivo?demoRaffle=${encodeURIComponent(raffleId)}&autoplay=1`;
  try {
    const granted = await ensureNativeNotificationPermission();
    if (!granted) return false;
    const { LocalNotifications } = await import("@capacitor/local-notifications");
    try {
      await LocalNotifications.createChannel({
        id: "el-ganador-live-alarm",
        name: "Sorteos en Vivo El Ganador",
        description: "Alerta inmediata al comenzar la Balotera 3D en tiempo real",
        importance: 5,
        visibility: 1,
        vibration: true,
      });
    } catch {}

    // Registrar navegación automática al tocar la alerta nativa
    try {
      await LocalNotifications.addListener("localNotificationActionPerformed", (ev) => {
        const u = ev?.notification?.extra?.url;
        if (typeof u === "string" && u.startsWith("/") && typeof window !== "undefined") {
          window.location.href = u;
        }
      });
    } catch {}

    const stableId = Math.abs(
      raffleId.split("").reduce((acc, ch) => (acc * 31 + ch.charCodeAt(0)) | 0, 7)
    ) % 2_000_000_000 + 1;

    await LocalNotifications.cancel({ notifications: [{ id: stableId }] }).catch(() => {});
    await LocalNotifications.schedule({
      notifications: [
        {
          id: stableId,
          title: `🎱 ¡EL SORTEO COMENZÓ EN VIVO!`,
          body: `${raffleTitle} está jugando ahora mismo en la Balotera 3D. Toca para entrar.`,
          channelId: "el-ganador-live-alarm",
          schedule: { at: new Date(drawAtMs), allowWhileIdle: true },
          extra: { url: targetUrl },
        },
      ],
    });
    return true;
  } catch {
    return false;
  }
}

export interface NativeNotificationInput {
  title: string;
  body: string;
  /** Si se indica, se programa para esa fecha; si no, se muestra de inmediato. */
  at?: Date;
  /** Ruta interna a abrir al tocar la notificación (ej. "/mis-boletas"). */
  url?: string;
}

export async function showNativeNotification(input: NativeNotificationInput): Promise<boolean> {
  if (!isNativeApp()) return false;
  try {
    const granted = await ensureNativeNotificationPermission();
    if (!granted) return false;
    const { LocalNotifications } = await import("@capacitor/local-notifications");
    try {
      await LocalNotifications.createChannel({
        id: CHANNEL_ID,
        name: "El Ganador",
        description: "Premios, sorteos y trámites",
        importance: 4,
        visibility: 1,
      });
    } catch {
      /* iOS no usa canales */
    }
    await LocalNotifications.schedule({
      notifications: [
        {
          id: Math.floor(Math.random() * 2147483000) + 1,
          title: input.title,
          body: input.body,
          channelId: CHANNEL_ID,
          schedule: input.at ? { at: input.at, allowWhileIdle: true } : undefined,
          extra: input.url ? { url: input.url } : undefined,
        },
      ],
    });
    return true;
  } catch {
    return false;
  }
}
