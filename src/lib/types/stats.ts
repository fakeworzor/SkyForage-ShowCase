/**
 * NOTE: `hunter_fortune` is an INTERNAL key, deliberately left unrenamed.
 * SkyBlock 0.27 (2026-08-04) renamed the player-facing stat "Hunter Fortune"
 * → "Hunting Fortune", but the key is threaded through ~15 files and is
 * independent of the Hypixel API's own `attributes.stacks` keys. Only the
 * display label changed — see STAT_LABELS below.
 */
export type StatId =
  | "foraging_fortune"
  | "sweep"
  | "hunter_fortune"
  | "foraging_wisdom"
  | "timber"
  | "strength"
  | "speed";

export const STAT_LABELS: Record<StatId, string> = {
  foraging_fortune: "Foraging Fortune",
  sweep: "Sweep",
  hunter_fortune: "Hunting Fortune",
  foraging_wisdom: "Foraging Wisdom",
  timber: "Timber",
  strength: "Strength",
  speed: "Speed",
};

export interface StatBonus {
  stat: StatId;
  amount: number;
}

/** Audit trail carried by every hand-maintained game-data entry. */
export interface Sourced {
  sourceUrl: string;
  /** ISO date the value was last checked against the source. */
  verifiedAt: string;
}

export type Rarity =
  | "common"
  | "uncommon"
  | "rare"
  | "epic"
  | "legendary"
  | "mythic";

export const RARITY_ORDER: Rarity[] = [
  "common",
  "uncommon",
  "rare",
  "epic",
  "legendary",
  "mythic",
];
