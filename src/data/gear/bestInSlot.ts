import type { Rarity } from "@/lib/types/stats";
import { axes, BEST_AXE_ID } from "./axes";
import { armorSets, BEST_ARMOR_SET_ID } from "./armor";
import { equipment, BEST_EQUIPMENT_IDS } from "./equipment";
import itemBlueprints from "@/data/generated/itemBlueprints.json";

/**
 * Best-in-slot placeholder items ("you don't own this yet") in ONE place.
 *
 * These used to be literal ID/name/rarity tables copy-pasted into both the
 * player gear page and the upgrade recommender. When 0.27 moved best-in-slot
 * to Helix gear both copies were wrong, and they could have drifted from each
 * other independently. Everything here is derived from the gear data files
 * plus the items API, so a data edit propagates everywhere.
 */

/** Minecraft colour code per rarity, for rendering placeholder names. */
export const MC_RARITY_CODE: Record<Rarity, string> = {
  common: "§f",
  uncommon: "§a",
  rare: "§9",
  epic: "§5",
  legendary: "§6",
  mythic: "§d",
};

const BLUEPRINT_NAMES: Record<string, string> = Object.fromEntries(
  Object.entries(
    itemBlueprints.blueprints as Record<string, { name?: string | null }>,
  )
    .filter(([, bp]) => typeof bp.name === "string")
    .map(([id, bp]) => [id, bp.name as string]),
);

/** In-game display name from the items API (Tier 1), falling back to the ID. */
export function displayName(itemId: string): string {
  return BLUEPRINT_NAMES[itemId] ?? itemId;
}

/** Minimal shape of a placeholder item — structurally an McItem. */
export interface PlaceholderItem {
  itemId: string;
  count: number;
  name: string;
  lore: string[];
  enchantments: Record<string, number>;
  reforge: null;
  gems: Record<string, string>;
}

export interface BestInSlotEntry {
  itemId: string;
  item: PlaceholderItem;
}

function make(
  itemId: string,
  name: string,
  rarity: Rarity,
  kindLabel: string,
  abilityNote?: string,
): BestInSlotEntry {
  return {
    itemId,
    item: {
      itemId,
      count: 1,
      name: `${MC_RARITY_CODE[rarity]}${name}`,
      lore: [`§8${kindLabel}`, ...(abilityNote ? [`§7${abilityNote}`] : [])],
      enchantments: {},
      reforge: null,
      gems: {},
    },
  };
}

/** Best-in-slot axe placeholder (one entry). */
export function bestAxePlaceholders(): BestInSlotEntry[] {
  const axe = axes.find((a) => a.itemId === BEST_AXE_ID);
  if (!axe) return [];
  return [
    make(
      axe.itemId,
      axe.name,
      axe.rarity,
      "Foraging Axe",
      axe.conditionalNote,
    ),
  ];
}

/** Best-in-slot armor placeholders (four pieces). */
export function bestArmorPlaceholders(): BestInSlotEntry[] {
  const set = armorSets.find((s) => s.id === BEST_ARMOR_SET_ID);
  if (!set) return [];
  return set.pieceItemIds.map((id) =>
    make(id, displayName(id), set.rarity, "Foraging Armor"),
  );
}

/** Best-in-slot equipment placeholders (one per slot; both belts included). */
export function bestEquipmentPlaceholders(): BestInSlotEntry[] {
  const out: BestInSlotEntry[] = [];
  for (const id of BEST_EQUIPMENT_IDS) {
    const piece = equipment.find((e) => e.itemId === id);
    if (!piece) continue;
    out.push(
      make(
        piece.itemId,
        piece.name,
        piece.rarity,
        "Foraging Equipment",
        piece.conditionalNote,
      ),
    );
  }
  return out;
}

/** Every best-in-slot placeholder, all three gear groups. */
export function allBestInSlotPlaceholders(): BestInSlotEntry[] {
  return [
    ...bestAxePlaceholders(),
    ...bestArmorPlaceholders(),
    ...bestEquipmentPlaceholders(),
  ];
}

/**
 * The ★ marker on the gear page.
 *
 * Derived from `allBestInSlotPlaceholders()`, never hand-listed. This was a
 * literal set that drifted the moment the equipment picks changed: it starred
 * six of one player's equipment pieces when a player can only wear four, because
 * it still carried both belts and both necklace/glove options alongside the
 * newer ones.
 */
const BEST_IN_SLOT_ITEM_IDS = new Set<string>(
  allBestInSlotPlaceholders().map((entry) => entry.itemId),
);

export function isBestInSlotItemId(itemId: string): boolean {
  return BEST_IN_SLOT_ITEM_IDS.has(itemId.toUpperCase());
}
