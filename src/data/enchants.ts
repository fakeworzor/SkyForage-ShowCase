import type { Sourced, StatBonus } from "@/lib/types/stats";

export interface Enchant extends Sourced {
  id: string;
  name: string;
  maxLevel: number;
  isStacking?: boolean;
  /** Total quantifiable stat bonuses at a given level. */
  bonusesAt?: (level: number) => StatBonus[];
  /** Lowest obtainable level. Forest Pledge starts at III; there is no I or II. */
  minLevel?: number;
  /**
   * Bazaar product ID for the enchanted book at a given level, if tradeable.
   * Book combine rule: 2 books of tier (t-1) → 1 book of tier t.
   * Only meaningful up to `bazaarMaxLevel` where that is set.
   */
  bazaarBookId?: (level: number) => string;
  /**
   * Highest level reachable by books. Past this the enchant is pushed by a
   * consumable (`finalUpgradeItemId`), not by combining — extrapolating the
   * combine rule past it invents a book that cannot be bought. Defaults to
   * `maxLevel`.
   */
  bazaarMaxLevel?: number;
  /** Consumable that raises `bazaarMaxLevel` to `maxLevel` at an anvil. */
  finalUpgradeItemId?: string;
  effectText: string;
  /**
   * A real Foraging benefit that is NOT a stat — Karma's chance at double Tree
   * Gifts, Missile's reduced throw penalty. These have no `bonusesAt`, so they
   * move no bar and cannot be ranked by coins-per-stat-point, but leaving them
   * out meant a player's upgrade list silently omitted things worth buying.
   * Text is shown on the upgrade row in place of the stat badge.
   */
  utilityBenefit?: string;
  /**
   * An Ultimate Enchantment. **An item can hold only one**, and applying a
   * second overwrites the first — so recommending one onto an item that
   * already has a different Ultimate is not an upgrade, it is a downgrade.
   * Source: https://hypixelskyblock.minecraft.wiki/w/Ultimate_Enchantments
   */
  isUltimate?: boolean;
}

const SRC_FF = "https://hypixelskyblock.minecraft.wiki/w/Foraging_Fortune";
const SRC_SWEEP = "https://hypixelskyblock.minecraft.wiki/w/Sweep";
const VERIFIED = "2026-07-17";

export const axeEnchants: Enchant[] = [
  {
    id: "forest_pledge",
    name: "Forest Pledge",
    // VI exists and is reachable — this was capped at V, which is why a fully
    // maxed Helix piece reported 105/103 Foraging Fortune: the real enchant
    // gave +12 while the ceiling only ever counted +10. One real maxed set reads
    // `forest_pledge: 6` in the API with "Forest Pledge VI" in its lore.
    maxLevel: 6,
    // No Forest Pledge I or II: the ladder starts at III (Agatha, 30 coupons),
    // which is why the bazaar carries only _3, _4 and _5.
    minLevel: 3,
    bazaarMaxLevel: 5,
    finalUpgradeItemId: "WATER_HYACINTH",
    // A flat +2 per level. The old `5 + level` matched V by coincidence
    // (5 + 5 = 2 x 5 = 10) and was wrong everywhere else — it claimed +8 at III
    // where the wiki table says +6, and had no answer at all for VI.
    bonusesAt: (l) => [{ stat: "foraging_fortune", amount: 2 * l }],
    bazaarBookId: (l) => `ENCHANTMENT_FOREST_PLEDGE_${l}`,
    effectText:
      "+2 Foraging Fortune per level: +6 at III rising to +10 at V, then +12 at VI by applying a Water Hyacinth to a piece that already has V.",
    sourceUrl: "https://hypixelskyblock.minecraft.wiki/w/Forest_Pledge",
    verifiedAt: "2026-08-30",
  },
  {
    id: "absorb",
    name: "Absorb",
    maxLevel: 10,
    // Only tier I is sold. Absorb levels itself up as you forage with the
    // tool, so II-X have no bazaar product and no auction listing — asking a
    // price service for them is nine guaranteed misses per lookup.
    bazaarMaxLevel: 1,
    isStacking: true,
    bonusesAt: (l) => [
      { stat: "foraging_fortune", amount: 2 * l },
      { stat: "foraging_wisdom", amount: l },
    ],
    bazaarBookId: (l) => `ENCHANTMENT_ABSORB_${l}`,
    effectText: "+2 Foraging Fortune and +1 Foraging Wisdom per level (max +20/+10 at Absorb X).",
    sourceUrl: SRC_FF,
    verifiedAt: VERIFIED,
  },
  {
    id: "first_impression",
    name: "First Impression",
    maxLevel: 5,
    isUltimate: true,
    bazaarBookId: (l) => `ENCHANTMENT_ULTIMATE_FIRST_IMPRESSION_${l}`,
    effectText:
      "+1 Sweep per hit and +2 on first hit, scaling to +5/+10 at max level.",
    sourceUrl: SRC_SWEEP,
    verifiedAt: VERIFIED,
  },
  {
    // Added to the model 2026-08-29. Petalfall predates this, but only became
    // quantifiable when 0.27.0.24 (2026-08-24) introduced the Timber STAT and
    // unified Petalfall / the Timber HOTF perk / the Woodpecker shard under it.
    id: "petalfall",
    name: "Petalfall",
    maxLevel: 5,
    bonusesAt: (l) => [{ stat: "timber", amount: 0.2 * l }],
    bazaarBookId: (l) => `ENCHANTMENT_PETALFALL_${l}`,
    effectText:
      "+0.2 Timber per level (max +1) — 1% chance per Timber to fell the entire tree on your first melee cut.",
    sourceUrl: "https://hypixelskyblock.minecraft.wiki/w/Petalfall",
    verifiedAt: "2026-08-29",
  },
  // --- Utility enchants: real Foraging value, no stat line -----------------
  // These grant nothing a bar can show, which is exactly why they were missing:
  // the upgrade engine only ever emitted rows for enchants with a stat delta.
  {
    id: "karma",
    name: "Karma",
    // VI is an endcap, like Forest Pledge VI: it does NOT come from combining
    // two Vs. It needs a Forest's Favor, itself a 0.02% drop from Helix Tree
    // Gifts but bazaar-traded, so the upgrade is priceable.
    maxLevel: 6,
    bazaarMaxLevel: 5,
    finalUpgradeItemId: "FORESTS_FAVOR",
    bazaarBookId: (l) => `ENCHANTMENT_KARMA_${l}`,
    utilityBenefit: "Double Tree Gift loot",
    effectText:
      "+1% chance per level for Tree Gifts to contain double loot (max +6% at Karma VI).",
    sourceUrl: "https://hypixelskyblock.minecraft.wiki/w/Karma",
    verifiedAt: "2026-08-30",
  },
  {
    // NBT stores this as `ultimate_missile`; `itemStats` collapses the
    // `ultimate_` prefix onto this id.
    id: "missile",
    name: "Missile",
    maxLevel: 5,
    isUltimate: true,
    bazaarBookId: (l) => `ENCHANTMENT_ULTIMATE_MISSILE_${l}`,
    utilityBenefit: "Cheaper axe throws",
    effectText:
      "Reduces the Sweep penalty on axe throws by 10% per level (max 50%). Drops from Fig and Mangrove trees in the Moonglade Marsh.",
    sourceUrl: "https://hypixelskyblock.minecraft.wiki/w/Missile",
    verifiedAt: "2026-08-30",
  },
  {
    // ⚠️ ID/name divergence: the NBT key is `arcane`, the tooltip says
    // "Woodsplitter". Searching a profile for "woodsplitter" finds nothing.
    id: "arcane",
    name: "Woodsplitter",
    maxLevel: 6,
    bazaarBookId: (l) => `ENCHANTMENT_ARCANE_${l}`,
    utilityBenefit: "vs. Woodland mobs",
    effectText:
      "+5% to +40% damage dealt to Woodland mobs (5/10/15/20/30/40% by tier).",
    sourceUrl: "https://hypixelskyblock.minecraft.wiki/w/Woodsplitter",
    verifiedAt: "2026-08-30",
  },
];
