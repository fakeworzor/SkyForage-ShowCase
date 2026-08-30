import { NextRequest, NextResponse } from "next/server";
import { getBazaarPrices } from "@/lib/prices/bazaar";

export const runtime = "edge";

/**
 * GET /api/prices?items=FIG_LOG,ENCHANTED_FIG_LOG
 * → { "FIG_LOG": { instaBuy, instaSell }, ... }  (null entry = not on bazaar)
 */
export async function GET(request: NextRequest) {
  const itemsParam = request.nextUrl.searchParams.get("items");
  if (!itemsParam) {
    return NextResponse.json(
      { error: "missing ?items= comma-separated product IDs" },
      { status: 400 },
    );
  }
  const ids = itemsParam.split(",").map((s) => s.trim()).filter(Boolean);
  if (ids.length === 0 || ids.length > 100) {
    return NextResponse.json(
      { error: "1-100 item IDs required" },
      { status: 400 },
    );
  }

  try {
    const all = await getBazaarPrices();
    const result: Record<
      string,
      { instaBuy: number | null; instaSell: number | null } | null
    > = {};
    for (const id of ids) result[id] = all[id] ?? null;
    return NextResponse.json(result, {
      headers: { "Cache-Control": "public, max-age=60" },
    });
  } catch {
    return NextResponse.json(
      { error: "bazaar unavailable, try again shortly" },
      { status: 503 },
    );
  }
}
