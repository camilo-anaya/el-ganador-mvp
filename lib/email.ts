import { randomUUID } from "node:crypto";
import { query } from "./db";

let emailLogsReady = false;

async function ensureEmailLogsTable() {
  if (emailLogsReady) return;
  await query(`
    CREATE TABLE IF NOT EXISTS email_logs (
      id TEXT PRIMARY KEY,
      recipient TEXT NOT NULL,
      subject TEXT NOT NULL,
      template TEXT NOT NULL,
      status TEXT NOT NULL,
      provider_id TEXT,
      error_detail TEXT,
      created_at TEXT NOT NULL
    )
  `);
  emailLogsReady = true;
}

export interface SendEmailResult {
  sent: boolean;
  providerId?: string;
  mode: "resend" | "fallback";
  error?: string;
}

async function sendViaResend(params: {
  to: string;
  subject: string;
  html: string;
  template: string;
}): Promise<SendEmailResult> {
  const apiKey = process.env.RESEND_API_KEY?.trim() || "";
  const from = process.env.EMAIL_FROM?.trim() || "El Ganador <onboarding@resend.dev>";
  const now = new Date().toISOString();
  const logId = `eml-${randomUUID()}`;

  try {
    await ensureEmailLogsTable();
  } catch {
    // Continuar incluso si falla el log
  }

  if (!apiKey) {
    console.info(`[EMAIL FALLBACK - configura RESEND_API_KEY] Para: ${params.to} | Asunto: ${params.subject}`);
    try {
      await query(
        `INSERT INTO email_logs (id, recipient, subject, template, status, provider_id, error_detail, created_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
        [logId, params.to, params.subject, params.template, "queued_no_provider", null, "RESEND_API_KEY no configurada", now]
      );
    } catch {}
    return { sent: false, mode: "fallback", error: "RESEND_API_KEY no configurada en el servidor." };
  }

  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from,
        to: [params.to],
        subject: params.subject,
        html: params.html,
      }),
    });

    const data = (await res.json().catch(() => ({}))) as { id?: string; message?: string; error?: string };

    if (!res.ok) {
      const errMsg = data.message || data.error || `HTTP ${res.status}`;
      try {
        await query(
          `INSERT INTO email_logs (id, recipient, subject, template, status, provider_id, error_detail, created_at)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
          [logId, params.to, params.subject, params.template, "failed", null, errMsg.slice(0, 300), now]
        );
      } catch {}
      return { sent: false, mode: "resend", error: errMsg };
    }

    try {
      await query(
        `INSERT INTO email_logs (id, recipient, subject, template, status, provider_id, error_detail, created_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
        [logId, params.to, params.subject, params.template, "sent", data.id || null, null, now]
      );
    } catch {}

    return { sent: true, mode: "resend", providerId: data.id };
  } catch (err) {
    const errMsg = err instanceof Error ? err.message : "Error de red enviando correo";
    try {
      await query(
        `INSERT INTO email_logs (id, recipient, subject, template, status, provider_id, error_detail, created_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
        [logId, params.to, params.subject, params.template, "failed", null, errMsg.slice(0, 300), now]
      );
    } catch {}
    return { sent: false, mode: "resend", error: errMsg };
  }
}

export async function sendTicketReceiptEmail(input: {
  to: string;
  buyerName: string;
  drawTitle: string;
  ticketNumbers: string[];
  amountCop: number;
  reference: string;
}): Promise<SendEmailResult> {
  if (!input.to || !input.to.includes("@")) {
    return { sent: false, mode: "fallback", error: "Correo inválido" };
  }

  const appUrl = (process.env.NEXT_PUBLIC_APP_URL || process.env.APP_URL || "https://el-ganador-mvp.vercel.app").replace(/\/$/, "");
  const formattedCop = new Intl.NumberFormat("es-CO", {
    style: "currency",
    currency: "COP",
    maximumFractionDigits: 0,
  }).format(input.amountCop);

  const badgesHtml = input.ticketNumbers
    .map(
      (n) =>
        `<span style="display:inline-block;margin:4px;padding:8px 14px;border-radius:10px;background:#fef3c7;color:#92400e;border:1px solid #f59e0b;font-weight:900;font-size:16px;">#${n}</span>`
    )
    .join("");

  const html = `
  <div style="font-family:Inter,Segoe UI,Arial,sans-serif;background:#f8fafc;padding:24px;color:#0f172a;">
    <div style="max-width:560px;margin:0 auto;background:#ffffff;border-radius:20px;border:1px solid #e2e8f0;overflow:hidden;box-shadow:0 12px 32px rgba(15,23,42,0.08);">
      <div style="background:linear-gradient(135deg,#0284c7 0%,#0369a1 100%);padding:24px 28px;color:#ffffff;">
        <div style="font-size:12px;font-weight:800;letter-spacing:1.2px;text-transform:uppercase;opacity:0.9;">EL GANADOR · COMPROBANTE OFICIAL</div>
        <h1 style="margin:6px 0 0;font-size:22px;font-weight:900;">🎟️ ¡Tu compra fue aprobada!</h1>
      </div>
      <div style="padding:24px 28px;">
        <p style="margin:0 0 14px;font-size:15px;line-height:1.5;">
          Hola <strong>${input.buyerName || "Participante"}</strong>, confirmamos tu pago verificado por <strong>Wompi</strong> para el sorteo:
        </p>
        <div style="padding:14px 16px;border-radius:14px;background:#f1f5f9;border:1px solid #cbd5e1;margin-bottom:18px;">
          <div style="font-size:16px;font-weight:900;color:#0f172a;">🏆 ${input.drawTitle}</div>
          <div style="margin-top:6px;font-size:13px;color:#475569;">
            <strong>Valor pagado:</strong> ${formattedCop} &nbsp;·&nbsp; <strong>Ref:</strong> ${input.reference}
          </div>
        </div>
        <div style="margin-bottom:20px;">
          <div style="font-size:12px;font-weight:800;color:#64748b;text-transform:uppercase;margin-bottom:8px;">Tus Balotas Oficiales Asignadas</div>
          <div>${badgesHtml || "<strong>Asignadas en tu bóveda</strong>"}</div>
        </div>
        <div style="text-align:center;margin:24px 0 10px;">
          <a href="${appUrl}/mis-boletas" style="display:inline-block;padding:13px 24px;border-radius:12px;background:#0284c7;color:#ffffff;font-weight:900;text-decoration:none;font-size:14px;">
            Ver Mis Boletas en la Bóveda →
          </a>
        </div>
        <p style="margin:18px 0 0;font-size:12px;color:#64748b;line-height:1.5;text-align:center;">
          Este comprobante cuenta con trazabilidad digital y auditoría criptográfica SHA-256 en <a href="${appUrl}" style="color:#0284c7;">El Ganador</a>.
        </p>
      </div>
    </div>
  </div>`;

  return sendViaResend({
    to: input.to,
    subject: `🎟️ Comprobante oficial de tus boletas · ${input.drawTitle}`,
    html,
    template: "ticket_receipt",
  });
}

export async function sendPasswordResetEmail(input: {
  to: string;
  name: string;
  resetUrl: string;
  code: string;
}): Promise<SendEmailResult> {
  const html = `
  <div style="font-family:Inter,Segoe UI,Arial,sans-serif;background:#f8fafc;padding:24px;color:#0f172a;">
    <div style="max-width:540px;margin:0 auto;background:#ffffff;border-radius:20px;border:1px solid #e2e8f0;overflow:hidden;box-shadow:0 12px 32px rgba(15,23,42,0.08);">
      <div style="background:linear-gradient(135deg,#0f172a 0%,#1e293b 100%);padding:24px 28px;color:#ffffff;">
        <div style="font-size:12px;font-weight:800;letter-spacing:1.2px;text-transform:uppercase;color:#38bdf8;">EL GANADOR · SEGURIDAD DE CUENTA</div>
        <h1 style="margin:6px 0 0;font-size:21px;font-weight:900;">🔐 Restablece tu contraseña</h1>
      </div>
      <div style="padding:24px 28px;">
        <p style="margin:0 0 14px;font-size:15px;line-height:1.5;">
          Hola <strong>${input.name || "usuario"}</strong>, recibimos una solicitud para cambiar la contraseña de tu cuenta en <strong>El Ganador</strong>.
        </p>
        <div style="text-align:center;margin:20px 0;">
          <div style="font-size:12px;font-weight:800;color:#64748b;text-transform:uppercase;margin-bottom:6px;">Código de verificación (válido 30 min)</div>
          <div style="display:inline-block;padding:12px 26px;border-radius:14px;background:#f0f9ff;border:2px solid #0284c7;color:#0369a1;font-size:28px;font-weight:900;letter-spacing:6px;">
            ${input.code}
          </div>
        </div>
        <div style="text-align:center;margin:22px 0;">
          <a href="${input.resetUrl}" style="display:inline-block;padding:13px 26px;border-radius:12px;background:#0284c7;color:#ffffff;font-weight:900;text-decoration:none;font-size:14px;">
            Crear Nueva Contraseña →
          </a>
        </div>
        <p style="margin:16px 0 0;font-size:12px;color:#64748b;line-height:1.5;">
          Si no solicitaste este cambio, puedes ignorar este correo de forma segura; tu contraseña actual no se modificará.
        </p>
      </div>
    </div>
  </div>`;

  return sendViaResend({
    to: input.to,
    subject: "🔐 Código para restablecer tu contraseña · El Ganador",
    html,
    template: "password_reset",
  });
}
