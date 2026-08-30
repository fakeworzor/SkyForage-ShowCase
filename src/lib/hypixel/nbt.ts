import "server-only";
import { read } from "nbtify";
import * as pako from "pako";

export interface McItem {
  itemId: string;
  count: number;
  /** §-coded display name. */
  name: string;
  /** §-coded lore lines. */
  lore: string[];
  enchantments: Record<string, number>;
  reforge: string | null;
  recombed?: boolean;
  hasSweepBooster?: boolean;
  hasFortuneBooster?: boolean;
  hasWisdomBooster?: boolean;
  gems?: Record<string, string>;
  /** Star-upgrade level (✪), from Forest Essence / dungeon stars. */
  stars?: number;
  attributeMenuValue?: number;
}

interface SimplifiedSlot {
  Count?: number;
  tag?: {
    display?: { Name?: string; Lore?: string[] };
    ExtraAttributes?: {
      id?: string;
      modifier?: string;
      enchantments?: Record<string, number>;
      recombulatored?: number | boolean;
      upgrade_level?: number;
      dungeon_item_level?: number;
      sweep_booster?: number | boolean;
      foraging_fortune_booster?: number | boolean;
      fortune_booster?: number | boolean;
      foraging_wisdom_booster?: number | boolean;
      wisdom_booster?: number | boolean;
      boosters?: string[];
      gems?: Record<string, string>;
      attributeMenuValue?: number;
    };
  };
}

/** Decode a base64(gzip(NBT)) inventory blob into items (empty slots skipped). */
/**
 * Enchantment levels as PLAIN numbers.
 *
 * nbtify hands back tagged wrappers (`Int32`), not primitives. Arithmetic
 * coerces them silently, so this went unnoticed for a long time — but `===`
 * against a number is false, and React refuses to serialize them across the
 * server/client boundary ("Only plain objects... can be passed to Client
 * Components"), which is what finally surfaced it: a bar whose `current` came
 * straight from an enchant level crashed the whole card.
 *
 * Normalising here means every consumer downstream gets a real number.
 */
function toPlainLevels(
  raw: Record<string, number> | undefined,
): Record<string, number> {
  const out: Record<string, number> = {};
  for (const [id, level] of Object.entries(raw ?? {})) {
    const n = Number(level);
    if (Number.isFinite(n)) out[id] = n;
  }
  return out;
}

export async function decodeInventory(base64Data: string): Promise<McItem[]> {
  const buffer = Buffer.from(base64Data, "base64");
  const decompressed = pako.ungzip(buffer);
  const nbtData = await read(decompressed);
  const simplified = nbtData.data as
    | { i?: SimplifiedSlot[] }
    | SimplifiedSlot;
  // Inventories wrap slots in an "i" list; single-item blobs (loadout
  // armor/equipment slots) are the slot compound directly.
  const slots =
    "i" in simplified && simplified.i
      ? simplified.i
      : "tag" in simplified
        ? [simplified as SimplifiedSlot]
        : [];

  const items: McItem[] = [];
  for (const slot of slots) {
    const extra = slot?.tag?.ExtraAttributes;
    if (!extra?.id) continue;
    items.push({
      itemId: extra.id,
      count: slot.Count ?? 1,
      name: slot.tag?.display?.Name ?? extra.id,
      lore: slot.tag?.display?.Lore ?? [],
      enchantments: toPlainLevels(extra.enchantments),
      reforge: extra.modifier ?? null,
      recombed: extra.recombulatored === 1 || extra.recombulatored === true || false,
      hasSweepBooster:
        extra.sweep_booster === 1 ||
        extra.sweep_booster === true ||
        (Array.isArray(extra.boosters) && extra.boosters.includes("sweep")) ||
        false,
      hasFortuneBooster:
        extra.foraging_fortune_booster === 1 ||
        extra.foraging_fortune_booster === true ||
        extra.fortune_booster === 1 ||
        extra.fortune_booster === true ||
        (Array.isArray(extra.boosters) &&
          (extra.boosters.includes("foraging_fortune") ||
            extra.boosters.includes("fortune"))) ||
        false,
      hasWisdomBooster:
        extra.foraging_wisdom_booster === 1 ||
        extra.foraging_wisdom_booster === true ||
        extra.wisdom_booster === 1 ||
        extra.wisdom_booster === true ||
        (Array.isArray(extra.boosters) &&
          (extra.boosters.includes("foraging_wisdom") ||
            extra.boosters.includes("wisdom"))) ||
        false,
      gems: extra.gems ?? {},
      stars: extra.upgrade_level ?? extra.dungeon_item_level ?? 0,
      attributeMenuValue: extra.attributeMenuValue,
    });
  }
  return items;
}
