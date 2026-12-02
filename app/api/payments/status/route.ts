import { NextResponse } from "next/server";
import { query } from "../../../../lib/db";
import { buildCanonicalTicketReceiptHash } from "../../../../lib/ticketHash";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const reference = searchParams.get("reference") ?? "";
  const txId = searchParams.get("id") ?? "";

  if (!reference && !txId) {
    return NextResponse.json({ error: "Referencia o ID inválido." }, { status: 400 });
  }

  // 0. Si viene ID de transacción de Wompi, consultar directamente la API oficial de Wompi
  if (txId) {
    try {
      const pubKey = (process.env.NEXT_PUBLIC_WOMPI_PUB_KEY || process.env.NEXT_PUBLIC_WOMPI_PUBLIC_KEY || "").trim();
      const wompiBase = pubKey.startsWith("pub_test_") ? "https://sandbox.wompi.co" : "https://production.wompi.co";
      const wompiRes = await fetch(`${wompiBase}/v1/transactions/${encodeURIComponent(txId)}`, {
        headers: { "Cache-Control": "no-cache" },
      });
      if (wompiRes.ok) {
        const wompiJson = await wompiRes.json();
        const tx = wompiJson?.data;
        if (tx) {
          const txStatus = String(tx.status || "").toUpperCase();
          const txCurrency = String(tx.currency || "COP").toUpperCase();
          const receipt =
            txStatus === "APPROVED" && txCurrency === "COP"
              ? buildCanonicalTicketReceiptHash({
                  drawId: String(tx.reference || reference || "sorteo-oficial"),
                  participationId: String(tx.reference || reference || tx.id),
                  ticketNumbers: [String(tx.reference || tx.id)],
                  amountInCents: Number(tx.amount_in_cents || 0),
                  currency: txCurrency,
                  transactionId: String(tx.id),
                  approvedAtUtc: String(tx.finalized_at || tx.created_at || new Date().toISOString()),
                }).receiptHash
              : null;

          return NextResponse.json(
            {
              type: "wompi",
              verifiedByServer: true,
              status: txStatus,
              currency: txCurrency,
              reference: tx.reference,
              amountInCents: tx.amount_in_cents,
              id: tx.id,
              receiptHash: receipt,
              paymentMethod: tx.payment_method_type,
            },
            { headers: { "Cache-Control": "no-store, max-age=0" } }
          );
        }
      }
    } catch (e) {
      console.warn("Error consultando Wompi:", e);
    }
  }

  // 1. Caso de Compra de Boletas de Sorteo (referencias 'tik_...', 'TKT-...' o IDs de participación)
  if (reference.startsWith("tik_") || reference.startsWith("part_") || reference.startsWith("TKT-") || reference.startsWith("tkt_")) {
    const rawId = reference.replace(/^(tik_|TKT-|tkt_)/, "");
    try {
      const partResult = await query(
        `SELECT p.id, p.draw_id, p.buyer_name, p.buyer_email, p.ticket_numbers, p.total_amount, p.status, d.title as draw_title
         FROM participations p
         LEFT JOIN draws d ON d.id = p.draw_id
         WHERE p.id = $1 OR p.id = $2
         LIMIT 1`,
        [reference, rawId]
      );

      const part = partResult.rows[0] as
        | {
            id: string;
            draw_id: string;
            buyer_name: string;
            buyer_email: string;
            ticket_numbers: string;
            total_amount: number;
            status: string;
            draw_title: string;
          }
        | undefined;

      if (part) {
        let ticketNumbers: number[] = [];
        try {
          ticketNumbers = JSON.parse(part.ticket_numbers);
        } catch {
          ticketNumbers = [];
        }

        const isApproved = part.status === "sold" || part.status === "paid";
        const isExpired = part.status === "expired";
        const status = isApproved ? "APPROVED" : isExpired ? "DECLINED" : "PENDING";

        let receiptHash: string | null = null;
        if (isApproved) {
          try {
            const hashRes = await query<{ receipt_hash: string | null; wompi_transaction_id: string | null; approved_at: string | null }>(
              `SELECT receipt_hash, wompi_transaction_id, approved_at FROM participations WHERE id = $1 LIMIT 1`,
              [part.id]
            );
            receiptHash = hashRes.rows[0]?.receipt_hash || null;
          } catch {}
          if (!receiptHash) {
            receiptHash = buildCanonicalTicketReceiptHash({
              drawId: part.draw_id,
              participationId: part.id,
              ticketNumbers,
              amountInCents: Math.round(Number(part.total_amount) * 100),
              currency: "COP",
              transactionId: part.id,
              approvedAtUtc: "verified-server",
            }).receiptHash;
          }
        }

        return NextResponse.json(
          {
            type: "ticket",
            verifiedByServer: true,
            status,
            participationId: part.id,
            drawId: part.draw_id,
            drawTitle: part.draw_title || "Sorteo Oficial El Ganador",
            buyerName: part.buyer_name,
            buyerEmail: part.buyer_email,
            ticketNumbers,
            totalAmount: part.total_amount,
            receiptHash,
          },
          { headers: { "Cache-Control": "no-store, max-age=0" } }
        );
      }
    } catch (e) {
      console.warn("Error consultando participación de boletas:", e);
    }
  }

  // 2. Caso de Suscripción de Plan de Negocio (referencia hexadecimal de 32 caracteres)
  if (/^[a-f\d]{32}$/i.test(reference)) {
    try {
      const result = await query(
        `SELECT p.status, p.plan_id, a.plan_expires_at
         FROM plan_payments p
         JOIN business_accounts a ON a.id = p.account_id
         WHERE p.reference = $1
         LIMIT 1`,
        [reference]
      );
      const payment = result.rows[0] as { status: string; plan_id: string; plan_expires_at: string | null } | undefined;
      if (payment) {
        return NextResponse.json(
          {
            type: "plan",
            status: payment.status,
            planId: payment.plan_id,
            planExpiresAt: payment.plan_expires_at,
          },
          { headers: { "Cache-Control": "no-store, max-age=0" } }
        );
      }
    } catch (e) {
      console.warn("Error consultando pago de plan:", e);
    }
  }

  // 3. Caso de Suscripción Publicitaria / Banner (referencias 'PLAN-', 'SUB-', 'plan_', 'sub_')
  if (
    reference.startsWith("PLAN-") ||
    reference.startsWith("SUB-") ||
    reference.startsWith("plan_") ||
    reference.startsWith("sub_")
  ) {
    try {
      const bannerRes = await query(
        `SELECT id, business_email, brand, plan_id, billing_cycle, paid, active, subscription_status, expires_at
         FROM banner_ads
         WHERE payment_reference = $1
         LIMIT 1`,
        [reference]
      );
      const ad = bannerRes.rows[0] as Record<string, unknown> | undefined;
      if (ad) {
        const isApproved = Number(ad.paid) === 1 && String(ad.subscription_status) === "active";
        return NextResponse.json(
          {
            type: "advertising_subscription",
            status: isApproved ? "APPROVED" : String(ad.subscription_status).toUpperCase(),
            planId: ad.plan_id,
            billingCycle: ad.billing_cycle,
            brand: ad.brand,
            expiresAt: ad.expires_at,
          },
          { headers: { "Cache-Control": "no-store, max-age=0" } }
        );
      }
    } catch (e) {
      console.warn("Error consultando estado de pauta publicitaria:", e);
    }
  }

  // Si no se encuentra en ninguna de las tablas
  return NextResponse.json({ error: "No encontramos este pago." }, { status: 404 });
}
