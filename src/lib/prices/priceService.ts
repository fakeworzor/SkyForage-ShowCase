import "server-only";
import { getBazaarPrices, type BazaarPrice } from "./bazaar";
import { getLowestBin } from "./auctions";

export type PriceSource = "bazaar" | "ah" | "unpriced";

export interface ItemPrice {
  coins: number | null;
  source: PriceSource;
}

/**
 * Batch price lookup: bazaar insta-buy first, Coflnet lowest BIN as fallback.
 * Never throws — items end up "unpriced" and the UI says so.
 */
export async function getPrices(
  itemIds: string[],
): Promise<Record<string, ItemPrice>> {
  let bazaar: Record<string, BazaarPrice> = {};
  try {
    bazaar = await getBazaarPrices();
  } catch {
    // bazaar down — fall through to AH/unpriced
  }

  const result: Record<string, ItemPrice> = {};
  const ahLookups: string[] = [];

  for (const id of itemIds) {
    const bz = bazaar[id];
    if (bz?.instaBuy) {
      result[id] = { coins: bz.instaBuy, source: "bazaar" };
    } else {
      ahLookups.push(id);
    }
  }

  const bins = await Promise.all(ahLookups.map((id) => getLowestBin(id)));
  ahLookups.forEach((id, i) => {
    result[id] =
      bins[i] !== null
        ? { coins: bins[i], source: "ah" }
        : { coins: null, source: "unpriced" };
  });

  return result;
}
