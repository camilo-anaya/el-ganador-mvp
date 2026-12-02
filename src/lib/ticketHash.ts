import { createHash } from "node:crypto";

export interface CanonicalTicketHashInput {
  drawId: string;
  participationId: string;
  ticketNumbers: Array<string | number>;
  amountInCents: number;
  currency: string;
  transactionId: string;
  approvedAtUtc: string;
}

/**
 * Genera un hash SHA-256 canónico, determinista y auditable en servidor.
 * Las claves se serializan siempre en orden alfabético estricto y las balotas
 * en orden numérico ascendente para garantizar reproducibilidad criptográfica.
 */
export function buildCanonicalTicketReceiptHash(input: CanonicalTicketHashInput): {
  canonicalPayload: string;
  receiptHash: string;
} {
  const sortedNumbers = [...input.ticketNumbers]
    .map((n) => String(n).trim())
    .filter(Boolean)
    .sort((a, b) => a.localeCompare(b, "en", { numeric: true }));

  const canonicalObj = {
    amount_in_cents: Math.round(Number(input.amountInCents)),
    approved_at_utc: String(input.approvedAtUtc).trim(),
    currency: String(input.currency || "COP").toUpperCase().trim(),
    draw_id: String(input.drawId).trim(),
    participation_id: String(input.participationId).trim(),
    ticket_numbers: sortedNumbers,
    transaction_id: String(input.transactionId).trim(),
    version: "ELGANADOR-SHA256-V1",
  };

  const canonicalPayload = JSON.stringify(canonicalObj);
  const receiptHash = createHash("sha256").update(canonicalPayload, "utf8").digest("hex");

  return { canonicalPayload, receiptHash };
}
