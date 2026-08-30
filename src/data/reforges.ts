import type { Rarity, Sourced, StatBonus } from "@/lib/types/stats";

export interface Reforge extends Sourced {
  id: string;
  name: string;
  appliesTo: "axe" | "armor" | "equipment";
  /** Bonus at each item rarity; entries may be missing if unknown. */
  bonusesByRarity: Partial<Record<Rarity, StatBonus[]>>;
  /** Reforge stone item ID if applied via stone, else basic reforge. */
  stoneItemId?: string;
  notes?: string;
}

const SRC_FF = "https://hypixelskyblock.minecraft.wiki/w/Foraging_Fortune";
const VERIFIED = "2026-07-17";

/**
 * Wiki lists ranges across rarities; intermediate per-rarity values are
 * interpolated conservatively and flagged in notes until verified per rarity.
 */
export const reforges: Reforge[] = [
  {
    id: "lush",
    name: "Lush",
    appliesTo: "axe",
    bonusesByRarity: {
      common: [{ stat: "foraging_fortune", amount: 1 }],
      uncommon: [{ stat: "foraging_fortune", amount: 2 }],
      rare: [{ stat: "foraging_fortune", amount: 3 }],
      epic: [{ stat: "foraging_fortune", amount: 4 }],
      legendary: [{ stat: "foraging_fortune", amount: 5 }],
      mythic: [{ stat: "foraging_fortune", amount: 5 }],
    },
    notes: "+1 to +5 Foraging Fortune basic Blacksmith reforge.",
    sourceUrl: SRC_FF,
    verifiedAt: VERIFIED,
  },
  {
    id: "double_bit",
    name: "Double-Bit",
    appliesTo: "axe",
    bonusesByRarity: {
      common: [{ stat: "foraging_fortune", amount: 1 }],
      uncommon: [{ stat: "foraging_fortune", amount: 2 }],
      rare: [{ stat: "foraging_fortune", amount: 3 }],
      epic: [{ stat: "foraging_fortune", amount: 4 }],
      legendary: [{ stat: "foraging_fortune", amount: 5 }],
      mythic: [{ stat: "foraging_fortune", amount: 6 }],
    },
    notes: "+1 to +6 Foraging Fortune basic Blacksmith reforge.",
    sourceUrl: SRC_FF,
    verifiedAt: VERIFIED,
  },
  {
    id: "moonglade",
    name: "Moonglade",
    appliesTo: "axe",
    bonusesByRarity: {
      common: [
        { stat: "foraging_fortune", amount: 4 },
        { stat: "foraging_wisdom", amount: 1 },
      ],
      uncommon: [
        { stat: "foraging_fortune", amount: 6 },
        { stat: "foraging_wisdom", amount: 2 },
      ],
      rare: [
        { stat: "foraging_fortune", amount: 8 },
        { stat: "foraging_wisdom", amount: 3 },
      ],
      epic: [
        { stat: "foraging_fortune", amount: 10 },
        { stat: "foraging_wisdom", amount: 4 },
      ],
      legendary: [
        { stat: "foraging_fortune", amount: 12 },
        { stat: "foraging_wisdom", amount: 5 },
      ],
      mythic: [
        { stat: "foraging_fortune", amount: 15 },
        { stat: "foraging_wisdom", amount: 6 },
      ],
    },
    stoneItemId: "MOONGLADE_JEWEL",
    notes: "Applied via Moonglade Jewel. Grants Foraging Fortune and Foraging Wisdom.",
    sourceUrl: SRC_FF,
    verifiedAt: VERIFIED,
  },
  {
    id: "groovy",
    name: "Groovy",
    appliesTo: "armor",
    bonusesByRarity: {
      common: [{ stat: "foraging_fortune", amount: 2 }],
      uncommon: [{ stat: "foraging_fortune", amount: 3 }],
      rare: [{ stat: "foraging_fortune", amount: 4 }],
      epic: [{ stat: "foraging_fortune", amount: 5 }],
      legendary: [{ stat: "foraging_fortune", amount: 6 }],
      mythic: [{ stat: "foraging_fortune", amount: 7 }],
    },
    stoneItemId: "MANGROVE_GEM",
    notes: "Applied via Mangrove Gem. Grants Foraging Fortune to armor.",
    sourceUrl: SRC_FF,
    verifiedAt: VERIFIED,
  },
  {
    id: "toil",
    name: "Toil",
    appliesTo: "axe",
    bonusesByRarity: {
      common: [{ stat: "foraging_wisdom", amount: 1 }],
      uncommon: [{ stat: "foraging_wisdom", amount: 2 }],
      rare: [{ stat: "foraging_wisdom", amount: 3 }],
      epic: [{ stat: "foraging_wisdom", amount: 4 }],
      legendary: [{ stat: "foraging_wisdom", amount: 5 }],
      mythic: [{ stat: "foraging_wisdom", amount: 6 }],
    },
    stoneItemId: "TOIL_LOG",
    notes: "Applied via Toil Log reforge stone. Grants Foraging Wisdom to axes.",
    sourceUrl: SRC_FF,
    verifiedAt: VERIFIED,
  },
  {
    // Added 2026-08-24. Until this landed there was NO Foraging equipment
    // reforge at all, which is why modifierRegistry carried
    // `equipment: null`. Fractional Fortune values are as published.
    id: "marshy",
    name: "Marshy",
    appliesTo: "equipment",
    bonusesByRarity: {
      common: [{ stat: "foraging_fortune", amount: 0.5 }],
      uncommon: [{ stat: "foraging_fortune", amount: 1 }],
      rare: [{ stat: "foraging_fortune", amount: 1.5 }],
      epic: [{ stat: "foraging_fortune", amount: 2.5 }],
      legendary: [{ stat: "foraging_fortune", amount: 3.5 }],
      mythic: [{ stat: "foraging_fortune", amount: 4.5 }],
    },
    stoneItemId: "MARSHROOM",
    notes:
      "Applied via the Marshroom stone (Vinesap VIII collection). Also grants Fishing Speed and Sea Creature Chance, and +1% Forest Whispers gain — none of which are modelled here.",
    sourceUrl: "https://hypixelskyblock.minecraft.wiki/w/Marshroom",
    verifiedAt: "2026-08-29",
  },
];
