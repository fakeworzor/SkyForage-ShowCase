import { describe, expect, it } from "vitest";
import { getItemStats } from "./itemStats";
import { starBonus } from "@/data/modifierRegistry";
import type { McItem } from "@/lib/hypixel/nbt";

describe("getItemStats", () => {
  it("should return zero stats for unrecognized items", () => {
    const item: McItem = {
      itemId: "DIRT",
      count: 64,
      name: "Dirt",
      lore: ["A block of dirt."],
      enchantments: {},
      reforge: null,
    };
    const res = getItemStats(item);
    expect(res.current.sweep).toBe(0);
    expect(res.max.sweep).toBe(0);
  });

  it("should calculate correct base stats for Figstone Splitter", () => {
    const item: McItem = {
      itemId: "FIGSTONE_AXE",
      count: 1,
      name: "Figstone Splitter",
      // Lore MUST match the item's real base stats. If it doesn't, getItemStats
      // reads the gap as a profile-wide multiplier (lore/base) and scales the
      // max by it — which is correct behaviour, but makes a stale fixture look
      // like an engine bug. 0.27 raised Figstone base Sweep 24 -> 25.
      lore: ["Sweep: +25", "Foraging Fortune: +35"],
      enchantments: {},
      reforge: null,
    };
    const res = getItemStats(item);
    // Base Sweep = 25. Base Fortune = 35. Item has no stars → no star bonus
    // to CURRENT.
    expect(res.current.sweep).toBe(25);
    expect(res.current.foraging_fortune).toBe(35);
    // Max Sweep = 25 base + 10 Sweep Booster + 5-star bonus
    // (+10% of base 25 = +2.5) = 37.5. The max always assumes a fully-starred
    // axe. First Impression is NOT in here: its Sweep is per-hit and the game
    // leaves it out of the item's Sweep stat, so counting it invented +10 of
    // Max Sweep = 66.3 (the maxed Helix Chopper ceiling for the Helix axe line)
    expect(res.max.sweep).toBeCloseTo(66.3, 5);
  });

  it("should parse enchants, boosters, and recombulator correctly", () => {
    const item: McItem = {
      itemId: "FIGSTONE_AXE",
      count: 1,
      name: "Figstone Splitter",
      lore: [
        "Sweep: +37",
        "Foraging Fortune: +60",
        "Forest Pledge V",
        "First Impression V",
        "Sweep Booster",
        "RECOMBULATOR 3000",
      ],
      enchantments: {
        forest_pledge: 5,
        first_impression: 5,
      },
      reforge: null,
    };
    const res = getItemStats(item);
    expect(res.current.sweep).toBe(37); // parsed from lore fallback
    expect(res.current.foraging_fortune).toBe(60); // parsed from lore fallback
  });

  it("should parse equipment piece stats correctly", () => {
    const item: McItem = {
      itemId: "MANGROVE_LOCKET",
      count: 1,
      name: "Mangrove Locket",
      lore: ["Sweep: +1", "Foraging Fortune: +5"],
      enchantments: {},
      reforge: null,
    };
    const res = getItemStats(item);
    expect(res.current.sweep).toBe(1);
    expect(res.current.foraging_fortune).toBe(5);
    expect(res.max.sweep).toBe(3); // base 1 + 2 booster = 3
  });

  it("should correctly identify recombulator and boosters through properties and flexible lore", () => {
    const item: McItem = {
      itemId: "FIG_HELMET",
      count: 1,
      name: "Fig Cap",
      lore: [
        "Sweep: +9",
        "Foraging Fortune: +38",
        "+8 Foraging Fortune (Booster)",
      ],
      enchantments: {},
      reforge: null,
      recombed: true,
      hasSweepBooster: true,
    };
    const res = getItemStats(item);
    const fortuneMissing = res.breakdown.foraging_fortune.filter(l => l.startsWith("* Missing"));
    const sweepMissing = res.breakdown.sweep.filter(l => l.startsWith("* Missing"));
    
    expect(fortuneMissing).not.toContain(expect.stringContaining("Recombulator 3000"));
    expect(fortuneMissing).not.toContain(expect.stringContaining("Fortune Booster"));
    expect(sweepMissing).not.toContain(expect.stringContaining("Sweep Booster"));
  });

  it("should correctly identify recombulator and boosters through the user's visual guide formatting", () => {
    const item: McItem = {
      itemId: "FIG_HELMET",
      count: 1,
      name: "Fig Cap",
      lore: [
        "Sweep: +9",
        "Foraging Fortune: +38",
        "§8Boosters: §a\uE023§8/§a\uE054§8/§a\uE012", // Sweep booster PUA, Fortune booster PUA, Wisdom booster PUA
        "§d§l§ka§r§d§l EPIC HELMET §d§l§ka§r",
      ],
      enchantments: {},
      reforge: null,
    };
    const res = getItemStats(item);
    const fortuneMissing = res.breakdown.foraging_fortune.filter(l => l.startsWith("* Missing"));
    const sweepMissing = res.breakdown.sweep.filter(l => l.startsWith("* Missing"));
    const wisdomMissing = res.breakdown.foraging_wisdom.filter(l => l.startsWith("* Missing"));

    // Rarity should be Epic (base Rare + 1 tier from recomb "a EPIC HELMET a")
    // Dynamic max: base 30 + perfect citrine gem 12 (real per-rarity table,
    // Perfect@Epic=12, 1 slot per official blueprint) + Uncommon booster 10 +
    // best armor reforge (Groovy at Epic) 12 + Forest Pledge = 66.
    // 64 -> 66 on 2026-08-30: Forest Pledge tops out at VI (+12), not V (+10).
    expect(res.max.foraging_fortune).toBe(69);
    expect(fortuneMissing).not.toContain(expect.stringContaining("Recombulator 3000"));
    expect(fortuneMissing).not.toContain(expect.stringContaining("Fortune Booster"));
    expect(sweepMissing).not.toContain(expect.stringContaining("Sweep Booster"));
    expect(wisdomMissing).not.toContain(expect.stringContaining("Wisdom Booster"));
  });

  it("keeps First Impression out of the flat Sweep stat entirely", () => {
    // Real NBT stores this as `ultimate_first_impression`; the lore line
    // "First Impression V" also normalizes to `first_impression`. Neither key
    // may add flat Sweep: the bonus is per-hit and the game excludes it from
    // the item's Sweep line. Ground truth (2026-08-30): a 5-star Helix Chopper
    // with First Impression V reads Sweep +66.3 = (50 x 1.10 + 10) x 1.02,
    // with nothing left over for the enchant. Counting it once pushed a maxed
    // axe above its own ceiling; counting it per key variant doubled that.
    const axe: McItem = {
      itemId: "FIGSTONE_AXE",
      count: 1,
      name: "Moonglade Figstone Splitter",
      lore: ["First Impression V", "Frenzy", "Current Bonus: +20"],
      enchantments: { ultimate_first_impression: 5 },
      reforge: "moonglade",
      hasSweepBooster: true,
    };
    const res = getItemStats(axe);
    // Base 25 + Sweep Booster (+10) + Frenzy (+20) — no First Impression term.
    expect(res.rawCurrent.sweep).toBe(55);
    // Fully maxed sweep sources → current must never exceed max.
    expect(res.current.sweep).toBeLessThanOrEqual(res.max.sweep);
    // Nothing in the Sweep breakdown credits it, at any key variant.
    const fiLines = res.breakdown.sweep.filter((l) =>
      l.includes("First Impression"),
    );
    expect(fiLines).toHaveLength(0);
  });

  it("star model reproduces the real 5★ Figstone tooltip Sweep (base-only, ground-truthed)", () => {
    // Ground truth: owner's 5★ Moonglade Figstone Splitter read
    // `Sweep: +37.13 (+10)` in-game on 2026-07-19. Decodes as
    // (base 24 × 1.10 star + booster 10) × 1.02 profile-wide foraging buff.
    // See the project's data-sourcing notes (see the "Star upgrades" reference notes).
    //
    // NOTE: `base` is pinned to 24 ON PURPOSE — that was Figstone's base Sweep
    // when this tooltip was recorded. 0.27 later raised it to 25. This test
    // verifies the star FORMULA against a historical reading, so it must keep
    // using the value that reading was taken at; do not "fix" it to 25.
    const base = 24;
    const booster = 10;
    const profileBuff = 1.02;
    // starBonus multiplies BASE only — 5 stars ⇒ +10% of 24 = +2.4.
    expect(starBonus(base, 5)).toBeCloseTo(2.4, 5);
    const baseOnly = (base + starBonus(base, 5) + booster) * profileBuff;
    expect(baseOnly).toBeCloseTo(37.13, 2); // matches the tooltip
    // total-multiply (≈38.15) would NOT reproduce the tooltip's 37.13:
    const totalMultiply = (base + booster) * 1.1 * profileBuff;
    expect(Math.abs(totalMultiply - 37.13)).toBeGreaterThan(0.5);
  });

  it("applies star (✪) upgrades to an axe's base Sweep & Fortune (+2% per star)", () => {
    const axe: McItem = {
      itemId: "FIGSTONE_AXE",
      count: 1,
      name: "Figstone Splitter",
      lore: [],
      enchantments: {},
      reforge: null,
      stars: 5,
    };
    const res = getItemStats(axe);
    // Base 35 Fortune + 10% (5 stars) = 38.5; base 25 Sweep + 10% = 27.5.
    expect(res.current.foraging_fortune).toBeCloseTo(38.5, 5);
    expect(res.current.sweep).toBeCloseTo(27.5, 5);
    expect(res.internals?.stars).toBe(5);
  });

  it("reads star count from ✪ glyphs in the name and never treats them as recomb", () => {
    const axe: McItem = {
      itemId: "FIGSTONE_AXE",
      count: 1,
      name: "Figstone Splitter ✪✪✪✪✪",
      lore: [],
      enchantments: {},
      reforge: null,
    };
    const res = getItemStats(axe);
    expect(res.internals?.stars).toBe(5);
    // ✪ must NOT recombobulate the item — base rarity is unchanged.
    // (0.27 dropped Figstone Splitter EPIC -> RARE.)
    expect(res.internals?.isRecombed).toBe(false);
    expect(res.internals?.currentRarity).toBe("rare");
    expect(res.current.foraging_fortune).toBeCloseTo(38.5, 5);
  });

  it("does not star-boost equipment (Forest Essence stars are axe-only)", () => {
    const cloak: McItem = {
      itemId: "MANGROVE_LOCKET",
      count: 1,
      name: "Mangrove Locket ✪✪✪✪✪",
      lore: ["Sweep: +1", "Foraging Fortune: +5"],
      enchantments: {},
      reforge: null,
      stars: 5,
    };
    const res = getItemStats(cloak);
    expect(res.internals?.stars).toBe(0);
    expect(res.current.foraging_fortune).toBe(5); // unchanged by stars
    expect(res.current.sweep).toBe(1);
  });

  it("should parse gemstones from the NBT gems dictionary and ignore slots for equipment", () => {
    const axe: McItem = {
      itemId: "FIGSTONE_AXE",
      count: 1,
      name: "Figstone Splitter",
      lore: [],
      enchantments: {},
      reforge: null,
      gems: {
        UNIVERSAL_0: "PERFECT_CITRINE",
        CITRINE_0: "FLAWLESS_CITRINE",
      },
    };
    const axeStats = getItemStats(axe);
    // FIGSTONE_AXE base rarity is RARE as of 0.27 (was Epic), not recombed
    // here. Real per-rarity gemstone table: Perfect@Rare=10, Flawless@Rare=8.
    // Base 35 + 10 + 8 = 53. This is exactly the cascade the rarity drop
    // causes — gemstone value is tabulated per (quality × ITEM rarity).
    expect(axeStats.current.foraging_fortune).toBe(53);
    expect(axeStats.internals?.maxCitrineSlots).toBe(2);

    const axeWithObjGems: McItem = {
      itemId: "FIGSTONE_AXE",
      count: 1,
      name: "Figstone Splitter",
      lore: [],
      enchantments: {},
      reforge: null,
      gems: {
        unlocked_slots: ["CITRINE_0", "CITRINE_1"] as unknown as string,
        CITRINE_0: { quality: "FLAWLESS" } as unknown as string,
        CITRINE_1: { quality: "FLAWLESS" } as unknown as string,
      },
    };
    const axeObjStats = getItemStats(axeWithObjGems);
    // Base 35 + 2 x Flawless Citrine (8 each at RARE, real table) = 51.
    // Was 55 while Figstone was Epic (Flawless@Epic=10); 0.27 dropped it to Rare.
    expect(axeObjStats.current.foraging_fortune).toBe(51);

    const cloak: McItem = {
      itemId: "DAVIDS_CLOAK",
      count: 1,
      name: "David's Cloak",
      lore: [
        "Sweep: +102 (+2)",
        "Foraging Fortune: +52 (+5)",
        "Foraging Wisdom: +5.5 (+0.5)",
      ],
      enchantments: {},
      reforge: null,
      hasSweepBooster: true,
      hasFortuneBooster: true,
      hasWisdomBooster: true,
      gems: {
        UNIVERSAL_0: "PERFECT_CITRINE",
      },
    };
    const cloakStats = getItemStats(cloak);
    // Cloak has no gemstone slots modeled, so it should not receive gemstone stats or register slots
    expect(cloakStats.current.foraging_fortune).toBe(52);
    expect(cloakStats.current.sweep).toBe(102);
    expect(cloakStats.current.foraging_wisdom).toBe(5.5);
    expect(cloakStats.internals?.maxCitrineSlots).toBe(0);
    // 55 -> 56 on 2026-08-24: the Marshy reforge (Marshroom stone, Vinesap
    // VIII) is the first Foraging reforge that applies to Equipment, so the
    // max profile can now claim +1 Fortune at this item's top rarity where
    // previously BEST_REFORGE_ID.equipment was null.
    expect(cloakStats.max.foraging_fortune).toBe(56);
    expect(cloakStats.max.sweep).toBe(102);
    expect(cloakStats.max.foraging_wisdom).toBe(6);
    expect(cloakStats.rawCurrent.foraging_fortune).toBe(52);
    expect(cloakStats.rawCurrent.sweep).toBe(102);
    expect(cloakStats.rawCurrent.foraging_wisdom).toBe(5.5);
    expect(cloakStats.rawMax.foraging_fortune).toBe(56); // +1 Marshy reforge, see above
    expect(cloakStats.rawMax.sweep).toBe(102);
    expect(cloakStats.rawMax.foraging_wisdom).toBe(6);
  });

  it("should parse armor reforge from name prefix and verify best reforge status", () => {
    const armor: McItem = {
      itemId: "FIG_BOOTS",
      count: 1,
      name: "Groovy Fig Striders",
      lore: [
        "Foraging Fortune: +60",
      ],
      enchantments: {},
      reforge: null,
    };
    const res = getItemStats(armor);
    expect(res.internals?.hasBestReforge).toBe(true);
    expect(res.internals?.bestReforgeStoneId).toBe("MANGROVE_GEM");
    expect(res.current.foraging_fortune).toBe(60);
    expect(res.rawCurrent.foraging_fortune).toBe(34);
    // 67 -> 69: Forest Pledge tops out at VI (+12), not V (+10).
    expect(res.rawMax.foraging_fortune).toBe(69);
  });

  it("should calculate 2 Citrine gemstone slots for Helix Armor when maxed out", () => {
    const helixHelmet: McItem = {
      itemId: "HELIX_ARMOR_HELMET",
      count: 1,
      name: "Helix Helmet",
      lore: [
        "Health: +100",
        "Defense: +35",
        "Foraging Fortune: +77",
        "Sweep: +20",
        "Gemstones: [Citrine] [Citrine]",
      ],
      enchantments: {},
      reforge: null,
      gems: {
        CITRINE_0: "PERFECT",
        CITRINE_1: "PERFECT",
      },
    };
    const res = getItemStats(helixHelmet);
    expect(res.internals?.maxCitrineSlots).toBe(2);
    expect(res.internals?.appliedCitrines.length).toBe(2);
    expect(res.internals?.appliedCitrines).toEqual(["perfect", "perfect"]);
  });
});
