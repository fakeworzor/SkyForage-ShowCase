import { describe, expect, it } from "vitest";
import { getMaxStatProfile } from "./maxStats";
import type { McItem } from "@/lib/hypixel/nbt";

const item = (itemId: string, extra: Partial<McItem> = {}): McItem => ({
  itemId,
  count: 1,
  name: itemId,
  lore: [],
  enchantments: {},
  reforge: null,
  ...extra,
});

describe("getMaxStatProfile — structural blueprints", () => {
  it("Fig Hew has exactly ONE citrine slot (official blueprint)", () => {
    const p = getMaxStatProfile(item("FIG_AXE"))!;
    expect(p.gemSlots).toEqual(["CITRINE"]);
  });

  it("Figstone Splitter and Treecapitator have TWO citrine slots", () => {
    expect(getMaxStatProfile(item("FIGSTONE_AXE"))!.gemSlots).toHaveLength(2);
    expect(getMaxStatProfile(item("TREECAPITATOR_AXE"))!.gemSlots).toHaveLength(2);
  });

  it("Canopy armor has NO gemstone slots — no gem contribution in max", () => {
    const p = getMaxStatProfile(item("CANOPY_CHESTPLATE"))!;
    expect(p.gemSlots).toHaveLength(0);
    expect(p.parts.some((part) => part.label.includes("slot"))).toBe(false);
  });

  it("recombobulation raises the rarity the maxes are computed at", () => {
    // 0.27 dropped Fig Hew RARE -> UNCOMMON, so the whole ladder shifts down a
    // step. The invariant under test is unchanged: recomb adds exactly one tier.
    const p = getMaxStatProfile(item("FIG_AXE"))!;
    expect(p.baseRarity).toBe("uncommon");
    expect(p.maxRarity).toBe("rare");
  });
});

describe("getMaxStatProfile — modifier registry composition", () => {
  it("axe max includes enchant ceilings but NOT First Impression sweep", () => {
    const p = getMaxStatProfile(item("FIG_AXE"))!;
    // base 15 (0.27 raised it from 7) + booster 10 + frenzy override 20
    // + stars. First Impression is deliberately excluded: its Sweep is per-hit
    // and never enters the item's Sweep stat, so including it invented +10 of
    // ceiling that nothing could fill. Verified 2026-08-30 against a 5-star
    // Helix Chopper with First Impression V reading exactly
    // (50 x 1.10 + 10) x 1.02 = 66.3 Sweep.
    expect(p.max.sweep).toBeGreaterThanOrEqual(26.5);
    expect(p.parts.some((part) => part.label.startsWith("First Impression"))).toBe(
      false,
    );
  });

  it("armor gets no axe enchant contributions", () => {
    const p = getMaxStatProfile(item("FIG_CHESTPLATE"))!;
    expect(p.parts.some((part) => part.label.startsWith("Absorb"))).toBe(false);
  });

  it("per-item overrides apply (David's Cloak milestones)", () => {
    const p = getMaxStatProfile(item("DAVIDS_CLOAK"))!;
    expect(p.max.sweep).toBeGreaterThanOrEqual(100);
  });

  it("unknown items return null instead of a fabricated ceiling", () => {
    expect(getMaxStatProfile(item("RAGNAROCK_AXE"))).toBeNull();
  });

  it("memoizes per (item, recomb, slots)", () => {
    const a = getMaxStatProfile(item("FIG_AXE"));
    const b = getMaxStatProfile(item("FIG_AXE"));
    expect(a).toBe(b);
  });
});
