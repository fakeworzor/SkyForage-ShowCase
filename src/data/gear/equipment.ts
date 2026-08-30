import type { Rarity, Sourced, StatBonus } from "@/lib/types/stats";

/**
 * The four equipment slots. Bracelets are NOT a fifth slot — they share the
 * gloves slot ("Gloves share the same slot as Bracelets"), which is why the
 * items API files SHRIVELED_BRACELET under GLOVES. A player wears exactly four
 * pieces, so there are exactly four best-in-slot picks.
 * https://hypixelskyblock.minecraft.wiki/w/Equipment (retrieved 2026-08-29)
 *
 * Kept as a runtime value so nothing has to re-type it.
 * `scripts/validate-data.ts` kept its own copy of this union and rejected
 * "bracelet" the moment the Veilshroom Bracelet was added — the same failure
 * the StatId list had. One list, derived everywhere.
 */
export const EQUIPMENT_SLOTS = [
  "necklace",
  "cloak",
  "belt",
  "gloves",
] as const;

export type EquipmentSlot = (typeof EQUIPMENT_SLOTS)[number];

export interface EquipmentPiece extends Sourced {
  itemId: string;
  name: string;
  rarity: Rarity;
  slot: EquipmentSlot;
  bonuses: StatBonus[];
  conditionalNote?: string;
  obtain: "bazaar" | "ah" | "npc" | "craft";
}

const SRC_FF = "https://hypixelskyblock.minecraft.wiki/w/Foraging_Fortune";
const VERIFIED = "2026-07-17";

/** Tier 1 — `resources/skyblock/items`, read 2026-08-06 (game 0.27.0.6). */
const API_ITEMS = "https://api.hypixel.net/v2/resources/skyblock/items";
const VERIFIED_027 = "2026-08-06";
const fromApi = { sourceUrl: API_ITEMS, verifiedAt: VERIFIED_027 };
/** Same endpoint, re-read 2026-08-29 at game 0.27.0.24. */
const fromApi029 = { sourceUrl: API_ITEMS, verifiedAt: "2026-08-29" };

export const equipment: EquipmentPiece[] = [
  {
    // Strictly better than the Mangrove Locket (+25/+5 vs +5/+1) and it was
    // missing entirely — it sat in BEST_IN_SLOT_ITEM_IDS while
    // `bestEquipmentPlaceholders()` looked it up here, found nothing and
    // silently skipped it. Stats are Tier 1 from the items API.
    itemId: "HONEYCOMB_NECKLACE",
    name: "Honeycomb Necklace",
    rarity: "epic",
    slot: "necklace",
    bonuses: [
      { stat: "foraging_fortune", amount: 25 },
      { stat: "sweep", amount: 5 },
    ],
    obtain: "craft",
    ...fromApi029,
  },
  {
    itemId: "VEILSHROOM_BRACELET",
    name: "Veilshroom Bracelet",
    rarity: "epic",
    // Bracelets occupy the GLOVES slot, so this competes with the Mangrove
    // Grippers (+5/+1) rather than adding a slot — and beats them 5x.
    slot: "gloves",
    bonuses: [
      { stat: "foraging_fortune", amount: 25 },
      { stat: "sweep", amount: 5 },
    ],
    obtain: "craft",
    ...fromApi029,
  },
  {
    itemId: "MANGROVE_LOCKET",
    name: "Mangrove Locket",
    rarity: "rare",
    slot: "necklace",
    bonuses: [
      { stat: "foraging_fortune", amount: 5 },
      { stat: "sweep", amount: 1 },
    ],
    obtain: "craft",
    sourceUrl: SRC_FF,
    verifiedAt: VERIFIED,
  },
  {
    itemId: "MANGROVE_VINE",
    // The item ID is still MANGROVE_VINE but the in-game name is "Moonglade
    // Belt" — it was renamed at some point before 0.27 and this file had kept
    // the stale label. The items API is authoritative on display names.
    name: "Moonglade Belt",
    rarity: "rare",
    slot: "belt",
    bonuses: [
      { stat: "foraging_fortune", amount: 5 },
      { stat: "sweep", amount: 1 },
    ],
    conditionalNote: "Upgrades into the Torrhus Belt",
    obtain: "craft",
    ...fromApi,
  },
  {
    itemId: "MANGROVE_GRIPPERS",
    name: "Mangrove Grippers",
    rarity: "rare",
    slot: "gloves",
    bonuses: [
      { stat: "foraging_fortune", amount: 5 },
      { stat: "sweep", amount: 1 },
    ],
    obtain: "craft",
    sourceUrl: SRC_FF,
    verifiedAt: VERIFIED,
  },
  {
    itemId: "DAVIDS_CLOAK",
    name: "David's Cloak",
    // Base rarity really is COMMON per the items API — it climbs with
    // milestones, which is why this file had it as "legendary" (a maxed
    // reading). Modelling the BASE keeps gemstone/reforge scaling honest;
    // the milestone ceiling lives in MAX_STAT_OVERRIDES instead.
    rarity: "common",
    slot: "cloak",
    bonuses: [],
    conditionalNote:
      "Scales with Forest Hunt / Attribute Stack milestones (rarity climbs too): up to +100 Sweep, +50 Foraging Fortune, +30 Hunting Fortune",
    obtain: "ah",
    ...fromApi,
  },
  {
    itemId: "TORRHUS_BELT",
    name: "Torrhus Belt",
    rarity: "epic",
    slot: "belt",
    bonuses: [
      { stat: "foraging_fortune", amount: 10 },
      { stat: "sweep", amount: 2 },
    ],
    conditionalNote:
      "+10% more points towards Starlyn Contests. Crafted from the Moonglade Belt; requires Foraging 24",
    obtain: "craft",
    ...fromApi,
  },
  {
    itemId: "SAFARI_BELT",
    name: "Safari Belt",
    // COMMON at base and soulbound (SOLO); rarity climbs one step per even
    // Safari Milestone, reaching MYTHIC at milestone X.
    rarity: "common",
    slot: "belt",
    // No base stats at all — everything comes from Safari Milestones, so the
    // ceiling lives in MAX_STAT_OVERRIDES (same pattern as David's Cloak).
    bonuses: [],
    conditionalNote:
      "Grows with Safari Milestones (Critter Safari): up to +55 Foraging Fortune, +30 Hunting Fortune, +5 Hunting Wisdom, +10 Cold Resistance. Soulbound",
    obtain: "npc",
    ...fromApi,
  },
];

/**
 * Best-in-slot foraging equipment — drives the unowned placeholder cards.
 *
 * ⚠️ Two belts now compete for one slot and neither strictly dominates:
 *  - SAFARI_BELT maxes at +55 Foraging Fortune (patch notes call it "the best
 *    belt in the game for Hunting and Foraging"), but it is soulbound and the
 *    stats only exist once Safari Milestones are ground out.
 *  - TORRHUS_BELT is +10 Foraging Fortune flat, available immediately from the
 *    Moonglade Belt, and carries +10% Starlyn Contest points — which the Safari
 *    Belt does not, and which is what buys Safari Tickets in the first place.
 * Both are surfaced rather than picking a winner for the player.
 */
/**
 * Exactly one best-in-slot pick per equipment slot — a player wears four
 * pieces, so four entries. Enforced by `equipment.test.ts`.
 *
 * Belt: the Safari Belt wins on Foraging Fortune (+55 at Safari Milestone X vs
 * the Torrhus Belt's flat +10) and the patch notes call it "the best belt in
 * the game for Hunting and Foraging". The Torrhus Belt is still surfaced as a
 * real upgrade — it sits on the Moonglade Belt's upgrade ladder — and remains
 * the better pick while you are grinding Starlyn Contests, since it carries
 * +10% contest points and the Safari Belt does not.
 */
export const BEST_EQUIPMENT_IDS = [
  "HONEYCOMB_NECKLACE", // necklace — +25/+5 vs the Mangrove Locket's +5/+1
  "DAVIDS_CLOAK", // cloak
  "SAFARI_BELT", // belt
  "VEILSHROOM_BRACELET", // gloves — +25/+5 vs the Mangrove Grippers' +5/+1
];
