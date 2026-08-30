import { NextRequest, NextResponse } from "next/server";
import { wikiFileName } from "@/lib/itemIcon";

export const runtime = "edge";

/**
 * GET /api/item-icon/FIGSTONE_AXE → PNG of the official item texture.
 *
 * Fallback chain (each cached for a day via the Next.js Data Cache):
 *   1. Coflnet's static icon CDN (item-ID addressed, fast, most items)
 *   2. SkyCrypt's item render (covers vanilla items Coflnet 500s; edge-reachable)
 *   3. The SkyBlock wiki's official item render via Special:FilePath
 *   4. The Minecraft "missing texture" placeholder (so a failed icon is an
 *      obvious magenta/black square, never a broken-image glyph)
 *
 * Note: the wiki (Special:FilePath) blocks datacenter IPs, so it only helps in
 * local dev. Items with no edge-reachable source (pet eggs, some vanilla items)
 * are committed under public/item-icons/ and served statically — see
 * BUNDLED_ICONS in src/lib/itemIcon.ts.
 */

const PLACEHOLDER = Buffer.from(
  // Minecraft "missing texture": 16x16 magenta/black checkerboard.
  "iVBORw0KGgoAAAANSUhEUgAAABAAAAAQCAYAAAAf8/9hAAAAI0lEQVR42mNgYGD4jw//YPiBFzOMGjAsDCDCBvx41IDhYAAA9VT3EB42TVAAAAAASUVORK5CYII=",
  "base64",
);

async function tryFetchPng(url: string): Promise<ArrayBuffer | null> {
  try {
    const res = await fetch(url, {
      next: { revalidate: 86_400 },
      headers: {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36",
        "Accept": "image/png,image/*",
      },
    });
    if (!res.ok) return null;
    const type = res.headers.get("content-type") ?? "";
    if (!type.startsWith("image/")) return null;
    return await res.arrayBuffer();
  } catch {
    return null;
  }
}

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id: rawId } = await params;
  const id = decodeURIComponent(rawId);
  if (!/^[A-Za-z0-9_:'\-]{1,64}$/.test(id)) {
    return new NextResponse(null, { status: 400 });
  }
  const itemId = id.toUpperCase();

  const wikiName = wikiFileName(itemId);

  // Coflnet/SkyCrypt address items by their raw ID, including the colon in
  // variant IDs like "LOG:1" (Spruce) or "LOG_2:1" (Dark Oak). Colons are legal
  // unencoded in a URL path, and %3A-encoding them yields a 404 — which is why
  // every colon-variant log rendered as the placeholder.
  const cdnId = encodeURIComponent(itemId).replace(/%3A/gi, ":");

  // One fallback chain for every item, logs included. Coflnet is item-ID
  // addressed and renders every SkyBlock collection log correctly (Oak, Spruce,
  // Birch, Jungle, Acacia, Dark Oak, Mangrove, Fig) — consistent with the 3D
  // renders used for the rest of the site's icons. The previous wiki-first log
  // branch only worked in local dev: the wiki blocks Cloudflare's edge IPs, so
  // every tree-log collection icon fell through to the placeholder in prod.
  const lowerId = itemId.toLowerCase();

  const png =
    (await tryFetchPng(
      `https://sky.coflnet.com/static/icon/${cdnId}`,
    )) ??
    (await tryFetchPng(
      `https://sky.shiiyu.moe/api/item/${cdnId}`,
    )) ??
    (await tryFetchPng(
      `https://raw.githubusercontent.com/PrismarineJS/minecraft-assets/master/data/1.16.5/items/${lowerId}.png`,
    )) ??
    (await tryFetchPng(
      `https://raw.githubusercontent.com/PrismarineJS/minecraft-assets/master/data/1.16.5/blocks/${lowerId}.png`,
    )) ??
    (await tryFetchPng(
      `https://hypixelskyblock.minecraft.wiki/w/Special:FilePath/${encodeURIComponent(
        wikiName,
      )}.png`,
    ));

  return new NextResponse(png ?? PLACEHOLDER, {
    headers: {
      "Content-Type": "image/png",
      "Cache-Control": png
        ? "public, max-age=86400, stale-while-revalidate=604800"
        : "public, max-age=3600",
    },
  });
}
