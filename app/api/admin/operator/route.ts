import { createHash, randomBytes, randomInt, randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { requestAccount } from "../../../../lib/auth";
import { query, releaseExpiredReservations, withTransaction } from "../../../../lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

let operatorTablesReady = false;

async function ensureOperatorTables() {
  if (operatorTablesReady) return;
  await query(`
    CREATE TABLE IF NOT EXISTS operator_draw_reviews (
      draw_id TEXT PRIMARY KEY,
      review_status TEXT NOT NULL DEFAULT 'pending_review',
      sales_closed INTEGER NOT NULL DEFAULT 0,
      sales_closed_at TEXT,
      eligible_count INTEGER NOT NULL DEFAULT 0,
      eligible_tickets_json TEXT,
      eligible_hash TEXT,
      winner_ticket TEXT,
      winner_name TEXT,
      winner_email TEXT,
      winner_seed_hash TEXT,
      acta_hash TEXT,
      drawn_at TEXT,
      operator_notes TEXT NOT NULL DEFAULT '',
      reviewed_by TEXT NOT NULL DEFAULT '',
      updated_at TEXT NOT NULL
    )
  `);
  await query(`
    CREATE TABLE IF NOT EXISTS operator_merchant_reviews (
      account_id TEXT PRIMARY KEY,
      kyb_status TEXT NOT NULL DEFAULT 'pending',
      notes TEXT NOT NULL DEFAULT '',
      reviewed_by TEXT NOT NULL DEFAULT '',
      updated_at TEXT NOT NULL
    )
  `);
  await query(`
    CREATE TABLE IF NOT EXISTS operator_audit_log (
      id TEXT PRIMARY KEY,
      actor TEXT NOT NULL,
      entity_type TEXT NOT NULL,
      entity_id TEXT NOT NULL,
      action TEXT NOT NULL,
      details_json TEXT NOT NULL,
      entry_hash TEXT NOT NULL,
      created_at TEXT NOT NULL
    )
  `);
  operatorTablesReady = true;
}

async function appendAuditLog(params: {
  actor: string;
  entityType: "draw" | "merchant";
  entityId: string;
  action: string;
  details: Record<string, unknown>;
}) {
  const id = `aud-${randomUUID()}`;
  const createdAt = new Date().toISOString();
  const detailsJson = JSON.stringify(params.details);
  const entryHash = createHash("sha256")
    .update(`${id}|${params.actor}|${params.entityType}|${params.entityId}|${params.action}|${detailsJson}|${createdAt}`)
    .digest("hex");

  await query(
    `INSERT INTO operator_audit_log (id, actor, entity_type, entity_id, action, details_json, entry_hash, created_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
    [id, params.actor, params.entityType, params.entityId, params.action, detailsJson, entryHash, createdAt]
  );

  return { id, entryHash, createdAt };
}

function isAuthorizedOperatorEmail(email: string): boolean {
  const configured = (process.env.OPERATOR_ADMIN_EMAILS || "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
  if (configured.length === 0) return true;
  return configured.includes(email.trim().toLowerCase());
}

export async function GET(request: Request) {
  const account = await requestAccount(request, "business");
  if (!account || account.role !== "business") {
    return NextResponse.json({ error: "Acceso restringido a operador autorizado." }, { status: 401 });
  }
  if (!isAuthorizedOperatorEmail(account.email || "")) {
    return NextResponse.json({ error: "Tu cuenta no está autorizada como Operador SOLVIO." }, { status: 403 });
  }

  try {
    await ensureOperatorTables();
    await withTransaction(async (tx) => {
      await releaseExpiredReservations(new Date().toISOString(), tx);
    }).catch(() => {});

    const [drawsRes, merchantsRes, auditRes] = await Promise.all([
      query<{
        id: string;
        title: string;
        category: string;
        unit_price: number;
        total_tickets: number;
        published: number;
        scheduled_at: string | null;
        created_at: string;
        owner_id: string;
        business_name: string | null;
        sold_count: number | string;
        reserved_count: number | string;
        review_status: string | null;
        sales_closed: number | null;
        sales_closed_at: string | null;
        eligible_count: number | null;
        eligible_hash: string | null;
        winner_ticket: string | null;
        winner_name: string | null;
        acta_hash: string | null;
        drawn_at: string | null;
        operator_notes: string | null;
      }>(`
        SELECT d.id, d.title, d.category, d.unit_price, d.total_tickets, d.published,
               d.scheduled_at, d.created_at, d.owner_id,
               a.business_name,
               COALESCE((SELECT COUNT(*) FROM tickets t WHERE t.draw_id = d.id AND t.status = 'sold'), 0) AS sold_count,
               COALESCE((SELECT COUNT(*) FROM tickets t WHERE t.draw_id = d.id AND t.status = 'reserved'), 0) AS reserved_count,
               r.review_status, r.sales_closed, r.sales_closed_at, r.eligible_count,
               r.eligible_hash, r.winner_ticket, r.winner_name, r.acta_hash, r.drawn_at, r.operator_notes
        FROM draws d
        LEFT JOIN business_accounts a ON a.id = d.owner_id
        LEFT JOIN operator_draw_reviews r ON r.draw_id = d.id
        ORDER BY d.created_at DESC
        LIMIT 80
      `),
      query<{
        id: string;
        display_name: string;
        email: string;
        business_name: string;
        business_city: string;
        category: string;
        tax_id: string;
        plan: string;
        account_status: string;
        created_at: string;
        kyb_status: string | null;
        kyb_notes: string | null;
        kyb_updated_at: string | null;
      }>(`
        SELECT a.id, a.display_name, a.email, a.business_name, a.business_city,
               a.category, a.tax_id, a.plan, a.account_status, a.created_at,
               m.kyb_status, m.notes AS kyb_notes, m.updated_at AS kyb_updated_at
        FROM business_accounts a
        LEFT JOIN operator_merchant_reviews m ON m.account_id = a.id
        WHERE a.role = 'business'
        ORDER BY a.created_at DESC
        LIMIT 80
      `),
      query<{
        id: string;
        actor: string;
        entity_type: string;
        entity_id: string;
        action: string;
        details_json: string;
        entry_hash: string;
        created_at: string;
      }>(`
        SELECT id, actor, entity_type, entity_id, action, details_json, entry_hash, created_at
        FROM operator_audit_log
        ORDER BY created_at DESC
        LIMIT 60
      `),
    ]);

    return NextResponse.json({
      operator: { id: account.id, email: account.email, name: account.display_name || account.business_name },
      draws: drawsRes.rows.map((d) => ({
        ...d,
        sold_count: Number(d.sold_count || 0),
        reserved_count: Number(d.reserved_count || 0),
        review_status: d.review_status || (Number(d.published) === 1 ? "approved" : "pending_review"),
        sales_closed: Number(d.sales_closed || 0) === 1,
      })),
      merchants: merchantsRes.rows.map((m) => ({
        ...m,
        kyb_status: m.kyb_status || (m.account_status === "active" ? "verified" : "pending"),
      })),
      auditLogs: auditRes.rows,
    });
  } catch (err) {
    console.error("GET /api/admin/operator error:", err);
    return NextResponse.json({ error: "No pudimos cargar el panel de operador." }, { status: 500 });
  }
}

export async function POST(request: Request) {
  const account = await requestAccount(request, "business");
  if (!account || account.role !== "business") {
    return NextResponse.json({ error: "Acceso restringido a operador autorizado." }, { status: 401 });
  }
  if (!isAuthorizedOperatorEmail(account.email || "")) {
    return NextResponse.json({ error: "Tu cuenta no está autorizada como Operador SOLVIO." }, { status: 403 });
  }

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Solicitud inválida." }, { status: 400 });
  }

  const action = typeof body.action === "string" ? body.action.trim() : "";
  const notes = typeof body.notes === "string" ? body.notes.trim().slice(0, 500) : "";
  const actor = account.email || account.id;
  const now = new Date().toISOString();

  try {
    await ensureOperatorTables();

    // =========================================================================
    // 1. REVISAR / APROBAR / RECHAZAR RIFA
    // =========================================================================
    if (action === "review_draw") {
      const drawId = typeof body.drawId === "string" ? body.drawId.trim() : "";
      const decision = typeof body.decision === "string" ? body.decision.trim() : "";
      const allowed = new Set(["approved", "changes_requested", "rejected", "pending_review"]);

      if (!drawId || !allowed.has(decision)) {
        return NextResponse.json({ error: "Indica un sorteo y una decisión válida." }, { status: 400 });
      }

      const existing = await query<{ review_status: string }>(
        `SELECT review_status FROM operator_draw_reviews WHERE draw_id = $1 LIMIT 1`,
        [drawId]
      );
      if (existing.rows[0]?.review_status === "drawn") {
        return NextResponse.json({ error: "Este sorteo ya tiene un resultado oficial inmutable y no puede modificarse." }, { status: 409 });
      }

      const publishedVal = decision === "approved" ? 1 : 0;
      await query(`UPDATE draws SET published = $1 WHERE id = $2`, [publishedVal, drawId]);

      await query(
        `INSERT INTO operator_draw_reviews (draw_id, review_status, operator_notes, reviewed_by, updated_at)
         VALUES ($1, $2, $3, $4, $5)
         ON CONFLICT (draw_id) DO UPDATE SET
           review_status = EXCLUDED.review_status,
           operator_notes = EXCLUDED.operator_notes,
           reviewed_by = EXCLUDED.reviewed_by,
           updated_at = EXCLUDED.updated_at`,
        [drawId, decision, notes, actor, now]
      );

      const audit = await appendAuditLog({
        actor,
        entityType: "draw",
        entityId: drawId,
        action: `draw.${decision}`,
        details: { decision, published: publishedVal === 1, notes },
      });

      return NextResponse.json({ ok: true, drawId, decision, audit });
    }

    // =========================================================================
    // 2. VERIFICAR / SUSPENDER COMERCIO (KYB)
    // =========================================================================
    if (action === "review_merchant") {
      const merchantId = typeof body.accountId === "string" ? body.accountId.trim() : "";
      const kybStatus = typeof body.kybStatus === "string" ? body.kybStatus.trim() : "";
      const allowed = new Set(["verified", "changes_requested", "suspended", "pending"]);

      if (!merchantId || !allowed.has(kybStatus)) {
        return NextResponse.json({ error: "Indica un comercio y un estado KYB válido." }, { status: 400 });
      }

      const nextAccStatus = kybStatus === "suspended" ? "suspended" : "active";
      await query(`UPDATE business_accounts SET account_status = $1 WHERE id = $2`, [nextAccStatus, merchantId]);

      await query(
        `INSERT INTO operator_merchant_reviews (account_id, kyb_status, notes, reviewed_by, updated_at)
         VALUES ($1, $2, $3, $4, $5)
         ON CONFLICT (account_id) DO UPDATE SET
           kyb_status = EXCLUDED.kyb_status,
           notes = EXCLUDED.notes,
           reviewed_by = EXCLUDED.reviewed_by,
           updated_at = EXCLUDED.updated_at`,
        [merchantId, kybStatus, notes, actor, now]
      );

      const audit = await appendAuditLog({
        actor,
        entityType: "merchant",
        entityId: merchantId,
        action: `merchant.${kybStatus}`,
        details: { kybStatus, accountStatus: nextAccStatus, notes },
      });

      return NextResponse.json({ ok: true, accountId: merchantId, kybStatus, audit });
    }

    // =========================================================================
    // 3. CERRAR VENTAS Y CONGELAR PADRÓN DE BOLETAS ELEGIBLES (SHA-256)
    // =========================================================================
    if (action === "close_sales") {
      const drawId = typeof body.drawId === "string" ? body.drawId.trim() : "";
      if (!drawId) {
        return NextResponse.json({ error: "Indica el sorteo a cerrar." }, { status: 400 });
      }

      const existing = await query<{ review_status: string }>(
        `SELECT review_status FROM operator_draw_reviews WHERE draw_id = $1 LIMIT 1`,
        [drawId]
      );
      if (existing.rows[0]?.review_status === "drawn") {
        return NextResponse.json({ error: "Este sorteo ya fue ejecutado oficialmente." }, { status: 409 });
      }

      await withTransaction(async (tx) => {
        await releaseExpiredReservations(now, tx);
      }).catch(() => {});

      const { rows: soldRows } = await query<{
        number: number;
        participation_id: string | null;
        buyer_name: string | null;
        buyer_email: string | null;
      }>(
        `SELECT t.number, t.participation_id, p.buyer_name, p.buyer_email
         FROM tickets t
         LEFT JOIN participations p ON p.id = t.participation_id
         WHERE t.draw_id = $1 AND t.status = 'sold'
         ORDER BY t.number ASC`,
        [drawId]
      );

      const eligibleList = soldRows.map((r) => ({
        number: Number(r.number),
        participationId: r.participation_id || null,
        buyerName: r.buyer_name || "Participante Verificado",
        buyerEmail: r.buyer_email || "",
      }));

      const eligibleJson = JSON.stringify(eligibleList);
      const eligibleHash = createHash("sha256")
        .update(`${drawId}|${now}|${eligibleJson}`)
        .digest("hex");

      await query(
        `INSERT INTO operator_draw_reviews (
           draw_id, review_status, sales_closed, sales_closed_at, eligible_count,
           eligible_tickets_json, eligible_hash, operator_notes, reviewed_by, updated_at
         ) VALUES ($1, 'sales_closed', 1, $2, $3, $4, $5, $6, $7, $8)
         ON CONFLICT (draw_id) DO UPDATE SET
           review_status = 'sales_closed',
           sales_closed = 1,
           sales_closed_at = EXCLUDED.sales_closed_at,
           eligible_count = EXCLUDED.eligible_count,
           eligible_tickets_json = EXCLUDED.eligible_tickets_json,
           eligible_hash = EXCLUDED.eligible_hash,
           operator_notes = EXCLUDED.operator_notes,
           reviewed_by = EXCLUDED.reviewed_by,
           updated_at = EXCLUDED.updated_at`,
        [drawId, now, eligibleList.length, eligibleJson, eligibleHash, notes || "Ventas cerradas oficialmente", actor, now]
      );

      const audit = await appendAuditLog({
        actor,
        entityType: "draw",
        entityId: drawId,
        action: "draw.sales_closed",
        details: { eligibleCount: eligibleList.length, eligibleHash, notes },
      });

      return NextResponse.json({
        ok: true,
        drawId,
        eligibleCount: eligibleList.length,
        eligibleHash,
        closedAt: now,
        audit,
      });
    }

    // =========================================================================
    // 4. EJECUTAR SORTEO OFICIAL INMUTABLE EN SERVIDOR (CSPRNG + ACTA SHA-256)
    // =========================================================================
    if (action === "execute_official_draw") {
      const drawId = typeof body.drawId === "string" ? body.drawId.trim() : "";
      if (!drawId) {
        return NextResponse.json({ error: "Indica el sorteo oficial a ejecutar." }, { status: 400 });
      }

      const reviewRes = await query<{
        review_status: string;
        sales_closed: number;
        eligible_tickets_json: string | null;
        eligible_hash: string | null;
        winner_ticket: string | null;
        acta_hash: string | null;
      }>(
        `SELECT review_status, sales_closed, eligible_tickets_json, eligible_hash, winner_ticket, acta_hash
         FROM operator_draw_reviews WHERE draw_id = $1 LIMIT 1`,
        [drawId]
      );

      const review = reviewRes.rows[0];
      if (!review || Number(review.sales_closed) !== 1) {
        return NextResponse.json(
          { error: "Primero debes cerrar ventas y congelar el padrón de boletas antes de ejecutar el sorteo oficial." },
          { status: 409 }
        );
      }

      if (review.review_status === "drawn" || review.winner_ticket) {
        return NextResponse.json(
          {
            error: "Este sorteo ya cuenta con un ganador oficial e inmutable registrado.",
            winnerTicket: review.winner_ticket,
            actaHash: review.acta_hash,
          },
          { status: 409 }
        );
      }

      let eligibleList: Array<{ number: number; buyerName: string; buyerEmail: string }> = [];
      try {
        eligibleList = JSON.parse(review.eligible_tickets_json || "[]");
      } catch {
        eligibleList = [];
      }

      if (eligibleList.length === 0) {
        return NextResponse.json(
          { error: "No existen boletas vendidas confirmadas en este sorteo para seleccionar un ganador oficial." },
          { status: 409 }
        );
      }

      // Entropía CSPRNG del servidor (256 bits) + selección sin sesgo (rejection sampling de Node crypto.randomInt)
      const serverSeedHex = randomBytes(32).toString("hex");
      const winnerSeedHash = createHash("sha256").update(serverSeedHex).digest("hex");
      const winningIdx = randomInt(0, eligibleList.length);
      const winner = eligibleList[winningIdx];
      const winnerTicketStr = String(winner.number).padStart(3, "0");

      const actaPayload = JSON.stringify({
        drawId,
        drawnAt: now,
        eligibleCount: eligibleList.length,
        eligibleHash: review.eligible_hash,
        winningIndex: winningIdx,
        winnerTicket: winnerTicketStr,
        winnerName: winner.buyerName,
        winnerSeedHash,
        executedBy: actor,
      });
      const actaHash = createHash("sha256").update(actaPayload).digest("hex");

      await query(
        `UPDATE operator_draw_reviews
         SET review_status = 'drawn',
             winner_ticket = $1,
             winner_name = $2,
             winner_email = $3,
             winner_seed_hash = $4,
             acta_hash = $5,
             drawn_at = $6,
             reviewed_by = $7,
             updated_at = $8
         WHERE draw_id = $9 AND winner_ticket IS NULL`,
        [
          winnerTicketStr,
          winner.buyerName,
          winner.buyerEmail || "",
          winnerSeedHash,
          actaHash,
          now,
          actor,
          now,
          drawId,
        ]
      );

      const audit = await appendAuditLog({
        actor,
        entityType: "draw",
        entityId: drawId,
        action: "draw.official_winner_recorded",
        details: {
          winnerTicket: winnerTicketStr,
          winnerName: winner.buyerName,
          eligibleCount: eligibleList.length,
          eligibleHash: review.eligible_hash,
          winnerSeedHash,
          actaHash,
        },
      });

      return NextResponse.json({
        ok: true,
        drawId,
        winnerTicket: winnerTicketStr,
        winnerName: winner.buyerName,
        eligibleCount: eligibleList.length,
        eligibleHash: review.eligible_hash,
        winnerSeedHash,
        actaHash,
        drawnAt: now,
        audit,
      });
    }

    return NextResponse.json({ error: "Acción de operador no reconocida." }, { status: 400 });
  } catch (err) {
    console.error("POST /api/admin/operator error:", err);
    return NextResponse.json({ error: "Error procesando acción de operador." }, { status: 500 });
  }
}
