import "server-only";

/**
 * Lowest BIN for auction-house-only items via Coflnet (third-party, optional
 * dependency — callers must tolerate null). Cached 1 min.
 */
/**
 * In-memory result cache, negative results included.
 *
 * The negative half is the point. One gear page asked Coflnet for 12 distinct
 * tags 310 times, and ten of those twelve — `ENCHANTMENT_ABSORB_2..10`,
 * `ENCHANTMENT_ULTIMATE_FIRST_IMPRESSION_4` — are book tiers that are not sold
 * anywhere: they come from combining, so the lookup is guaranteed to return
 * null every single time. Remembering "no price" is what stops us re-asking.
 *
 * Same shape as `bazaarCache` and the profiles/uuid caches: a plain Map with a
 * TTL, no filesystem or `next.revalidate` dependency (neither is reliable on
 * Cloudflare Pages). Nulls expire faster than hits so a newly-listed item is
 * picked up promptly.
 */
const binCache = new Map<string, { coins: number | null; expires: number }>();
const BIN_TTL_MS = 60_000;
const BIN_NULL_TTL_MS = 300_000;
const BIN_CACHE_MAX = 2_000;

function rememberBin(tag: string, coins: number | null): number | null {
  if (binCache.size >= BIN_CACHE_MAX) {
    // Cheap eviction: drop the oldest insertion. Map preserves insertion order.
    const oldest = binCache.keys().next().value;
    if (oldest !== undefined) binCache.delete(oldest);
  }
  binCache.set(tag, {
    coins,
    expires: Date.now() + (coins === null ? BIN_NULL_TTL_MS : BIN_TTL_MS),
  });
  return coins;
}

/** Drops the cache — tests and manual refreshes only. */
export function clearBinCache() {
  binCache.clear();
}

export async function getLowestBin(itemTag: string): Promise<number | null> {
  const hit = binCache.get(itemTag);
  if (hit && hit.expires > Date.now()) return hit.coins;
  try {
    const res = await fetch(
      `https://sky.coflnet.com/api/item/price/${encodeURIComponent(itemTag)}/bin`,
      {
        headers: {
          "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36",
          "Accept": "application/json",
        },
        next: { revalidate: 60 },
      },
    );
    if (!res.ok) return rememberBin(itemTag, null);
    const json = await res.json();
    const value = json?.lowest ?? json?.min ?? null;
    return rememberBin(
      itemTag,
      typeof value === "number" && value > 0 ? value : null,
    );
  } catch {
    // Not cached: a thrown request is a transport failure, not evidence that
    // the item has no price.
    return null;
  }
}

/**
 * Lowest BIN for a maxed pet (target rarity + level) via Coflnet's price
 * endpoint with `Rarity`/`PetLevel` filters. Cached for 1 min.
 *
 * The previous approach scraped `/auctions/tag/.../active/bin`, but that endpoint
 * returns only the ~10 cheapest listings — invariably [Lvl 1] pets — so the
 * "maxed" level filter matched nothing and every pet came back unpriced. The
 * filtered price endpoint asks Coflnet for exactly the maxed variant instead.
 */
export async function getLowestBinPet(
  petType: string,
  targetRarity: string,
  targetLevel: number = 100,
): Promise<number | null> {
  try {
    const tag = `PET_${petType.toUpperCase()}`;
    const params = new URLSearchParams({
      Rarity: targetRarity.toUpperCase(),
      PetLevel: String(targetLevel),
    });
    const res = await fetch(
      `https://sky.coflnet.com/api/item/price/${tag}/bin?${params.toString()}`,
      {
        headers: {
          "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36",
          "Accept": "application/json",
        },
        next: { revalidate: 60 },
      },
    );
    if (!res.ok) return null;
    const json = await res.json();
    const value = json?.lowest ?? null;
    return typeof value === "number" && value > 0 ? value : null;
  } catch {
    return null;
  }
}
