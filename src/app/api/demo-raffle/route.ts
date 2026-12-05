import { randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { query } from "../../../lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

let demoTablesReady = false;

export async function ensureDemoRaffleTables() {
  if (demoTablesReady) return;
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
  demoTablesReady = true;
}

export async function GET() {
  try {
    await ensureDemoRaffleTables();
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
      acta_hash: string | null;
      drawn_at: string | null;
      created_at: string;
      sold_count: number | string;
    }>(`
      SELECT r.id, r.title, r.description, r.merchant, r.city, r.ticket_price,
             r.total_tickets, r.image_url, r.status, r.winner_number, r.winner_name,
             r.acta_hash, r.drawn_at, r.created_at,
             COALESCE((SELECT COUNT(*) FROM demo_live_tickets t WHERE t.raffle_id = r.id), 0) AS sold_count
      FROM demo_live_raffles r
      ORDER BY r.created_at DESC
      LIMIT 30
    `);

    const raffles = rows.map((r) => {
      const total = Math.max(10, Math.min(100, Number(r.total_tickets) || 100));
      const sold = Number(r.sold_count || 0);
      const price = Number(r.ticket_price || 10000);
      return {
        id: r.id,
        title: r.title,
        description: r.description,
        merchant: r.merchant,
        city: r.city,
        priceCop: `$ ${price.toLocaleString("es-CO")}`,
        ticketPrice: price,
        totalTickets: total,
        ballotGrid: total,
        soldCount: sold,
        soldPercent: Math.min(100, Math.round((sold / total) * 100)),
        image: r.image_url || "/galeria-premios-el-ganador-realista.jpg",
        status: r.status,
        winnerNumber: r.winner_number,
        winnerName: r.winner_name,
        actaHash: r.acta_hash,
        drawnAt: r.drawn_at,
        createdAt: r.created_at,
        sharePath: `/rifa/${r.id}`,
      };
    });

    return NextResponse.json({ ok: true, raffles });
  } catch (err) {
    console.error("GET /api/demo-raffle error:", err);
    return NextResponse.json({ ok: true, raffles: [] });
  }
}

export async function POST(request: Request) {
  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Datos inválidos." }, { status: 400 });
  }

  const title = typeof body.title === "string" ? body.title.trim().slice(0, 100) : "";
  const description = typeof body.description === "string" ? body.description.trim().slice(0, 500) : "";
  const merchant =
    typeof body.merchant === "string" && body.merchant.trim()
      ? body.merchant.trim().slice(0, 60)
      : "El Ganador Demo Oficial";
  const city =
    typeof body.city === "string" && body.city.trim()
      ? body.city.trim().slice(0, 40)
      : "Colombia";
  const ticketPrice = Math.max(1000, Math.min(10_000_000, Math.round(Number(body.ticketPrice) || 10000)));
  const totalTickets = Math.max(10, Math.min(100, Math.round(Number(body.totalTickets) || 100)));
  const rawImage = typeof body.imageUrl === "string" ? body.imageUrl.trim() : "";

  if (title.length < 3) {
    return NextResponse.json({ error: "Escribe el nombre del premio (mínimo 3 caracteres)." }, { status: 400 });
  }

  if (rawImage.length > 3_500_000) {
    return NextResponse.json({ error: "La imagen es demasiado pesada. Intenta con otra fotografía." }, { status: 413 });
  }

  const imageUrl =
    rawImage && !rawImage.startsWith("blob:")
      ? rawImage
      : "/galeria-premios-el-ganador-realista.jpg";

  const shortCode = randomBytes(4).toString("hex");
  const id = `demo-${shortCode}`;
  const now = new Date().toISOString();

  try {
    await ensureDemoRaffleTables();
    await query(
      `INSERT INTO demo_live_raffles (
         id, title, description, merchant, city, ticket_price, total_tickets, image_url, status, created_at
       ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'open', $9)`,
      [id, title, description, merchant, city, ticketPrice, totalTickets, imageUrl, now]
    );

    return NextResponse.json(
      {
        ok: true,
        sharePath: `/rifa/${id}`,
        raffle: {
          id,
          title,
          description,
          merchant,
          city,
          ticketPrice,
          priceCop: `$ ${ticketPrice.toLocaleString("es-CO")}`,
          totalTickets,
          ballotGrid: totalTickets,
          soldCount: 0,
          soldPercent: 0,
          image: imageUrl,
          status: "open",
          createdAt: now,
          sharePath: `/rifa/${id}`,
        },
      },
      { status: 201 }
    );
  } catch (err) {
    console.error("POST /api/demo-raffle error:", err);
    return NextResponse.json({ error: "No pudimos crear la rifa demo en el servidor." }, { status: 500 });
  }
}
