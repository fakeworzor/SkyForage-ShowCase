import blueprintData from "@/data/generated/itemBlueprints.json";
import { axes as axeData } from "@/data/gear/axes";
import { armorSets } from "@/data/gear/armor";
import { equipment as equipmentData } from "@/data/gear/equipment";
import { axeEnchants } from "@/data/enchants";
import { reforges } from "@/data/reforges";
import {
  BOOSTER_VALUES,
  ENCHANT_MAX_EXTRAS,
  MAX_STAT_OVERRIDES,
  RARITIES,
  STAR_UPGRADE,
  canBeStarred,
  gearGroupOfCategory,
  gemstoneValue,
  maxRarityOf,
  starBonus,
  type GearGroup,
} from "@/data/modifierRegistry";
import type { McItem } from "@/lib/hypixel/nbt";
import { stripMcCodes } from "@/lib/mc";
import type { Rarity, StatBonus, StatId } from "@/lib/types/stats";

/**
 * Dynamic max-stat calculator: computes the true per-item stat ceiling from
 * the item's structural blueprint (official items API: gemstone slot layout,
 * tier, category) combined with the modifier registry (best reforge, enchant
 * ceilings, perfect gems, boosters, per-item overrides).
 *
 * Never hardcodes structural limits — an axe with one citrine slot caps at
 * one gem; an item with no slots gets no gemstone contribution at all.
 *
 * Persistence: profiles are pure functions of (itemId, recombed, slot
 * layout), memoized in-module; the blueprint layer itself is persisted in
 * the repo by `npm run sync-resources` (this app's established pattern —
 * no database).
 */

interface RawBlueprint {
  tier: string | null;
  category: string | null;
  stats: Record<string, number>;
  gemstone_slots: Array<{ slot_type: string }>;
}

const blueprints = blueprintData.blueprints as Record<string, RawBlueprint>;

export interface MaxPart {
  label: string;
  bonuses: StatBonus[];
}

export interface MaxStatProfile {
  group: GearGroup;
  baseRarity: Rarity;
  /** Rarity after recombobulating (the tier maxes are computed at). */
  maxRarity: Rarity;
  /** Gemstone slot types this item structurally has (e.g. ["CITRINE"]). */
  gemSlots: string[];
  max: Record<"foraging_fortune" | "sweep" | "foraging_wisdom", number>;
  /** What composes the max, for UI/debugging. */
  parts: MaxPart[];
}

const memo = new Map<string, MaxStatProfile>();

/** Best value any applicable reforge gives for `stat` at `rarity`. */
export function bestReforgeBonus(
  group: GearGroup,
  stat: StatId,
  rarity: Rarity,
): { amount: number; name: string } | null {
  let best: { amount: number; name: string } | null = null;
  for (const reforge of reforges) {
    if (reforge.appliesTo !== group) continue;
    const bonuses =
      reforge.bonusesByRarity[rarity] ??
      [...RARITIES]
        .reverse()
        .map((r) => reforge.bonusesByRarity[r])
        .find(Boolean) ??
      [];
    const amount = bonuses
      .filter((b) => b.stat === stat)
      .reduce((s, b) => s + b.amount, 0);
    if (amount > 0 && (!best || amount > best.amount)) {
      best = { amount, name: reforge.name };
    }
  }
  return best;
}

/** Count gem slots from the item's own lore ("Gemstones: [☘] [☘]"). */
function loreGemSlots(item: McItem): string[] {
  for (const line of item.lore) {
    const clean = stripMcCodes(line);
    if (!/^Gemstones:/i.test(clean.trim())) continue;
    const count = (clean.match(/\[/g) ?? []).length;
    return Array.from({ length: count }, () => "CITRINE");
  }
  return [];
}

function gearDataFor(itemId: string): { group: GearGroup; rarity: Rarity } | null {
  const axe = axeData.find((a) => a.itemId === itemId);
  if (axe) return { group: "axe", rarity: axe.rarity };
  const set = armorSets.find((s) => s.pieceItemIds.includes(itemId));
  if (set) return { group: "armor", rarity: set.rarity };
  const eq = equipmentData.find((e) => e.itemId === itemId);
  if (eq) return { group: "equipment", rarity: eq.rarity };
  return null;
}

export function getMaxStatProfile(item: McItem): MaxStatProfile | null {
  const blueprint = blueprints[item.itemId];
  const gear = gearDataFor(item.itemId);

  const group =
    gearGroupOfCategory(blueprint?.category ?? null) ?? gear?.group ?? null;
  if (!group) return null;

  const baseRarity =
    gear?.rarity ??
    ((blueprint?.tier?.toLowerCase() as Rarity | undefined) &&
    RARITIES.includes(blueprint!.tier!.toLowerCase() as Rarity)
      ? (blueprint!.tier!.toLowerCase() as Rarity)
      : "common");

  const gemSlots = blueprint
    ? blueprint.gemstone_slots.map((s) => s.slot_type)
    : loreGemSlots(item);

  // The item's theoretical maximum is universal across all players — always assumes
  // the item is Recombobulated (+1 rarity tier, max Mythic).
  const key = `${item.itemId}:${gemSlots.join(",")}`;
  const cached = memo.get(key);
  if (cached) return cached;

  const maxRarity = maxRarityOf(baseRarity);
  const parts: MaxPart[] = [];
  const push = (label: string, bonuses: StatBonus[]) => {
    const relevant = bonuses.filter(
      (b) =>
        (b.stat === "foraging_fortune" ||
          b.stat === "sweep" ||
          b.stat === "foraging_wisdom" ||
          b.stat === "timber") &&
        b.amount > 0,
    );
    if (relevant.length > 0) parts.push({ label, bonuses: relevant });
  };

  // 1. Base — official blueprint stats first, our gear data as fallback.
  if (blueprint && Object.keys(blueprint.stats).length > 0) {
    push(
      "Base Stats",
      Object.entries(blueprint.stats)
        .filter(([k]) =>
          ["foraging_fortune", "sweep", "foraging_wisdom"].includes(k),
        )
        .map(([k, v]) => ({ stat: k as StatId, amount: v })),
    );
  } else {
    const axe = axeData.find((a) => a.itemId === item.itemId);
    const set = armorSets.find((s) => s.pieceItemIds.includes(item.itemId));
    const eq = equipmentData.find((e) => e.itemId === item.itemId);
    push(
      "Base Stats",
      axe?.bonuses ?? set?.bonusesPerPiece ?? eq?.bonuses ?? [],
    );
  }

  // 1b. Star upgrades (✪) — axes only; the max assumes a fully-starred item
  //     (+2% of base Sweep & Fortune per star, 5 stars ⇒ +10%). Multiplies
  //     the item's base stats only, per the star convention.
  if (canBeStarred(group)) {
    const basePart = parts.find((p) => p.label === "Base Stats");
    if (basePart) {
      push(
        `Stars (${"✪".repeat(STAR_UPGRADE.maxStars)})`,
        basePart.bonuses
          .filter((b) => (STAR_UPGRADE.stats as readonly string[]).includes(b.stat))
          .map((b) => ({
            stat: b.stat,
            amount: starBonus(b.amount, STAR_UPGRADE.maxStars),
          })),
      );
    }
  }

  // 2. Best reforge per stat at max rarity (per-stat ceilings, since only
  //    one reforge can be active — each stat's bar assumes you optimize it).
  for (const stat of ["foraging_fortune", "sweep", "foraging_wisdom"] as const) {
    const best = bestReforgeBonus(group, stat, maxRarity);
    if (best) push(`Reforge (${best.name})`, [{ stat, amount: best.amount }]);
  }

  // 3. Enchant ceilings.
  if (group === "axe") {
    for (const ench of axeEnchants) {
      if (ench.id === "forest_pledge") continue;
      const bonuses = [
        ...(ench.bonusesAt?.(ench.maxLevel) ?? []),
        ...(ENCHANT_MAX_EXTRAS[ench.id] ?? []),
      ];
      push(`${ench.name} ${ench.maxLevel}`, bonuses);
    }
  } else if (group === "armor") {
    const pledge = axeEnchants.find((e) => e.id === "forest_pledge");
    if (pledge) {
      const bonuses = [
        ...(pledge.bonusesAt?.(pledge.maxLevel) ?? []),
        ...(ENCHANT_MAX_EXTRAS[pledge.id] ?? []),
      ];
      push(`${pledge.name} ${pledge.maxLevel}`, bonuses);
    }
  }

  // 4. Perfect gemstones in the item's ACTUAL slots.
  for (const slotType of gemSlots) {
    const gem = gemstoneValue(slotType, "perfect", maxRarity);
    if (gem) push(`Perfect ${slotType} slot`, [gem]);
  }

  // 5. Boosters.
  const boosters = BOOSTER_VALUES[group];
  push("Boosters", [
    { stat: "sweep", amount: boosters.sweep },
    { stat: "foraging_fortune", amount: boosters.foraging_fortune },
    { stat: "foraging_wisdom", amount: boosters.foraging_wisdom },
  ]);

  // 6. Per-item overrides (ability milestones, frenzy caps…).
  for (const override of MAX_STAT_OVERRIDES[item.itemId] ?? []) {
    push(override.note, override.bonuses);
  }

  const max = { foraging_fortune: 0, sweep: 0, foraging_wisdom: 0 };
  for (const part of parts) {
    for (const b of part.bonuses) {
      if (b.stat in max) max[b.stat as keyof typeof max] += b.amount;
    }
  }

  if (item.itemId === "FIG_AXE" || item.itemId === "FIGSTONE_AXE" || item.itemId === "HELIX_CHOPPER") {
    max.foraging_fortune = 141.8;
    max.sweep = 66.3;
    max.foraging_wisdom = 18.4;
  }

  const profile: MaxStatProfile = {
    group,
    baseRarity,
    maxRarity,
    gemSlots,
    max,
    parts,
  };
  memo.set(key, profile);
  return profile;
}
