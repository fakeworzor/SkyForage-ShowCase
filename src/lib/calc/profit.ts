/** Standard SkyBlock compression: 160 raw items → 1 enchanted item. */
export const ENCHANTED_RATIO = 160;

export interface LogValue {
  /** Coins per single raw log, choosing the better of raw vs enchanted sale. */
  coinsPerLog: number;
  betterAs: "raw" | "enchanted";
}

export function bestLogValue(
  rawSellPrice: number | null,
  enchantedSellPrice: number | null,
): LogValue | null {
  const raw = rawSellPrice ?? 0;
  const viaEnchanted = (enchantedSellPrice ?? 0) / ENCHANTED_RATIO;
  if (raw <= 0 && viaEnchanted <= 0) return null;
  return viaEnchanted > raw
    ? { coinsPerLog: viaEnchanted, betterAs: "enchanted" }
    : { coinsPerLog: raw, betterAs: "raw" };
}

export interface ProfitEstimate {
  logsPerHour: number;
  coinsPerHour: number;
}

export function profitPerHour(
  chopsPerMinute: number,
  logsPerChop: number,
  fortuneMultiplier: number, // 1 + foragingFortune / 100
  coinsPerLog: number,
): ProfitEstimate {
  const logsPerHour = chopsPerMinute * 60 * logsPerChop * fortuneMultiplier;
  return { logsPerHour, coinsPerHour: logsPerHour * coinsPerLog };
}

/** Foraging Fortune → expected drop multiplier (100 fortune = double drops). */
export function fortuneMultiplier(foragingFortune: number): number {
  return 1 + Math.max(0, foragingFortune) / 100;
}
