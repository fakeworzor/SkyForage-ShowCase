/**
 * Validates all hand-maintained game data in src/data/.
 * Run with: npm run validate-data (also part of the pre-verify checklist).
 */
import { z } from "zod";
import { trees } from "../src/data/trees";
import { hotfPerks, hotfLevelCost, hotfTotalCost } from "../src/data/hotf";
import { axes } from "../src/data/gear/axes";
import { armorSets } from "../src/data/gear/armor";
import { equipment } from "../src/data/gear/equipment";
import { axeEnchants } from "../src/data/enchants";
import { reforges } from "../src/data/reforges";
import { foragingPets } from "../src/data/pets";
import {
  attributeShards,
  SHARDS_TO_MAX,
  SHARD_LEVEL_COST,
} from "../src/data/shards";
import { foragingLevels, FORAGING_MAX_LEVEL } from "../src/data/xpTable";
import { STAT_LABELS } from "../src/lib/types/stats";
import { EQUIPMENT_SLOTS } from "../src/data/gear/equipment";

// Derived from STAT_LABELS rather than re-typed. This list was a hand-copied
// duplicate of the StatId union and immediately went stale when the "timber"
// stat was added in 0.27.0.24 — the validator rejected valid data. Deriving it
// means a new stat is accepted the moment it is declared in one place.
const statId = z.enum(Object.keys(STAT_LABELS) as [string, ...string[]]);
const bonus = z.object({ stat: statId, amount: z.number().finite() });
const sourced = z.object({
  sourceUrl: z.string().url(),
  verifiedAt: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
});
const rarity = z.enum([
  "common",
  "uncommon",
  "rare",
  "epic",
  "legendary",
  "mythic",
]);

let failures = 0;
function check(label: string, fn: () => void) {
  try {
    fn();
    console.log(`ok   ${label}`);
  } catch (err) {
    failures++;
    console.error(`FAIL ${label}`);
    console.error(err instanceof Error ? err.message : err);
  }
}

check("trees", () => {
  const schema = sourced.extend({
    id: z.string().min(1),
    name: z.string().min(1),
    island: z.enum(["the_park", "galatea"]),
    style: z.string().optional(),
    parts: z
      .array(z.object({ name: z.string(), toughness: z.number().min(0) }))
      .min(1),
    logItemId: z.string().min(1),
    collectionId: z.string().min(1),
    hasTreeGift: z.boolean(),
  });
  z.array(schema).min(1).parse(trees);
  const ids = new Set(trees.map((t) => t.id));
  if (ids.size !== trees.length) throw new Error("duplicate tree ids");
});

check("hotf perks", () => {
  const schema = sourced.extend({
    id: z.string().min(1),
    name: z.string().min(1),
    tier: z.number().int().min(1).max(8),
    maxLevel: z.number().int().min(1),
    effectText: z.string().min(1),
  });
  z.array(schema).min(1).parse(hotfPerks);
  const ids = new Set(hotfPerks.map((p) => p.id));
  if (ids.size !== hotfPerks.length) throw new Error("duplicate perk ids");
  for (const perk of hotfPerks) {
    for (let l = 1; l <= perk.maxLevel; l++) {
      const c = hotfLevelCost(perk, l);
      if (c !== null && (c < 0 || !Number.isFinite(c)))
        throw new Error(`${perk.id} level ${l} has invalid cost ${c}`);
    }
    if (perk.bonusesAt) z.array(bonus).parse(perk.bonusesAt(perk.maxLevel));
  }
  // Spot-check wiki-published totals for the cost formulas.
  const sweep = hotfPerks.find((p) => p.id === "sweep")!;
  const total = hotfTotalCost(sweep, 50);
  if (total !== 1_758_267)
    throw new Error(`sweep 1-50 total ${total}, wiki says 1,758,267`);
});

check("axes", () => {
  const schema = sourced.extend({
    itemId: z.string().regex(/^[A-Z0-9_]+$/),
    name: z.string().min(1),
    rarity,
    bonuses: z.array(bonus),
    tier: z.number().int().min(1),
  });
  z.array(schema).min(1).parse(axes);
});

check("armor", () => {
  const schema = sourced.extend({
    id: z.string(),
    pieceItemIds: z.array(z.string().regex(/^[A-Z0-9_]+$/)).length(4),
    bonusesPerPiece: z.array(bonus),
    rarity,
  });
  z.array(schema).min(1).parse(armorSets);
});

check("equipment", () => {
  const schema = sourced.extend({
    itemId: z.string().regex(/^[A-Z0-9_]+$/),
    slot: z.enum(EQUIPMENT_SLOTS),
    bonuses: z.array(bonus),
    rarity,
  });
  z.array(schema).min(1).parse(equipment);
});

check("enchants", () => {
  const schema = sourced.extend({
    id: z.string(),
    maxLevel: z.number().int().min(1),
    effectText: z.string().min(1),
  });
  z.array(schema).min(1).parse(axeEnchants);
  for (const e of axeEnchants) {
    if (e.bonusesAt) z.array(bonus).parse(e.bonusesAt(e.maxLevel));
  }
});

check("reforges", () => {
  const schema = sourced.extend({
    id: z.string(),
    appliesTo: z.enum(["axe", "armor", "equipment"]),
  });
  z.array(schema).min(1).parse(reforges);
  for (const r of reforges) {
    for (const bonuses of Object.values(r.bonusesByRarity)) {
      z.array(bonus).parse(bonuses);
    }
  }
});

check("pets", () => {
  const schema = sourced.extend({
    petType: z.string().regex(/^[A-Z0-9_]+$/),
    rarities: z.array(rarity).min(1),
    effectText: z.string().min(1),
  });
  z.array(schema).min(1).parse(foragingPets);
});

check("shards", () => {
  const schema = sourced.extend({
    attributeId: z.string(),
    maxLevel: z.number().int().min(1),
    effectText: z.string().min(1),
    shardId: z.string().regex(/^SHARD_[A-Z0-9_]+$/),
    shardName: z.string().min(1),
    rarity: z.enum(["common", "uncommon", "rare", "epic", "legendary"]),
    hunting: z.boolean(),
  });
  z.array(schema).min(1).parse(attributeShards);

  // Every attribute must render a non-empty in-game effect string at max level.
  for (const shard of attributeShards) {
    if (typeof shard.effectAt(shard.maxLevel) !== "string" || !shard.effectAt(shard.maxLevel)) {
      throw new Error(`shard ${shard.attributeId} effectAt() must return a string`);
    }
  }

  // Per-level shard costs must have 10 entries summing to the rarity's max.
  for (const rarity of Object.keys(SHARDS_TO_MAX) as (keyof typeof SHARDS_TO_MAX)[]) {
    const costs = SHARD_LEVEL_COST[rarity];
    if (costs.length !== 10) {
      throw new Error(`SHARD_LEVEL_COST.${rarity} must have 10 entries`);
    }
    const total = costs.reduce((s, n) => s + n, 0);
    if (total !== SHARDS_TO_MAX[rarity]) {
      throw new Error(
        `SHARD_LEVEL_COST.${rarity} sums to ${total}, expected ${SHARDS_TO_MAX[rarity]}`,
      );
    }
  }
});

check("xp table (generated)", () => {
  if (foragingLevels.length !== FORAGING_MAX_LEVEL)
    throw new Error("levels array length != max level");
  let prev = 0;
  for (const row of foragingLevels) {
    if (row.totalExpRequired <= prev)
      throw new Error(`non-monotonic XP at level ${row.level}`);
    prev = row.totalExpRequired;
  }
});

if (failures > 0) {
  console.error(`\n${failures} data file(s) failed validation`);
  process.exit(1);
}
console.log("\nAll game data valid.");
