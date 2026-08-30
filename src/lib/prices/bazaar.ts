import "server-only";

export interface BazaarPrice {
  /** Coins to insta-buy one unit (lowest sell offer). */
  instaBuy: number | null;
  /** Coins received insta-selling one unit (highest buy order). */
  instaSell: number | null;
}

interface QuickStatus {
  buyPrice: number;
  sellPrice: number;
}

async function fetchBazaarPrices(): Promise<Record<string, BazaarPrice>> {
  const res = await fetch("https://api.hypixel.net/v2/skyblock/bazaar", {
    headers: {
      "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36",
      "Accept": "application/json",
    },
    // Raw payload is ~3-4MB (1900+ products) — over the Data Cache's 2MB
    // per-entry limit, so caching it directly silently fails on every
    // request. We derive a much smaller {id: {instaBuy, instaSell}} map
    // (~150KB) below and cache that instead.
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`bazaar API → HTTP ${res.status}`);
  const json = await res.json();
  if (!json.success) throw new Error("bazaar API → success=false");

  const out: Record<string, BazaarPrice> = {};
  for (const [id, product] of Object.entries<{ quick_status?: QuickStatus }>(
    json.products,
  )) {
    const q = product.quick_status;
    out[id] = {
      instaBuy: q && q.buyPrice > 0 ? q.buyPrice : null,
      instaSell: q && q.sellPrice > 0 ? q.sellPrice : null,
    };
  }
  return out;
}

let bazaarCache: { data: Record<string, BazaarPrice>; expires: number } | null = null;

export async function getBazaarPrices(): Promise<Record<string, BazaarPrice>> {
  const now = Date.now();
  if (bazaarCache && bazaarCache.expires > now) {
    return bazaarCache.data;
  }
  const data = await fetchBazaarPrices();
  bazaarCache = { data, expires: now + 90_000 };
  return data;
}
