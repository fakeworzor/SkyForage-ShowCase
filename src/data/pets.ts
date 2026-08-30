import type { Rarity, Sourced, StatBonus } from "@/lib/types/stats";

export interface ForagingPet extends Sourced {
  petType: string; // matches pets_data.pets[].type in the API
  name: string;
  rarities: Rarity[];
  /** Quantifiable stat bonuses at pet level `level` for `rarity` (best-known). */
  bonusesAt?: (level: number, rarity: Rarity) => StatBonus[];
  effectText: string;
  conditionalNote?: string;
}

const SRC_FF = "https://hypixelskyblock.minecraft.wiki/w/Foraging_Fortune";
const SRC_SWEEP = "https://hypixelskyblock.minecraft.wiki/w/Sweep";
const VERIFIED = "2026-07-17";

/** Pets shown on the Gear & Pets tab and synced for in-game lore templates. */
export const FORAGING_PET_TYPES = [
  "MONKEY",
  "FROG",
  "SLOTH",
  "JADE_DRAGON",
  "OCELOT",
  "GIRAFFE",
  "LION",
] as const;

export const foragingPets: ForagingPet[] = [
  {
    petType: "MONKEY",
    name: "Monkey",
    rarities: ["common", "uncommon", "rare", "epic", "legendary"],
    bonusesAt: (level, rarity) => {
      const mults: Record<Rarity, number> = {
        common: 0.1,
        uncommon: 0.15,
        rare: 0.2,
        epic: 0.45,
        legendary: 0.6,
        mythic: 0.6,
      };
      const factor = mults[rarity] ?? 0;
      return [{ stat: "foraging_fortune", amount: factor * level }];
    },
    effectText: "Up to +60 Foraging Fortune (Legendary), Sweep while in The Park.",
    conditionalNote: "Sweep bonus applies in The Park only",
    sourceUrl: SRC_FF,
    verifiedAt: VERIFIED,
  },

  {
    petType: "FROG",
    name: "Frog",
    rarities: ["epic", "legendary", "mythic"],
    // 0.27: "Added +10 Sweep as a base stat to the Frog Pet" — flat and
    // unconditional, so it belongs in bonusesAt rather than effectText.
    //
    // 2026-08-11 reworked this pet ("re-ordering its perks and revamping
    // 'Hunting Enjoyer'"). Confirmed against the live pet lore (Tier 1,
    // re-synced 2026-08-29): the Frog LOST its flat Foraging Fortune stat line
    // and its +30 Strength. Foraging Fortune now comes only from "Hop"
    // (20s after each jump) and "Happy Tree Friends" (scales with other Frog
    // Pets on the island, up to 10) — both situational, so neither is counted.
    // Sweep is unaffected, so the number we report does not change.
    bonusesAt: () => [{ stat: "sweep", amount: 10 }],
    effectText:
      "+10 Sweep base. Foraging Fortune is situational only — Hop (20s after jumping) and Happy Tree Friends (per other Frog Pet on the island, up to 10). Hunting Enjoyer now boosts Water Shard fishing odds on Foraging islands.",
    conditionalNote:
      "Foraging Fortune requires jumping (Hop) or other Frog Pets nearby",
    sourceUrl:
      "https://hypixel.net/threads/august-11-skyblock-patch-notes.6139155/",
    verifiedAt: "2026-08-29"
  },
  {
    petType: "SLOTH",
    name: "Sloth",
    rarities: ["common", "uncommon", "rare", "epic", "legendary"],
    bonusesAt: (level, rarity) => {
      // 0.27: Sloth Pet base Sweep buffed to +25 Sweep at Legendary Level 100
      const mults: Record<Rarity, number> = {
        common: 0.05,
        uncommon: 0.1,
        rare: 0.15,
        epic: 0.2,
        legendary: 0.25,
        mythic: 0.25,
      };
      const factor = mults[rarity] ?? 0;
      return [{ stat: "sweep", amount: Math.round(factor * level) }];
    },
    effectText:
      "Grants up to +25 Sweep (Legendary Lvl 100). Purchased from Miria's shop for Starlyn contests & axe-throwing buffs.",
    sourceUrl:
      "https://hypixel.net/threads/july-29-skyblock-0-27-release-candidate.6131044/",
    verifiedAt: "2026-08-06",
  },
  {
    petType: "JADE_DRAGON",
    name: "Jade Dragon",
    rarities: ["legendary"],
    bonusesAt: (level) => [
      { stat: "foraging_fortune", amount: 0.25 * level },
    ],
    effectText:
      "+25.25 to +50 base Foraging Fortune; +4 Sweep per digit of Mangrove Collection (max at 10M).",
    sourceUrl: SRC_SWEEP,
    verifiedAt: VERIFIED,
  },
  {
    petType: "OCELOT",
    name: "Ocelot",
    rarities: ["common", "uncommon", "rare", "epic", "legendary"],
    bonusesAt: (level, rarity) => {
      const mults: Record<Rarity, number> = {
        common: 0.1,
        uncommon: 0.15,
        rare: 0.2,
        epic: 0.25,
        legendary: 0.3,
        mythic: 0.3,
      };
      const factor = mults[rarity] ?? 0;
      return [{ stat: "foraging_wisdom", amount: factor * level }];
    },
    effectText: "Grants Foraging Wisdom (+0.3% per level up to +30% at level 100).",
    sourceUrl: "https://hypixelskyblock.minecraft.wiki/w/Ocelot_Pet",
    verifiedAt: VERIFIED,
  },
  {
    petType: "GIRAFFE",
    name: "Giraffe",
    rarities: ["common", "uncommon", "rare", "epic", "legendary"],
    effectText: "Grants Foraging Wisdom inside the Heart of the Forest (+1 Foraging Wisdom per 20 levels up to +5 at level 100).",
    sourceUrl: "https://hypixelskyblock.minecraft.wiki/w/Giraffe_Pet",
    verifiedAt: VERIFIED,
  },
  {
    petType: "LION",
    name: "Lion",
    rarities: ["common", "uncommon", "rare", "epic", "legendary"],
    effectText: "Categorized under Foraging skill; provides Combat stats but counts toward Symbiosis.",
    sourceUrl: "https://hypixelskyblock.minecraft.wiki/w/Lion_Pet",
    verifiedAt: VERIFIED,
  },
];
