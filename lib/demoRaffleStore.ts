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
  status: "open" | "drawn";
  winnerNumber: number | null;
  winnerName: string | null;
  winnerPhone: string | null;
  eligibleHash: string | null;
  actaHash: string | null;
  drawnAt: string | null;
  startedAtEpochMs: number | null;
  createdAt: string;
  soldCount?: number;
}

export interface StoredDemoTicket {
  id: string;
  raffleId: string;
  number: number;
  buyerName: string;
  buyerPhone: string;
  buyerEmail: string;
  ticketHash: string;
  createdAt: string;
}

interface StoredDrawEvent {
  action: "draw" | "reset";
  winnerNumber: number | null;
  winnerName: string | null;
  winnerPhone: string | null;
  eligibleHash: string | null;
  actaHash: string | null;
  drawnAt: string | null;
  startedAtEpochMs: number | null;
  createdAt: string;
}

const DEFAULT_SUPABASE_URL = "https://reabawvvduiibgjhqrbo.supabase.co";
const STORAGE_BUCKET = "legal-docs";
const PREFIX_ROOT = "demo-live";

// Caché en memoria solo para archivos INMUTABLES (metadata de rifas y boletas individuales)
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
  const url = `${publicObjectUrl(cfg, objectPath)}${useCache ? "" : `?t=${Date.now()}`}`;
  const res = await fetch(url, { cache: "no-store" });
  if (!res.ok) return null;
  try {
    const parsed = (await res.json()) as T;
    if (useCache) {
      if (immutableJsonCache.size > 1500) immutableJsonCache.clear();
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
  // Fallback seguro si no pudo subir la imagen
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

async function loadCloudDrawState(
  cfg: { url: string; apiKey: string },
  raffleId: string
): Promise<StoredDrawEvent | null> {
  const files = await storageList(cfg, `${PREFIX_ROOT}/draws/${raffleId}`, 30);
  if (files.length === 0) return null;
  // Ordenar por nombre descendente (el prefijo es timestamp en ms con padding)
  const sorted = [...files].sort((a, b) => b.name.localeCompare(a.name));
  const latest = sorted[0];
  return storageReadJson<StoredDrawEvent>(cfg, `${PREFIX_ROOT}/draws/${raffleId}/${latest.name}`, true);
}

async function loadCloudTickets(
  cfg: { url: string; apiKey: string },
  raffleId: string
): Promise<StoredDemoTicket[]> {
  const files = await storageList(cfg, `${PREFIX_ROOT}/tickets/${raffleId}`, 120);
  if (files.length === 0) return [];
  const results = await Promise.all(
    files.map((f) =>
      storageReadJson<StoredDemoTicket>(cfg, `${PREFIX_ROOT}/tickets/${raffleId}/${f.name}`, true)
    )
  );
  return results
    .filter((t): t is StoredDemoTicket => Boolean(t && Number.isInteger(Number(t.number))))
    .sort((a, b) => a.number - b.number);
}

function mergeDrawEventIntoRaffle(
  base: StoredDemoRaffle,
  ev: StoredDrawEvent | null
): StoredDemoRaffle {
  if (!ev || ev.action === "reset") {
    return {
      ...base,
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
  return {
    ...base,
    status: "drawn",
    winnerNumber: ev.winnerNumber,
    winnerName: ev.winnerName,
    winnerPhone: ev.winnerPhone,
    eligibleHash: ev.eligibleHash,
    actaHash: ev.actaHash,
    drawnAt: ev.drawnAt,
    startedAtEpochMs: ev.startedAtEpochMs,
  };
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
}): Promise<StoredDemoRaffle> {
  const shortCode = randomBytes(4).toString("hex");
  const id = `demo-${shortCode}`;
  const now = new Date().toISOString();
  const cfg = getSupabaseStorageConfig();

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

  // Espejo en SQL (Postgres si está configurado, o SQLite local si no hubo nube)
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
    const files = await storageList(cfg, `${PREFIX_ROOT}/raffles`, 25);
    const jsonFiles = files.filter((f) => f.name.endsWith(".json") && f.name.startsWith("demo-"));
    if (jsonFiles.length > 0) {
      const items = await Promise.all(
        jsonFiles.slice(0, 20).map(async (f) => {
          const base = await storageReadJson<StoredDemoRaffle>(
            cfg,
            `${PREFIX_ROOT}/raffles/${f.name}`,
            true
          );
          if (!base) return null;
          const [ticketFiles, drawEv] = await Promise.all([
            storageList(cfg, `${PREFIX_ROOT}/tickets/${base.id}`, 120),
            loadCloudDrawState(cfg, base.id),
          ]);
          const merged = mergeDrawEventIntoRaffle(base, drawEv);
          return {
            ...merged,
            soldCount: ticketFiles.length,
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
  raffleId: string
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
      const [tickets, drawEv] = await Promise.all([
        loadCloudTickets(cfg, cleanId),
        loadCloudDrawState(cfg, cleanId),
      ]);
      const raffle = mergeDrawEventIntoRaffle(base, drawEv);
      raffle.soldCount = tickets.length;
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
  buyerPhone: string;
  buyerEmail: string;
}): Promise<
  | { ok: true; tickets: StoredDemoTicket[]; totalAmount: number }
  | { ok: false; status: number; error: string }
> {
  const loaded = await getDemoRaffleWithTickets(input.raffleId);
  if (!loaded) {
    return { ok: false, status: 404, error: "Rifa no encontrada." };
  }
  const { raffle, tickets: existingTickets } = loaded;
  if (raffle.status === "drawn") {
    return { ok: false, status: 409, error: "Esta rifa ya se jugó y tiene ganador oficial." };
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

  for (const num of numbers) {
    const ticketId = `dtk-${randomUUID()}`;
    const ticketHash = createHash("sha256")
      .update(`${raffle.id}|${num}|${input.buyerName}|${now}|${randomBytes(8).toString("hex")}`)
      .digest("hex");

    const ticketObj: StoredDemoTicket = {
      id: ticketId,
      raffleId: raffle.id,
      number: num,
      buyerName: input.buyerName,
      buyerPhone: input.buyerPhone,
      buyerEmail: input.buyerEmail,
      ticketHash,
      createdAt: now,
    };

    if (cfg) {
      const tPath = `${PREFIX_ROOT}/tickets/${raffle.id}/t_${String(num).padStart(3, "0")}.json`;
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
  };
}

export async function executeOrResetDemoDraw(input: {
  raffleId: string;
  action: "draw" | "reset";
  startedAtEpochMs?: number;
}): Promise<
  | {
      ok: true;
      status: "open" | "drawn";
      winnerNumber?: number;
      winnerName?: string;
      winnerPhone?: string;
      eligibleCount?: number;
      eligibleHash?: string;
      actaHash?: string;
      drawnAt?: string;
      startedAtEpochMs?: number;
      alreadyDrawn?: boolean;
    }
  | { ok: false; status: number; error: string }
> {
  const loaded = await getDemoRaffleWithTickets(input.raffleId);
  if (!loaded) {
    return { ok: false, status: 404, error: "Rifa no encontrada." };
  }
  const { raffle, tickets } = loaded;
  const cfg = getSupabaseStorageConfig();
  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();

  if (input.action === "reset") {
    const resetEvent: StoredDrawEvent = {
      action: "reset",
      winnerNumber: null,
      winnerName: null,
      winnerPhone: null,
      eligibleHash: null,
      actaHash: null,
      drawnAt: null,
      startedAtEpochMs: null,
      createdAt: nowIso,
    };

    if (cfg) {
      const evPath = `${PREFIX_ROOT}/draws/${raffle.id}/${String(nowMs).padStart(15, "0")}_${randomBytes(3).toString("hex")}.json`;
      await storageInsert(cfg, evPath, JSON.stringify(resetEvent), "application/json");
    } else {
      await ensureSqlTables();
      await query(
        `UPDATE demo_live_raffles
         SET status = 'open', winner_number = NULL, winner_name = NULL, winner_phone = NULL,
             eligible_hash = NULL, acta_hash = NULL, drawn_at = NULL
         WHERE id = $1`,
        [raffle.id]
      );
    }

    return { ok: true, status: "open" };
  }

  // Si ya fue jugada, devolver el ganador inmutable actual
  if (raffle.status === "drawn" && raffle.winnerNumber !== null) {
    return {
      ok: true,
      status: "drawn",
      alreadyDrawn: true,
      winnerNumber: raffle.winnerNumber,
      winnerName: raffle.winnerName || "Ganador Verificado",
      winnerPhone: raffle.winnerPhone || "",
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
      error: "Aún no hay boletas tomadas. Comparte el link para que al menos 1 participante elija su número del 1 al 100 antes de jugar.",
    };
  }

  const eligibleCanonical = JSON.stringify(
    tickets.map((t) => ({ n: t.number, b: t.buyerName, h: t.ticketHash }))
  );
  const eligibleHash = createHash("sha256").update(eligibleCanonical).digest("hex");

  const winnerIndex = randomInt(0, tickets.length);
  const winner = tickets[winnerIndex];
  const seedHex = randomBytes(32).toString("hex");
  const actaHash = createHash("sha256")
    .update(`${raffle.id}|${eligibleHash}|${winner.number}|${winner.buyerName}|${seedHex}|${nowIso}`)
    .digest("hex");

  const startedAtEpochMs =
    typeof input.startedAtEpochMs === "number" && Number.isFinite(input.startedAtEpochMs)
      ? input.startedAtEpochMs
      : nowMs;

  const drawEvent: StoredDrawEvent = {
    action: "draw",
    winnerNumber: winner.number,
    winnerName: winner.buyerName,
    winnerPhone: winner.buyerPhone || "",
    eligibleHash,
    actaHash,
    drawnAt: nowIso,
    startedAtEpochMs,
    createdAt: nowIso,
  };

  if (cfg) {
    const evPath = `${PREFIX_ROOT}/draws/${raffle.id}/${String(nowMs).padStart(15, "0")}_${randomBytes(3).toString("hex")}.json`;
    const up = await storageInsert(cfg, evPath, JSON.stringify(drawEvent), "application/json");
    if (!up.ok) {
      return { ok: false, status: 500, error: "No pudimos sellar el resultado en la nube." };
    }
    immutableJsonCache.set(evPath, drawEvent);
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
    winnerNumber: winner.number,
    winnerName: winner.buyerName,
    winnerPhone: winner.buyerPhone || "",
    eligibleCount: tickets.length,
    eligibleHash,
    actaHash,
    drawnAt: nowIso,
    startedAtEpochMs,
  };
}
