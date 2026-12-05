import { NextResponse } from "next/server";
import { createDemoRaffle, listDemoRaffles } from "../../../lib/demoRaffleStore";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const items = await listDemoRaffles();
    const raffles = items.map((r) => {
      const total = Math.max(10, Math.min(100, Number(r.totalTickets) || 100));
      const sold = Number(r.soldCount || 0);
      const price = Number(r.ticketPrice || 10000);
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
        round: r.round || 1,
        scheduledDrawAtMs: r.scheduledDrawAtMs ?? null,
        soldCount: sold,
        soldPercent: Math.min(100, Math.round((sold / total) * 100)),
        image: r.imageUrl || "/galeria-premios-el-ganador-realista.jpg",
        status: r.status,
        winnerNumber: r.winnerNumber,
        winnerName: r.winnerName,
        actaHash: r.actaHash,
        drawnAt: r.drawnAt,
        startedAtEpochMs: r.startedAtEpochMs,
        createdAt: r.createdAt,
        sharePath: `/rifa/${r.id}`,
      };
    });

    return NextResponse.json({ ok: true, serverTime: Date.now(), raffles });
  } catch (err) {
    console.error("GET /api/demo-raffle error:", err);
    return NextResponse.json({ ok: true, serverTime: Date.now(), raffles: [] });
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
  const timerMinutes = Math.max(0, Math.min(10, Math.round(Number(body.timerMinutes) || 0)));
  const rawImage = typeof body.imageUrl === "string" ? body.imageUrl.trim() : "";

  if (title.length < 3) {
    return NextResponse.json({ error: "Escribe el nombre del premio (mínimo 3 caracteres)." }, { status: 400 });
  }

  if (rawImage.length > 3_500_000) {
    return NextResponse.json({ error: "La imagen es demasiado pesada. Intenta con otra fotografía." }, { status: 413 });
  }

  try {
    const raffle = await createDemoRaffle({
      title,
      description,
      merchant,
      city,
      ticketPrice,
      totalTickets,
      rawImage,
      timerMinutes,
    });

    return NextResponse.json(
      {
        ok: true,
        serverTime: Date.now(),
        sharePath: `/rifa/${raffle.id}`,
        raffle: {
          id: raffle.id,
          title: raffle.title,
          description: raffle.description,
          merchant: raffle.merchant,
          city: raffle.city,
          ticketPrice: raffle.ticketPrice,
          priceCop: `$ ${raffle.ticketPrice.toLocaleString("es-CO")}`,
          totalTickets: raffle.totalTickets,
          ballotGrid: raffle.totalTickets,
          round: raffle.round,
          scheduledDrawAtMs: raffle.scheduledDrawAtMs,
          soldCount: 0,
          soldPercent: 0,
          image: raffle.imageUrl,
          status: "open",
          createdAt: raffle.createdAt,
          sharePath: `/rifa/${raffle.id}`,
        },
      },
      { status: 201 }
    );
  } catch (err) {
    console.error("POST /api/demo-raffle error:", err);
    return NextResponse.json({ error: "No pudimos crear la rifa en el servidor." }, { status: 500 });
  }
}
