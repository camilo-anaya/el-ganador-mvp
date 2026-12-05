import { createHash, randomBytes, randomInt, randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { query } from "../../../../lib/db";
import { ensureDemoRaffleTables } from "../route";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const cleanId = (id || "").trim();
    if (!cleanId) {
      return NextResponse.json({ error: "Falta el ID de la rifa." }, { status: 400 });
    }

    await ensureDemoRaffleTables();

    const raffleRes = await query<{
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

    const r = raffleRes.rows[0];
    if (!r) {
      return NextResponse.json({ error: "Rifa demo no encontrada." }, { status: 404 });
    }

    const ticketsRes = await query<{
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

    const total = Math.max(10, Math.min(100, Number(r.total_tickets) || 100));
    const price = Number(r.ticket_price || 10000);

    return NextResponse.json({
      ok: true,
      raffle: {
        id: r.id,
        title: r.title,
        description: r.description,
        merchant: r.merchant,
        city: r.city,
        ticketPrice: price,
        priceCop: `$ ${price.toLocaleString("es-CO")}`,
        totalTickets: total,
        image: r.image_url || "/galeria-premios-el-ganador-realista.jpg",
        status: r.status,
        winnerNumber: r.winner_number,
        winnerName: r.winner_name,
        winnerPhone: r.winner_phone,
        eligibleHash: r.eligible_hash,
        actaHash: r.acta_hash,
        drawnAt: r.drawn_at,
        createdAt: r.created_at,
      },
      tickets: ticketsRes.rows.map((t) => ({
        id: t.id,
        number: Number(t.ticket_number),
        buyerName: t.buyer_name,
        buyerPhone: t.buyer_phone,
        buyerEmail: t.buyer_email,
        ticketHash: t.ticket_hash,
        createdAt: t.created_at,
      })),
    });
  } catch (err) {
    console.error("GET /api/demo-raffle/[id] error:", err);
    return NextResponse.json({ error: "Error cargando la rifa." }, { status: 500 });
  }
}

/**
 * POST /api/demo-raffle/[id] -> Comprar / tomar 1 o varias boletas (1..100) en Modo Demo
 */
export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const cleanId = (id || "").trim();
    const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;

    const buyerName = typeof body.buyerName === "string" ? body.buyerName.trim().slice(0, 60) : "";
    const buyerPhone = typeof body.buyerPhone === "string" ? body.buyerPhone.trim().slice(0, 25) : "";
    const buyerEmail = typeof body.buyerEmail === "string" ? body.buyerEmail.trim().slice(0, 80) : "";
    const rawNumbers = Array.isArray(body.numbers) ? body.numbers : [body.number];

    if (buyerName.length < 2) {
      return NextResponse.json({ error: "Escribe tu nombre para registrar tu boleta." }, { status: 400 });
    }

    await ensureDemoRaffleTables();

    const raffleRes = await query<{
      id: string;
      title: string;
      total_tickets: number;
      ticket_price: number;
      status: string;
    }>(`SELECT id, title, total_tickets, ticket_price, status FROM demo_live_raffles WHERE id = $1 LIMIT 1`, [cleanId]);

    const raffle = raffleRes.rows[0];
    if (!raffle) {
      return NextResponse.json({ error: "Rifa no encontrada." }, { status: 404 });
    }

    if (raffle.status === "drawn") {
      return NextResponse.json({ error: "Esta rifa ya se jugó y tiene ganador oficial." }, { status: 409 });
    }

    const maxNum = Math.max(10, Math.min(100, Number(raffle.total_tickets) || 100));
    const numbers = Array.from(
      new Set(
        rawNumbers
          .map((n) => Math.round(Number(n)))
          .filter((n) => Number.isInteger(n) && n >= 1 && n <= maxNum)
      )
    ).slice(0, 20);

    if (numbers.length === 0) {
      return NextResponse.json(
        { error: `Selecciona al menos un número válido entre 1 y ${maxNum}.` },
        { status: 400 }
      );
    }

    // Verificar si alguno ya fue tomado por otro participante
    const existingRes = await query<{ ticket_number: number }>(
      `SELECT ticket_number FROM demo_live_tickets WHERE raffle_id = $1`,
      [cleanId]
    );
    const takenSet = new Set(existingRes.rows.map((row) => Number(row.ticket_number)));
    const conflicts = numbers.filter((n) => takenSet.has(n));
    if (conflicts.length > 0) {
      return NextResponse.json(
        {
          error: `El número ${conflicts.map((n) => `#${String(n).padStart(2, "0")}`).join(", ")} ya fue elegido por otro participante. Selecciona otro disponible.`,
        },
        { status: 409 }
      );
    }

    const now = new Date().toISOString();
    const createdTickets: Array<{
      id: string;
      number: number;
      buyerName: string;
      ticketHash: string;
      createdAt: string;
    }> = [];

    for (const num of numbers) {
      const ticketId = `dtk-${randomUUID()}`;
      const ticketHash = createHash("sha256")
        .update(`${cleanId}|${num}|${buyerName}|${now}|${randomBytes(8).toString("hex")}`)
        .digest("hex");

      await query(
        `INSERT INTO demo_live_tickets (id, raffle_id, ticket_number, buyer_name, buyer_phone, buyer_email, ticket_hash, created_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
        [ticketId, cleanId, num, buyerName, buyerPhone, buyerEmail, ticketHash, now]
      );

      createdTickets.push({
        id: ticketId,
        number: num,
        buyerName,
        ticketHash,
        createdAt: now,
      });
    }

    return NextResponse.json(
      {
        ok: true,
        message: "¡Boleta demo registrada y sellada con SHA-256!",
        tickets: createdTickets,
        totalAmount: numbers.length * Number(raffle.ticket_price || 10000),
      },
      { status: 201 }
    );
  } catch (err) {
    console.error("POST /api/demo-raffle/[id] error:", err);
    return NextResponse.json({ error: "No pudimos apartar la boleta. Intenta de nuevo." }, { status: 500 });
  }
}

/**
 * PUT /api/demo-raffle/[id] -> Ejecutar el sorteo EN VIVO sobre las boletas vendidas (CSPRNG + Acta SHA-256)
 */
export async function PUT(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const cleanId = (id || "").trim();
    const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    const action = typeof body.action === "string" ? body.action : "draw";

    await ensureDemoRaffleTables();

    const raffleRes = await query<{
      id: string;
      title: string;
      status: string;
      winner_number: number | null;
      winner_name: string | null;
      acta_hash: string | null;
      drawn_at: string | null;
    }>(`SELECT id, title, status, winner_number, winner_name, acta_hash, drawn_at FROM demo_live_raffles WHERE id = $1 LIMIT 1`, [cleanId]);

    const raffle = raffleRes.rows[0];
    if (!raffle) {
      return NextResponse.json({ error: "Rifa no encontrada." }, { status: 404 });
    }

    // Acción opcional para repetir la demostración desde cero en otra reunión
    if (action === "reset") {
      await query(
        `UPDATE demo_live_raffles
         SET status = 'open', winner_number = NULL, winner_name = NULL, winner_phone = NULL,
             eligible_hash = NULL, acta_hash = NULL, drawn_at = NULL
         WHERE id = $1`,
        [cleanId]
      );
      return NextResponse.json({ ok: true, status: "open", message: "Rifa reabierta para una nueva prueba en vivo." });
    }

    // Si ya se jugó, devolver el resultado inmutable existente
    if (raffle.status === "drawn" && raffle.winner_number !== null) {
      return NextResponse.json({
        ok: true,
        alreadyDrawn: true,
        winnerNumber: Number(raffle.winner_number),
        winnerName: raffle.winner_name,
        actaHash: raffle.acta_hash,
        drawnAt: raffle.drawn_at,
      });
    }

    const ticketsRes = await query<{
      ticket_number: number;
      buyer_name: string;
      buyer_phone: string;
      ticket_hash: string;
    }>(
      `SELECT ticket_number, buyer_name, buyer_phone, ticket_hash
       FROM demo_live_tickets
       WHERE raffle_id = $1
       ORDER BY ticket_number ASC`,
      [cleanId]
    );

    if (ticketsRes.rows.length === 0) {
      return NextResponse.json(
        { error: "Aún no hay boletas tomadas en esta rifa. Toma al menos 1 boleta del 1 al 100 antes de jugar." },
        { status: 409 }
      );
    }

    // Selección criptográfica justa (CSPRNG) únicamente entre las boletas tomadas
    const now = new Date().toISOString();
    const eligiblePayload = JSON.stringify(
      ticketsRes.rows.map((t) => ({ number: Number(t.ticket_number), buyer: t.buyer_name, hash: t.ticket_hash }))
    );
    const eligibleHash = createHash("sha256").update(`${cleanId}|${now}|${eligiblePayload}`).digest("hex");

    const seedHex = randomBytes(32).toString("hex");
    const winIdx = randomInt(0, ticketsRes.rows.length);
    const winner = ticketsRes.rows[winIdx];
    const winnerNumber = Number(winner.ticket_number);

    const actaHash = createHash("sha256")
      .update(`${cleanId}|${winnerNumber}|${winner.buyer_name}|${eligibleHash}|${seedHex}|${now}`)
      .digest("hex");

    await query(
      `UPDATE demo_live_raffles
       SET status = 'drawn',
           winner_number = $1,
           winner_name = $2,
           winner_phone = $3,
           eligible_hash = $4,
           acta_hash = $5,
           drawn_at = $6
       WHERE id = $7`,
      [winnerNumber, winner.buyer_name, winner.buyer_phone || "", eligibleHash, actaHash, now, cleanId]
    );

    return NextResponse.json({
      ok: true,
      winnerNumber,
      winnerName: winner.buyer_name,
      winnerPhone: winner.buyer_phone,
      eligibleCount: ticketsRes.rows.length,
      eligibleHash,
      actaHash,
      drawnAt: now,
    });
  } catch (err) {
    console.error("PUT /api/demo-raffle/[id] error:", err);
    return NextResponse.json({ error: "No pudimos ejecutar el sorteo en vivo." }, { status: 500 });
  }
}
