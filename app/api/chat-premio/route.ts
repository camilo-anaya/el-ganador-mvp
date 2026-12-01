import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { query } from "../../../lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

let chatTableReady = false;

async function ensureChatTable() {
  if (chatTableReady) return;
  await query(`
    CREATE TABLE IF NOT EXISTS prize_chat_messages (
      id TEXT PRIMARY KEY,
      room_id TEXT NOT NULL,
      sender_role TEXT NOT NULL,
      sender_name TEXT NOT NULL,
      message TEXT NOT NULL,
      created_at TEXT NOT NULL
    )
  `);
  await query(`
    CREATE INDEX IF NOT EXISTS prize_chat_room_created_idx
    ON prize_chat_messages (room_id, created_at ASC)
  `);
  chatTableReady = true;
}

export async function GET(request: Request) {
  try {
    await ensureChatTable();
    const url = new URL(request.url);
    const roomId = (url.searchParams.get("room") || "general-premio").trim().slice(0, 80);

    const { rows } = await query<{
      id: string;
      room_id: string;
      sender_role: string;
      sender_name: string;
      message: string;
      created_at: string;
    }>(
      `SELECT id, room_id, sender_role, sender_name, message, created_at
       FROM prize_chat_messages
       WHERE room_id = $1
       ORDER BY created_at ASC
       LIMIT 150`,
      [roomId]
    );

    return NextResponse.json({ roomId, messages: rows });
  } catch (error) {
    console.error("GET /api/chat-premio error:", error);
    return NextResponse.json({ roomId: "general-premio", messages: [] });
  }
}

export async function POST(request: Request) {
  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Datos inválidos." }, { status: 400 });
  }

  const roomId =
    typeof body.roomId === "string" && body.roomId.trim()
      ? body.roomId.trim().slice(0, 80)
      : "general-premio";
  const senderRole = body.senderRole === "merchant" ? "merchant" : "client";
  const senderName =
    typeof body.senderName === "string" && body.senderName.trim()
      ? body.senderName.trim().slice(0, 60)
      : senderRole === "merchant"
      ? "Comercio Verificado"
      : "Participante / Ganador";
  const message = typeof body.message === "string" ? body.message.trim().slice(0, 1000) : "";

  if (!message) {
    return NextResponse.json({ error: "Escribe un mensaje antes de enviar." }, { status: 400 });
  }

  try {
    await ensureChatTable();
    const id = `msg-${randomUUID()}`;
    const createdAt = new Date().toISOString();

    await query(
      `INSERT INTO prize_chat_messages (id, room_id, sender_role, sender_name, message, created_at)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [id, roomId, senderRole, senderName, message, createdAt]
    );

    return NextResponse.json(
      {
        message: {
          id,
          room_id: roomId,
          sender_role: senderRole,
          sender_name: senderName,
          message,
          created_at: createdAt,
        },
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("POST /api/chat-premio error:", error);
    return NextResponse.json({ error: "No pudimos guardar tu mensaje." }, { status: 500 });
  }
}
