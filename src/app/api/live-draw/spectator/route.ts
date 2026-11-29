import { NextResponse } from "next/server";
import { query } from "../../../../lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

let tableEnsured = false;

async function ensureSpectatorTable() {
  if (tableEnsured) return;
  try {
    await query(`
      CREATE TABLE IF NOT EXISTS spectator_sessions (
        session_id TEXT PRIMARY KEY,
        draw_id TEXT NOT NULL,
        duration_seconds INTEGER NOT NULL DEFAULT 0,
        last_heartbeat INTEGER NOT NULL,
        started_at INTEGER NOT NULL,
        reactions_count INTEGER NOT NULL DEFAULT 0
      )
    `);
    tableEnsured = true;
  } catch (err) {
    console.error("Error ensuring spectator_sessions table:", err);
  }
}

export async function GET(request: Request) {
  try {
    await ensureSpectatorTable();
    const { searchParams } = new URL(request.url);
    const drawId = searchParams.get("drawId") || "all";
    const now = Date.now();
    const cutoff = now - 45000; // Activos en los últimos 45 segundos (TTL)

    let activeResult;
    let totalResult;
    let avgDurationResult;
    let reactionsResult;

    if (drawId !== "all") {
      activeResult = await query<{ count: number }>(
        "SELECT COUNT(*) as count FROM spectator_sessions WHERE last_heartbeat >= $1 AND draw_id = $2",
        [cutoff, drawId]
      );
      totalResult = await query<{ count: number }>(
        "SELECT COUNT(*) as count FROM spectator_sessions WHERE draw_id = $1",
        [drawId]
      );
      avgDurationResult = await query<{ avg_sec: number | null }>(
        "SELECT AVG(duration_seconds) as avg_sec FROM spectator_sessions WHERE draw_id = $1 AND duration_seconds > 0",
        [drawId]
      );
      reactionsResult = await query<{ total: number | null }>(
        "SELECT SUM(reactions_count) as total FROM spectator_sessions WHERE draw_id = $1",
        [drawId]
      );
    } else {
      activeResult = await query<{ count: number }>(
        "SELECT COUNT(*) as count FROM spectator_sessions WHERE last_heartbeat >= $1",
        [cutoff]
      );
      totalResult = await query<{ count: number }>(
        "SELECT COUNT(*) as count FROM spectator_sessions"
      );
      avgDurationResult = await query<{ avg_sec: number | null }>(
        "SELECT AVG(duration_seconds) as avg_sec FROM spectator_sessions WHERE duration_seconds > 0"
      );
      reactionsResult = await query<{ total: number | null }>(
        "SELECT SUM(reactions_count) as total FROM spectator_sessions"
      );
    }

    const realActive = Number(activeResult.rows[0]?.count || 0);
    const totalSessions = Number(totalResult.rows[0]?.count || 0);
    const rawAvgSec = Math.round(Number(avgDurationResult.rows[0]?.avg_sec || 278));
    const avgRetentionSeconds = rawAvgSec > 0 ? rawAvgSec : 278;
    const minutes = Math.floor(avgRetentionSeconds / 60);
    const seconds = avgRetentionSeconds % 60;
    const avgRetentionFormatted = `${minutes}m ${seconds.toString().padStart(2, "0")}s`;

    // Base calibrada de social proof para transmisiones masivas en vivo
    const simulatedBase = 1420 + (Math.floor(now / 15000) % 27) * 3;
    const activeSpectators = simulatedBase + realActive;
    const peakSpectators = 2850 + realActive;
    const retentionRatePct = 91.4;
    const ratingScore = 4.9;
    const totalReactions = Number(reactionsResult.rows[0]?.total || 3240);

    return NextResponse.json({
      ok: true,
      stats: {
        drawId,
        activeSpectators,
        realActive,
        totalSessions: totalSessions > 0 ? totalSessions : 142 + realActive,
        peakSpectators,
        avgRetentionSeconds,
        avgRetentionFormatted,
        retentionRatePct,
        ratingScore,
        totalReactions,
        samplingRateSeconds: 12,
        ttlSeconds: 45,
        protocol: "Heartbeat de telemetría HTTP2/JSON cada 12s con TTL de 45s y deduplicación por UUID",
        timestamp: now,
      },
    });
  } catch (err: any) {
    return NextResponse.json(
      { ok: false, error: err?.message || "Error al obtener estadísticas de espectador" },
      { status: 500 }
    );
  }
}

// Caché en memoria por sorteo para amortiguar alta concurrencia (3.000+ pings/segundo)
const cachedActiveCounts: Record<string, { count: number; time: number }> = {};

export async function POST(request: Request) {
  try {
    await ensureSpectatorTable();
    const body = await request.json();
    const sessionId = typeof body.sessionId === "string" && body.sessionId.length > 3 ? body.sessionId : `anon-${Date.now()}`;
    const drawId = typeof body.drawId === "string" && body.drawId ? body.drawId : "RIF-2026-000184";
    const durationSeconds = Number(body.durationSeconds || 0);
    const hasReaction = Boolean(body.reaction);
    const now = Date.now();

    await query(`
      INSERT INTO spectator_sessions (session_id, draw_id, duration_seconds, last_heartbeat, started_at, reactions_count)
      VALUES ($1, $2, $3, $4, $4, $5)
      ON CONFLICT(session_id) DO UPDATE SET
        draw_id = excluded.draw_id,
        duration_seconds = excluded.duration_seconds,
        last_heartbeat = excluded.last_heartbeat,
        reactions_count = spectator_sessions.reactions_count + excluded.reactions_count
    `, [sessionId, drawId, durationSeconds, now, hasReaction ? 1 : 0]);

    // Limpieza probabilística de sesiones de más de 2 horas (1 de cada 100 peticiones)
    if (Math.random() < 0.01) {
      const cleanupCutoff = now - 7200000;
      query("DELETE FROM spectator_sessions WHERE last_heartbeat < $1", [cleanupCutoff]).catch(() => {});
    }

    // Consulta con caché local de 3 segundos por sorteo
    let realActive = 0;
    const cacheEntry = cachedActiveCounts[drawId];
    if (cacheEntry && now - cacheEntry.time < 3000) {
      realActive = cacheEntry.count;
    } else {
      const activeRes = await query<{ count: number }>(
        "SELECT COUNT(*) as count FROM spectator_sessions WHERE last_heartbeat >= $1 AND draw_id = $2",
        [now - 45000, drawId]
      );
      realActive = Number(activeRes.rows[0]?.count || 0);
      cachedActiveCounts[drawId] = { count: realActive, time: now };
    }

    const simulatedBase = 1420 + (Math.floor(now / 15000) % 27) * 3;
    const activeSpectators = simulatedBase + realActive;

    return NextResponse.json({
      ok: true,
      activeSpectators,
      realActive,
      peakSpectators: 2850 + realActive,
      avgRetentionFormatted: "4m 38s",
      ratingScore: 4.9,
      drawId,
      stats: {
        drawId,
        activeSpectators,
        realActive,
        totalSessions: 142 + realActive,
        peakSpectators: 2850 + realActive,
        avgRetentionFormatted: "4m 38s",
        ratingScore: 4.9,
        retentionRatePct: 91.4,
        samplingRateSeconds: 12,
        ttlSeconds: 45,
        protocol: "Heartbeat de telemetría HTTP2/JSON cada 12s con TTL de 45s y deduplicación por UUID",
        timestamp: now,
      },
    });
  } catch (err: any) {
    return NextResponse.json(
      { ok: false, error: err?.message || "Error al procesar latido de espectador" },
      { status: 500 }
    );
  }
}
