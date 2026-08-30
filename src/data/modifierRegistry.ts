import type { Rarity } from "@/lib/types/stats";
import type { StatBonus } from "@/lib/types/stats";

/**
 * Modifier registry — the single place that says what each upgrade SYSTEM can
 * contribute, fully decoupled from item templates. The dynamic max-stat
 * calculator (src/lib/engine/maxStats.ts) combines these values with each
 * item's structural blueprint (src/data/generated/itemBlueprints.json).
 *
 * A balance patch to gemstones/reforges/boosters = edit one value here and
 * every item's computed cap updates on the next build (use the
 * /update-game-data skill to keep values cited).
 */

export const RARITIES: Rarity[] = [
  "common",
  "uncommon",
  "rare",
  "epic",
  "legendary",
  "mythic",
];

/** Recombobulator: +1 rarity tier, capped at mythic. */
export function maxRarityOf(base: Rarity): Rarity {
  const i = RARITIES.indexOf(base);
  return RARITIES[Math.min(i + 1, RARITIES.length - 1)];
}

// ---------------------------------------------------------------------------
// Gemstones — value depends on slot type, gem quality, and the ITEM's rarity.
// ---------------------------------------------------------------------------

export const GEM_QUALITIES = [
  "rough",
  "flawed",
  "fine",
  "flawless",
  "perfect",
] as const;
export type GemQuality = (typeof GEM_QUALITIES)[number];

interface GemstoneSpec {
  stat: StatBonus["stat"];
  /** Direct value table — NOT a base×multiplier formula. Gemstone stats are
   *  individually tabulated per quality per item-rarity by Hypixel, they
   *  don't scale by a clean ratio (e.g. Citrine Flawless is +6 at Common AND
   *  Uncommon, then jumps to +8 at Rare — no constant multiplier produces
   *  that from a single base value). */
  values: Record<GemQuality, Record<Rarity, number>>;
}

// Source: https://hypixelskyblock.minecraft.wiki/w/Gemstone — cross-checked
// across TWO separate pages, /w/Gemstone and /w/Gemstone/Stats, both returning
// identical numbers. (Originally sourced from wiki.hypixel.net/Gemstone, which
// Hypixel CLOSED on 2026-07-21 — citation repointed to the fan wiki 2026-08-06;
// the values are unchanged and were corroborated independently at the time.)
// Verified against one real in-game reading:
// Flawless Citrine on a Rare item = +8, matching the table exactly.
// verifiedAt: 2026-07-20. This is the single source of truth for gemstone
// values — src/lib/calc/itemStats.ts imports GEMSTONES from here rather than
// keeping its own copy (a prior duplicated copy is what let a wrong formula
// ship silently — see the project's data-sourcing notes).
export const GEMSTONES: Record<string, GemstoneSpec> = {
  CITRINE: {
    stat: "foraging_fortune",
    values: {
      rough: { common: 1, uncommon: 1, rare: 2, epic: 2, legendary: 3, mythic: 4 },
      flawed: { common: 3, uncommon: 3, rare: 4, epic: 5, legendary: 6, mythic: 8 },
      fine: { common: 4, uncommon: 4, rare: 6, epic: 8, legendary: 10, mythic: 12 },
      flawless: { common: 6, uncommon: 6, rare: 8, epic: 10, legendary: 12, mythic: 16 },
      perfect: { common: 6, uncommon: 8, rare: 10, epic: 12, legendary: 16, mythic: 20 },
    },
  },
};

export function gemstoneValue(
  slotType: string,
  quality: string,
  itemRarity: Rarity,
): StatBonus | null {
  const spec = GEMSTONES[slotType.toUpperCase()];
  const q = quality.toLowerCase() as GemQuality;
  const amount = spec?.values[q]?.[itemRarity];
  if (!spec || amount === undefined) return null;
  return { stat: spec.stat, amount };
}

// ---------------------------------------------------------------------------
// Reforges — best foraging reforge per gear group (values in data/reforges.ts).
// ---------------------------------------------------------------------------

export type GearGroup = "axe" | "armor" | "equipment";

export const BEST_REFORGE_ID: Record<GearGroup, string | null> = {
  axe: "moonglade",
  armor: "groovy",
  // 2026-08-24 finally shipped a Foraging equipment reforge (Marshy, via the
  // Marshroom stone at Vinesap VIII). This was `null` before because none existed.
  equipment: "marshy",
};

// ---------------------------------------------------------------------------
// Boosters — anvil consumables; every gear group has one slot of each kind.
// Source: https://hypixelskyblock.minecraft.wiki/w/Boosters
// verifiedAt: 2026-08-07. Boosters come in Common and Uncommon rarities.
// ---------------------------------------------------------------------------

export interface BoosterStats {
  sweep: number;
  foraging_fortune: number;
  foraging_wisdom: number;
}

export const COMMON_BOOSTER_VALUES: Record<GearGroup, BoosterStats> = {
  axe: { sweep: 5, foraging_fortune: 10, foraging_wisdom: 2 },
  armor: { sweep: 2, foraging_fortune: 5, foraging_wisdom: 1 },
  equipment: { sweep: 1, foraging_fortune: 2, foraging_wisdom: 0.5 },
};

export const UNCOMMON_BOOSTER_VALUES: Record<GearGroup, BoosterStats> = {
  axe: { sweep: 10, foraging_fortune: 20, foraging_wisdom: 3 },
  armor: { sweep: 5, foraging_fortune: 10, foraging_wisdom: 2 },
  equipment: { sweep: 2, foraging_fortune: 5, foraging_wisdom: 1 },
};

/** Best-in-Slot (Uncommon) Booster values for max-stat engine computations. */
export const BOOSTER_VALUES: Record<GearGroup, BoosterStats> = UNCOMMON_BOOSTER_VALUES;

// ---------------------------------------------------------------------------
// Star upgrades (✪) — Forest Essence stars. AXES ONLY: armor and equipment
// cannot be starred with Forest Essence. Each star multiplies the item's BASE
// Sweep & Foraging Fortune by a fixed fraction; 5 stars is the cap.
//
// Source: https://hypixelskyblock.minecraft.wiki/w/Star_Upgrades — non-dungeon
// items gain "+2% of their Stats per Star" (0.02 × 5 = +10% ⇒ 1.10× at full
// stars). (Originally sourced from wiki.hypixel.net/Star_Upgrades, which
// Hypixel CLOSED on 2026-07-21 — citation repointed 2026-08-06.) Corroborated
// on the fan wiki (/w/Star_Upgrades, /w/Figstone_Splitter
// showing 5 Forest-Essence star tiers at 100/200/300/400/500) and the u7buy
// Foraging-equipment guide, which both describe a 1.10× multiplier on a fully
// starred Figstone Splitter. Applies to the item's BASE stats only — reforge,
// gemstone, enchant and booster values are NOT multiplied. verifiedAt: 2026-07-19.
//
// ✅ base-only CONFIRMED against a real in-game tooltip (owner's 5★ Figstone
// Splitter, from a mid-game profile dump): Sweep +37.13 = (base 24 × 1.10 + booster
// 10) × 1.02 profile buff. total-multiply would give 38.14 (wrong); base-only
// matches to the decimal. Full reverse-engineering in the project's data-sourcing notes.
// ---------------------------------------------------------------------------

export const STAR_UPGRADE = {
  /** Gear groups that can receive Forest Essence stars. */
  groups: ["axe"] as GearGroup[],
  maxStars: 5,
  /** Base-stat fraction added per star (0.02 ⇒ +10% at 5 stars). */
  perStarBaseFraction: 0.02,
  /** Which base stats stars scale. */
  stats: ["sweep", "foraging_fortune"] as Array<StatBonus["stat"]>,
} as const;

/** Whether this gear group can be star-upgraded. */
export function canBeStarred(group: GearGroup): boolean {
  return (STAR_UPGRADE.groups as readonly GearGroup[]).includes(group);
}

/** Extra stat amount a base value gains from `stars` stars (clamped). */
export function starBonus(baseAmount: number, stars: number): number {
  const s = Math.max(0, Math.min(stars, STAR_UPGRADE.maxStars));
  return baseAmount * STAR_UPGRADE.perStarBaseFraction * s;
}

/**
 * Enchant max contributions not expressible via Enchant.bonusesAt (per-hit
 * mechanics etc.) — keyed by enchant id.
 */
/**
 * The Ultimate Enchantment a Foraging axe should run.
 *
 * An item can hold only one, and a second overwrites the first, so an axe with
 * none must be offered exactly ONE — offering every candidate would quote a
 * player for a set they can never own simultaneously, and double-charge the
 * cost-to-max for the privilege.
 *
 * First Impression over Missile: its +1 Sweep per hit per level (doubled on the
 * first hit) applies to every cut, where Missile only reduces the Sweep penalty
 * on thrown axes.
 */
export const BEST_ULTIMATE_ID = "first_impression";

export const ENCHANT_MAX_EXTRAS: Record<string, StatBonus[]> = {
  // Deliberately empty. First Impression used to sit here for +10 Sweep, which
  // inflated every axe's Sweep ceiling by 10 that no upgrade could ever reach:
  // its bonus is per-hit and the game does not fold it into the item's flat
  // Sweep line. A 5-star Helix Chopper with First Impression V reads
  //   Sweep: +66.3  =  (50 base x 1.10 stars + 10 Uncommon booster) x 1.02
  // with nothing left over for the enchant. Verified 2026-08-30 against two
  // separate Helix Choppers whose Foraging Fortune, Sweep, Wisdom and Timber
  // lines all reconcile to the digit under that formula.
};

// ---------------------------------------------------------------------------
// Per-item manual overrides — extra max-stat sources the blueprint/API can't
// express (ability milestones, log-count frenzy caps). Applied last.
// ---------------------------------------------------------------------------

export interface MaxOverride {
  bonuses: StatBonus[];
  note: string;
}

export const MAX_STAT_OVERRIDES: Record<string, MaxOverride[]> = {
  DAVIDS_CLOAK: [
    {
      bonuses: [
        { stat: "sweep", amount: 100 },
        { stat: "foraging_fortune", amount: 50 },
        { stat: "foraging_wisdom", amount: 5 },
      ],
      note: "Forest Hunt / Attribute Stack milestones",
    },
  ],
  // Safari Belt has zero base stats; 100% of its value is milestone-granted.
  // Totals are the sum of the 10 Safari Milestones (Critter Safari), which the
  // 0.27 patch notes map to biomes: Canyon → Rarity + Hunting Wisdom,
  // Haunted → Hunting Fortune, Icy → Cold Resistance, Forest → Foraging
  // Fortune. Cold Resistance (+10) is not modelled as a StatId here.
  SAFARI_BELT: [
    {
      bonuses: [
        { stat: "foraging_fortune", amount: 55 },
        { stat: "hunter_fortune", amount: 30 },
      ],
      note: "Safari Milestones (all four biomes, I–X)",
    },
  ],
};

// ---------------------------------------------------------------------------
// Category mapping — official API categories → our gear groups.
// ---------------------------------------------------------------------------

export function gearGroupOfCategory(category: string | null): GearGroup | null {
  if (!category) return null;
  const c = category.toUpperCase();
  if (c === "AXE") return "axe";
  if (["HELMET", "CHESTPLATE", "LEGGINGS", "BOOTS"].includes(c)) return "armor";
  // BRACELET is an items-API category, not a fifth slot — bracelets equip into
  // the gloves slot. It still has to map to the equipment gear group.
  if (["NECKLACE", "CLOAK", "BELT", "GLOVES", "BRACELET"].includes(c)) return "equipment";
  return null;
}
