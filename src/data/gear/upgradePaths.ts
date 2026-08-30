import { displayName } from "./bestInSlot";
import { isAxeItemId, BEST_AXE_ID } from "./axes";
import { equipment as equipmentData, BEST_EQUIPMENT_IDS } from "./equipment";
import type { McItem } from "@/lib/hypixel/nbt";

export interface ItemUpgradeRelation {
  /** The item ID being upgraded from */
  fromItemId: string;
  /** The superior item ID being upgraded to */
  toItemId: string;
}

export const ITEM_UPGRADE_PATHS: ItemUpgradeRelation[] = [
  // Axes progression
  { fromItemId: "SERIOUSLY_DAMAGED_AXE", toItemId: "DECENT_AXE" },
  { fromItemId: "SPRUCE_AXE", toItemId: "FIG_AXE" },
  { fromItemId: "FIG_AXE", toItemId: "FIGSTONE_AXE" },
  { fromItemId: "DECENT_AXE", toItemId: "FIGSTONE_AXE" },
  { fromItemId: "TREECAPITATOR_AXE", toItemId: "HELIX_CHOPPER" },
  { fromItemId: "FIGSTONE_AXE", toItemId: "HELIX_CHOPPER" },

  // Armor sets progression (Helmet, Chestplate, Leggings, Boots)
  { fromItemId: "PARK_HELMET", toItemId: "CANOPY_HELMET" },
  { fromItemId: "CANOPY_HELMET", toItemId: "FIG_HELMET" },
  { fromItemId: "FIG_HELMET", toItemId: "HELIX_ARMOR_HELMET" },

  { fromItemId: "PARK_CHESTPLATE", toItemId: "CANOPY_CHESTPLATE" },
  { fromItemId: "CANOPY_CHESTPLATE", toItemId: "FIG_CHESTPLATE" },
  { fromItemId: "FIG_CHESTPLATE", toItemId: "HELIX_ARMOR_CHESTPLATE" },

  { fromItemId: "PARK_LEGGINGS", toItemId: "CANOPY_LEGGINGS" },
  { fromItemId: "CANOPY_LEGGINGS", toItemId: "FIG_LEGGINGS" },
  { fromItemId: "FIG_LEGGINGS", toItemId: "HELIX_ARMOR_LEGGINGS" },

  { fromItemId: "PARK_BOOTS", toItemId: "CANOPY_BOOTS" },
  { fromItemId: "CANOPY_BOOTS", toItemId: "FIG_BOOTS" },
  { fromItemId: "FIG_BOOTS", toItemId: "HELIX_ARMOR_BOOTS" },

  // Equipment progression
  { fromItemId: "MANGROVE_VINE", toItemId: "TORRHUS_BELT" },
];

/** Get direct next superior item upgrade for a given item ID */
export function getNextItemUpgrade(itemId: string): { toItemId: string; toItemName: string } | null {
  const match = ITEM_UPGRADE_PATHS.find((p) => p.fromItemId === itemId);
  if (!match) return null;
  return {
    toItemId: match.toItemId,
    toItemName: displayName(match.toItemId),
  };
}

/**
 * Every immediate predecessor of an item.
 *
 * The ladder branches — a Helix Chopper can be reached from either a
 * Treecapitator or a Figstone Axe — so this returns a list. It used to return
 * only `ITEM_UPGRADE_PATHS.find(...)`, the first table row, which meant a
 * player holding a Figstone Axe was told they had no path to a Helix Chopper
 * purely because the Treecapitator row was listed above it.
 */
export function getPreviousItemUpgrades(
  itemId: string,
): { fromItemId: string; fromItemName: string }[] {
  return ITEM_UPGRADE_PATHS.filter((p) => p.toItemId === itemId).map((p) => ({
    fromItemId: p.fromItemId,
    fromItemName: displayName(p.fromItemId),
  }));
}

/** First (arbitrary) immediate predecessor; prefer `getPreviousItemUpgrades`. */
export function getPreviousItemUpgrade(itemId: string): { fromItemId: string; fromItemName: string } | null {
  return getPreviousItemUpgrades(itemId)[0] ?? null;
}

/**
 * Every item this one can become, transitively, following the upgrade ladder
 * forwards. A Fig Hew returns [Figstone Axe, Helix Chopper].
 *
 * This is what makes an item's ceiling honest: a Figstone Splitter crafts into
 * a Helix Chopper, so the Fortune it can ultimately reach is the Chopper's,
 * not its own. Note the asymmetry with slots — a Mangrove Locket cannot become
 * a Honeycomb Necklace, so it keeps its own ceiling.
 */
export function getUpgradeTargets(itemId: string): string[] {
  const found: string[] = [];
  const seen = new Set<string>([itemId]);
  let frontier = [itemId];
  while (frontier.length > 0) {
    const next: string[] = [];
    for (const id of frontier) {
      for (const path of ITEM_UPGRADE_PATHS) {
        if (path.fromItemId !== id || seen.has(path.toItemId)) continue;
        seen.add(path.toItemId);
        found.push(path.toItemId);
        next.push(path.toItemId);
      }
    }
    frontier = next;
  }
  return found;
}

export interface OwnedPredecessor {
  fromItemId: string;
  fromItemName: string;
  /** Steps up the ladder — 1 is a direct predecessor. */
  depth: number;
}

/**
 * Every owned item anywhere up the upgrade chain, nearest first.
 *
 * Returns all of them rather than the first hit because the ladder branches and
 * both branches can be owned — a player holding a Treecapitator *and* a Figstone
 * Axe has two routes to a Helix Chopper, and which one is cheaper depends on
 * what each already has applied to it. The caller picks; this only enumerates.
 */
export function findOwnedInferiorItems(
  toItemId: string,
  ownedItemIds: Set<string>,
): OwnedPredecessor[] {
  const found: OwnedPredecessor[] = [];
  const seen = new Set<string>([toItemId]);
  let frontier = [toItemId];
  let depth = 0;
  while (frontier.length > 0) {
    depth++;
    const next: string[] = [];
    for (const id of frontier) {
      for (const prev of getPreviousItemUpgrades(id)) {
        if (seen.has(prev.fromItemId)) continue;
        seen.add(prev.fromItemId);
        if (ownedItemIds.has(prev.fromItemId)) found.push({ ...prev, depth });
        next.push(prev.fromItemId);
      }
    }
    frontier = next;
  }
  return found;
}

/** The nearest owned item up the upgrade chain, or null. */
export function findOwnedInferiorItem(
  toItemId: string,
  ownedItemIds: Set<string>,
): { fromItemId: string; fromItemName: string } | null {
  return findOwnedInferiorItems(toItemId, ownedItemIds)[0] ?? null;
}

export function getSlot(itemId: string): "helmet" | "chestplate" | "leggings" | "boots" | null {
  if (itemId.endsWith("HELMET") || itemId.endsWith("CAP") || itemId.endsWith("MASK")) return "helmet";
  if (itemId.endsWith("CHESTPLATE") || itemId.endsWith("MAIL")) return "chestplate";
  if (itemId.endsWith("LEGGINGS") || itemId.endsWith("TROUSERS")) return "leggings";
  if (itemId.endsWith("BOOTS") || itemId.endsWith("STRIDERS")) return "boots";
  return null;
}

const EQUIP_SLOT_BY_ID = new Map(
  equipmentData.map((e) => [e.itemId, e.slot === "necklace" ? "neck" : e.slot]),
);

export function getEquipSlot(itemId: string): string | null {
  return EQUIP_SLOT_BY_ID.get(itemId) ?? null;
}

export function getSlotBisItemId(itemId: string): string | null {
  if (isAxeItemId(itemId)) return BEST_AXE_ID;

  const armorSlot = getSlot(itemId);
  if (armorSlot === "helmet") return "HELIX_ARMOR_HELMET";
  if (armorSlot === "chestplate") return "HELIX_ARMOR_CHESTPLATE";
  if (armorSlot === "leggings") return "HELIX_ARMOR_LEGGINGS";
  if (armorSlot === "boots") return "HELIX_ARMOR_BOOTS";

  // Best-in-slot per equipment slot, resolved from the gear data rather than
  // repeated here: BEST_EQUIPMENT_IDS is the single list, and picking the
  // highest Foraging Fortune within a slot means adding a stronger piece to
  // equipment.ts is enough. The old hardcoding still named the Mangrove Locket
  // as the best necklace long after the Honeycomb Necklace (+25 vs +5) shipped.
  const eqSlot = getEquipSlot(itemId);
  if (eqSlot) {
    let best: { id: string; ff: number } | null = null;
    for (const id of BEST_EQUIPMENT_IDS) {
      const piece = equipmentData.find((e) => e.itemId === id);
      if (!piece) continue;
      const slot = piece.slot === "necklace" ? "neck" : piece.slot;
      if (slot !== eqSlot) continue;
      const ff =
        piece.bonuses.find((b) => b.stat === "foraging_fortune")?.amount ?? 0;
      if (!best || ff > best.ff) best = { id: piece.itemId, ff };
    }
    if (best) return best.id;
  }

  return null;
}

export function getSlotBisDummyItem(itemId: string): McItem | null {
  const bisId = getSlotBisItemId(itemId);
  if (!bisId) return null;
  return {
    itemId: bisId,
    count: 1,
    name: "",
    lore: [],
    enchantments: {},
    reforge: null,
    gems: {},
  };
}
