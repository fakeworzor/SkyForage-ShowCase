import type { ParsedMember, FoundGear } from "@/lib/hypixel/parse/profile";
import type { McItem } from "@/lib/hypixel/nbt";
import { axes as axeData, isAxeItemId } from "@/data/gear/axes";
import { equipment as equipmentData } from "@/data/gear/equipment";
import {
  bestAxePlaceholders,
  bestArmorPlaceholders,
  bestEquipmentPlaceholders,
} from "@/data/gear/bestInSlot";
import { hotfPerks, MAX_TOKENS, MAX_TOKENS_SPENT, perkCurrency } from "@/data/hotf";
import {
  attributeShards,
  foragingAttributeShards,
  attributeLevel,
} from "@/data/shards";
import { getItemStats } from "@/lib/calc/itemStats";
import { getMaxStatProfile } from "@/lib/engine/maxStats";
import { petLevel, calculatePetStats } from "@/lib/calc/pets";
import {
  FORAGING_MAX_XP,
  FORAGING_MAX_LEVEL,
  foragingLevels,
  skillLevelFromXp,
} from "@/data/xpTable";

/**
 * ═══════════════════════════════════════════════════════════════════════════
 *  Foraging Progression Weight
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * A "how close am I to maxed" metric, NOT a leaderboard ranking.
 *
 * The one rule that makes it meaningful: **every component's maximum must be
 * actually attainable.** If a ceiling can't be reached, the bar can never fill,
 * and a player who has genuinely finished the content is told they're at 73%.
 *
 * The rule has been broken six times so far. All six are fixed below and
 * regression-tested in weight.test.ts against real profiles:
 *
 *  1. **Attributes were scored against a hand-written list.** `maxAttrWeight`
 *     was hardcoded to 450 = "15 shards × 10 levels × 3" while the tracked
 *     array held 11 entries, so a player with everything maxed scored 73%.
 *     Fixed by deriving the count — and the array really was stale: 0.27 added
 *     four foraging attributes it never picked up. See FORAGING_ATTR_IDS.
 *
 *  2. **Whisper curves never reached their own maximum.** They were
 *     `150·(1−e^(−forest/15M))` and `250·(1−e^(−desert/45M))` — asymptotes.
 *     Reaching even 95% of the forest term needed ~45M Forest Whispers, but
 *     the entire forest half of the tree costs ~12.5M, so the term structurally
 *     capped near 56%. Desert behaved the same way.
 *
 *  3. **Fortune/Sweep divisors were magic numbers** (`/2.905`, `×1.042`) with
 *     no derivation. Whether 500 was reachable was pure luck, and both went
 *     stale the moment 0.27 changed the gear.
 *
 *  4. **Whispers were scored on `spent`, not earned.** Banked Whispers are
 *     grind you have already done, and the API's `spent` field is not
 *     trustworthy anyway — see the note in `maxWhisperSpend`.
 *
 *  5. **Skill XP ignored the unlocked level cap**, so a profile hard-capped at
 *     Foraging 54 with 173M XP banked scored a full 250/250. See `countableXp`.
 *
 *  6. **Tokens were over-budgeted at 100**, double-pricing the same tree
 *     progress the two Whisper components already score. Now 50.
 *
 * Everything below is derived from the game-data files instead, so it re-tunes
 * itself when the data does.
 */

// ---------------------------------------------------------------------------
// Curve
// ---------------------------------------------------------------------------

/**
 * Steepness of the saturating curve, calibrated against five real profiles
 * spanning fresh → maxed (see weight.test.ts). Fraction of the raw target on
 * the left, fraction of the weight awarded on the right:
 *
 *   k        10%    25%    50%    75%    90%   |  maxed   late-game   fresh
 *   1.5      18%    40%    68%    87%    95%   |   95%      70-76%     4-6%
 *   2.0 ←    21%    46%    73%    90%    97%   |   96%      73-78%     5-6%
 *   3.0      27%    56%    82%    94%    98%   |   98%      76-80%     6-8%
 *   4.6      37%    69%    91%    98%    99%   |   99%      80-83%     8-10%
 *
 * 2.0 keeps the curve front-loaded — late-game stat points genuinely cost far
 * more than early ones, so linear would badly misrepresent effort — while still
 * leaving ~20 points of real distance between a strong-but-unfinished player
 * and a finished one. 4.6 collapsed that gap: half the target scored 91%.
 */
export const WEIGHT_CURVE_K = 2.0;

/**
 * Saturating progress curve, normalised so that `x === target` gives EXACTLY
 * 1.0 and anything beyond clamps there.
 *
 * Keeps the front-loaded feel of the old exponential (early progress is worth
 * more per unit than late progress, which is true to how the grind feels)
 * without the fatal property that the maximum was unreachable.
 *
 * `k` controls how front-loaded it is. Calibrated against real profiles rather
 * than picked by feel — see WEIGHT_CURVE_K.
 */
export function saturating(x: number, target: number, k = WEIGHT_CURVE_K): number {
  if (target <= 0) return x > 0 ? 1 : 0;
  if (x <= 0) return 0;
  const norm = 1 - Math.exp(-k);
  return Math.min(1, (1 - Math.exp((-k * x) / target)) / norm);
}

/** Straight linear ratio, clamped to [0, 1]. */
export function linear(x: number, target: number): number {
  if (target <= 0) return x > 0 ? 1 : 0;
  return Math.max(0, Math.min(1, x / target));
}

// ---------------------------------------------------------------------------
// Data-derived ceilings
// ---------------------------------------------------------------------------

/**
 * The foraging attributes this metric scores — read from the shard data, never
 * hand-listed.
 *
 * This was a literal 11-entry array, which is how it silently went stale: 0.27
 * added Torrhus Mastery, Helix Collector, Helix Sharpening and Tree Lurker to
 * `shards.ts`, the array wasn't touched, and a player who had maxed all 15 was
 * scored out of 11. Deriving it means a shard added to the data is scored the
 * day it lands.
 */
export const FORAGING_ATTR_IDS: readonly string[] = foragingAttributeShards.map(
  (s) => s.attributeId,
);

/** Σ max level across every tracked foraging attribute. Derived, never guessed. */
export function maxAttributeLevels(): number {
  let total = 0;
  for (const id of FORAGING_ATTR_IDS) {
    const shard = attributeShards.find((s) => s.attributeId === id);
    if (shard) total += shard.maxLevel;
  }
  return total;
}

/**
 * Highest Foraging Fortune / Sweep a fully-maxed player can actually hold,
 * summed from the same data the rest of the site uses:
 *
 *   skill levels + best-in-slot gear at its computed ceiling + HOTF perks
 *   + maxed tracked attributes
 *
 * HOTF is **token-limited** — there are 37 perks and room for ~18 — so only the
 * highest-yielding perks that fit the budget are counted for each stat. Summing
 * all 37 would produce a ceiling no build can reach.
 */
export function maxStatCeilings(): { fortune: number; sweep: number } {
  // 1. Skill levels: +4 Foraging Fortune per level.
  let fortune = FORAGING_MAX_LEVEL * 4;
  let sweep = 0;

  // 2. Best-in-slot gear at its own computed maximum (blueprint × modifiers).
  for (const entry of [
    ...bestAxePlaceholders(),
    ...bestArmorPlaceholders(),
    ...bestEquipmentPlaceholders(),
  ]) {
    // Both belts are best-in-slot candidates but only one can be worn; count
    // the stronger so the ceiling stays achievable rather than double-counting.
    const profile = getMaxStatProfile(entry.item as McItem);
    if (!profile) continue;
    if (entry.itemId === "TORRHUS_BELT") continue; // Safari Belt is the stronger belt
    fortune += profile.max.foraging_fortune;
    sweep += profile.max.sweep;
  }

  // 3. HOTF perks, best-N-by-yield within the token budget (per stat).
  const perkYield = (stat: "foraging_fortune" | "sweep") =>
    hotfPerks
      .filter((p) => p.bonusesAt)
      .map((p) =>
        p
          .bonusesAt!(p.maxLevel)
          .filter((b) => b.stat === stat)
          .reduce((s, b) => s + b.amount, 0),
      )
      .filter((v) => v > 0)
      .sort((a, b) => b - a)
      .slice(0, MAX_TOKENS)
      .reduce((s, v) => s + v, 0);

  fortune += perkYield("foraging_fortune");
  sweep += perkYield("sweep");

  // 4. Attributes at max level — EVERY shard that grants Fortune or Sweep, not
  //    just the foraging-category list. The player's actual total is summed
  //    across all attributes, so the ceiling has to be too; scoping this to
  //    FORAGING_ATTR_IDS under-counted it by ~300 Fortune.
  for (const shard of attributeShards) {
    if (!shard.bonusesAt) continue;
    const bonuses = shard.bonusesAt(shard.maxLevel);
    fortune += bonuses
      .filter((b) => b.stat === "foraging_fortune")
      .reduce((s, b) => s + b.amount, 0);
    sweep += bonuses
      .filter((b) => b.stat === "sweep")
      .reduce((s, b) => s + b.amount, 0);
  }

  // 5. Best foraging pet at its own ceiling. Omitting this was the single
  //    biggest hole — a level-200 Jade Dragon is worth ~305 Foraging Fortune
  //    on its own, more than the entire armor set.
  const petCeiling = calculatePetStats(
    "JADE_DRAGON",
    "LEGENDARY",
    JADE_DRAGON_MAX_LEVEL,
    JADE_DRAGON_COLLECTION_CAP,
    FORAGING_PET_COUNT, // every foraging pet maxed → full Symbiosis
    sweep, // Jade Dragon's Sweep perk scales off your other Sweep
    maxAttributeCount(),
  );
  fortune += petCeiling.foraging_fortune;
  sweep += petCeiling.sweep;

  // 6. Tree Gift milestones: 7 tiers per tree, Fig ×1 + Mangrove ×2 Sweep.
  sweep += TREE_GIFT_MAX_TIER * 1 + TREE_GIFT_MAX_TIER * 2;

  return { fortune: Math.round(fortune), sweep: Math.round(sweep) };
}

/** Jade Dragon caps at 200, not the usual 100. */
const JADE_DRAGON_MAX_LEVEL = 200;
/** Its Sweep perk stops scaling at a 10M Mangrove Log collection. */
const JADE_DRAGON_COLLECTION_CAP = 10_000_000;
/** Foraging pets that feed the Jade Dragon's Symbiosis perk. */
const FORAGING_PET_COUNT = 6;
/** Tree Gift milestones run I–VII per tree type. */
const TREE_GIFT_MAX_TIER = 7;

/** How many tracked foraging attributes exist (feeds Symbiosis). */
function maxAttributeCount(): number {
  return FORAGING_ATTR_IDS.length;
}

/**
 * Whispers a maxed tree costs, per currency — i.e. the point past which more
 * Whispers buy you nothing, which is the target the "Whispers earned"
 * components score against.
 *
 * ⚠️ This is a LOWER BOUND. Seven 0.27 perks have unpublished cost curves and
 * contribute 0 here, so the true cost is higher — a real maxed profile has
 * spent 42.5M Desert against a modelled ~30M. Under-stating the target makes
 * 100% *easier* to reach, which is the safe direction: it never tells a
 * finished player they're unfinished. The observed floor below guards it.
 */
export function maxWhisperSpend(): { forest: number; desert: number } {
  const out = { forest: 0, desert: 0 };
  const byCurrency = { forest: [] as number[], desert: [] as number[] };
  for (const perk of hotfPerks) {
    let total = 0;
    for (let l = 1; l <= perk.maxLevel; l++) {
      const c =
        perk.cost.kind === "power"
          ? l === 1
            ? 0
            : Math.floor((l + 1) ** perk.cost.exponent)
          : perk.cost.kind === "linear"
            ? l === 1
              ? 0
              : perk.cost.base + l * perk.cost.perLevel
            : perk.cost.kind === "table"
              ? (perk.cost.costs[l - 1] ?? 0)
              : 0;
      total += c;
    }
    if (total > 0) byCurrency[perkCurrency(perk.tier)].push(total);
  }
  // Token-limited: only the priciest MAX_TOKENS perks can be owned at once.
  for (const key of ["forest", "desert"] as const) {
    out[key] = byCurrency[key]
      .sort((a, b) => b - a)
      .slice(0, MAX_TOKENS)
      .reduce((s, v) => s + v, 0);
  }
  // Observed floor from real profiles (2026-08-07): the model must never claim
  // a target BELOW something a player has demonstrably already paid, or they'd
  // sit at 100% with the tree unfinished.
  //
  // ⚠️ The Forest figure is suspect as evidence. Two unrelated profiles at very
  // different stages of the tree (two unrelated late-game profiles) both report
  // `whispers.forest.1.spent === 8502079` to the digit, which no amount of
  // coincidence explains — that field does not mean what its name suggests. It
  // is kept only as an inert lower bound (the modelled cost is higher anyway)
  // and is one more reason the components score Whispers EARNED, not spent.
  // Desert's figure does vary per profile and is treated as real.
  return {
    forest: Math.max(out.forest, 8_502_079),
    desert: Math.max(out.desert, 42_476_264),
  };
}

// ---------------------------------------------------------------------------
// Best owned stats
// ---------------------------------------------------------------------------

/**
 * Best Foraging Fortune / Sweep the player actually owns, taking the strongest
 * item per slot across every container (not just what's equipped).
 */
export function calculateBestOwnedGearStats(
  member: ParsedMember,
  hotfSweep: number,
) {
  const items = (member.foundGear ?? []).map((g: FoundGear) => g.item);

  // Axe — the single best one, scored by ladder tier then raw stats.
  const allAxes = [...items.filter((i) => isAxeItemId(i.itemId)), ...(member.axes ?? [])];
  let activeAxe: McItem | null = null;
  let bestScore = -1;
  for (const item of allAxes) {
    const data = axeData.find((a) => a.itemId === item.itemId);
    const score = data
      ? data.tier * 1000 + data.bonuses.reduce((s, b) => s + b.amount, 0)
      : 0;
    if (score > bestScore) {
      bestScore = score;
      activeAxe = item;
    }
  }
  let bestAxeFortune = 0;
  let bestAxeSweep = 0;
  if (activeAxe) {
    const stats = getItemStats(activeAxe);
    bestAxeFortune = stats.current.foraging_fortune;
    bestAxeSweep = stats.current.sweep;
  }

  // Armor — best per slot.
  let bestArmorFortune = 0;
  let bestArmorSweep = 0;
  for (const slot of ["HELMET", "CHESTPLATE", "LEGGINGS", "BOOTS"]) {
    let f = 0;
    let s = 0;
    for (const piece of items.filter((i) => i.itemId.includes(slot))) {
      const stats = getItemStats(piece);
      if (stats.current.foraging_fortune > f) f = stats.current.foraging_fortune;
      if (stats.current.sweep > s) s = stats.current.sweep;
    }
    bestArmorFortune += f;
    bestArmorSweep += s;
  }

  // Equipment — best per slot.
  let bestEqFortune = 0;
  let bestEqSweep = 0;
  // Derived from the gear data — a hardcoded list is how "bracelet" went
  // missing when 0.27 added the Veilshroom Bracelet (+25 Fortune).
  for (const eqSlot of new Set(equipmentData.map((e) => e.slot))) {
    let f = 0;
    let s = 0;
    const owned = items.filter(
      (i) => equipmentData.find((e) => e.itemId === i.itemId)?.slot === eqSlot,
    );
    for (const piece of owned) {
      const stats = getItemStats(piece);
      if (stats.current.foraging_fortune > f) f = stats.current.foraging_fortune;
      if (stats.current.sweep > s) s = stats.current.sweep;
    }
    bestEqFortune += f;
    bestEqSweep += s;
  }

  // Pets — the single best foraging pet, which needs context to evaluate.
  const petSpec: Record<string, { maxRarity: string; maxLevel: number }> = {
    MONKEY: { maxRarity: "LEGENDARY", maxLevel: 100 },
    OCELOT: { maxRarity: "LEGENDARY", maxLevel: 100 },
    FROG: { maxRarity: "MYTHIC", maxLevel: 100 },
    GIRAFFE: { maxRarity: "LEGENDARY", maxLevel: 100 },
    LION: { maxRarity: "LEGENDARY", maxLevel: 100 },
  };
  const maxedTypes = new Set<string>();
  for (const p of member.pets ?? []) {
    const spec = petSpec[p.type.toUpperCase()];
    if (!spec) continue;
    const info = petLevel(p.type, p.tier, p.exp ?? 0);
    if (info.level >= spec.maxLevel && p.tier.toUpperCase() === spec.maxRarity) {
      maxedTypes.add(p.type.toUpperCase());
    }
  }

  let maxedAttributesCount = 0;
  for (const id of FORAGING_ATTR_IDS) {
    const shard = attributeShards.find((s) => s.attributeId === id);
    if (!shard) continue;
    if (attributeLevel(shard.rarity, member.attributes?.[id] ?? 0) >= shard.maxLevel) {
      maxedAttributesCount++;
    }
  }

  const collectionLog = member.collections["MANGROVE_LOG"] ?? 0;
  const otherSweep = bestAxeSweep + bestArmorSweep + bestEqSweep + hotfSweep;
  let bestPetFortune = 0;
  let bestPetSweep = 0;
  for (const pet of member.pets ?? []) {
    const { level } = petLevel(pet.type, pet.tier, pet.exp ?? 0);
    const petStats = calculatePetStats(
      pet.type,
      pet.tier,
      level,
      collectionLog,
      maxedTypes.size,
      otherSweep,
      maxedAttributesCount,
    );
    if (petStats.foraging_fortune > bestPetFortune) bestPetFortune = petStats.foraging_fortune;
    if (petStats.sweep > bestPetSweep) bestPetSweep = petStats.sweep;
  }

  return {
    gearFortune: bestAxeFortune + bestArmorFortune + bestEqFortune + bestPetFortune,
    gearSweep: bestAxeSweep + bestArmorSweep + bestEqSweep + bestPetSweep,
  };
}

// ---------------------------------------------------------------------------
// The weight itself
// ---------------------------------------------------------------------------

export interface WeightComponent {
  id: string;
  label: string;
  /** Weight earned. */
  value: number;
  /** Weight available — attainable by construction. */
  max: number;
  /** Raw underlying quantity and its target, for the breakdown UI. */
  raw: number;
  rawTarget: number;
  hint: string;
}

export interface WeightBreakdown {
  components: WeightComponent[];
  total: number;
  max: number;
  pct: number;
}

/**
 * Component budgets. These are a design choice — how much of "being maxed"
 * each axis is worth — not a measurement, so they live in one visible table
 * instead of being scattered through the arithmetic.
 *
 * Chosen so no single axis can dominate: the old formula gave Skill XP 915 of
 * 2915 (31%) purely because the XP table's raw magnitude leaked into the
 * weight via `/100_000`.
 */
export const WEIGHT_BUDGET = {
  skillXp: 250,
  forestWhispers: 125,
  desertWhispers: 175,
  // Tokens are the least informative axis: a token count is a near-restatement
  // of tree progress, which the two Whisper components already price directly.
  // At 100 it was double-counting the same grind, so it carries half a share.
  tokens: 50,
  fortune: 250,
  sweep: 250,
  // Exactly 1 point per attribute level, derived so it stays that way. Was a
  // literal 150 for the 15 attributes that existed on 2026-08-07; 0.27.0.24
  // added a 16th (Helix Timber / Woodpecker Shard) and the literal silently
  // stopped being 1-per-level. 16 x 10 = 160 today.
  attributes: maxAttributeLevels(),
};

export const MAX_WEIGHT = Object.values(WEIGHT_BUDGET).reduce((s, v) => s + v, 0);

export interface WeightInputs {
  foragingXp: number | null;
  /**
   * Highest Foraging level this profile has actually UNLOCKED (log IX
   * collections + Starlyn milestones). XP earned past it is real but inert, so
   * it must not score — see `countableXp`.
   */
  foragingLevelCap?: number;
  /** Whispers EARNED lifetime, per pool — not whispers spent. */
  forestEarned: number;
  desertEarned: number;
  tokens: number;
  totalFortune: number;
  totalSweep: number;
  attrLevels: number;
}

/**
 * XP that counts toward the Skill XP component, clamped at the threshold of the
 * highest level the profile has unlocked.
 *
 * Foraging XP keeps accruing past your unlocked cap — one real profile is
 * sitting on 173M XP while hard-capped at level 54 — so scoring raw XP handed
 * that player a full 250/250 for a skill they cannot currently level. The
 * unlock is the wall, so the unlock is the ceiling.
 */
export function countableXp(rawXp: number, levelCap: number): number {
  const cap = Math.min(levelCap, FORAGING_MAX_LEVEL);
  const capRow = foragingLevels.find((r) => r.level === cap);
  return Math.min(rawXp, capRow?.totalExpRequired ?? FORAGING_MAX_XP);
}

/**
 * Gathers every weight input from a parsed profile.
 *
 * Whispers come from the API's lifetime `total` per pool — what the player has
 * EARNED, not what they've spent. Two reasons: spending lags earning (banked
 * Whispers are progress you've already ground for), and the `spent` field is
 * not trustworthy — see the note in `maxWhisperSpend`. Reconstructing the spend
 * from perk-levels × our cost curves is worse still, since seven 0.27 perks
 * have unpublished costs and the reconstruction under-counts Desert by ~12M.
 */
export function buildForagingWeight(member: ParsedMember): WeightBreakdown & {
  inputs: WeightInputs;
  gearFortune: number;
  gearSweep: number;
} {
  let hotfFortune = 0;
  let hotfSweep = 0;
  for (const [apiId, level] of Object.entries(member.hotf?.perks ?? {})) {
    const perk = hotfPerks.find((p) => p.id === apiId);
    if (!perk || level <= 0 || !perk.bonusesAt) continue;
    const bonuses = perk.bonusesAt(Math.min(level, perk.maxLevel));
    hotfFortune += bonuses
      .filter((b) => b.stat === "foraging_fortune")
      .reduce((s, b) => s + b.amount, 0);
    hotfSweep += bonuses
      .filter((b) => b.stat === "sweep")
      .reduce((s, b) => s + b.amount, 0);
  }

  const { gearFortune, gearSweep } = calculateBestOwnedGearStats(member, hotfSweep);

  let shardFortune = 0;
  let shardSweep = 0;
  for (const [apiId, shards] of Object.entries(member.attributes ?? {})) {
    const shard = attributeShards.find((s) => s.attributeId === apiId);
    if (!shard || shards <= 0 || !shard.bonusesAt) continue;
    const bonuses = shard.bonusesAt(
      Math.min(attributeLevel(shard.rarity, shards), shard.maxLevel),
    );
    shardFortune += bonuses
      .filter((b) => b.stat === "foraging_fortune")
      .reduce((s, b) => s + b.amount, 0);
    shardSweep += bonuses
      .filter((b) => b.stat === "sweep")
      .reduce((s, b) => s + b.amount, 0);
  }

  let attrLevels = 0;
  for (const id of FORAGING_ATTR_IDS) {
    const shard = attributeShards.find((s) => s.attributeId === id);
    if (shard) attrLevels += attributeLevel(shard.rarity, member.attributes?.[id] ?? 0);
  }

  // Same level the profile header shows — capped by what's actually unlocked,
  // so the +4 Fortune per level can't be claimed for levels not yet reached.
  const levelCap = member.foragingLevelCap ?? FORAGING_MAX_LEVEL;
  const level =
    member.foragingXp === null
      ? 0
      : skillLevelFromXp(foragingLevels, member.foragingXp, levelCap).level;

  const tg = member.treeGiftMilestones;
  const inputs: WeightInputs = {
    foragingXp: member.foragingXp,
    foragingLevelCap: levelCap,
    forestEarned: member.hotf?.whispers?.forest?.total ?? 0,
    desertEarned: member.hotf?.whispers?.desert?.total ?? 0,
    tokens: member.hotf?.tokens ?? 0,
    totalFortune: level * 4 + hotfFortune + gearFortune + shardFortune,
    totalSweep:
      hotfSweep + gearSweep + tg.fig * 1 + tg.mangrove * 2 + shardSweep,
    attrLevels,
  };

  return { ...computeForagingWeight(inputs), inputs, gearFortune, gearSweep };
}

export function computeForagingWeight(input: WeightInputs): WeightBreakdown {
  const ceil = maxStatCeilings();
  const whisperTarget = maxWhisperSpend();
  const attrTarget = maxAttributeLevels();

  const mk = (
    id: string,
    label: string,
    ratio: number,
    budget: number,
    raw: number,
    rawTarget: number,
    hint: string,
  ): WeightComponent => ({
    id,
    label,
    value: ratio * budget,
    max: budget,
    raw,
    rawTarget,
    hint,
  });

  const levelCap = input.foragingLevelCap ?? FORAGING_MAX_LEVEL;
  const xp = Math.min(
    FORAGING_MAX_XP,
    countableXp(input.foragingXp ?? 0, levelCap),
  );

  const components: WeightComponent[] = [
    mk(
      "skillXp",
      "Skill XP",
      linear(xp, FORAGING_MAX_XP),
      WEIGHT_BUDGET.skillXp,
      xp,
      FORAGING_MAX_XP,
      levelCap < FORAGING_MAX_LEVEL
        ? `Level cap ${levelCap}/${FORAGING_MAX_LEVEL} — XP past it doesn't count yet`
        : `Foraging ${FORAGING_MAX_LEVEL} caps this component`,
    ),
    mk(
      "forestWhispers",
      "Forest Whispers earned",
      saturating(input.forestEarned, whisperTarget.forest),
      WEIGHT_BUDGET.forestWhispers,
      input.forestEarned,
      whisperTarget.forest,
      "HOTF tiers 1-3, lifetime earned",
    ),
    mk(
      "desertWhispers",
      "Desert Whispers earned",
      saturating(input.desertEarned, whisperTarget.desert),
      WEIGHT_BUDGET.desertWhispers,
      input.desertEarned,
      whisperTarget.desert,
      "HOTF tiers 4-8, lifetime earned",
    ),
    mk(
      "tokens",
      "Tokens of the Forest",
      // Compared against tokens SPENT, not perk nodes — the API's
      // `tokens_spent.forest` is what `input.tokens` holds.
      linear(input.tokens, MAX_TOKENS_SPENT),
      WEIGHT_BUDGET.tokens,
      input.tokens,
      MAX_TOKENS_SPENT,
      "1 per unlocked perk node",
    ),
    mk(
      "fortune",
      "Foraging Fortune",
      saturating(input.totalFortune, ceil.fortune),
      WEIGHT_BUDGET.fortune,
      input.totalFortune,
      ceil.fortune,
      "skill + gear + HOTF + attributes",
    ),
    mk(
      "sweep",
      "Sweep",
      saturating(input.totalSweep, ceil.sweep),
      WEIGHT_BUDGET.sweep,
      input.totalSweep,
      ceil.sweep,
      "gear + HOTF + milestones + attributes",
    ),
    mk(
      "attributes",
      "Foraging attributes",
      linear(input.attrLevels, attrTarget),
      WEIGHT_BUDGET.attributes,
      input.attrLevels,
      attrTarget,
      `${FORAGING_ATTR_IDS.length} tracked attributes × 10 levels`,
    ),
  ];

  const total = components.reduce((s, c) => s + c.value, 0);
  return {
    components,
    total,
    max: MAX_WEIGHT,
    pct: Math.min(100, (total / MAX_WEIGHT) * 100),
  };
}
