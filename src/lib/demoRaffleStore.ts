import { createHash, randomBytes, randomInt, randomUUID } from "node:crypto";
import { query } from "./db";

export interface StoredDemoRaffle {
  id: string;
  title: string;
  description: string;
  merchant: string;
  city: string;
  ticketPrice: number;
  totalTickets: number;
  imageUrl: string;
  round: number;
  scheduledDrawAtMs: number | null;
  status: "open" | "drawn";
  winnerNumber: number | null;
  winnerName: string | null;
  winnerPhone: string | null;
  winnerDocument?: string | null;
  winnerEmail?: string | null;
  winnerCity?: string | null;
  eligibleHash: string | null;
  actaHash: string | null;
  drawnAt: string | null;
  startedAtEpochMs: number | null;
  createdAt: string;
  soldCount?: number;
  deleted?: boolean;
}

export interface StoredDemoTicket {
  id: string;
  raffleId: string;
  round: number;
  number: number;
  buyerName: string;
  buyerDocument?: string;
  buyerPhone: string;
  buyerEmail: string;
  buyerCity?: string;
  ticketHash: string;
  createdAt: string;
}

interface StoredStateEvent {
  action: "schedule" | "reset" | "delete";
  round: number;
  scheduledDrawAtMs: number | null;
  createdAt: string;
}

interface StoredWinnerLock {
  action: "draw";
  round: number;
  winnerNumber: number;
  winnerName: string;
  winnerPhone: string;
  winnerDocument?: string;
  winnerEmail?: string;
  winnerCity?: string;
  eligibleCount: number;
  eligibleHash: string;
  actaHash: string;
  drawnAt: string;
  startedAtEpochMs: number;
  createdAt: string;
}

const DEFAULT_SUPABASE_URL = "https://reabawvvduiibgjhqrbo.supabase.co";
const STORAGE_BUCKET = "legal-docs";
const PREFIX_ROOT = "demo-live";
const MAX_TIMER_MINUTES = 10;

// Caché en memoria solo para archivos INMUTABLES (metadata de rifas, boletas individuales y ganadores sellados por ronda)
const immutableJsonCache = new Map<string, unknown>();

function getSupabaseStorageConfig(): { url: string; apiKey: string } | null {
  const url = (
    process.env.SUPABASE_URL ||
    process.env.NEXT_PUBLIC_SUPABASE_URL ||
    DEFAULT_SUPABASE_URL
  )
    .trim()
    .replace(/\/+$/, "");

  const apiKey = (
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    process.env.SUPABASE_ANON_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
    ""
  ).trim();

  if (!url || !apiKey || apiKey === "placeholder-key" || apiKey === "tu-anon-key-publica") {
    return null;
  }
  return { url, apiKey };
}

function hasRealPostgresUrl(): boolean {
  const raw = (process.env.DATABASE_URL || "").trim();
  return raw.startsWith("postgres://") || raw.startsWith("postgresql://");
}

function publicObjectUrl(cfg: { url: string }, objectPath: string): string {
  return `${cfg.url}/storage/v1/object/public/${STORAGE_BUCKET}/${objectPath}`;
}

function ticketFolderForRound(raffleId: string, round: number): string {
  return round <= 1
    ? `${PREFIX_ROOT}/tickets/${raffleId}`
    : `${PREFIX_ROOT}/tickets/${raffleId}/r${round}`;
}

function winnerLockPathForRound(raffleId: string, round: number): string {
  return `${PREFIX_ROOT}/draws/${raffleId}/r${String(round).padStart(4, "0")}_winner.json`;
}

async function storageInsert(
  cfg: { url: string; apiKey: string },
  objectPath: string,
  body: string | Uint8Array,
  contentType: string
): Promise<{ ok: boolean; status: number; alreadyExists: boolean; errorText: string }> {
  const res = await fetch(`${cfg.url}/storage/v1/object/${STORAGE_BUCKET}/${objectPath}`, {
    method: "POST",
    headers: {
      apikey: cfg.apiKey,
      "Content-Type": contentType,
      "cache-control": "public, max-age=31536000, immutable",
    },
    body: typeof body === "string" ? body : Buffer.from(body),
  });

  if (res.ok) {
    return { ok: true, status: res.status, alreadyExists: false, errorText: "" };
  }

  const txt = await res.text().catch(() => "");
  const lower = txt.toLowerCase();
  const alreadyExists =
    res.status === 409 ||
    lower.includes("already exists") ||
    lower.includes("duplicate") ||
    lower.includes("row-level security");
  return { ok: false, status: res.status, alreadyExists, errorText: txt };
}

async function storageList(
  cfg: { url: string; apiKey: string },
  prefix: string,
  limit = 120
): Promise<Array<{ name: string; created_at?: string }>> {
  const res = await fetch(`${cfg.url}/storage/v1/object/list/${STORAGE_BUCKET}`, {
    method: "POST",
    headers: {
      apikey: cfg.apiKey,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      prefix,
      limit,
      sortBy: { column: "created_at", order: "desc" },
    }),
    cache: "no-store",
  });
  if (!res.ok) return [];
  const data = (await res.json().catch(() => [])) as Array<{ name?: string; created_at?: string }>;
  if (!Array.isArray(data)) return [];
  return data
    .filter((item) => Boolean(item?.name) && !item.name!.startsWith(".") && item.name !== ".emptyFolderPlaceholder")
    .map((item) => ({ name: item.name!, created_at: item.created_at }));
}

async function storageReadJson<T>(
  cfg: { url: string; apiKey: string },
  objectPath: string,
  useCache = true
): Promise<T | null> {
  if (useCache && immutableJsonCache.has(objectPath)) {
    return immutableJsonCache.get(objectPath) as T;
  }
  // Usar endpoint directo autenticado (/storage/v1/object/...) en vez del CDN público
  // para garantizar consistencia inmediata (0ms de caché CDN) entre múltiples celulares al segundo 00:00.
  const directUrl = `${cfg.url}/storage/v1/object/${STORAGE_BUCKET}/${objectPath}${useCache ? "" : `?t=${Date.now()}`}`;
  const res = await fetch(directUrl, {
    headers: { apikey: cfg.apiKey },
    cache: "no-store",
  });
  if (!res.ok) return null;
  try {
    const parsed = (await res.json()) as T;
    if (useCache) {
      if (immutableJsonCache.size > 2000) immutableJsonCache.clear();
      immutableJsonCache.set(objectPath, parsed);
    }
    return parsed;
  } catch {
    return null;
  }
}

async function uploadImageDataUrlIfNeeded(
  cfg: { url: string; apiKey: string } | null,
  raffleId: string,
  rawImage: string
): Promise<string> {
  if (!rawImage || rawImage.startsWith("blob:")) {
    return "/galeria-premios-el-ganador-realista.jpg";
  }
  if (!rawImage.startsWith("data:image/")) {
    return rawImage;
  }
  if (!cfg) {
    return rawImage;
  }
  const match = rawImage.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/);
  if (!match) {
    return "/galeria-premios-el-ganador-realista.jpg";
  }
  const mime = match[1].toLowerCase();
  const ext = mime.includes("png") ? "png" : mime.includes("webp") ? "webp" : "jpg";
  const bytes = Buffer.from(match[2], "base64");
  const imgPath = `${PREFIX_ROOT}/images/${raffleId}.${ext}`;
  const up = await storageInsert(cfg, imgPath, bytes, mime);
  if (up.ok) {
    return publicObjectUrl(cfg, imgPath);
  }
  return rawImage.length <= 450_000 ? rawImage : "/galeria-premios-el-ganador-realista.jpg";
}

// ---------- Fallback / Mirror SQL (Postgres o SQLite local) ----------
let sqlTablesReady = false;
async function ensureSqlTables() {
  if (sqlTablesReady) return;
  await query(`
    CREATE TABLE IF NOT EXISTS demo_live_raffles (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      merchant TEXT NOT NULL DEFAULT 'El Ganador Demo',
      city TEXT NOT NULL DEFAULT 'Colombia',
      ticket_price INTEGER NOT NULL DEFAULT 10000,
      total_tickets INTEGER NOT NULL DEFAULT 100,
      image_url TEXT NOT NULL DEFAULT '/galeria-premios-el-ganador-realista.jpg',
      status TEXT NOT NULL DEFAULT 'open',
      winner_number INTEGER,
      winner_name TEXT,
      winner_phone TEXT,
      eligible_hash TEXT,
      acta_hash TEXT,
      drawn_at TEXT,
      created_at TEXT NOT NULL
    )
  `);
  await query(`
    CREATE TABLE IF NOT EXISTS demo_live_tickets (
      id TEXT PRIMARY KEY,
      raffle_id TEXT NOT NULL,
      ticket_number INTEGER NOT NULL,
      buyer_name TEXT NOT NULL,
      buyer_phone TEXT NOT NULL DEFAULT '',
      buyer_email TEXT NOT NULL DEFAULT '',
      ticket_hash TEXT NOT NULL,
      created_at TEXT NOT NULL,
      UNIQUE (raffle_id, ticket_number)
    )
  `);
  await query(`
    CREATE INDEX IF NOT EXISTS demo_live_tickets_raffle_idx
    ON demo_live_tickets (raffle_id, ticket_number)
  `);
  sqlTablesReady = true;
}

/**
 * Lee el estado actual de ronda, temporizador y ganador sellado para una rifa en Supabase Storage.
 * Compatible con eventos legados (<timestamp>_<hex>.json) y nuevos (state_<ts>_<hex>.json + r0001_winner.json).
 */
async function loadCloudRaffleState(
  cfg: { url: string; apiKey: string },
  base: StoredDemoRaffle
): Promise<StoredDemoRaffle> {
  const files = await storageList(cfg, `${PREFIX_ROOT}/draws/${base.id}`, 80);

  let currentRound = Math.max(1, Number(base.round) || 1);
  let scheduledDrawAtMs: number | null =
    typeof base.scheduledDrawAtMs === "number" ? base.scheduledDrawAtMs : null;

  // 1. Evaluar eventos state_*.json ordenados descendentemente para conocer la ronda vigente y temporizador vigente
  const stateFiles = files
    .filter((f) => f.name.startsWith("state_") && f.name.endsWith(".json"))
    .sort((a, b) => b.name.localeCompare(a.name));

  if (stateFiles.length > 0) {
    const latestState = await storageReadJson<StoredStateEvent>(
      cfg,
      `${PREFIX_ROOT}/draws/${base.id}/${stateFiles[0].name}`,
      true
    );
    if (latestState) {
      if (latestState.action === "delete") {
        return {
          ...base,
          round: Math.max(1, Number(latestState.round) || 1),
          scheduledDrawAtMs: null,
          status: "open",
          winnerNumber: null,
          winnerName: null,
          winnerPhone: null,
          eligibleHash: null,
          actaHash: null,
          drawnAt: null,
          startedAtEpochMs: null,
          deleted: true,
        };
      }
      currentRound = Math.max(1, Number(latestState.round) || 1);
      scheduledDrawAtMs =
        typeof latestState.scheduledDrawAtMs === "number" ? latestState.scheduledDrawAtMs : null;
    }
  } else {
    // Compatibilidad con rifas creadas antes de round-scoping
    const legacyFiles = files
      .filter((f) => !f.name.startsWith("r") && !f.name.startsWith("state_") && f.name.endsWith(".json"))
      .sort((a, b) => b.name.localeCompare(a.name));
    if (legacyFiles.length > 0) {
      const latestLegacy = await storageReadJson<{
        action?: string;
        winnerNumber?: number | null;
        winnerName?: string | null;
        winnerPhone?: string | null;
        eligibleHash?: string | null;
        actaHash?: string | null;
        drawnAt?: string | null;
        startedAtEpochMs?: number | null;
      }>(cfg, `${PREFIX_ROOT}/draws/${base.id}/${legacyFiles[0].name}`, true);
      if (latestLegacy && latestLegacy.action === "draw" && latestLegacy.winnerNumber != null) {
        return {
          ...base,
          round: 1,
          scheduledDrawAtMs: null,
          status: "drawn",
          winnerNumber: latestLegacy.winnerNumber,
          winnerName: latestLegacy.winnerName || "Ganador Verificado",
          winnerPhone: latestLegacy.winnerPhone || "",
          eligibleHash: latestLegacy.eligibleHash || null,
          actaHash: latestLegacy.actaHash || null,
          drawnAt: latestLegacy.drawnAt || null,
          startedAtEpochMs: latestLegacy.startedAtEpochMs || null,
        };
      }
    }
  }

  // 2. Comprobar directamente el archivo de bloqueo atómico de ganador para la ronda vigente
  // (Lectura directa sin depender únicamente de storageList para evitar retrasos de indexado al segundo 00:00)
  const winnerPath = winnerLockPathForRound(base.id, currentRound);
  const winLock = await storageReadJson<StoredWinnerLock>(cfg, winnerPath, true);
  if (winLock && winLock.winnerNumber != null) {
    return {
      ...base,
      round: currentRound,
      scheduledDrawAtMs,
      status: "drawn",
      winnerNumber: winLock.winnerNumber,
      winnerName: winLock.winnerName,
      winnerPhone: winLock.winnerPhone || "",
      winnerDocument: winLock.winnerDocument || "",
      winnerEmail: winLock.winnerEmail || "",
      winnerCity: winLock.winnerCity || "",
      eligibleHash: winLock.eligibleHash,
      actaHash: winLock.actaHash,
      drawnAt: winLock.drawnAt,
      startedAtEpochMs: winLock.startedAtEpochMs,
    };
  }

  return {
    ...base,
    round: currentRound,
    scheduledDrawAtMs,
    status: "open",
    winnerNumber: null,
    winnerName: null,
    winnerPhone: null,
    eligibleHash: null,
    actaHash: null,
    drawnAt: null,
    startedAtEpochMs: null,
  };
}

async function loadCloudTickets(
  cfg: { url: string; apiKey: string },
  raffleId: string,
  round: number
): Promise<StoredDemoTicket[]> {
  const folder = ticketFolderForRound(raffleId, round);
  const files = await storageList(cfg, folder, 120);
  const ticketFiles = files.filter((f) => f.name.startsWith("t_") && f.name.endsWith(".json"));
  if (ticketFiles.length === 0) return [];
  const results = await Promise.all(
    ticketFiles.map((f) => storageReadJson<StoredDemoTicket>(cfg, `${folder}/${f.name}`, true))
  );
  return results
    .filter((t): t is StoredDemoTicket => Boolean(t && Number.isInteger(Number(t.number))))
    .map((t) => ({ ...t, round: Number(t.round) || round }))
    .sort((a, b) => a.number - b.number);
}

// =========================================================================
// API PÚBLICA INTERNA DEL STORE MULTI-DISPOSITIVO
// =========================================================================

export async function createDemoRaffle(input: {
  title: string;
  description: string;
  merchant: string;
  city: string;
  ticketPrice: number;
  totalTickets: number;
  rawImage: string;
  timerMinutes?: number;
}): Promise<StoredDemoRaffle> {
  const shortCode = randomBytes(4).toString("hex");
  const id = `demo-${shortCode}`;
  const nowMs = Date.now();
  const now = new Date(nowMs).toISOString();
  const cfg = getSupabaseStorageConfig();

  // Nunca iniciar cuenta regresiva al crear una rifa nueva (0 boletas tomadas aún)
  const scheduledDrawAtMs: number | null = null;

  const imageUrl = await uploadImageDataUrlIfNeeded(cfg, id, input.rawImage);

  const raffle: StoredDemoRaffle = {
    id,
    title: input.title,
    description: input.description,
    merchant: input.merchant,
    city: input.city,
    ticketPrice: input.ticketPrice,
    totalTickets: input.totalTickets,
    imageUrl,
    round: 1,
    scheduledDrawAtMs,
    status: "open",
    winnerNumber: null,
    winnerName: null,
    winnerPhone: null,
    eligibleHash: null,
    actaHash: null,
    drawnAt: null,
    startedAtEpochMs: null,
    createdAt: now,
    soldCount: 0,
  };

  let persistedCloud = false;
  if (cfg) {
    const objPath = `${PREFIX_ROOT}/raffles/${id}.json`;
    const up = await storageInsert(cfg, objPath, JSON.stringify(raffle), "application/json");
    if (up.ok) {
      persistedCloud = true;
      immutableJsonCache.set(objPath, raffle);
    }
  }

  if (hasRealPostgresUrl() || !persistedCloud) {
    try {
      await ensureSqlTables();
      await query(
        `INSERT INTO demo_live_raffles (
           id, title, description, merchant, city, ticket_price, total_tickets, image_url, status, created_at
         ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'open', $9)`,
        [
          raffle.id,
          raffle.title,
          raffle.description,
          raffle.merchant,
          raffle.city,
          raffle.ticketPrice,
          raffle.totalTickets,
          raffle.imageUrl,
          raffle.createdAt,
        ]
      );
    } catch (err) {
      if (!persistedCloud) throw err;
    }
  }

  return raffle;
}

export async function listDemoRaffles(): Promise<StoredDemoRaffle[]> {
  const cfg = getSupabaseStorageConfig();

  if (cfg) {
    const files = await storageList(cfg, `${PREFIX_ROOT}/raffles`, 80);
    const jsonFiles = files.filter((f) => f.name.endsWith(".json") && f.name.startsWith("demo-"));
    if (jsonFiles.length > 0) {
      const items = await Promise.all(
        jsonFiles.slice(0, 40).map(async (f) => {
          const base = await storageReadJson<StoredDemoRaffle>(
            cfg,
            `${PREFIX_ROOT}/raffles/${f.name}`,
            true
          );
          if (!base) return null;
          const current = await loadCloudRaffleState(cfg, base);
          if (current.deleted) return null;
          const ticketFiles = await storageList(
            cfg,
            ticketFolderForRound(current.id, current.round),
            120
          );
          const soldCount = ticketFiles.filter(
            (tf) => tf.name.startsWith("t_") && tf.name.endsWith(".json")
          ).length;
          return {
            ...current,
            soldCount,
          };
        })
      );
      const validItems: StoredDemoRaffle[] = [];
      for (const item of items) {
        if (item) validItems.push(item);
      }
      return validItems.sort((a, b) => (b.createdAt || "").localeCompare(a.createdAt || ""));
    }
  }

  // Fallback SQL
  try {
    await ensureSqlTables();
    const { rows } = await query<{
      id: string;
      title: string;
      description: string;
      merchant: string;
      city: string;
      ticket_price: number;
      total_tickets: number;
      image_url: string;
      status: string;
      winner_number: number | null;
      winner_name: string | null;
      winner_phone: string | null;
      eligible_hash: string | null;
      acta_hash: string | null;
      drawn_at: string | null;
      created_at: string;
      sold_count: number | string;
    }>(`
      SELECT r.id, r.title, r.description, r.merchant, r.city, r.ticket_price,
             r.total_tickets, r.image_url, r.status, r.winner_number, r.winner_name,
             r.winner_phone, r.eligible_hash, r.acta_hash, r.drawn_at, r.created_at,
             COALESCE((SELECT COUNT(*) FROM demo_live_tickets t WHERE t.raffle_id = r.id), 0) AS sold_count
      FROM demo_live_raffles r
      ORDER BY r.created_at DESC
      LIMIT 30
    `);
    return rows.map((r) => ({
      id: r.id,
      title: r.title,
      description: r.description,
      merchant: r.merchant,
      city: r.city,
      ticketPrice: Number(r.ticket_price || 10000),
      totalTickets: Math.max(10, Math.min(100, Number(r.total_tickets) || 100)),
      imageUrl: r.image_url || "/galeria-premios-el-ganador-realista.jpg",
      round: 1,
      scheduledDrawAtMs: null,
      status: r.status === "drawn" ? "drawn" : "open",
      winnerNumber: r.winner_number,
      winnerName: r.winner_name,
      winnerPhone: r.winner_phone,
      eligibleHash: r.eligible_hash,
      actaHash: r.acta_hash,
      drawnAt: r.drawn_at,
      startedAtEpochMs: null,
      createdAt: r.created_at,
      soldCount: Number(r.sold_count || 0),
    }));
  } catch {
    return [];
  }
}

export async function getDemoRaffleWithTickets(
  raffleId: string,
  options?: { allowAutoDraw?: boolean }
): Promise<{ raffle: StoredDemoRaffle; tickets: StoredDemoTicket[] } | null> {
  const cleanId = raffleId.trim();
  if (!cleanId) return null;
  const cfg = getSupabaseStorageConfig();

  if (cfg) {
    const base = await storageReadJson<StoredDemoRaffle>(
      cfg,
      `${PREFIX_ROOT}/raffles/${cleanId}.json`,
      true
    );
    if (base) {
      let raffle = await loadCloudRaffleState(cfg, base);
      if (raffle.deleted) return null;
      const tickets = await loadCloudTickets(cfg, cleanId, raffle.round);
      raffle.soldCount = tickets.length;

      // ⏱️ AUTO-DISPARO ATÓMICO EN SERVIDOR AL CUMPLIRSE EL TEMPORIZADOR EN TODOS LOS CELULARES AL TIEMPO
      if (
        options?.allowAutoDraw !== false &&
        raffle.status === "open" &&
        raffle.scheduledDrawAtMs !== null &&
        Date.now() >= raffle.scheduledDrawAtMs &&
        tickets.length > 0
      ) {
        const autoRes = await executeOrResetDemoDraw({
          raffleId: cleanId,
          action: "draw",
          startedAtEpochMs: raffle.scheduledDrawAtMs,
        });
        if (autoRes.ok && autoRes.status === "drawn" && autoRes.winnerNumber != null) {
          raffle = {
            ...raffle,
            status: "drawn",
            winnerNumber: autoRes.winnerNumber,
            winnerName: autoRes.winnerName || "Ganador Verificado",
            winnerPhone: autoRes.winnerPhone || "",
            winnerDocument: autoRes.winnerDocument || "",
            winnerEmail: autoRes.winnerEmail || "",
            winnerCity: autoRes.winnerCity || "",
            eligibleHash: autoRes.eligibleHash || null,
            actaHash: autoRes.actaHash || null,
            drawnAt: autoRes.drawnAt || new Date().toISOString(),
            startedAtEpochMs: autoRes.startedAtEpochMs || raffle.scheduledDrawAtMs,
          };
        }
      }

      return { raffle, tickets };
    }
  }

  // Fallback SQL
  try {
    await ensureSqlTables();
    const rRes = await query<{
      id: string;
      title: string;
      description: string;
      merchant: string;
      city: string;
      ticket_price: number;
      total_tickets: number;
      image_url: string;
      status: string;
      winner_number: number | null;
      winner_name: string | null;
      winner_phone: string | null;
      eligible_hash: string | null;
      acta_hash: string | null;
      drawn_at: string | null;
      created_at: string;
    }>(`SELECT * FROM demo_live_raffles WHERE id = $1 LIMIT 1`, [cleanId]);
    const r = rRes.rows[0];
    if (!r) return null;

    const tRes = await query<{
      id: string;
      ticket_number: number;
      buyer_name: string;
      buyer_phone: string;
      buyer_email: string;
      ticket_hash: string;
      created_at: string;
    }>(
      `SELECT id, ticket_number, buyer_name, buyer_phone, buyer_email, ticket_hash, created_at
       FROM demo_live_tickets
       WHERE raffle_id = $1
       ORDER BY ticket_number ASC`,
      [cleanId]
    );

    const tickets: StoredDemoTicket[] = tRes.rows.map((t) => ({
      id: t.id,
      raffleId: cleanId,
      round: 1,
      number: Number(t.ticket_number),
      buyerName: t.buyer_name,
      buyerPhone: t.buyer_phone,
      buyerEmail: t.buyer_email,
      ticketHash: t.ticket_hash,
      createdAt: t.created_at,
    }));

    return {
      raffle: {
        id: r.id,
        title: r.title,
        description: r.description,
        merchant: r.merchant,
        city: r.city,
        ticketPrice: Number(r.ticket_price || 10000),
        totalTickets: Math.max(10, Math.min(100, Number(r.total_tickets) || 100)),
        imageUrl: r.image_url || "/galeria-premios-el-ganador-realista.jpg",
        round: 1,
        scheduledDrawAtMs: null,
        status: r.status === "drawn" ? "drawn" : "open",
        winnerNumber: r.winner_number,
        winnerName: r.winner_name,
        winnerPhone: r.winner_phone,
        eligibleHash: r.eligible_hash,
        actaHash: r.acta_hash,
        drawnAt: r.drawn_at,
        startedAtEpochMs: null,
        createdAt: r.created_at,
        soldCount: tickets.length,
      },
      tickets,
    };
  } catch {
    return null;
  }
}

export async function claimDemoTickets(input: {
  raffleId: string;
  numbers: number[];
  buyerName: string;
  buyerDocument?: string;
  buyerPhone: string;
  buyerEmail: string;
  buyerCity?: string;
}): Promise<
  | { ok: true; tickets: StoredDemoTicket[]; totalAmount: number; round: number }
  | { ok: false; status: number; error: string }
> {
  const loaded = await getDemoRaffleWithTickets(input.raffleId, { allowAutoDraw: true });
  if (!loaded) {
    return { ok: false, status: 404, error: "Rifa no encontrada." };
  }
  const { raffle, tickets: existingTickets } = loaded;
  if (raffle.status === "drawn") {
    return { ok: false, status: 409, error: "Esta rifa ya se jugó. Reiníciala para comenzar una nueva ronda con el cartón limpio." };
  }

  const maxNum = Math.max(10, Math.min(100, Number(raffle.totalTickets) || 100));
  const numbers = Array.from(
    new Set(
      input.numbers
        .map((n) => Math.round(Number(n)))
        .filter((n) => Number.isInteger(n) && n >= 1 && n <= maxNum)
    )
  ).slice(0, 20);

  if (numbers.length === 0) {
    return { ok: false, status: 400, error: `Selecciona al menos un número válido entre 1 y ${maxNum}.` };
  }

  const takenSet = new Set(existingTickets.map((t) => t.number));
  const conflicts = numbers.filter((n) => takenSet.has(n));
  if (conflicts.length > 0) {
    return {
      ok: false,
      status: 409,
      error: `El número ${conflicts.map((n) => `#${String(n).padStart(2, "0")}`).join(", ")} ya fue elegido por otro participante. Selecciona otro disponible.`,
    };
  }

  const cfg = getSupabaseStorageConfig();
  const now = new Date().toISOString();
  const created: StoredDemoTicket[] = [];
  const folder = ticketFolderForRound(raffle.id, raffle.round);

  for (const num of numbers) {
    const ticketId = `dtk-${randomUUID()}`;
    const ticketHash = createHash("sha256")
      .update(`${raffle.id}|r${raffle.round}|${num}|${input.buyerName}|${now}|${randomBytes(8).toString("hex")}`)
      .digest("hex");

    const ticketObj: StoredDemoTicket = {
      id: ticketId,
      raffleId: raffle.id,
      round: raffle.round,
      number: num,
      buyerName: input.buyerName,
      buyerDocument: (input.buyerDocument || "").trim(),
      buyerPhone: input.buyerPhone,
      buyerEmail: input.buyerEmail,
      buyerCity: (input.buyerCity || "").trim(),
      ticketHash,
      createdAt: now,
    };

    if (cfg) {
      const tPath = `${folder}/t_${String(num).padStart(3, "0")}.json`;
      const up = await storageInsert(cfg, tPath, JSON.stringify(ticketObj), "application/json");
      if (!up.ok) {
        if (up.alreadyExists) {
          return {
            ok: false,
            status: 409,
            error: `El número #${String(num).padStart(2, "0")} acaba de ser elegido por otra persona. Escoge otro disponible.`,
          };
        }
        return { ok: false, status: 500, error: "No pudimos registrar la boleta en la nube. Intenta de nuevo." };
      }
      immutableJsonCache.set(tPath, ticketObj);
    } else {
      await ensureSqlTables();
      await query(
        `INSERT INTO demo_live_tickets (id, raffle_id, ticket_number, buyer_name, buyer_phone, buyer_email, ticket_hash, created_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
        [ticketId, raffle.id, num, input.buyerName, input.buyerPhone, input.buyerEmail, ticketHash, now]
      );
    }

    created.push(ticketObj);
  }

  return {
    ok: true,
    tickets: created,
    totalAmount: created.length * Number(raffle.ticketPrice || 10000),
    round: raffle.round,
  };
}

export async function executeOrResetDemoDraw(input: {
  raffleId: string;
  action: "draw" | "reset" | "schedule";
  startedAtEpochMs?: number;
  durationMinutes?: number;
}): Promise<
  | {
      ok: true;
      status: "open" | "drawn";
      round: number;
      scheduledDrawAtMs?: number | null;
      winnerNumber?: number;
      winnerName?: string;
      winnerPhone?: string;
      winnerDocument?: string;
      winnerEmail?: string;
      winnerCity?: string;
      eligibleCount?: number;
      eligibleHash?: string;
      actaHash?: string;
      drawnAt?: string;
      startedAtEpochMs?: number;
      alreadyDrawn?: boolean;
    }
  | { ok: false; status: number; error: string }
> {
  const loaded = await getDemoRaffleWithTickets(input.raffleId, { allowAutoDraw: false });
  if (!loaded) {
    return { ok: false, status: 404, error: "Rifa no encontrada." };
  }
  const { raffle, tickets } = loaded;
  const cfg = getSupabaseStorageConfig();
  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();

  // 1. PROGRAMAR O CANCELAR TEMPORIZADOR SINCRONIZADO (1 a 10 min máx.)
  if (input.action === "schedule") {
    if (raffle.status === "drawn") {
      return { ok: false, status: 409, error: "Reinicia la rifa primero para programar un nuevo temporizador." };
    }
    const rawMins = Number(input.durationMinutes) || 0;
    const clampedMins = rawMins <= 0 ? 0 : Math.max(1, Math.min(MAX_TIMER_MINUTES, Math.round(rawMins)));
    if (clampedMins > 0 && tickets.length === 0) {
      return {
        ok: false,
        status: 400,
        error: "Primero deben tomarse boletas antes de activar el temporizador.",
      };
    }
    const nextScheduledAt = clampedMins > 0 ? nowMs + clampedMins * 60_000 : null;

    if (cfg) {
      const stateEv: StoredStateEvent = {
        action: "schedule",
        round: raffle.round,
        scheduledDrawAtMs: nextScheduledAt,
        createdAt: nowIso,
      };
      const evPath = `${PREFIX_ROOT}/draws/${raffle.id}/state_${String(nowMs).padStart(15, "0")}_${randomBytes(3).toString("hex")}.json`;
      const up = await storageInsert(cfg, evPath, JSON.stringify(stateEv), "application/json");
      if (!up.ok) {
        return { ok: false, status: 500, error: "No pudimos programar el temporizador en la nube." };
      }
      immutableJsonCache.set(evPath, stateEv);
    }

    return {
      ok: true,
      status: "open",
      round: raffle.round,
      scheduledDrawAtMs: nextScheduledAt,
    };
  }

  // 2. REINICIO COMPLETO CON TODOS LOS TIQUETES LIMPIOS (NUEVA RONDA 1..100)
  if (input.action === "reset") {
    const nextRound = (Number(raffle.round) || 1) + 1;
    // Al reiniciar la ronda el cartón queda en 0 boletas: nunca iniciar temporizador hasta que tomen boletas
    const nextScheduledAt: number | null = null;

    if (cfg) {
      const resetEvent: StoredStateEvent = {
        action: "reset",
        round: nextRound,
        scheduledDrawAtMs: nextScheduledAt,
        createdAt: nowIso,
      };
      const evPath = `${PREFIX_ROOT}/draws/${raffle.id}/state_${String(nowMs).padStart(15, "0")}_${randomBytes(3).toString("hex")}.json`;
      await storageInsert(cfg, evPath, JSON.stringify(resetEvent), "application/json");
      immutableJsonCache.set(evPath, resetEvent);
    } else {
      await ensureSqlTables();
      await query(`DELETE FROM demo_live_tickets WHERE raffle_id = $1`, [raffle.id]);
      await query(
        `UPDATE demo_live_raffles
         SET status = 'open', winner_number = NULL, winner_name = NULL, winner_phone = NULL,
             eligible_hash = NULL, acta_hash = NULL, drawn_at = NULL
         WHERE id = $1`,
        [raffle.id]
      );
    }

    return {
      ok: true,
      status: "open",
      round: nextRound,
      scheduledDrawAtMs: nextScheduledAt,
    };
  }

  // 3. EJECUTAR SORTEO CON BLOQUEO ATÓMICO POR RONDA (100% IDEMPOTENTE EN MÚLTIPLES CELULARES)
  if (raffle.status === "drawn" && raffle.winnerNumber !== null) {
    return {
      ok: true,
      status: "drawn",
      round: raffle.round,
      alreadyDrawn: true,
      winnerNumber: raffle.winnerNumber,
      winnerName: raffle.winnerName || "Ganador Verificado",
      winnerPhone: raffle.winnerPhone || "",
      winnerDocument: raffle.winnerDocument || "",
      winnerEmail: raffle.winnerEmail || "",
      winnerCity: raffle.winnerCity || "",
      eligibleCount: tickets.length,
      eligibleHash: raffle.eligibleHash || "",
      actaHash: raffle.actaHash || "",
      drawnAt: raffle.drawnAt || nowIso,
      startedAtEpochMs: raffle.startedAtEpochMs || nowMs,
    };
  }

  if (tickets.length === 0) {
    return {
      ok: false,
      status: 400,
      error: "Aún no hay boletas tomadas en esta ronda. Comparte el link para que al menos 1 participante elija su número del 1 al 100 antes de jugar.",
    };
  }

  const eligibleCanonical = JSON.stringify(
    tickets.map((t) => ({ r: raffle.round, n: t.number, b: t.buyerName, h: t.ticketHash }))
  );
  const eligibleHash = createHash("sha256").update(eligibleCanonical).digest("hex");

  const winnerIndex = randomInt(0, tickets.length);
  const winner = tickets[winnerIndex];
  const seedHex = randomBytes(32).toString("hex");
  const actaHash = createHash("sha256")
    .update(`${raffle.id}|r${raffle.round}|${eligibleHash}|${winner.number}|${winner.buyerName}|${seedHex}|${nowIso}`)
    .digest("hex");

  const startedAtEpochMs =
    typeof input.startedAtEpochMs === "number" && Number.isFinite(input.startedAtEpochMs)
      ? input.startedAtEpochMs
      : nowMs;

  const lockObj: StoredWinnerLock = {
    action: "draw",
    round: raffle.round,
    winnerNumber: winner.number,
    winnerName: winner.buyerName,
    winnerPhone: winner.buyerPhone || "",
    winnerDocument: winner.buyerDocument || "",
    winnerEmail: winner.buyerEmail || "",
    winnerCity: winner.buyerCity || raffle.city || "Colombia",
    eligibleCount: tickets.length,
    eligibleHash,
    actaHash,
    drawnAt: nowIso,
    startedAtEpochMs,
    createdAt: nowIso,
  };

  if (cfg) {
    const lockPath = winnerLockPathForRound(raffle.id, raffle.round);
    const up = await storageInsert(cfg, lockPath, JSON.stringify(lockObj), "application/json");
    if (!up.ok) {
      if (up.alreadyExists) {
        // Otro celular ganó el bloqueo milisegundos antes → reintentar lectura directa hasta 3 veces y devolver ese MISMO ganador exacto
        for (let attempt = 0; attempt < 3; attempt++) {
          const existingWin = await storageReadJson<StoredWinnerLock>(cfg, lockPath, false);
          if (existingWin && existingWin.winnerNumber != null) {
            immutableJsonCache.set(lockPath, existingWin);
            return {
              ok: true,
              status: "drawn",
              round: raffle.round,
              alreadyDrawn: true,
            winnerNumber: existingWin.winnerNumber,
            winnerName: existingWin.winnerName,
            winnerPhone: existingWin.winnerPhone || "",
            winnerDocument: existingWin.winnerDocument || "",
            winnerEmail: existingWin.winnerEmail || "",
            winnerCity: existingWin.winnerCity || "",
            eligibleCount: existingWin.eligibleCount || tickets.length,
              eligibleHash: existingWin.eligibleHash,
              actaHash: existingWin.actaHash,
              drawnAt: existingWin.drawnAt,
              startedAtEpochMs: existingWin.startedAtEpochMs,
            };
          }
          await new Promise((r) => setTimeout(r, 180));
        }
      }
      return { ok: false, status: 500, error: "No pudimos sellar el resultado en la nube." };
    }
    immutableJsonCache.set(lockPath, lockObj);
  } else {
    await ensureSqlTables();
    await query(
      `UPDATE demo_live_raffles
       SET status = 'drawn', winner_number = $2, winner_name = $3, winner_phone = $4,
           eligible_hash = $5, acta_hash = $6, drawn_at = $7
       WHERE id = $1`,
      [raffle.id, winner.number, winner.buyerName, winner.buyerPhone || "", eligibleHash, actaHash, nowIso]
    );
  }

  return {
    ok: true,
    status: "drawn",
    round: raffle.round,
    winnerNumber: winner.number,
    winnerName: winner.buyerName,
    winnerPhone: winner.buyerPhone || "",
    winnerDocument: winner.buyerDocument || "",
    winnerEmail: winner.buyerEmail || "",
    winnerCity: winner.buyerCity || raffle.city || "Colombia",
    eligibleCount: tickets.length,
    eligibleHash,
    actaHash,
    drawnAt: nowIso,
    startedAtEpochMs,
  };
}

/**
 * Borra manualmente una rifa demo publicada (tombstone inmutable en nube + borrado SQL si aplica).
 * Las rifas demo jamás se borran solas por fecha; únicamente cuando el usuario lo acciona manualmente.
 */
export async function deleteDemoRaffle(
  raffleId: string
): Promise<{ ok: true; deletedId: string } | { ok: false; status: number; error: string }> {
  const cleanId = raffleId.trim();
  if (!cleanId) {
    return { ok: false, status: 400, error: "ID de rifa inválido." };
  }

  const cfg = getSupabaseStorageConfig();
  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();

  if (cfg) {
    const tombstone: StoredStateEvent = {
      action: "delete",
      round: 9999,
      scheduledDrawAtMs: null,
      createdAt: nowIso,
    };
    const evPath = `${PREFIX_ROOT}/draws/${cleanId}/state_${String(nowMs).padStart(15, "0")}_${randomBytes(3).toString("hex")}.json`;
    const up = await storageInsert(cfg, evPath, JSON.stringify(tombstone), "application/json");
    if (!up.ok) {
      return { ok: false, status: 500, error: "No pudimos eliminar la rifa en la nube." };
    }
    immutableJsonCache.set(evPath, tombstone);
  }

  if (hasRealPostgresUrl()) {
    try {
      await ensureSqlTables();
      await query(`DELETE FROM demo_live_tickets WHERE raffle_id = $1`, [cleanId]);
      await query(`DELETE FROM demo_live_raffles WHERE id = $1`, [cleanId]);
    } catch {}
  }

  return { ok: true, deletedId: cleanId };
}
