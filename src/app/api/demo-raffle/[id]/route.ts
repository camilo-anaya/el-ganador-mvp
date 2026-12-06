import { NextResponse } from "next/server";
import {
  claimDemoTickets,
  deleteDemoRaffle,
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

    const loaded = await getDemoRaffleWithTickets(cleanId, { allowAutoDraw: true });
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
        round: r.round || 1,
        scheduledDrawAtMs: r.scheduledDrawAtMs ?? null,
        image: r.imageUrl || "/galeria-premios-el-ganador-realista.jpg",
        status: r.status,
        winnerNumber: r.winnerNumber,
        winnerName: r.winnerName,
        winnerPhone: r.winnerPhone,
        winnerDocument: r.winnerDocument || "",
        winnerEmail: r.winnerEmail || "",
        winnerCity: r.winnerCity || r.city || "Colombia",
        eligibleHash: r.eligibleHash,
        actaHash: r.actaHash,
        drawnAt: r.drawnAt,
        startedAtEpochMs: r.startedAtEpochMs,
        createdAt: r.createdAt,
      },
      tickets: tickets.map((t) => ({
        id: t.id,
        round: t.round || r.round || 1,
        number: Number(t.number),
        buyerName: t.buyerName,
        buyerDocument: t.buyerDocument || "",
        buyerPhone: t.buyerPhone,
        buyerEmail: t.buyerEmail,
        buyerCity: t.buyerCity || r.city || "Colombia",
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
    const buyerDocument = typeof body.buyerDocument === "string" ? body.buyerDocument.trim().slice(0, 30) : "";
    const buyerPhone = typeof body.buyerPhone === "string" ? body.buyerPhone.trim().slice(0, 25) : "";
    const buyerEmail = typeof body.buyerEmail === "string" ? body.buyerEmail.trim().slice(0, 80) : "";
    const buyerCity = typeof body.buyerCity === "string" ? body.buyerCity.trim().slice(0, 40) : "";
    const rawNumbers = Array.isArray(body.numbers) ? body.numbers : [body.number];

    if (buyerName.length < 2) {
      return NextResponse.json({ error: "Escribe tu nombre para registrar tu boleta." }, { status: 400 });
    }

    const result = await claimDemoTickets({
      raffleId: cleanId,
      numbers: rawNumbers.map((n) => Number(n)),
      buyerName,
      buyerDocument,
      buyerPhone,
      buyerEmail,
      buyerCity,
    });

    if (!result.ok) {
      return NextResponse.json({ error: result.error }, { status: result.status });
    }

    return NextResponse.json(
      {
        ok: true,
        serverTime: Date.now(),
        round: result.round,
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
    const action: "draw" | "reset" | "schedule" =
      body.action === "reset"
        ? "reset"
        : body.action === "schedule"
        ? "schedule"
        : "draw";
    const startedAtEpochMs =
      typeof body.startedAtEpochMs === "number" ? body.startedAtEpochMs : Date.now();
    const durationMinutes =
      typeof body.durationMinutes === "number" ? body.durationMinutes : undefined;

    const result = await executeOrResetDemoDraw({
      raffleId: cleanId,
      action,
      startedAtEpochMs,
      durationMinutes,
    });

    if (!result.ok) {
      return NextResponse.json({ error: result.error }, { status: result.status });
    }

    return NextResponse.json({
      ...result,
      serverTime: Date.now(),
      message:
        action === "reset"
          ? `Ronda #${result.round} lista con los tiquetes 1 al 100 completamente limpios.`
          : action === "schedule"
          ? result.scheduledDrawAtMs
            ? "Temporizador sincronizado activado para todos los celulares."
            : "Temporizador cancelado."
          : "¡Ganador seleccionado en vivo con aleatoriedad criptográfica!",
    });
  } catch (err) {
    console.error("PUT /api/demo-raffle/[id] error:", err);
    return NextResponse.json({ error: "Error actualizando el sorteo en vivo." }, { status: 500 });
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const cleanId = (id || "").trim();
    if (!cleanId) {
      return NextResponse.json({ error: "Falta el ID de la rifa." }, { status: 400 });
    }
    const result = await deleteDemoRaffle(cleanId);
    if (!result.ok) {
      return NextResponse.json({ error: result.error }, { status: result.status });
    }
    return NextResponse.json({
      ok: true,
      deletedId: result.deletedId,
      message: "Rifa eliminada correctamente de la vitrina.",
    });
  } catch (err) {
    console.error("DELETE /api/demo-raffle/[id] error:", err);
    return NextResponse.json({ error: "Error eliminando la rifa." }, { status: 500 });
  }
}
