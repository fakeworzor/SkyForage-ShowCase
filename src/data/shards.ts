import type { Sourced, StatBonus } from "@/lib/types/stats";

export type ShardRarity =
  | "common"
  | "uncommon"
  | "rare"
  | "epic"
  | "legendary";

/**
 * Total shards required to max an attribute (to level 10), by shard rarity.
 * Rarer shards need FEWER shards to max. Cross-verified across two sources
 * (WebSearch + the wiki Attributes leveling table), which agreed exactly.
 * Source: https://hypixelskyblock.minecraft.wiki/w/Attributes. verifiedAt: 2026-07-19.
 */
export const SHARDS_TO_MAX: Record<ShardRarity, number> = {
  common: 96,
  uncommon: 64,
  rare: 48,
  epic: 32,
  legendary: 24,
};

/** Sort weight for rarity (legendary highest). */
export const RARITY_RANK: Record<ShardRarity, number> = {
  legendary: 5,
  epic: 4,
  rare: 3,
  uncommon: 2,
  common: 1,
};

/**
 * Shards to advance one level, index 0 = →Lvl 1 … index 9 = →Lvl 10. Cumulative
 * sums equal SHARDS_TO_MAX. The Hypixel API stores an attribute's progress as
 * the *cumulative shards fused* (not the level), so we map that back to a level
 * with `attributeLevel()`. Source: the wiki Attributes leveling table
 * (https://hypixelskyblock.minecraft.wiki/w/Attributes). verifiedAt: 2026-07-19.
 */
export const SHARD_LEVEL_COST: Record<ShardRarity, number[]> = {
  common: [1, 3, 5, 6, 7, 8, 10, 14, 18, 24],
  uncommon: [1, 2, 3, 4, 5, 6, 7, 8, 12, 16],
  rare: [1, 2, 3, 3, 4, 4, 5, 6, 8, 12],
  epic: [1, 1, 2, 2, 3, 3, 4, 4, 5, 7],
  legendary: [1, 1, 1, 2, 2, 2, 3, 3, 4, 5],
};

/** Level (0–10) reached with `shards` cumulative shards fused into an attribute. */
export function attributeLevel(rarity: ShardRarity, shards: number): number {
  const costs = SHARD_LEVEL_COST[rarity];
  let cumulative = 0;
  for (let i = 0; i < costs.length; i++) {
    cumulative += costs[i];
    if (shards < cumulative) return i;
  }
  return costs.length; // fully maxed
}

/** Hunting Fortune symbol used in the in-game effect text. */
const HF_SYMBOL = "☘";

/** Rarity keyword → Minecraft §colour code (matches in-game rarity colours). */
const RARITY_SECTION_CODE: Record<ShardRarity, string> = {
  common: "f",
  uncommon: "a",
  rare: "9",
  epic: "5",
  legendary: "6",
};

/** Trim a small decimal for display (0.2, 0.14, 6). */
function trimNum(n: number): string {
  return Number.isInteger(n) ? String(n) : String(Math.round(n * 100) / 100);
}

/**
 * "Grants +V☘ Hunting Fortune [towards <RARITY> Attributes]." as a §-coded
 * string: Hunting Fortune in pink (§d), the rarity keyword in its rarity colour.
 */
function hunterFortuneEffect(value: number, towards?: ShardRarity): string {
  const head = `§7Grants §d+${trimNum(value)}${HF_SYMBOL} Hunting Fortune`;
  if (!towards) return `${head}§7.`;
  return `${head}§7 towards §${RARITY_SECTION_CODE[towards]}${towards.toUpperCase()}§7 Attributes.`;
}

export interface AttributeShard extends Sourced {
  attributeId: string;
  name: string;
  maxLevel: number;
  /** Total quantifiable stat bonuses at attribute level `level`. */
  bonusesAt?: (level: number) => StatBonus[];
  conditional?: boolean;
  /** Plain one-line summary (used for validation / accessibility). */
  effectText: string;
  /**
   * In-game effect at a given level, as a §-coded string (render with McText):
   * the CURRENT bonus, with the stat + its symbol and any rarity keyword
   * colour-coded. Consistent "Grants +…"/"Your … are +…" phrasing.
   */
  effectAt: (level: number) => string;
  /** Bazaar product ID of the shard, if tradeable (verified against live bazaar). */
  bazaarItemId?: string;
  /**
   * The shard that grants this attribute. Each Hunting attribute comes from
   * one specific shard — `shardId` is the SkyBlock item id (→ its texture via
   * the item-icon proxy), `shardName` the in-game display name to hunt for.
   * Mapping source: https://hypixelskyblock.minecraft.wiki/w/Attributes (and
   * its per-rarity /Attributes/List/* pages). verifiedAt: 2026-07-19.
   */
  shardId: string;
  shardName: string;
  /**
   * Shard rarity — drives the shards-needed-to-max cost (see SHARDS_TO_MAX).
   * NB: the wiki's Attributes *overview* page lists Sea Serpent (Echo of
   * Hunter) as Legendary, but the per-rarity list pages place Echo of Hunter
   * on /Attributes/List/Epic and explicitly NOT on /Legendary — the per-rarity
   * lists win, so it's modelled as Epic. verifiedAt: 2026-07-19.
   */
  rarity: ShardRarity;
  /**
   * True for Hunting attributes (grant Hunting Fortune / boost Hunter or Echo
   * attributes) — the ones shown on the /hunting page. False for the
   * foraging-side attributes (Sweep, extra logs) which still feed the sweep
   * stat calc via statContext but don't belong under "Hunting Attributes".
   */
  hunting: boolean;
}

const SRC_HF = "https://hypixelskyblock.minecraft.wiki/w/Hunter_Fortune";
const SRC_SWEEP = "https://hypixelskyblock.minecraft.wiki/w/Sweep";
const VERIFIED = "2026-07-17";
/** Foraging-skill attribute shards, verified per-shard against the wiki. */
const VERIFIED_FOR = "2026-07-20";

export const attributeShards: AttributeShard[] = [
  {
    attributeId: "hunter_karma",
    name: "Hunter's Karma",
    maxLevel: 10,
    bonusesAt: (l) => [{ stat: "hunter_fortune", amount: l }],
    effectText: "+1 Hunting Fortune per level.",
    effectAt: (l) => hunterFortuneEffect(l),
    shardId: "SHARD_MEGALITH",
    shardName: "Megalith Shard",
    rarity: "legendary",
    hunting: true,
    sourceUrl: SRC_HF,
    verifiedAt: VERIFIED,
  },
  {
    attributeId: "echo_of_hunter",
    name: "Echo of Hunter",
    maxLevel: 10,
    effectText: "+2% to Hunter attributes per level (max +20%).",
    effectAt: (l) => `§7Your Hunter Attributes are §a+${2 * l}%§7 stronger.`,
    shardId: "SHARD_SEA_SERPENT",
    shardName: "Sea Serpent Shard",
    rarity: "epic",
    hunting: true,
    sourceUrl: SRC_HF,
    verifiedAt: VERIFIED,
  },
  {
    attributeId: "echo_of_echoes",
    name: "Echo of Echoes",
    maxLevel: 10,
    effectText: "+5% to Echo of Hunter per level (max +50%).",
    effectAt: (l) => `§7Your Echo Attributes are §a+${5 * l}%§7 stronger.`,
    shardId: "SHARD_TIAMAT",
    shardName: "Tiamat Shard",
    rarity: "legendary",
    hunting: true,
    sourceUrl: SRC_HF,
    verifiedAt: VERIFIED,
  },
  {
    attributeId: "decent_karma",
    name: "Decent Karma",
    maxLevel: 10,
    conditional: true,
    bonusesAt: (l) => [{ stat: "hunter_fortune", amount: 2 * l }],
    effectText: "+2 Hunting Fortune per level when hunting COMMON shards.",
    effectAt: (l) => hunterFortuneEffect(2 * l, "common"),
    shardId: "SHARD_NEWT",
    shardName: "Newt Shard",
    rarity: "common",
    hunting: true,
    sourceUrl: SRC_HF,
    verifiedAt: VERIFIED,
  },
  {
    attributeId: "good_karma",
    name: "Good Karma",
    maxLevel: 10,
    conditional: true,
    bonusesAt: (l) => [{ stat: "hunter_fortune", amount: 2 * l }],
    effectText: "+2 Hunting Fortune per level when hunting UNCOMMON shards.",
    effectAt: (l) => hunterFortuneEffect(2 * l, "uncommon"),
    shardId: "SHARD_SALAMANDER",
    shardName: "Salamander Shard",
    rarity: "uncommon",
    hunting: true,
    sourceUrl: SRC_HF,
    verifiedAt: VERIFIED,
  },
  {
    attributeId: "great_karma",
    name: "Great Karma",
    maxLevel: 10,
    conditional: true,
    bonusesAt: (l) => [{ stat: "hunter_fortune", amount: l }],
    effectText: "+1 Hunting Fortune per level when hunting RARE shards.",
    effectAt: (l) => hunterFortuneEffect(l, "rare"),
    shardId: "SHARD_LIZARD_KING",
    shardName: "Lizard King Shard",
    rarity: "rare",
    hunting: true,
    sourceUrl: SRC_HF,
    verifiedAt: VERIFIED,
  },
  {
    attributeId: "excellent_karma",
    name: "Excellent Karma",
    maxLevel: 10,
    conditional: true,
    bonusesAt: (l) => [{ stat: "hunter_fortune", amount: l }],
    effectText: "+1 Hunting Fortune per level when hunting EPIC shards.",
    effectAt: (l) => hunterFortuneEffect(l, "epic"),
    shardId: "SHARD_LEVIATHAN",
    shardName: "Leviathan Shard",
    rarity: "epic",
    hunting: true,
    sourceUrl: SRC_HF,
    verifiedAt: VERIFIED,
  },
  {
    attributeId: "hunters_grasp",
    name: "Hunter's Grasp",
    maxLevel: 10,
    conditional: true,
    bonusesAt: (l) => [{ stat: "hunter_fortune", amount: l }],
    effectText: "+1% Hunting Fortune per level when using Black Holes.",
    effectAt: (l) =>
      `§7Your Black Holes gain §d+${l}%☘ Hunting Fortune§7.`,
    shardId: "SHARD_KING_COBRA",
    shardName: "King Cobra Shard",
    rarity: "rare",
    hunting: true,
    sourceUrl: SRC_HF,
    verifiedAt: "2026-07-20",
  },
  {
    attributeId: "nocturnal_animal",
    name: "Nocturnal Animal",
    maxLevel: 10,
    conditional: true,
    bonusesAt: (l) => [{ stat: "sweep", amount: l }],
    effectText: "+10 Sweep at max level, at night.",
    effectAt: (l) => `§7Grants §a+${l}⸙ Sweep§7 at night.`,
    shardId: "SHARD_PHANPYRE",
    shardName: "Phanpyre Shard",
    rarity: "common",
    hunting: false,
    sourceUrl: SRC_SWEEP,
    verifiedAt: VERIFIED,
  },
  {
    attributeId: "unity_is_strength",
    name: "Unity is Strength",
    maxLevel: 10,
    bonusesAt: (l) => [{ stat: "sweep", amount: Math.round(0.1 * l * 10) / 10 }],
    effectText: "+6 Sweep at max level.",
    effectAt: (l) => `§7Grants §a+${trimNum(0.02 * l)}⸙ Sweep§7 per unique §fCOMMON§7 Attribute owned.`,
    shardId: "SHARD_TADGANG",
    shardName: "Tadgang Shard",
    rarity: "common",
    hunting: false,
    sourceUrl: SRC_SWEEP,
    verifiedAt: VERIFIED,
  },
  {
    attributeId: "chop",
    name: "Chop",
    maxLevel: 10,
    effectText: "10% to 100% chance for one additional log.",
    effectAt: (l) => `§7${10 * l}%§7 chance for §aone extra log§7.`,
    shardId: "SHARD_HUMMINGBIRD",
    shardName: "Hummingbird Shard",
    rarity: "rare",
    hunting: false,
    sourceUrl: SRC_SWEEP,
    verifiedAt: VERIFIED,
  },

  // --- Foraging-skill attributes (in-game attribute menu → Foraging) ---
  // Display-only (no bonusesAt): they populate the "Foraging Attributes" grid
  // but are intentionally kept out of the stat engine for now, matching the
  // existing Sweep/log foraging shards above. Each row's effect text, rarity,
  // and granting shard were verified per-shard against the wiki (2026-07-20),
  // and the attributeIds match the real Hypixel `attributes.stacks` keys.
  {
    attributeId: "animal_expertise",
    name: "Animal Expertise",
    maxLevel: 10,
    bonusesAt: (l) => [{ stat: "foraging_fortune", amount: 10 * l }],
    effectText: "+10 Foraging Fortune per level (max +100).",
    effectAt: (l) => `§7Grants §a+${10 * l}☘ Foraging Fortune§7.`,
    shardId: "SHARD_BAMBLOOM",
    shardName: "Bambloom Shard",
    rarity: "rare",
    hunting: false,
    sourceUrl: "https://hypixelskyblock.minecraft.wiki/w/Bambloom_Shard",
    verifiedAt: VERIFIED_FOR,
  },
  {
    attributeId: "foraging_wisdom",
    name: "Foraging Wisdom",
    maxLevel: 10,
    effectText: "+0.5 Foraging Wisdom per level (max +5).",
    effectAt: (l) => `§7Grants §a+${trimNum(0.5 * l)}☯ Foraging Wisdom§7.`,
    shardId: "SHARD_PANDARAI",
    shardName: "Pandarai Shard",
    rarity: "epic",
    hunting: false,
    sourceUrl: "https://hypixelskyblock.minecraft.wiki/w/Pandarai_Shard",
    verifiedAt: VERIFIED_FOR,
  },
  {
    attributeId: "moonglade_mastery",
    name: "Moonglade Mastery",
    maxLevel: 10,
    conditional: true,
    bonusesAt: (l) => [{ stat: "foraging_fortune", amount: 10 * l }],
    effectText: "+10 Fig Fortune and +10 Mangrove Fortune per level (max +100 each).",
    effectAt: (l) =>
      `§7Grants §a+${10 * l}☘ Fig Fortune§7 and §a+${10 * l}☘ Mangrove Fortune§7.`,
    shardId: "SHARD_PHANFLARE",
    shardName: "Phanflare Shard",
    rarity: "common",
    hunting: false,
    sourceUrl: "https://hypixelskyblock.minecraft.wiki/w/Phanflare_Shard",
    verifiedAt: VERIFIED_FOR,
  },
  {
    attributeId: "fig_sharpening",
    name: "Fig Sharpening",
    maxLevel: 10,
    conditional: true,
    bonusesAt: (l) => [{ stat: "sweep", amount: 5 * l }],
    effectText: "+5 Sweep towards Fig Trees per level (max +50).",
    effectAt: (l) => `§7Grants §a+${5 * l}⸙ Sweep§7 towards Fig Trees.`,
    shardId: "SHARD_CROW",
    shardName: "Crow Shard",
    rarity: "common",
    hunting: false,
    sourceUrl: "https://hypixelskyblock.minecraft.wiki/w/Crow_Shard",
    verifiedAt: VERIFIED_FOR,
  },
  {
    attributeId: "mangrove_sharpening",
    name: "Mangrove Sharpening",
    maxLevel: 10,
    conditional: true,
    bonusesAt: (l) => [{ stat: "sweep", amount: 10 * l }],
    effectText: "+10 Sweep towards Mangrove Trees per level (max +100).",
    effectAt: (l) => `§7Grants §a+${10 * l}⸙ Sweep§7 towards Mangrove Trees.`,
    shardId: "SHARD_HERON",
    shardName: "Heron Shard",
    rarity: "uncommon",
    hunting: false,
    sourceUrl: "https://hypixelskyblock.minecraft.wiki/w/Heron_Shard",
    verifiedAt: VERIFIED_FOR,
  },
  {
    attributeId: "fig_collector",
    name: "Fig Collector",
    maxLevel: 10,
    effectText: "+1 Fig Fortune per digit of Fig Log collection per level (max +10).",
    effectAt: (l) =>
      `§7Grants §a+${l}☘ Fig Fortune§7 for every digit in your Fig Log collection.`,
    shardId: "SHARD_SPARROW",
    shardName: "Sparrow Shard",
    rarity: "uncommon",
    hunting: false,
    sourceUrl: "https://hypixelskyblock.minecraft.wiki/w/Sparrow_Shard",
    verifiedAt: VERIFIED_FOR,
  },
  {
    attributeId: "mangrove_collector",
    name: "Mangrove Collector",
    maxLevel: 10,
    effectText:
      "+1 Mangrove Fortune per digit of Mangrove Log collection per level (max +10).",
    effectAt: (l) =>
      `§7Grants §a+${l}☘ Mangrove Fortune§7 for every digit in your Mangrove Log collection.`,
    shardId: "SHARD_SEAGULL",
    shardName: "Seagull Shard",
    rarity: "uncommon",
    hunting: false,
    sourceUrl: "https://hypixelskyblock.minecraft.wiki/w/Seagull_Shard",
    verifiedAt: VERIFIED_FOR,
  },
  {
    attributeId: "forest_fishing",
    name: "Forest Fishing",
    maxLevel: 10,
    effectText: "+3 Fishing Speed on Foraging Islands per level (max +30).",
    effectAt: (l) =>
      `§7Grants §a+${3 * l} Fishing Speed§7 while on Foraging Islands.`,
    shardId: "SHARD_VERDANT",
    shardName: "Verdant Shard",
    rarity: "common",
    hunting: false,
    sourceUrl: "https://hypixelskyblock.minecraft.wiki/w/Verdant_Shard",
    verifiedAt: VERIFIED_FOR,
  },
  {
    attributeId: "torrhus_mastery",
    name: "Torrhus Mastery",
    maxLevel: 10,
    conditional: true,
    bonusesAt: (l) => [{ stat: "foraging_fortune", amount: 10 * l }],
    effectText: "+10 Helix Fortune per level (max +100).",
    effectAt: (l) => `§7Grants §a+${10 * l}☘ Helix Fortune§7.`,
    shardId: "SHARD_FIREFOX",
    shardName: "Firefox Shard",
    rarity: "common",
    hunting: false,
    sourceUrl: "https://hypixelskyblock.minecraft.wiki/w/Firefox_Shard",
    verifiedAt: "2026-08-07",
  },
  {
    attributeId: "helix_collector",
    name: "Helix Collector",
    maxLevel: 10,
    effectText: "+1 Helix Fortune for every digit in your Helix Log collection per level (max +10).",
    effectAt: (l) =>
      `§7Grants §a+${l}☘ Helix Fortune§7 for every digit in your Helix Log collection.`,
    shardId: "SHARD_HAWK",
    shardName: "Hawk Shard",
    rarity: "uncommon",
    hunting: false,
    sourceUrl: "https://hypixelskyblock.minecraft.wiki/w/Hawk_Shard",
    verifiedAt: "2026-08-07",
  },
  {
    attributeId: "helix_sharpening",
    name: "Helix Sharpening",
    maxLevel: 10,
    conditional: true,
    bonusesAt: (l) => [{ stat: "sweep", amount: 15 * l }],
    effectText: "+15 Sweep towards Helix Trees per level (max +150).",
    effectAt: (l) => `§7Grants §a+${15 * l}⸙ Sweep§7 towards Helix Trees.`,
    shardId: "SHARD_VULTURE",
    shardName: "Vulture Shard",
    rarity: "rare",
    hunting: false,
    sourceUrl: "https://hypixelskyblock.minecraft.wiki/w/Vulture_Shard",
    verifiedAt: "2026-08-07",
  },
  {
    attributeId: "tree_lurker",
    name: "Tree Lurker",
    maxLevel: 10,
    effectText: "+5% odds of finding monsters from Tree Gifts per level (max +50%).",
    effectAt: (l) =>
      `§7Increases the odds of finding monsters from §2Tree Gifts §7by §a+${5 * l}%§7.`,
    shardId: "SHARD_HARPY",
    shardName: "Harpy Shard",
    rarity: "common",
    hunting: false,
    sourceUrl: "https://hypixelskyblock.minecraft.wiki/w/Harpy_Shard",
    verifiedAt: "2026-08-07",
  },
  {
    // Renamed from "Forest Felling" on 2026-08-24 and narrowed to Helix Trees
    // only, as part of unifying Petalfall / the Timber HOTF perk / this shard
    // under the new Timber stat. The API key is still `forest_felling`.
    attributeId: "forest_felling",
    name: "Helix Timber",
    maxLevel: 10,
    conditional: true,
    bonusesAt: (l) => [{ stat: "timber", amount: 0.1 * l }],
    effectText:
      "+0.1 Timber per level on Helix Trees (max +1) — 1% chance per Timber to fell the whole tree.",
    effectAt: (l) =>
      `§7Grants §a+${(0.1 * l).toFixed(1)} Timber§7 on §2Helix Trees§7.`,
    shardId: "SHARD_WOODPECKER",
    shardName: "Woodpecker Shard",
    // Rarity is NOT published. Inferred from live profile data (Tier 1): a
    // near-maxed profile sits on exactly 64 `forest_felling` shards, and 64 is
    // precisely the Uncommon cumulative total (1+2+3+4+5+6+7+8+12+16). Common
    // would be 96 and Rare 48, neither of which a maxed player would stop on.
    rarity: "uncommon",
    hunting: false,
    sourceUrl: "https://hypixelskyblock.minecraft.wiki/w/Timber",
    verifiedAt: "2026-08-29",
  },
];

/**
 * Hunting attributes only (Hunting Fortune / Echo family) — what the /hunting
 * page's "Hunting Attributes" section shows. The full `attributeShards` list
 * (incl. the Sweep/log foraging attributes) still feeds the sweep stat calc
 * via statContext.
 */
export const huntingAttributeShards = attributeShards.filter((s) => s.hunting);

/**
 * Foraging-side attributes (Sweep, extra logs) — shown under "Foraging
 * Attributes" on the gear/pets ("Foraging") page.
 */
export const foragingAttributeShards = attributeShards.filter((s) => !s.hunting);

/**
 * Estimated coin cost to max a set of attributes: for each not-yet-maxed
 * attribute, (shards remaining) × (bazaar price per shard). Mirrors the
 * per-card "Cost to max" in `AttributeShardGrid` so section totals stay
 * consistent with the cards beneath them. `unpriced` flags any attribute whose
 * shard has no price (its cost is omitted from the sum).
 */
export function attributeCostToMax(
  shards: AttributeShard[],
  stacks: Record<string, number>,
  prices: Record<string, number | null>,
): { cost: number; unpriced: boolean } {
  let cost = 0;
  let unpriced = false;
  for (const shard of shards) {
    const maxShards = SHARDS_TO_MAX[shard.rarity];
    const fused = Math.min(stacks[shard.attributeId] ?? 0, maxShards);
    const remaining = Math.max(0, maxShards - fused);
    if (remaining === 0) continue;
    const unit = prices[shard.shardId] ?? null;
    if (unit !== null) cost += unit * remaining;
    else unpriced = true;
  }
  return { cost, unpriced };
}
