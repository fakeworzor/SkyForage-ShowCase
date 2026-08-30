import type { Rarity, Sourced, StatBonus } from "@/lib/types/stats";

export interface Axe extends Sourced {
  itemId: string;
  name: string;
  rarity: Rarity;
  bonuses: StatBonus[];
  /** Stats that only apply in a specific place (e.g. The Park). */
  conditionalNote?: string;
  obtain: "bazaar" | "ah" | "npc" | "craft" | "quest";
  /** Position in the upgrade ladder, ascending. */
  tier: number;
}

const SRC_FF = "https://hypixelskyblock.minecraft.wiki/w/Foraging_Fortune";
const VERIFIED = "2026-07-17";

/**
 * Base stats and rarities below are TIER 1 — read straight from
 * `api.hypixel.net/v2/resources/skyblock/items` on 2026-08-06 (game 0.27.0.6),
 * not from a wiki page. That sweep of the API corrected six values this file
 * had carried since 2026-07-17; see the project's data-sourcing notes → Correction changelog.
 *
 * ⚠️ The items API is inconsistent about stat-key casing — some entries use
 * `{"SWEEP": 24}`, others `{"sweep": 25}`. Always compare case-insensitively;
 * a case-sensitive read makes real stats look absent.
 */
const API_ITEMS = "https://api.hypixel.net/v2/resources/skyblock/items";
const VERIFIED_027 = "2026-08-06";
const fromApi = { sourceUrl: API_ITEMS, verifiedAt: VERIFIED_027 };

export const axes: Axe[] = [
  {
    itemId: "SERIOUSLY_DAMAGED_AXE",
    name: "Seriously Damaged Axe",
    rarity: "uncommon",
    bonuses: [
      { stat: "sweep", amount: 10 },
      { stat: "foraging_fortune", amount: 5 },
    ],
    obtain: "quest",
    tier: 1,
    ...fromApi,
  },
  {
    itemId: "SPRUCE_AXE",
    name: "Spruce Axe",
    rarity: "uncommon",
    bonuses: [],
    conditionalNote: "Spruce wood cutting ability: grants bonus in The Park",
    obtain: "craft",
    tier: 2,
    // Not present in the items API (checked 2026-08-06) — this entry is still
    // wiki-sourced and unverified against Tier 1. Treat with suspicion.
    sourceUrl: SRC_FF,
    verifiedAt: VERIFIED,
  },
  {
    itemId: "FIG_AXE",
    name: "Fig Hew",
    // 0.27 dropped this RARE → UNCOMMON. Rarity feeds gemstone scaling, so
    // this is not cosmetic.
    rarity: "uncommon",
    bonuses: [
      { stat: "sweep", amount: 15 },
      { stat: "foraging_fortune", amount: 20 },
      { stat: "strength", amount: 10 },
    ],
    conditionalNote: "Frenzy: +1 Sweep per 2,000 logs cut, up to +20",
    obtain: "craft",
    tier: 3,
    ...fromApi,
  },
  {
    itemId: "TREECAPITATOR_AXE",
    name: "Treecapitator",
    rarity: "epic",
    // Was modelled as having NO stats, which was simply wrong — and provably
    // so: the project's data-sourcing notes records a real in-game tooltip reading
    // "Sweep: +25.5" on an unmodified Treecapitator (= base 25 × the profile
    // 1.02 multiplier). The API agrees at 25.
    bonuses: [{ stat: "sweep", amount: 25 }],
    obtain: "ah",
    tier: 4,
    ...fromApi,
  },
  {
    itemId: "DECENT_AXE",
    name: "Decent Axe",
    rarity: "rare",
    bonuses: [
      { stat: "sweep", amount: 24 },
      { stat: "foraging_fortune", amount: 5 },
    ],
    obtain: "quest",
    tier: 4,
    ...fromApi,
  },
  {
    itemId: "FIGSTONE_AXE",
    name: "Figstone Splitter",
    // 0.27 dropped this EPIC → RARE. Because gemstone values are tabulated per
    // (quality × ITEM RARITY), this lowers every gemmed Figstone's ceiling —
    // e.g. Perfect Citrine 12 → 10 per slot.
    rarity: "rare",
    bonuses: [
      { stat: "sweep", amount: 25 },
      { stat: "foraging_fortune", amount: 35 },
      { stat: "strength", amount: 15 },
    ],
    conditionalNote: "Super Frenzy: +1 Sweep per 10,000 logs cut, up to +20",
    obtain: "craft",
    tier: 5,
    ...fromApi,
  },
  {
    itemId: "HELIX_CHOPPER",
    name: "Helix Chopper",
    rarity: "epic",
    bonuses: [
      { stat: "sweep", amount: 50 },
      { stat: "foraging_fortune", amount: 50 },
      { stat: "strength", amount: 25 },
    ],
    conditionalNote:
      "Helix Frenzy: +1 Sweep per 20,000 logs cut on Galatea, up to +40",
    obtain: "craft",
    tier: 6,
    ...fromApi,
  },
];

/** Best-in-slot foraging axe — drives the unowned placeholder card. */
export const BEST_AXE_ID = "HELIX_CHOPPER";

const AXE_ID_SET = new Set(axes.map((a) => a.itemId));

/**
 * Is this item ID a foraging axe?
 *
 * Known axes match by ID first, then a name-shape heuristic covers axes we
 * don't model. The heuristic ALONE is not enough: `HELIX_CHOPPER` contains
 * neither "_AXE" nor "AXE_", so the bare regex that used to be copy-pasted
 * across four files silently dropped the 0.27 best-in-slot axe. Keep this the
 * single definition.
 */
export function isAxeItemId(itemId: string): boolean {
  if (AXE_ID_SET.has(itemId)) return true;
  return /(_AXE|AXE_|TREECAPITATOR|CHOPPER)/.test(itemId);
}
