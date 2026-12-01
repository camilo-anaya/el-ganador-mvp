import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { query } from "../../../lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

let publicStoriesReady = false;

async function ensurePublicStoriesTable() {
  if (publicStoriesReady) return;
  await query(`
    CREATE TABLE IF NOT EXISTS public_stories (
      id TEXT PRIMARY KEY,
      merchant TEXT NOT NULL DEFAULT 'Tu Historia',
      short_name TEXT NOT NULL DEFAULT 'Tú',
      icon TEXT NOT NULL DEFAULT '✨',
      avatar TEXT NOT NULL DEFAULT '',
      story_image TEXT NOT NULL,
      media_type TEXT NOT NULL DEFAULT 'image',
      video_url TEXT,
      headline TEXT NOT NULL DEFAULT '',
      caption TEXT NOT NULL DEFAULT '',
      badge_text TEXT NOT NULL DEFAULT '',
      cta_text TEXT NOT NULL DEFAULT 'Ver Sorteos Activos →',
      style_json TEXT NOT NULL DEFAULT '{}',
      created_at_ms BIGINT NOT NULL,
      expires_at_ms BIGINT NOT NULL
    )
  `);
  publicStoriesReady = true;
}

function formatTimeAgo(createdAtMs: number): string {
  const diffMin = Math.max(0, Math.floor((Date.now() - createdAtMs) / 60000));
  if (diffMin < 1) return "Justo ahora";
  if (diffMin < 60) return `Hace ${diffMin} min`;
  const diffHrs = Math.floor(diffMin / 60);
  return `Hace ${diffHrs} h`;
}

export async function GET(request: Request) {
  try {
    await ensurePublicStoriesTable();
    const url = new URL(request.url);
    const accountId = url.searchParams.get("accountId");
    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();

    // 1. Limpieza automática de historias expiradas (>24h)
    await query(`DELETE FROM public_stories WHERE expires_at_ms <= $1`, [nowMs]).catch(() => {});

    // 2. Cargar historias públicas multiusuario vigentes (<24h)
    const { rows: pubRows } = await query<{
      id: string;
      merchant: string;
      short_name: string;
      icon: string;
      avatar: string;
      story_image: string;
      media_type: string;
      video_url: string | null;
      headline: string;
      caption: string;
      badge_text: string;
      cta_text: string;
      style_json: string;
      created_at_ms: number | string;
      expires_at_ms: number | string;
    }>(
      `SELECT id, merchant, short_name, icon, avatar, story_image, media_type, video_url,
              headline, caption, badge_text, cta_text, style_json, created_at_ms, expires_at_ms
       FROM public_stories
       WHERE expires_at_ms > $1
       ORDER BY created_at_ms DESC
       LIMIT 50`,
      [nowMs]
    );

    const publicStories = pubRows.map((row) => {
      let style: Record<string, unknown> = {};
      try {
        style = row.style_json ? (JSON.parse(row.style_json) as Record<string, unknown>) : {};
      } catch {
        style = {};
      }
      const createdAt = Number(row.created_at_ms) || nowMs;
      const expiresAt = Number(row.expires_at_ms) || createdAt + 86400000;
      return {
        id: row.id,
        merchant: row.merchant,
        shortName: row.short_name,
        icon: row.icon,
        avatar: row.avatar || row.story_image,
        storyImage: row.story_image,
        mediaType: row.media_type === "video" ? "video" : "image",
        videoUrl: row.video_url || undefined,
        headline: row.headline,
        caption: row.caption,
        badgeText: row.badge_text,
        timeAgo: formatTimeAgo(createdAt),
        ctaText: row.cta_text || "Ver Sorteos Activos →",
        textColor: style.textColor as string | undefined,
        headlineColor: style.headlineColor as string | undefined,
        captionColor: style.captionColor as string | undefined,
        badgeColor: style.badgeColor as string | undefined,
        ctaTextColor: style.ctaTextColor as string | undefined,
        textBgColor: style.textBgColor as string | undefined,
        badgePos: style.badgePos as { x: number; y: number } | undefined,
        headlinePos: style.headlinePos as { x: number; y: number } | undefined,
        captionPos: style.captionPos as { x: number; y: number } | undefined,
        textScale: typeof style.textScale === "number" ? style.textScale : undefined,
        createdAt,
        expiresAt,
        isUserCreated: true,
      };
    });

    // 3. También incluir historias de business_stories (compatibilidad con /admin)
    let bizStories: unknown[] = [];
    try {
      let sql = `
        SELECT s.id, s.account_id, s.media_url, s.media_type, s.caption, s.created_at, s.expires_at, s.views_count,
               a.business_name, a.business_city, a.category, a.business_photo_url
        FROM business_stories s
        LEFT JOIN business_accounts a ON a.id = s.account_id
        WHERE s.expires_at > $1
      `;
      const params: unknown[] = [nowIso];
      if (accountId) {
        sql += ` AND s.account_id = $2`;
        params.push(accountId);
      }
      sql += ` ORDER BY s.created_at DESC LIMIT 30`;
      const { rows } = await query<{
        id: string;
        media_url: string;
        media_type: string;
        caption: string;
        created_at: string;
        expires_at: string;
        business_name?: string;
        business_photo_url?: string;
      }>(sql, params as never[]);

      const existingIds = new Set(publicStories.map((s) => s.id));
      bizStories = rows
        .filter((r) => !existingIds.has(r.id))
        .map((r) => {
          const createdAt = Date.parse(r.created_at) || nowMs;
          const expiresAt = Date.parse(r.expires_at) || createdAt + 86400000;
          const bName = r.business_name || "Comercio Verificado";
          return {
            id: r.id,
            merchant: bName,
            shortName: bName.split(" ")[0],
            icon: "🏪",
            avatar: r.business_photo_url || r.media_url,
            storyImage: r.media_url,
            mediaType: r.media_type === "video" ? "video" : "image",
            videoUrl: r.media_type === "video" ? r.media_url : undefined,
            headline: r.caption || `Novedad en ${bName}`,
            caption: r.caption || "",
            timeAgo: formatTimeAgo(createdAt),
            ctaText: "Ver Sorteos Activos →",
            createdAt,
            expiresAt,
          };
        });
    } catch {
      // Si business_stories no existe todavía, devolvemos publicStories sin error
    }

    return NextResponse.json({ stories: [...publicStories, ...bizStories] });
  } catch (error) {
    console.error("GET /api/stories error:", error);
    return NextResponse.json({ stories: [] });
  }
}

export async function POST(request: Request) {
  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Datos no válidos." }, { status: 400 });
  }

  const storyImage =
    typeof body.storyImage === "string"
      ? body.storyImage.trim()
      : typeof body.mediaUrl === "string"
      ? body.mediaUrl.trim()
      : "";

  if (!storyImage || storyImage.startsWith("blob:")) {
    return NextResponse.json(
      { error: "Debes seleccionar una foto o video válido para la historia." },
      { status: 400 }
    );
  }

  // Límite razonable para payload JSON (~4 MB)
  if (storyImage.length > 4_500_000) {
    return NextResponse.json(
      { error: "El archivo supera el tamaño máximo para sincronización en la nube." },
      { status: 413 }
    );
  }

  await ensurePublicStoriesTable();

  const id =
    typeof body.id === "string" && body.id.trim().length > 0
      ? body.id.trim().slice(0, 80)
      : `story-user-${randomUUID()}`;
  const merchant =
    typeof body.merchant === "string" && body.merchant.trim()
      ? body.merchant.trim().slice(0, 60)
      : typeof body.businessName === "string" && body.businessName.trim()
      ? body.businessName.trim().slice(0, 60)
      : "Tu Historia";
  const shortName =
    typeof body.shortName === "string" && body.shortName.trim()
      ? body.shortName.trim().slice(0, 24)
      : merchant.split(" ")[0];
  const icon = typeof body.icon === "string" && body.icon.trim() ? body.icon.trim().slice(0, 8) : "✨";
  const avatar =
    typeof body.avatar === "string" && body.avatar.trim() && !body.avatar.startsWith("blob:")
      ? body.avatar.trim()
      : storyImage;
  const mediaType =
    body.mediaType === "video" ||
    storyImage.startsWith("data:video") ||
    storyImage.endsWith(".mp4") ||
    storyImage.endsWith(".webm")
      ? "video"
      : "image";
  const videoUrl =
    typeof body.videoUrl === "string" && body.videoUrl.trim() && !body.videoUrl.startsWith("blob:")
      ? body.videoUrl.trim()
      : mediaType === "video"
      ? storyImage
      : null;
  const headline = typeof body.headline === "string" ? body.headline.trim().slice(0, 120) : "";
  const caption = typeof body.caption === "string" ? body.caption.trim().slice(0, 300) : "";
  const badgeText = typeof body.badgeText === "string" ? body.badgeText.trim().slice(0, 60) : "";
  const ctaText =
    typeof body.ctaText === "string" && body.ctaText.trim()
      ? body.ctaText.trim().slice(0, 60)
      : "Ver Sorteos Activos →";

  const styleObj = {
    textColor: body.textColor,
    headlineColor: body.headlineColor,
    captionColor: body.captionColor,
    badgeColor: body.badgeColor,
    ctaTextColor: body.ctaTextColor,
    textBgColor: body.textBgColor,
    badgePos: body.badgePos,
    headlinePos: body.headlinePos,
    captionPos: body.captionPos,
    textScale: body.textScale,
  };

  const nowMs = typeof body.createdAt === "number" && body.createdAt > 0 ? body.createdAt : Date.now();
  const expiresAtMs =
    typeof body.expiresAt === "number" && body.expiresAt > nowMs
      ? body.expiresAt
      : nowMs + 24 * 60 * 60 * 1000;

  try {
    await query(
      `INSERT INTO public_stories (
         id, merchant, short_name, icon, avatar, story_image, media_type, video_url,
         headline, caption, badge_text, cta_text, style_json, created_at_ms, expires_at_ms
       ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15)
       ON CONFLICT (id) DO UPDATE SET
         headline = EXCLUDED.headline,
         caption = EXCLUDED.caption,
         badge_text = EXCLUDED.badge_text,
         cta_text = EXCLUDED.cta_text,
         style_json = EXCLUDED.style_json`,
      [
        id,
        merchant,
        shortName,
        icon,
        avatar,
        storyImage,
        mediaType,
        videoUrl,
        headline,
        caption,
        badgeText,
        ctaText,
        JSON.stringify(styleObj),
        nowMs,
        expiresAtMs,
      ]
    );

    return NextResponse.json(
      {
        message: "📸 ¡Historia de 24 horas publicada y sincronizada en la nube!",
        story: {
          id,
          merchant,
          shortName,
          icon,
          avatar,
          storyImage,
          mediaType,
          videoUrl: videoUrl || undefined,
          headline,
          caption,
          badgeText,
          ctaText,
          ...styleObj,
          timeAgo: "Justo ahora",
          createdAt: nowMs,
          expiresAt: expiresAtMs,
          isUserCreated: true,
        },
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("POST /api/stories error:", error);
    return NextResponse.json({ error: "No pudimos sincronizar la historia en la nube." }, { status: 500 });
  }
}

export async function DELETE(request: Request) {
  try {
    await ensurePublicStoriesTable();
    const url = new URL(request.url);
    let storyId = url.searchParams.get("id") || "";

    if (!storyId) {
      const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
      storyId = typeof body.id === "string" ? body.id.trim() : typeof body.storyId === "string" ? body.storyId.trim() : "";
    }

    if (!storyId) {
      return NextResponse.json({ error: "Indica el ID de la historia." }, { status: 400 });
    }

    await query(`DELETE FROM public_stories WHERE id = $1`, [storyId]);
    return NextResponse.json({ ok: true, message: "Historia eliminada." });
  } catch (error) {
    console.error("DELETE /api/stories error:", error);
    return NextResponse.json({ error: "Error al eliminar la historia." }, { status: 500 });
  }
}
