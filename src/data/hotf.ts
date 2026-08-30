import type { Sourced, StatBonus } from "@/lib/types/stats";

/**
 * SkyBlock 0.27 (2026-08-04) split the Heart of the Forest currency in two:
 *
 *   Forest Whispers — cut from Fig & Mangrove Trees — buy HOTF tier 1-3 perks
 *   Desert Whispers — cut from Helix Trees        — buy HOTF tier 4-8 perks
 *
 * They are NOT interchangeable. A one-off migration converted balances over
 * 15,000,000 Forest Whispers to Desert at 1:1, but that window has closed, so
 * anything that adds the two pools together is reporting a number the player
 * cannot actually spend. Every cost function here is therefore currency-aware.
 *
 * Source: https://hypixel.net/threads/hypixel-skyblock-0-27-torrhus-canyon-critter-safari.6132090/
 */
export type WhisperCurrency = "forest" | "desert";

/** Which pool a perk is bought with. Derived from tier so the two can't drift. */
export function perkCurrency(tier: number): WhisperCurrency {
  return tier <= 3 ? "forest" : "desert";
}

/** A cost split across the two whisper pools. */
export interface WhisperTotals {
  forest: number;
  desert: number;
}

export const ZERO_WHISPERS: WhisperTotals = { forest: 0, desert: 0 };

/** Sum of both pools — for SORTING ONLY. Never show this to a player. */
export function whisperMagnitude(t: WhisperTotals): number {
  return t.forest + t.desert;
}

/**
 * Cost in whispers to buy a given level (the "NextLevel" in wiki formulas).
 * Which pool that cost is drawn from is decided by the perk's tier — see
 * `perkCurrency`.
 */
export type HotfCost =
  | { kind: "power"; exponent: number } // floor((level + 1) ^ exponent)
  | { kind: "linear"; base: number; perLevel: number } // base + level * perLevel
  | { kind: "table"; costs: number[] } // costs[i] = cost of level i+1
  | { kind: "tokens" } // leveled with Tokens of the Forest only — 0 Whispers
  | { kind: "unknown" };

export interface HotfPerk extends Sourced {
  id: string;
  name: string;
  tier: number;
  maxLevel: number;
  cost: HotfCost;
  /** Total quantifiable stat bonuses when the perk is at `level`. */
  bonusesAt?: (level: number) => StatBonus[];
  /** Effect only applies situationally (e.g. first 250 trees daily, near a partner). */
  conditional?: boolean;
  effectText: string;
}

const SRC = "https://hypixelskyblock.minecraft.wiki/w/Heart_of_the_Forest/List";
const VERIFIED = "2026-07-17";
const sourced = { sourceUrl: SRC, verifiedAt: VERIFIED };

/**
 * Perks whose tier, effect text or existence changed in 0.27. The TIER LAYOUT
 * of the whole tree comes from the patch notes, not the wiki: as of 2026-08-06
 * /w/Heart_of_the_Forest still showed the pre-0.27 tier assignments for the 30
 * pre-existing perks while listing the 7 new ones in a "Tier 8" bucket. The
 * patch note is first-party and dated, so it wins. Per-perk effect ranges for
 * the new perks still come from the wiki list page (the patch notes don't
 * enumerate them).
 */
const SRC_027 =
  "https://hypixel.net/threads/hypixel-skyblock-0-27-torrhus-canyon-critter-safari.6132090/";
const VERIFIED_027 = "2026-08-06";
const sourced027 = { sourceUrl: SRC_027, verifiedAt: VERIFIED_027 };

export function hotfLevelCost(perk: HotfPerk, level: number): number | null {
  if (level < 1 || level > perk.maxLevel) return null;
  // Level 1 of every leveled perk is free — verified against all published
  // wiki totals (e.g. Sweep 1-50 = 1,758,267 = Σ floor((l+1)^3) for l=2..50).
  if (level === 1 && perk.cost.kind !== "table" && perk.cost.kind !== "unknown")
    return 0;
  switch (perk.cost.kind) {
    case "power":
      return Math.floor((level + 1) ** perk.cost.exponent);
    case "linear":
      return perk.cost.base + level * perk.cost.perLevel;
    case "table":
      return perk.cost.costs[level - 1] ?? null;
    case "tokens":
      // Leveled with Tokens of the Forest, not Whispers — 0 Whisper cost.
      return 0;
    case "unknown":
      return null;
  }
}

/** Total whispers to go from level 0 to `level`; null if any step is unknown. */
export function hotfTotalCost(perk: HotfPerk, level: number): number | null {
  let total = 0;
  for (let l = 1; l <= level; l++) {
    const c = hotfLevelCost(perk, l);
    if (c === null) return null;
    total += c;
  }
  return total;
}

/**
 * Tokens of the Forest — one per unlocked perk node, and the binding constraint
 * on the whole tree: there are 37 perks and you can never afford them all.
 *
 * ⚠️ REVISED 2026-08-07 from live data. This was modelled as a hard 15
 * (13 from tree levels + 2 from Center of the Forest). A near-maxed profile
 * (a maxed profile) shows **`tokens_spent.forest = 17` with 18 perk nodes
 * unlocked** — so the pre-0.27 figure was stale, and 0.27's tier-8 expansion
 * evidently came with more tokens.
 *
 * The 18-vs-17 gap is consistent with Center of the Forest not itself costing a
 * token (18 nodes − CotF = 17 paid). That reading is inferred, not published.
 *
 * These are OBSERVED MINIMUMS, not a proven cap: nothing says that player has
 * every token the game can grant. Anything computed from them is therefore a
 * lower bound on the true ceiling — which is the safe direction for a
 * progression metric (it under-states the target rather than making 100%
 * unreachable).
 */
const COTF_ID = "center_of_the_forest";
/**
 * Highest `skill_tree.tokens_spent.forest` observed on a maxed profile.
 * Compare a player's spent-token count against THIS, not MAX_TOKENS — they
 * count different things and mixing them costs a maxed player ~6%.
 */
export const MAX_TOKENS_SPENT = 17;
const COTF_TOKEN_GRANT = 1;
/** Perk NODES unlockable at once (observed 18 = 17 paid + Center, which is free). */
export const MAX_TOKENS = MAX_TOKENS_SPENT + COTF_TOKEN_GRANT; // 18
const MAX_TREE_TOKENS = MAX_TOKENS_SPENT;

interface PathPerk {
  id: string;
  name: string;
  tier: number;
  cost: number;
}

/**
 * Best connected selection of at most `budget` perks up to some top tier,
 * maximising total Whisper cost. Connectivity is approximated by tier presence:
 * the tree is rooted at tier 1 (you can only unlock a perk adjacent to an
 * unlocked one), so reaching tier T requires at least one unlocked perk in every
 * tier 1..T. Within that, each perk costs 1 token, so we take the priciest perk
 * per required tier (the floor) then fill the remaining tokens with the globally
 * priciest leftover perks. `forceCotf` pins Center of the Forest into the set.
 */
function bestConnected(
  all: PathPerk[],
  budget: number,
  forceCotf: boolean,
): { sum: number; set: PathPerk[] } {
  const maxTier = Math.max(...all.map((p) => p.tier));
  let bestSum = 0;
  let bestSet: PathPerk[] = [];
  const topStart = forceCotf ? 5 : 1; // CotF lives on tier 5
  for (let T = topStart; T <= maxTier; T++) {
    if (budget < T) continue; // need ≥1 perk in each of tiers 1..T
    const pool = all.filter((p) => p.tier <= T);
    const chosen = new Set<string>();
    let sum = 0;
    let feasible = true;
    for (let t = 1; t <= T; t++) {
      const inTier = pool.filter((p) => p.tier === t);
      if (inTier.length === 0) {
        feasible = false;
        break;
      }
      const cotf = inTier.find((p) => p.id === COTF_ID);
      const pick =
        forceCotf && t === 5 && cotf
          ? cotf
          : inTier.reduce((a, b) => (b.cost > a.cost ? b : a));
      chosen.add(pick.id);
      sum += pick.cost;
    }
    if (!feasible) continue;
    const remaining = budget - chosen.size;
    const rest = pool
      .filter((p) => !chosen.has(p.id))
      .sort((a, b) => b.cost - a.cost)
      .slice(0, Math.max(0, remaining));
    for (const p of rest) {
      chosen.add(p.id);
      sum += p.cost;
    }
    if (sum > bestSum) {
      bestSum = sum;
      bestSet = pool.filter((p) => chosen.has(p.id));
    }
  }
  return { sum: bestSum, set: bestSet };
}

/**
 * The single most whisper-expensive tree you can actually build, capped by the
 * 15-token maximum. Every perk node costs 1 token and the tree is connected from
 * tier 1, so you must unlock up through the tiers (see `bestConnected`). Two of
 * the 15 tokens come from Center of the Forest, so the choice is:
 *  - skip Center → only 13 tokens → 13 perks, or
 *  - build Center → the full 15 tokens → 15 perks (Center is one of them).
 * We return whichever costs more Whispers. `tokenBudget` is 13 or 15 accordingly.
 */
export function hotfMostCostlyPath(): {
  total: WhisperTotals;
  perkCount: number;
  tokenBudget: number;
  cotfBonus: boolean;
  perks: PathPerk[];
} {
  const all: PathPerk[] = hotfPerks.map((p) => ({
    id: p.id,
    name: p.name,
    tier: p.tier,
    cost: hotfTotalCost(p, p.maxLevel) ?? 0,
  }));

  const plain = bestConnected(all, MAX_TREE_TOKENS, false); // 13 perks, no Center
  const withCotf = bestConnected(all, MAX_TOKENS, true); // 15 perks incl. Center
  // Compared on combined magnitude: this picks which SHAPE of tree is the most
  // expensive to build, which is a sorting question, not a spendable amount.
  // The figure actually reported to the player stays split by currency below.
  const useCotf = withCotf.sum > plain.sum;
  const chosen = useCotf ? withCotf : plain;
  const perks = [...chosen.set].sort((a, b) => b.cost - a.cost);

  const total: WhisperTotals = { forest: 0, desert: 0 };
  for (const p of perks) total[perkCurrency(p.tier)] += p.cost;

  return {
    total,
    perkCount: perks.length,
    tokenBudget: useCotf ? MAX_TOKENS : MAX_TREE_TOKENS,
    cotfBonus: useCotf,
    perks,
  };
}

/**
 * Whispers a player has already sunk into the tree: Σ cost-to-reach-current-level
 * per perk, split by currency. Undocumented perks are skipped and counted.
 * `perkLevels` maps perk id → current level.
 */
export function hotfInvested(
  perkLevels: Record<string, number>,
): { invested: WhisperTotals; unknownPerks: number } {
  const invested: WhisperTotals = { forest: 0, desert: 0 };
  let unknownPerks = 0;
  for (const perk of hotfPerks) {
    const cur = hotfTotalCost(
      perk,
      Math.min(perkLevels[perk.id] ?? 0, perk.maxLevel),
    );
    if (cur === null) {
      unknownPerks++;
      continue;
    }
    invested[perkCurrency(perk.tier)] += cur;
  }
  return { invested, unknownPerks };
}

/**
 * Whispers still needed to fully max the tree from a player's CURRENT perk
 * levels: Σ (cost-to-max − already-invested) per perk, split by currency.
 * Undocumented perks are skipped and counted (every 0.27 perk lands here until
 * its cost curve is published). `perkLevels` maps perk id → current level.
 */
export function hotfRemainingToMax(
  perkLevels: Record<string, number>,
): { remaining: WhisperTotals; unknownPerks: number } {
  const remaining: WhisperTotals = { forest: 0, desert: 0 };
  let unknownPerks = 0;
  for (const perk of hotfPerks) {
    const max = hotfTotalCost(perk, perk.maxLevel);
    const cur = hotfTotalCost(
      perk,
      Math.min(perkLevels[perk.id] ?? 0, perk.maxLevel),
    );
    if (max === null || cur === null) {
      unknownPerks++;
      continue;
    }
    remaining[perkCurrency(perk.tier)] += Math.max(0, max - cur);
  }
  return { remaining, unknownPerks };
}

export const hotfPerks: HotfPerk[] = [
  // ── Tier 1 ────────────────────────────────────────────── Forest Whispers ──
  {
    id: "sweep",
    name: "Sweep",
    tier: 1,
    maxLevel: 50,
    cost: { kind: "power", exponent: 3 },
    bonusesAt: (l) => [{ stat: "sweep", amount: l }],
    effectText: "+1 Sweep per level.",
    ...sourced,
  },

  // ── Tier 2 ────────────────────────────────────────────── Forest Whispers ──
  {
    id: "damage_boost",
    name: "Damage Boost",
    tier: 2,
    maxLevel: 2,
    cost: { kind: "tokens" },
    effectText: "Your axe deals double Damage to creatures on Galatea for 10s.",
    ...sourced,
  },
  {
    id: "luck_of_the_forest",
    name: "Luck of the Forest",
    tier: 2, // 0.27: moved down from tier 3
    maxLevel: 40,
    cost: { kind: "power", exponent: 3.07 },
    effectText: "Tree Gifts grant +0.5% loot per level (max 20%).",
    ...sourced,
  },
  {
    id: "foraging_fortune",
    name: "Foraging Fortune",
    tier: 2,
    maxLevel: 50,
    cost: { kind: "power", exponent: 3.05 },
    bonusesAt: (l) => [{ stat: "foraging_fortune", amount: 3 * l }],
    effectText: "+3 Foraging Fortune per level.",
    ...sourced,
  },
  {
    id: "collector",
    name: "Collector",
    tier: 2, // 0.27: moved down from tier 4
    maxLevel: 50,
    cost: { kind: "power", exponent: 2.9 },
    effectText:
      "Berries and Island Resources have +2% chance per level (max 100%) to drop double.",
    ...sourced,
  },
  {
    id: "axe_toss",
    name: "Axe Toss",
    tier: 2,
    maxLevel: 2,
    cost: { kind: "tokens" },
    effectText: "Throwing your Axe has no Sweep penalty for 10s.",
    ...sourced,
  },

  // ── Tier 3 ────────────────────────────────────────────── Forest Whispers ──
  {
    id: "deep_waters",
    name: "Deep Waters",
    tier: 3, // 0.27: moved down from tier 4
    maxLevel: 50,
    cost: { kind: "power", exponent: 2.9 },
    effectText: "+1 Pressure Resistance per level.",
    ...sourced,
  },
  {
    id: "hunters_luck",
    name: "Hunter's Luck",
    tier: 3, // 0.27: moved down from tier 6
    maxLevel: 50,
    cost: { kind: "power", exponent: 3.2 },
    bonusesAt: (l) => [{ stat: "hunter_fortune", amount: l }],
    // 0.27 renamed the stat "Hunter Fortune" -> "Hunting Fortune".
    effectText: "+1 Hunting Fortune per level.",
    ...sourced,
  },
  {
    id: "galateas_might",
    name: "Galatea's Might",
    tier: 3, // 0.27: moved down from tier 6
    maxLevel: 50,
    cost: { kind: "power", exponent: 3.2 },
    effectText: "+0.5% per level Combat Stats on Galatea (max 25%).",
    ...sourced,
  },

  // ── Tier 4 ────────────────────────────────────────────── Desert Whispers ──
  {
    id: "lottery",
    name: "Lottery",
    tier: 4,
    maxLevel: 1,
    cost: { kind: "tokens" },
    // 0.27 changed this twice: added a Helix Fortune outcome, and converted the
    // percentage Sweep roll to a flat one ("+5% Sweep -> 10 Sweep").
    effectText:
      "Every SkyBlock Day, gain one random effect: +50 Fig Fortune, +50 Mangrove Fortune, +50 Helix Fortune, or +10 Sweep.",
    ...sourced027,
  },
  {
    id: "foraging_madness",
    name: "Foraging Madness",
    tier: 4,
    maxLevel: 1,
    cost: { kind: "tokens" },
    bonusesAt: () => [
      { stat: "sweep", amount: 10 },
      { stat: "foraging_fortune", amount: 50 },
    ],
    effectText: "+10 Sweep and +50 Foraging Fortune.",
    ...sourced,
  },
  {
    id: "iron_lungs",
    name: "Iron Lungs",
    tier: 4,
    maxLevel: 50, // inferred from the published "+1-50" range (1 per level)
    cost: { kind: "unknown" },
    effectText: "+1 Respiration per level (max 50).",
    ...sourced027,
  },
  {
    id: "250_gifts",
    name: "250 Gifts",
    tier: 4,
    maxLevel: 40,
    cost: { kind: "power", exponent: 3.07 },
    conditional: true,
    effectText:
      "First 250 Tree Gifts daily grant +1% loot per level (max 40%) plus 20 bonus Forest Whispers.",
    ...sourced,
  },
  {
    id: "daily_wishes",
    name: "Daily Wishes",
    tier: 4, // 0.27: moved up from tier 3
    maxLevel: 100,
    cost: { kind: "linear", base: 200, perLevel: 18 },
    effectText:
      "+400 to +40,000 Forest Whispers from the first log type cut daily.",
    ...sourced,
  },
  {
    id: "early_bird",
    name: "Early Bird",
    tier: 4,
    maxLevel: 1,
    cost: { kind: "tokens" },
    bonusesAt: () => [
      { stat: "sweep", amount: 20 },
      { stat: "foraging_fortune", amount: 100 },
    ],
    conditional: true,
    effectText: "+20 Sweep and +100 Foraging Fortune for first 250 trees cut daily.",
    ...sourced,
  },
  {
    id: "precision_cutting",
    name: "Precision Cutting",
    tier: 4,
    maxLevel: 1,
    cost: { kind: "tokens" },
    effectText:
      "A particle appears on every nearby tree. Cutting the marked log grants +10 Sweep on that hit.",
    ...sourced,
  },

  // ── Tier 5 ────────────────────────────────────────────── Desert Whispers ──
  {
    id: "tree_whisperer",
    name: "Tree Whisperer",
    tier: 5,
    maxLevel: 1,
    cost: { kind: "tokens" },
    effectText: "Tree Gifts give +200 Forest Whispers.",
    ...sourced,
  },
  {
    id: "center_of_the_forest",
    name: "Center of the Forest",
    tier: 5,
    maxLevel: 5,
    cost: { kind: "table", costs: [0, 50_000, 100_000, 200_000, 300_000] },
    // 0.27 replaced BOTH percentage-Sweep tiers: L2 "+5% Sweep" -> "+1 Axe
    // Ability Level", L4 "+10% Sweep" -> "+5 Tracking on Tree Gifts".
    effectText:
      "L1: +1 Axe Ability Level, +1 Token. L2: +1 Axe Ability Level. L3: +20 Whispers per Tree Gift, +2 per Fig/Mangrove Log. L4: +5 Tracking on Tree Gifts. L5: +1 Token of the Forest.",
    ...sourced027,
  },
  {
    id: "free_trial",
    name: "Free Trial",
    tier: 5,
    maxLevel: 1,
    cost: { kind: "unknown" },
    effectText:
      "The first Tree Gift you open each day contains a Basic Safari Ticket.",
    ...sourced027,
  },

  // ── Tier 6 ────────────────────────────────────────────── Desert Whispers ──
  {
    id: "homing_axe",
    name: "Homing Axe",
    tier: 6,
    maxLevel: 1,
    cost: { kind: "tokens" },
    effectText:
      "Your Throwing Axes gain permanent homing abilities towards trees on Galatea.",
    ...sourced,
  },
  {
    id: "forest_fisher",
    name: "Forest Fisher",
    tier: 6,
    maxLevel: 100, // inferred from the published "+0.1%-10%" range
    cost: { kind: "unknown" },
    effectText:
      "+0.1% Fishing Stats per level while on Foraging Islands (max 10%).",
    ...sourced027,
  },
  {
    id: "strength_boost",
    name: "Strength Boost",
    tier: 6, // 0.27: moved up from tier 2
    maxLevel: 50,
    cost: { kind: "power", exponent: 3.1 },
    bonusesAt: (l) => [{ stat: "strength", amount: 2 * l }],
    conditional: true,
    effectText: "+2 Strength per level while on Foraging Islands.",
    ...sourced,
  },
  {
    id: "starlyn_supreme",
    name: "Starlyn Supreme",
    tier: 6,
    maxLevel: 100, // inferred from "+0.2%-20%"; a live profile shows level 41
    cost: { kind: "unknown" },
    effectText: "+0.2% more points towards Starlyn Contests per level (max 20%).",
    ...sourced027,
  },
  {
    id: "speed_boost",
    name: "Speed Boost",
    tier: 6, // 0.27: moved up from tier 2
    maxLevel: 50,
    cost: { kind: "power", exponent: 3.1 },
    bonusesAt: (l) => [{ stat: "speed", amount: l }],
    effectText: "+1 Speed per level.",
    ...sourced,
  },
  {
    id: "efficient_forager",
    name: "Efficient Forager",
    tier: 6, // 0.27: moved up from tier 4
    maxLevel: 100,
    cost: { kind: "power", exponent: 2.6 },
    bonusesAt: (l) => [{ stat: "foraging_wisdom", amount: 5 + 0.1 * l }],
    effectText: "+5.1 to +15 Foraging Wisdom (5 + 0.1 per level).",
    ...sourced,
  },
  {
    id: "maniac_slicer",
    name: "Maniac Slicer",
    tier: 6,
    maxLevel: 2,
    cost: { kind: "tokens" },
    effectText:
      "Throwing your axe consumes all Mana; +1 Sweep per 100 Mana used for 15-20s.",
    ...sourced,
  },

  // ── Tier 7 ────────────────────────────────────────────── Desert Whispers ──
  {
    id: "half_empty",
    name: "Half Empty",
    tier: 7,
    maxLevel: 25,
    cost: { kind: "power", exponent: 4.1 },
    bonusesAt: (l) => [
      { stat: "foraging_fortune", amount: 2 * l },
      { stat: "sweep", amount: l },
    ],
    // Still conditional (needs a partner running Half Full), but 0.27 removed
    // the 16-block proximity requirement — it is now island-wide.
    conditional: true,
    effectText:
      "+2 Foraging Fortune and +1 Sweep per level while anywhere on the same island as a player with Half Full.",
    ...sourced027,
  },
  {
    id: "ricochet",
    name: "Ricochet",
    tier: 7,
    maxLevel: 10,
    cost: { kind: "power", exponent: 5.5 },
    effectText: "Your Axe has a 1-10% chance to bounce to a nearby tree when thrown.",
    ...sourced,
  },
  {
    id: "half_full",
    name: "Half Full",
    tier: 7,
    maxLevel: 25,
    cost: { kind: "power", exponent: 4.1 },
    bonusesAt: (l) => [
      { stat: "foraging_fortune", amount: 2 * l },
      { stat: "sweep", amount: l },
    ],
    conditional: true,
    effectText:
      "+2 Foraging Fortune and +1 Sweep per level while anywhere on the same island as a player with Half Empty.",
    ...sourced027,
  },

  // ── Tier 8 (new in 0.27) ──────────────────────────────── Desert Whispers ──
  {
    id: "monster_hunter",
    name: "Monster Hunter",
    tier: 8, // 0.27: moved up from tier 5
    maxLevel: 1,
    cost: { kind: "tokens" },
    // ⚠️ This file previously read "+40" from the same wiki page on 2026-07-17;
    // the 2026-08-06 read says +20. Display text only, no stat math depends on
    // it, but the discrepancy is unresolved — see the project's data-sourcing notes.
    effectText: "Hunting a monster grants +20 extra Forest Whispers.",
    ...sourced027,
  },
  {
    id: "forest_speed",
    name: "Forest Speed",
    tier: 8, // 0.27: moved up from tier 6
    maxLevel: 50,
    cost: { kind: "power", exponent: 3.4 },
    effectText:
      "+0.2% per level of total Speed as Foraging Fortune and Sweep (capped at 500 Speed).",
    ...sourced,
  },
  {
    id: "essence_fortune",
    name: "Essence Fortune",
    tier: 8, // 0.27: moved up from tier 6
    maxLevel: 50,
    cost: { kind: "power", exponent: 3.2 },
    effectText: "+0.5% chance per level for Forest Essence to be double (max 25%).",
    ...sourced,
  },
  {
    id: "timber",
    name: "Timber",
    tier: 8,
    // 0.27.0.24 (2026-08-24) folded this perk into the new server-side
    // "Timber" STAT, alongside the Petalfall enchant and the Woodpecker
    // shard's Helix Timber attribute. The published range is +0.1-1 Timber
    // across 10 levels; 1 Timber = 1% chance to fell the whole tree on the
    // first melee cut. The old text said "+0.25% per level, max 2.5%".
    maxLevel: 10,
    cost: { kind: "unknown" },
    bonusesAt: (l) => [{ stat: "timber", amount: 0.1 * l }],
    effectText:
      "+0.1 Timber per level (max +1) — 1% chance per Timber to fell the entire tree on your first melee cut.",
    sourceUrl: "https://hypixelskyblock.minecraft.wiki/w/Timber",
    verifiedAt: "2026-08-29",
  },
  {
    id: "two_for_one",
    name: "Two-for-one",
    tier: 8,
    // maxLevel is GROUND TRUTH from live profile data (Tier 1): a maxed
    // profile runs `two_for_one: 100` in `skill_tree.nodes.foraging`
    // (a maxed profile, read 2026-08-07). An earlier revision guessed 10 by
    // analogy with Timber — wrong by 10×. The wiki publishes no upper bound,
    // so `sourceUrl` still points at the list page for the effect text; the
    // level cap itself came from the API, not from there.
    maxLevel: 100,
    cost: { kind: "unknown" },
    // Rescaled 2026-08-24: "Increased the scaling of 'Two-for-one' HOTF perk
    // from 0.1-10% -> 0.25% -> 25%" — a 2.5x buff across the whole track.
    effectText:
      "+0.25% chance per level to receive an extra Safari Ticket from contest rewards (max 25%).",
    sourceUrl: SRC,
    verifiedAt: "2026-08-29",
  },
  {
    id: "forest_strength",
    name: "Forest Strength",
    tier: 8, // 0.27: moved up from tier 6
    maxLevel: 50,
    cost: { kind: "power", exponent: 3.4 },
    effectText:
      "+0.1% per level of total Strength as Foraging Fortune and Sweep (capped at 1,000 Strength).",
    ...sourced,
  },
  {
    id: "beekeeper",
    name: "Beekeeper",
    tier: 8,
    maxLevel: 1,
    cost: { kind: "unknown" },
    effectText:
      "Every SkyBlock Day, gain a random Honeycomb effect (e.g. faster Honeyhive refills or doubled Honeycomb drops).",
    ...sourced027,
  },
];

export const hotfPerkById = (id: string) => hotfPerks.find((p) => p.id === id);

export const HOTF_MAX_TIER = 8;

/**
 * Grid position + icon per perk. Row 1 is the TOP of the rendered tree, so
 * `row = HOTF_MAX_TIER + 1 - tier`.
 *
 * Columns follow the left-to-right order published in the 0.27 patch notes.
 * The recommender treats two perks as connected when their Manhattan distance
 * is exactly 1 (see `recommender.ts`), so this grid must stay fully connected:
 * every row shares at least one column with the rows above and below it, and
 * perks within a row occupy consecutive columns.
 */
export const PERK_LAYOUT: Record<string, { row: number; col: number; icon: string }> = {
  // Tier 8 (Row 1) — new in 0.27
  monster_hunter: { row: 1, col: 2, icon: "ROTTEN_FLESH" },
  forest_speed: { row: 1, col: 3, icon: "SADDLE" },
  essence_fortune: { row: 1, col: 4, icon: "GLOWSTONE_DUST" },
  timber: { row: 1, col: 5, icon: "LOG" },
  two_for_one: { row: 1, col: 6, icon: "MAP" },
  forest_strength: { row: 1, col: 7, icon: "ANVIL" },
  beekeeper: { row: 1, col: 8, icon: "HONEYCOMB" },

  // Tier 7 (Row 2)
  half_empty: { row: 2, col: 4, icon: "BOWL" },
  ricochet: { row: 2, col: 5, icon: "ARROW" },
  half_full: { row: 2, col: 6, icon: "MUSHROOM_STEW" },

  // Tier 6 (Row 3)
  homing_axe: { row: 3, col: 2, icon: "IRON_AXE" },
  forest_fisher: { row: 3, col: 3, icon: "FISHING_ROD" },
  strength_boost: { row: 3, col: 4, icon: "REDSTONE" },
  starlyn_supreme: { row: 3, col: 5, icon: "GOLD_NUGGET" },
  speed_boost: { row: 3, col: 6, icon: "SUGAR" },
  efficient_forager: { row: 3, col: 7, icon: "BOOK" },
  maniac_slicer: { row: 3, col: 8, icon: "SHEARS" },

  // Tier 5 (Row 4)
  tree_whisperer: { row: 4, col: 4, icon: "CHORUS_FRUIT" },
  center_of_the_forest: { row: 4, col: 5, icon: "NETHER_STAR" },
  free_trial: { row: 4, col: 6, icon: "PAPER" },

  // Tier 4 (Row 5)
  lottery: { row: 5, col: 2, icon: "GOLDEN_CARROT" },
  foraging_madness: { row: 5, col: 3, icon: "FURNACE" },
  iron_lungs: { row: 5, col: 4, icon: "SPONGE" },
  "250_gifts": { row: 5, col: 5, icon: "CHEST" },
  daily_wishes: { row: 5, col: 6, icon: "WRITTEN_BOOK" },
  early_bird: { row: 5, col: 7, icon: "FEATHER" },
  precision_cutting: { row: 5, col: 8, icon: "COMPASS" },

  // Tier 3 (Row 6)
  deep_waters: { row: 6, col: 4, icon: "PRISMARINE_SHARD" },
  hunters_luck: { row: 6, col: 5, icon: "RABBIT_FOOT" },
  galateas_might: { row: 6, col: 6, icon: "OBSIDIAN" },

  // Tier 2 (Row 7)
  damage_boost: { row: 7, col: 3, icon: "IRON_SWORD" },
  luck_of_the_forest: { row: 7, col: 4, icon: "EMERALD" },
  foraging_fortune: { row: 7, col: 5, icon: "GOLD_INGOT" },
  collector: { row: 7, col: 6, icon: "HOPPER" },
  axe_toss: { row: 7, col: 7, icon: "DIAMOND_AXE" },

  // Tier 1 (Row 8)
  sweep: { row: 8, col: 5, icon: "GOLDEN_AXE" },
};
