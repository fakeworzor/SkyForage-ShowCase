import type { Rarity, Sourced, StatBonus } from "@/lib/types/stats";

export interface ArmorSet extends Sourced {
  id: string;
  name: string;
  rarity: Rarity;
  /** Item IDs of the four pieces (helmet, chestplate, leggings, boots). */
  pieceItemIds: string[];
  bonusesPerPiece: StatBonus[];
  obtain: "bazaar" | "ah" | "npc" | "craft";
  tier: number;
}

const SRC_SWEEP = "https://hypixelskyblock.minecraft.wiki/w/Sweep";
const SRC_FF = "https://hypixelskyblock.minecraft.wiki/w/Foraging_Fortune";
const VERIFIED = "2026-07-17";

/** Tier 1 — `resources/skyblock/items`, read 2026-08-06 (game 0.27.0.6). */
const API_ITEMS = "https://api.hypixel.net/v2/resources/skyblock/items";
const VERIFIED_027 = "2026-08-06";
const fromApi = { sourceUrl: API_ITEMS, verifiedAt: VERIFIED_027 };

export const armorSets: ArmorSet[] = [
  {
    id: "park",
    name: "Park Armor",
    rarity: "common",
    pieceItemIds: [
      "PARK_HELMET",
      "PARK_CHESTPLATE",
      "PARK_LEGGINGS",
      "PARK_BOOTS",
    ],
    bonusesPerPiece: [{ stat: "foraging_fortune", amount: 6 }],
    obtain: "npc",
    tier: 1,
    sourceUrl: SRC_FF,
    verifiedAt: VERIFIED,
  },
  {
    id: "canopy",
    name: "Canopy Armor",
    rarity: "uncommon",
    pieceItemIds: [
      "CANOPY_HELMET",
      "CANOPY_CHESTPLATE",
      "CANOPY_LEGGINGS",
      "CANOPY_BOOTS",
    ],
    bonusesPerPiece: [{ stat: "sweep", amount: 6 }],
    obtain: "craft",
    tier: 2,
    sourceUrl: SRC_SWEEP,
    verifiedAt: VERIFIED,
  },
  {
    id: "fig",
    name: "Fig Armor",
    rarity: "rare",
    pieceItemIds: ["FIG_HELMET", "FIG_CHESTPLATE", "FIG_LEGGINGS", "FIG_BOOTS"],
    // Sweep was modelled at 6/piece; the items API reports 10/piece on all
    // four. Corrected 2026-08-06.
    bonusesPerPiece: [
      { stat: "foraging_fortune", amount: 30 },
      { stat: "sweep", amount: 10 },
    ],
    obtain: "craft",
    tier: 3,
    ...fromApi,
  },
  {
    id: "helix",
    name: "Helix Armor",
    rarity: "epic",
    // ⚠️ The item IDs are HELIX_ARMOR_*, NOT HELIX_* — confirmed against the
    // items API. Guessing the obvious pattern here would have produced four
    // items that never match a real profile.
    pieceItemIds: [
      "HELIX_ARMOR_HELMET",
      "HELIX_ARMOR_CHESTPLATE",
      "HELIX_ARMOR_LEGGINGS",
      "HELIX_ARMOR_BOOTS",
    ],
    // Foraging Fortune and Sweep are uniform across all four pieces, so the
    // per-piece model fits exactly. (Health/Defense differ per piece — 100/190/
    // 165/85 and 35/55/45/30 — but this site does not model combat stats.)
    bonusesPerPiece: [
      { stat: "foraging_fortune", amount: 45 },
      { stat: "sweep", amount: 20 },
    ],
    obtain: "craft",
    tier: 4,
    ...fromApi,
  },
];

/** Best-in-slot foraging armor — drives the unowned placeholder cards. */
export const BEST_ARMOR_SET_ID = "helix";
