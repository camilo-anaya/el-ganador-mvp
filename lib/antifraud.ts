import { createHash, randomUUID } from "node:crypto";
import { query } from "./db";

let fraudTablesReady = false;

async function ensureFraudTables() {
  if (fraudTablesReady) return;
  await query(`
    CREATE TABLE IF NOT EXISTS payment_fraud_evidence (
      id TEXT PRIMARY KEY,
      reference TEXT NOT NULL,
      draw_id TEXT NOT NULL,
      buyer_name TEXT NOT NULL,
      buyer_email TEXT NOT NULL,
      buyer_phone TEXT NOT NULL DEFAULT '',
      buyer_doc_type TEXT NOT NULL DEFAULT 'CC',
      buyer_doc_number TEXT NOT NULL DEFAULT '',
      client_ip TEXT NOT NULL DEFAULT 'unknown',
      user_agent TEXT NOT NULL DEFAULT '',
      country_hint TEXT NOT NULL DEFAULT '',
      amount_cop INTEGER NOT NULL DEFAULT 0,
      ticket_count INTEGER NOT NULL DEFAULT 1,
      terms_accepted INTEGER NOT NULL DEFAULT 1,
      risk_score INTEGER NOT NULL DEFAULT 0,
      risk_flags_json TEXT NOT NULL DEFAULT '[]',
      evidence_hash TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending',
      created_at TEXT NOT NULL
    )
  `);
  await query(`
    CREATE INDEX IF NOT EXISTS payment_fraud_evidence_ref_idx
    ON payment_fraud_evidence (reference)
  `);
  await query(`
    CREATE INDEX IF NOT EXISTS payment_fraud_evidence_ip_created_idx
    ON payment_fraud_evidence (client_ip, created_at)
  `);
  await query(`
    CREATE TABLE IF NOT EXISTS payment_fraud_strikes (
      id TEXT PRIMARY KEY,
      subject_key TEXT NOT NULL,
      reason TEXT NOT NULL,
      reference TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL
    )
  `);
  await query(`
    CREATE INDEX IF NOT EXISTS payment_fraud_strikes_subject_idx
    ON payment_fraud_strikes (subject_key, created_at)
  `);
  fraudTablesReady = true;
}

export interface ClientTelemetry {
  ip: string;
  userAgent: string;
  countryHint: string;
}

export function extractClientTelemetry(request: Request): ClientTelemetry {
  const fwd = request.headers.get("x-forwarded-for") || "";
  const realIp = request.headers.get("x-real-ip") || "";
  const ip = (fwd.split(",")[0] || realIp || "unknown").trim().slice(0, 64);
  const userAgent = (request.headers.get("user-agent") || "").trim().slice(0, 300);
  const countryHint = (request.headers.get("x-vercel-ip-country") || "").trim().toUpperCase().slice(0, 8);
  return { ip, userAgent, countryHint };
}

export function validateBuyerDocument(docType: string, docNumber: string): { valid: boolean; cleanDoc: string; cleanType: string; error?: string } {
  const cleanType = ["CC", "CE", "PAS"].includes(docType.toUpperCase()) ? docType.toUpperCase() : "CC";
  const cleanDoc = docNumber.replace(/[^a-zA-Z0-9]/g, "").toUpperCase();

  if (!cleanDoc || cleanDoc.length < 6 || cleanDoc.length > 15) {
    return {
      valid: false,
      cleanDoc,
      cleanType,
      error: "Ingresa un número de documento válido (mínimo 6 caracteres) para proteger tu compra y la entrega del premio.",
    };
  }

  if (cleanType === "CC" && !/^\d{6,12}$/.test(cleanDoc)) {
    return {
      valid: false,
      cleanDoc,
      cleanType,
      error: "La Cédula de Ciudadanía debe contener entre 6 y 12 dígitos numéricos.",
    };
  }

  // Rechazar documentos triviales falsos (ej. 000000, 111111, 123456)
  if (/^(\d)\1{5,}$/.test(cleanDoc) || cleanDoc === "123456" || cleanDoc === "12345678" || cleanDoc === "123456789") {
    return {
      valid: false,
      cleanDoc,
      cleanType,
      error: "Ingresa tu número de cédula real. Se verificará contra tu documento original al entregar cualquier premio.",
    };
  }

  return { valid: true, cleanDoc, cleanType };
}

export interface FraudCheckResult {
  allowed: boolean;
  riskScore: number;
  riskFlags: string[];
  blockReason?: string;
}

export async function checkFraudRateLimit(params: {
  ip: string;
  email: string;
  countryHint: string;
  amountCop: number;
}): Promise<FraudCheckResult> {
  const riskFlags: string[] = [];
  let riskScore = 0;

  if (params.countryHint && params.countryHint !== "CO") {
    riskFlags.push(`FOREIGN_IP_${params.countryHint}`);
    riskScore += 25;
  }

  if (params.amountCop >= 300_000) {
    riskFlags.push("HIGH_VALUE_PURCHASE");
    riskScore += 15;
  }

  try {
    await ensureFraudTables();
    const cleanEmail = params.email.trim().toLowerCase();
    const window15m = new Date(Date.now() - 15 * 60 * 1000).toISOString();
    const window24h = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();

    // 1. Control de velocidad: máximo 6 intentos de compra por IP o correo en 15 minutos
    if (params.ip && params.ip !== "unknown") {
      const ipAttempts = await query<{ count: number | string }>(
        `SELECT COUNT(*) AS count FROM payment_fraud_evidence WHERE client_ip = $1 AND created_at > $2`,
        [params.ip, window15m]
      );
      const countIp = Number(ipAttempts.rows[0]?.count || 0);
      if (countIp >= 6) {
        return {
          allowed: false,
          riskScore: 95,
          riskFlags: [...riskFlags, "VELOCITY_IP_EXCEEDED"],
          blockReason: "Detectamos demasiados intentos de pago seguidos desde tu conexión. Por seguridad, espera 15 minutos antes de intentar nuevamente.",
        };
      }
      if (countIp >= 3) {
        riskFlags.push("ELEVATED_VELOCITY_IP");
        riskScore += 20;
      }
    }

    // 2. Control anti-card-testing: bloquear si acumuló 3+ pagos rechazados/anulados en 24h
    const keysToCheck = [
      cleanEmail ? `email:${cleanEmail}` : "",
      params.ip && params.ip !== "unknown" ? `ip:${params.ip}` : "",
    ].filter(Boolean);

    for (const key of keysToCheck) {
      const strikesRes = await query<{ count: number | string }>(
        `SELECT COUNT(*) AS count FROM payment_fraud_strikes WHERE subject_key = $1 AND created_at > $2`,
        [key, window24h]
      );
      const strikes = Number(strikesRes.rows[0]?.count || 0);
      if (strikes >= 3) {
        return {
          allowed: false,
          riskScore: 100,
          riskFlags: [...riskFlags, "REPEATED_DECLINES_BLOCK"],
          blockReason: "Bloqueo preventivo antifraude: registramos múltiples pagos rechazados o anulados recientemente. Usa PSE/Nequi o contacta a soporte.",
        };
      }
      if (strikes >= 1) {
        riskFlags.push("PRIOR_DECLINE_24H");
        riskScore += 25;
      }
    }
  } catch (err) {
    console.warn("Aviso en verificación antifraude (continuando con precaución):", err);
  }

  return {
    allowed: true,
    riskScore: Math.min(100, riskScore),
    riskFlags,
  };
}

export async function recordPaymentEvidence(params: {
  reference: string;
  drawId: string;
  buyerName: string;
  buyerEmail: string;
  buyerPhone: string;
  buyerDocType: string;
  buyerDocNumber: string;
  telemetry: ClientTelemetry;
  amountCop: number;
  ticketCount: number;
  termsAccepted: boolean;
  riskScore: number;
  riskFlags: string[];
}): Promise<{ id: string; evidenceHash: string } | null> {
  try {
    await ensureFraudTables();
    const id = `evd-${randomUUID()}`;
    const now = new Date().toISOString();
    const riskFlagsJson = JSON.stringify(params.riskFlags);
    const evidenceHash = createHash("sha256")
      .update(
        [
          params.reference,
          params.drawId,
          params.buyerEmail.toLowerCase(),
          params.buyerDocType,
          params.buyerDocNumber,
          params.telemetry.ip,
          params.telemetry.userAgent,
          String(params.amountCop),
          String(params.ticketCount),
          now,
        ].join("|")
      )
      .digest("hex");

    await query(
      `INSERT INTO payment_fraud_evidence (
         id, reference, draw_id, buyer_name, buyer_email, buyer_phone,
         buyer_doc_type, buyer_doc_number, client_ip, user_agent, country_hint,
         amount_cop, ticket_count, terms_accepted, risk_score, risk_flags_json,
         evidence_hash, status, created_at
       ) VALUES (
         $1, $2, $3, $4, $5, $6,
         $7, $8, $9, $10, $11,
         $12, $13, $14, $15, $16,
         $17, 'pending', $18
       )`,
      [
        id,
        params.reference,
        params.drawId,
        params.buyerName,
        params.buyerEmail.toLowerCase(),
        params.buyerPhone,
        params.buyerDocType,
        params.buyerDocNumber,
        params.telemetry.ip,
        params.telemetry.userAgent,
        params.telemetry.countryHint,
        Math.round(params.amountCop),
        Math.max(1, Math.round(params.ticketCount)),
        params.termsAccepted ? 1 : 0,
        params.riskScore,
        riskFlagsJson,
        evidenceHash,
        now,
      ]
    );

    return { id, evidenceHash };
  } catch (err) {
    console.warn("No se pudo guardar evidencia antifraude:", err);
    return null;
  }
}

export async function updateEvidenceStatusAndStrikes(params: {
  reference: string;
  status: "APPROVED" | "DECLINED" | "ERROR" | "VOIDED";
  buyerEmail?: string;
}): Promise<void> {
  try {
    await ensureFraudTables();
    const cleanStatus = params.status.toLowerCase();
    await query(
      `UPDATE payment_fraud_evidence SET status = $1 WHERE reference = $2`,
      [cleanStatus, params.reference]
    );

    if (params.status === "DECLINED" || params.status === "ERROR" || params.status === "VOIDED") {
      const now = new Date().toISOString();
      const evdRes = await query<{ client_ip: string; buyer_email: string }>(
        `SELECT client_ip, buyer_email FROM payment_fraud_evidence WHERE reference = $1 LIMIT 1`,
        [params.reference]
      );
      const ip = evdRes.rows[0]?.client_ip || "";
      const email = (evdRes.rows[0]?.buyer_email || params.buyerEmail || "").trim().toLowerCase();

      if (email) {
        await query(
          `INSERT INTO payment_fraud_strikes (id, subject_key, reason, reference, created_at)
           VALUES ($1, $2, $3, $4, $5)`,
          [`stk-${randomUUID()}`, `email:${email}`, `wompi_${cleanStatus}`, params.reference, now]
        );
      }
      if (ip && ip !== "unknown") {
        await query(
          `INSERT INTO payment_fraud_strikes (id, subject_key, reason, reference, created_at)
           VALUES ($1, $2, $3, $4, $5)`,
          [`stk-${randomUUID()}`, `ip:${ip}`, `wompi_${cleanStatus}`, params.reference, now]
        );
      }
    }
  } catch (err) {
    console.warn("Aviso actualizando estado/strike antifraude:", err);
  }
}
