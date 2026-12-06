// Reglas de ciclo de vida de rifas en vitrina (El Ganador):
// - Al llegar el día del sorteo (hora de Colombia America/Bogota), cualquier rifa oficial/comercial
//   se da por concluida y se retira automáticamente de la vitrina pública.
// - Las rifas DEMO interactivas (/rifa/[id], prefijo `demo-`, `isDemoLive`) NUNCA se eliminan
//   automáticamente por fecha (solo se borran manualmente cuando el usuario lo decide).

export interface LifecycleRaffleLike {
  id?: string | null;
  status?: string | null;
  drawDate?: string | null;
  draw_date?: string | null;
  scheduledAt?: string | null;
  scheduled_at?: string | null;
  isDemoLive?: boolean;
  isLiveDemoRoom?: boolean;
  isDemoRaffle?: boolean;
  sharePath?: string | null;
  deleted?: boolean;
}

const CONCLUDED_STATUSES = new Set([
  "concluded",
  "concluida",
  "completed",
  "completada",
  "closed",
  "cerrada",
  "drawn",
  "sorteada",
  "finished",
  "finalizada",
  "deleted",
  "eliminada",
  "cancelled",
  "cancelada",
]);

export function isDemoRaffleItem(item: LifecycleRaffleLike | null | undefined): boolean {
  if (!item) return false;
  if (item.isDemoLive || item.isLiveDemoRoom || item.isDemoRaffle) return true;
  const id = String(item.id || "").trim().toLowerCase();
  if (id.startsWith("demo-")) return true;
  const sharePath = String(item.sharePath || "").trim().toLowerCase();
  if (sharePath.startsWith("/rifa/")) return true;
  return false;
}

/**
 * Devuelve la fecha calendario actual en Colombia (America/Bogota) como `YYYY-MM-DD`.
 */
export function getBogotaTodayYmd(nowMs = Date.now()): string {
  try {
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: "America/Bogota",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).formatToParts(new Date(nowMs));
    const y = parts.find((p) => p.type === "year")?.value;
    const m = parts.find((p) => p.type === "month")?.value;
    const d = parts.find((p) => p.type === "day")?.value;
    if (y && m && d) return `${y}-${m}-${d}`;
  } catch {}
  return new Date(nowMs - 5 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

/**
 * Extrae la fecha de sorteo en formato `YYYY-MM-DD` (hora Colombia cuando incluye timestamp).
 */
export function extractDrawDateYmd(raw?: string | null): string | null {
  if (!raw || typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;

  // Formato ISO directo YYYY-MM-DD (sin hora -> fecha calendario exacta)
  const isoDateOnly = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
  if (isoDateOnly) {
    return `${isoDateOnly[1]}-${isoDateOnly[2]}-${isoDateOnly[3]}`;
  }

  // Formato DD/MM/YYYY o D/M/YYYY (Colombia)
  const dmy = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(trimmed);
  if (dmy) {
    return `${dmy[3]}-${dmy[2].padStart(2, "0")}-${dmy[1].padStart(2, "0")}`;
  }

  // Timestamp ISO completo -> convertir a fecha calendario en America/Bogota
  const parsed = Date.parse(trimmed);
  if (Number.isFinite(parsed)) {
    return getBogotaTodayYmd(parsed);
  }

  return null;
}

/**
 * Determina si una rifa NO-DEMO ya llegó a su día de sorteo (o fue marcada concluida/borrada)
 * y por lo tanto debe retirarse automáticamente de la vitrina pública.
 * Las rifas DEMO siempre retornan `false` aquí (no expiran por fecha).
 */
export function isRaffleConcludedByDrawDay(
  item: LifecycleRaffleLike | null | undefined,
  nowMs = Date.now()
): boolean {
  if (!item) return false;
  if (item.deleted) return true;

  // Regla explícita: esto NO incluye las demos
  if (isDemoRaffleItem(item)) return false;

  const status = String(item.status || "").trim().toLowerCase();
  if (status && CONCLUDED_STATUSES.has(status)) {
    return true;
  }

  const rawDate =
    item.draw_date || item.drawDate || item.scheduled_at || item.scheduledAt || null;
  const drawYmd = extractDrawDateYmd(rawDate);
  if (!drawYmd) return false;

  const todayBogotaYmd = getBogotaTodayYmd(nowMs);
  return todayBogotaYmd >= drawYmd;
}
