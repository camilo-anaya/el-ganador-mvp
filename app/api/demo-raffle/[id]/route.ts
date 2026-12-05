import { NextResponse } from "next/server";
import {
  claimDemoTickets,
  executeOrResetDemoDraw,
  getDemoRaffleWithTickets,
} from "../../../../lib/demoRaffleStore";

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

    const loaded = await getDemoRaffleWithTickets(cleanId);
    if (!loaded) {
      return NextResponse.json({ error: "Rifa no encontrada." }, { status: 404 });
    }

    const { raffle: r, tickets } = loaded;
    const total = Math.max(10, Math.min(100, Number(r.totalTickets) || 100));
    const price = Number(r.ticketPrice || 10000);

    return NextResponse.json({
      ok: true,
      serverTime: Date.now(),
      raffle: {
        id: r.id,
        title: r.title,
        description: r.description,
        merchant: r.merchant,
        city: r.city,
        ticketPrice: price,
        priceCop: `$ ${price.toLocaleString("es-CO")}`,
        totalTickets: total,
        image: r.imageUrl || "/galeria-premios-el-ganador-realista.jpg",
        status: r.status,
        winnerNumber: r.winnerNumber,
        winnerName: r.winnerName,
        winnerPhone: r.winnerPhone,
        eligibleHash: r.eligibleHash,
        actaHash: r.actaHash,
        drawnAt: r.drawnAt,
        startedAtEpochMs: r.startedAtEpochMs,
        createdAt: r.createdAt,
      },
      tickets: tickets.map((t) => ({
        id: t.id,
        number: Number(t.number),
        buyerName: t.buyerName,
        buyerPhone: t.buyerPhone,
        buyerEmail: t.buyerEmail,
        ticketHash: t.ticketHash,
        createdAt: t.createdAt,
      })),
    });
  } catch (err) {
    console.error("GET /api/demo-raffle/[id] error:", err);
    return NextResponse.json({ error: "Error cargando la rifa." }, { status: 500 });
  }
}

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

    const result = await claimDemoTickets({
      raffleId: cleanId,
      numbers: rawNumbers.map((n) => Number(n)),
      buyerName,
      buyerPhone,
      buyerEmail,
    });

    if (!result.ok) {
      return NextResponse.json({ error: result.error }, { status: result.status });
    }

    return NextResponse.json(
      {
        ok: true,
        message: "¡Boleta demo registrada y sellada con SHA-256!",
        tickets: result.tickets,
        totalAmount: result.totalAmount,
      },
      { status: 201 }
    );
  } catch (err) {
    console.error("POST /api/demo-raffle/[id] error:", err);
    return NextResponse.json({ error: "No pudimos apartar la boleta. Intenta de nuevo." }, { status: 500 });
  }
}

export async function PUT(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const cleanId = (id || "").trim();
    const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    const action = body.action === "reset" ? "reset" : "draw";
    const startedAtEpochMs =
      typeof body.startedAtEpochMs === "number" ? body.startedAtEpochMs : Date.now();

    const result = await executeOrResetDemoDraw({
      raffleId: cleanId,
      action,
      startedAtEpochMs,
    });

    if (!result.ok) {
      return NextResponse.json({ error: result.error }, { status: result.status });
    }

    return NextResponse.json({
      ...result,
      message:
        action === "reset"
          ? "Rifa reabierta para volver a jugar en la balotera."
          : "¡Ganador seleccionado en vivo con aleatoriedad criptográfica!",
    });
  } catch (err) {
    console.error("PUT /api/demo-raffle/[id] error:", err);
    return NextResponse.json({ error: "Error ejecutando el sorteo en vivo." }, { status: 500 });
  }
}
