import { NextResponse } from "next/server";
import { query, withTransaction } from "@/lib/db";
import { createWompiCheckoutUrl } from "@/lib/wompi";
import { checkFraudRateLimit, extractClientTelemetry } from "@/lib/antifraud";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type TicketPaymentBody = {
  participationId?: unknown;
  drawId?: unknown;
  drawTitle?: unknown;
  totalAmount?: unknown;
  buyerName?: unknown;
  buyerEmail?: unknown;
  ticketCount?: unknown;
  ticketNumbers?: unknown;
  paymentMethod?: unknown;
  simulate?: unknown;
};

export async function POST(request: Request) {
  let body: TicketPaymentBody;
  try {
    const parsed = (await request.json()) as TicketPaymentBody;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return NextResponse.json({ error: "Formato de solicitud inválido." }, { status: 400 });
    }
    body = parsed;
  } catch {
    return NextResponse.json({ error: "Cuerpo de solicitud inválido." }, { status: 400 });
  }

  const participationId =
    typeof body.participationId === "string"
      ? body.participationId.trim()
      : body.drawTitle || body.totalAmount
      ? `tik_${Date.now()}`
      : "";
  const paymentMethod = typeof body.paymentMethod === "string" ? body.paymentMethod : "WOMPI_PSE";
  const simulate = Boolean(body.simulate);

  if (!participationId) {
    return NextResponse.json(
      { error: "Se requiere el ID de la reserva (participationId) o datos del sorteo." },
      { status: 400 }
    );
  }

  try {
    let part:
      | {
          id: string;
          draw_id: string;
          total_amount: number;
          buyer_name: string;
          buyer_email: string;
          ticket_count: number;
          ticket_numbers: string;
          status: string;
          draw_title: string;
          unit_price: number;
        }
      | undefined;

    try {
      const partResult = await query(
        `SELECT p.id, p.draw_id, p.total_amount, p.buyer_name, p.buyer_email, p.ticket_count, p.ticket_numbers, p.status, d.title as draw_title, d.unit_price
         FROM participations p
         JOIN draws d ON d.id = p.draw_id
         WHERE p.id = $1 LIMIT 1`,
        [participationId]
      );
      if (partResult && partResult.rows && partResult.rows[0]) {
        part = partResult.rows[0] as typeof part;
      }
    } catch (e) {
      console.warn("Consulta DB participations (fallback a datos provistos):", e instanceof Error ? e.message : e);
    }

    if (!part && (body.totalAmount || body.drawTitle)) {
      const numbersArr = Array.isArray(body.ticketNumbers)
        ? body.ticketNumbers
        : [Math.floor(100 + Math.random() * 900)];
      const totalAmountNum = Number(body.totalAmount) || 35000;
      part = {
        id: participationId,
        draw_id: typeof body.drawId === "string" ? body.drawId : "sorteo-oficial",
        total_amount: totalAmountNum,
        buyer_name: typeof body.buyerName === "string" ? body.buyerName : "Comprador El Ganador",
        buyer_email: typeof body.buyerEmail === "string" ? body.buyerEmail : "comprador@elganador.co",
        ticket_count: typeof body.ticketCount === "number" ? body.ticketCount : numbersArr.length,
        ticket_numbers: JSON.stringify(numbersArr),
        status: "pending",
        draw_title: typeof body.drawTitle === "string" ? body.drawTitle : "Sorteo Oficial El Ganador",
        unit_price: totalAmountNum / (numbersArr.length || 1),
      };
    }

    if (!part) {
      return NextResponse.json({ error: "No encontramos la reserva seleccionada o ya expiró." }, { status: 404 });
    }

    // Bloqueo de seguridad: impedir compras si el operador cerró ventas o el sorteo ya se ejecutó
    try {
      const lockRes = await query<{ sales_closed: number; review_status: string }>(
        `SELECT sales_closed, review_status FROM operator_draw_reviews WHERE draw_id = $1 LIMIT 1`,
        [part.draw_id]
      );
      const lock = lockRes.rows[0];
      if (
        lock &&
        (Number(lock.sales_closed) === 1 ||
          lock.review_status === "sales_closed" ||
          lock.review_status === "drawn" ||
          lock.review_status === "rejected")
      ) {
        return NextResponse.json(
          { error: "Las ventas de este sorteo ya fueron cerradas oficialmente para el juego en vivo." },
          { status: 409 }
        );
      }
    } catch {
      // Si la tabla de operador aún no se ha inicializado, continuar con el flujo normal
    }

    // Control antifraude de velocidad y rechazos repetidos (anti card-testing)
    const telemetry = extractClientTelemetry(request);
    const fraudCheck = await checkFraudRateLimit({
      ip: telemetry.ip,
      email: part.buyer_email || "",
      countryHint: telemetry.countryHint,
      amountCop: Number(part.total_amount) || 0,
    });
    if (!fraudCheck.allowed) {
      return NextResponse.json(
        { error: fraudCheck.blockReason || "Bloqueo preventivo antifraude." },
        { status: 429 }
      );
    }

    const publicKey = process.env.NEXT_PUBLIC_WOMPI_PUB_KEY || process.env.WOMPI_PUBLIC_KEY || "";
    const integritySecret = process.env.WOMPI_INTEGRITY_SECRET ?? "";
    const eventsSecret = process.env.WOMPI_EVENTS_SECRET ?? "";
    const isWompiConfigured = Boolean(
      publicKey &&
        integritySecret &&
        eventsSecret &&
        (publicKey.startsWith("pub_test_") || publicKey.startsWith("pub_prod_"))
    );

    let checkoutUrl: string | null = null;
    const amountInCents = Number(part.total_amount) * 100;
    const cleanRef = `tik_${part.id.replace(/[^a-zA-Z0-9]/g, "").slice(0, 24)}`;

    if (isWompiConfigured && !simulate) {
      try {
        checkoutUrl = createWompiCheckoutUrl({
          requestUrl: request.url,
          reference: cleanRef,
          amountInCents,
        });
      } catch (e) {
        console.warn("Wompi live checkout build error:", e instanceof Error ? e.message : e);
      }
    }

    const numbers = (() => {
      try {
        return (JSON.parse(part.ticket_numbers) as number[]) || [];
      } catch {
        return [42];
      }
    })();

    const isProdRuntime = process.env.NODE_ENV === "production" && process.env.ALLOW_SIMULATED_TICKETS !== "true";
    if (simulate && isProdRuntime) {
      return NextResponse.json(
        { error: "Los pagos simulados están deshabilitados en producción. Completa el pago real en Wompi." },
        { status: 403 }
      );
    }

    // Si es simulación local (solo desarrollo) o no hay checkoutUrl en producción
    if (simulate || !checkoutUrl) {
      if (isProdRuntime) {
        return NextResponse.json(
          { error: "La pasarela Wompi no devolvió un enlace de pago válido. Verifica las llaves en el servidor." },
          { status: 503 }
        );
      }

      try {
        await withTransaction(async (tx: any) => {
          await tx.query(
            `UPDATE tickets SET status = 'sold', hold_until = NULL WHERE participation_id = $1`,
            [part!.id]
          );
        });
      } catch {}

      return NextResponse.json({
        success: true,
        mode: isWompiConfigured ? "wompi_simulated" : "wompi_instant",
        isWompiConfigured,
        paymentMethod,
        message: "¡Pago de prueba aprobado localmente!",
        participation: {
          id: part.id,
          drawId: part.draw_id,
          drawTitle: part.draw_title,
          buyerName: part.buyer_name,
          buyerEmail: part.buyer_email,
          numbers,
          totalAmount: part.total_amount,
          status: "sold",
        },
      });
    }

    return NextResponse.json({
      success: true,
      mode: "wompi_redirect",
      checkoutUrl,
      reference: cleanRef,
      totalAmount: part.total_amount,
      buyerEmail: part.buyer_email,
    });
  } catch (err) {
    console.error("Error processing ticket payment with Wompi:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Error al procesar el pago con Wompi." },
      { status: 500 }
    );
  }
}
