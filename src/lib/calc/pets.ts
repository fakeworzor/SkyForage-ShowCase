import petData from "@/data/generated/petLevels.json";
import type { Rarity } from "@/lib/types/stats";

interface CustomLeveling {
  type?: number;
  pet_levels?: number[];
  max_level?: number;
}

const OFFSETS = petData.pet_rarity_offset as Record<string, number>;
const BASE_LEVELS = petData.pet_levels as number[];
const CUSTOM = petData.custom_pet_leveling as Record<string, CustomLeveling>;

/**
 * Pet level from raw exp — the standard community algorithm (NEU/SkyCrypt):
 * walk the per-level XP deltas starting at the rarity's offset; "type 1"
 * custom pets (e.g. Jade Dragon) append extra deltas past level 100.
 */
export function petLevel(
  petType: string,
  tier: string,
  exp: number,
): {
  level: number;
  maxLevel: number;
  /** XP accumulated inside the current level. */
  xpIntoLevel: number;
  /** XP still needed for the next level; null at max. */
  xpToNext: number | null;
} {
  const offset = OFFSETS[tier.toUpperCase()] ?? 0;
  const custom = CUSTOM[petType.toUpperCase()];

  let deltas = BASE_LEVELS.slice(offset, offset + 99);
  let maxLevel = 100;
  if (custom?.type === 1 && custom.pet_levels) {
    deltas = deltas.concat(custom.pet_levels);
    maxLevel = custom.max_level ?? 100 + custom.pet_levels.length;
  } else if (custom?.max_level) {
    maxLevel = custom.max_level;
    deltas = deltas.slice(0, maxLevel - 1);
  }

  let level = 1;
  let remaining = exp;
  let i = 0;
  while (i < deltas.length && level < maxLevel && remaining >= deltas[i]) {
    remaining -= deltas[i];
    i++;
    level++;
  }
  const atMax = level >= maxLevel;
  return {
    level,
    maxLevel,
    xpIntoLevel: atMax ? 0 : remaining,
    xpToNext: atMax || i >= deltas.length ? null : deltas[i] - remaining,
  };
}

/** Pets sold as eggs that only hatch at level 100. */
const EGG_PETS = new Set(["JADE_DRAGON", "GOLDEN_DRAGON"]);

/** In-game display name — dragon eggs are shown as "<Pet> Egg" until level 100. */
export function isUnhatchedEgg(petType: string, level: number): boolean {
  return EGG_PETS.has(petType.toUpperCase()) && level < 100;
}

export function normalizeTier(tier: string): Rarity {
  const t = tier.toLowerCase();
  return (
    ["common", "uncommon", "rare", "epic", "legendary", "mythic"] as Rarity[]
  ).includes(t as Rarity)
    ? (t as Rarity)
    : "common";
}

export interface PetStatsProfile {
  foraging_fortune: number;
  sweep: number;
  foraging_wisdom: number;
}

export const PET_MAX_RARITY: Record<string, Rarity> = {
  MONKEY: "legendary",
  FROG: "mythic",
  SLOTH: "legendary",
  JADE_DRAGON: "legendary",
  OCELOT: "legendary",
  GIRAFFE: "legendary",
  LION: "legendary",
};

export function calculatePetStats(
  petType: string,
  tier: string,
  level: number,
  collectionLog: number,
  maxedPetsCount: number,
  otherSweep: number = 0,
  maxedAttributesCount: number = 0
): PetStatsProfile {
  const stats: PetStatsProfile = {
    foraging_fortune: 0,
    sweep: 0,
    foraging_wisdom: 0,
  };

  const typeUpper = petType.toUpperCase();
  const rarity = normalizeTier(tier);

  // Unhatched egg form grants no stats
  if (isUnhatchedEgg(petType, level)) {
    return stats;
  }

  // 1. Monkey
  if (typeUpper === "MONKEY") {
    const mults: Record<Rarity, number> = {
      common: 0.1,
      uncommon: 0.15,
      rare: 0.2,
      epic: 0.45,
      legendary: 0.6,
      mythic: 0.6,
    };
    const factor = mults[rarity] ?? 0;
    stats.foraging_fortune = factor * level;
  }
  // 2. Frog
  else if (typeUpper === "FROG") {
    stats.sweep += 10;
  }
  // 3. Sloth
  else if (typeUpper === "SLOTH") {
    const mults: Record<Rarity, number> = {
      common: 0.05,
      uncommon: 0.1,
      rare: 0.15,
      epic: 0.2,
      legendary: 0.25,
      mythic: 0.25,
    };
    const factor = mults[rarity] ?? 0;
    stats.sweep += factor * level;
  }
  // 4. Ocelot
  else if (typeUpper === "OCELOT") {
    const mults: Record<Rarity, number> = {
      common: 0.1,
      uncommon: 0.15,
      rare: 0.2,
      epic: 0.25,
      legendary: 0.3,
      mythic: 0.3,
    };
    const factor = mults[rarity] ?? 0;
    stats.foraging_wisdom = factor * level;
  }
  // 4. Giraffe
  else if (typeUpper === "GIRAFFE") {
    stats.foraging_wisdom = Math.floor(level / 20);
  }
  // 5. Jade Dragon
  else if (typeUpper === "JADE_DRAGON") {
    // base: 25 + 0.25 * level
    stats.foraging_fortune += 25 + 0.25 * level;

    // Jade Scale: +15 Foraging Fortune and +4 Sweep per digit of Mangrove Collection
    const cappedColl = Math.min(collectionLog, 10000000);
    const digits = cappedColl > 0 ? String(cappedColl).length : 0;
    if (digits > 0) {
      stats.foraging_fortune += 15 * digits;
      stats.sweep += 4 * digits;
    }

    // Dragon's Pride: +1 Foraging Fortune per 5 Sweep (calculated from other sources + Jade Scale)
    const prideFortune = (otherSweep + stats.sweep) / 5;
    if (prideFortune > 0) {
      stats.foraging_fortune += Math.round(prideFortune * 10) / 10;
    }

    // Symbiosis: +4 Foraging Fortune for every other unique maxed-out Foraging pet you own
    const symbiosisBonus = maxedPetsCount * 4;
    if (symbiosisBonus > 0) {
      stats.foraging_fortune += symbiosisBonus;
    }

    // Apex Predator: Increases your total Sweep stat by 0.1% for every Maxed out Attribute you unlocked
    const apexPredatorBonus = (otherSweep + stats.sweep) * (0.001 * maxedAttributesCount);
    if (apexPredatorBonus > 0) {
      stats.sweep += Math.round(apexPredatorBonus * 10) / 10;
    }
  }

  return stats;
}
