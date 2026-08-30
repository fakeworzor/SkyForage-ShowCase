import { describe, expect, it } from "vitest";
import { isUnhatchedEgg, petLevel, calculatePetStats } from "./pets";

describe("petLevel", () => {
  it("legendary pet reaches level 100 at exactly 25,353,230 XP", () => {
    expect(petLevel("MONKEY", "LEGENDARY", 25_353_230)).toMatchObject({
      level: 100,
      maxLevel: 100,
      xpToNext: null,
    });
    expect(petLevel("MONKEY", "LEGENDARY", 25_353_229).level).toBe(99);
  });

  it("tracks XP progress into the current level", () => {
    // Legendary offset 20: level 1→2 costs the 21st delta of the base table.
    const r = petLevel("MONKEY", "LEGENDARY", 100);
    expect(r.level).toBe(1);
    expect(r.xpIntoLevel).toBe(100);
    expect(r.xpToNext).toBeGreaterThan(0);
  });

  it("starts at level 1 with no XP", () => {
    expect(petLevel("MONKEY", "COMMON", 0).level).toBe(1);
  });

  it("is monotonic in XP", () => {
    let prev = 0;
    for (let xp = 0; xp <= 30_000_000; xp += 500_000) {
      const { level } = petLevel("MONKEY", "EPIC", xp);
      expect(level).toBeGreaterThanOrEqual(prev);
      prev = level;
    }
  });

  it("caps at max level even with absurd XP", () => {
    expect(petLevel("MONKEY", "LEGENDARY", 10_000_000_000).level).toBe(100);
  });

  it("dragon pets are unhatched eggs below level 100", () => {
    expect(isUnhatchedEgg("JADE_DRAGON", 86)).toBe(true);
    expect(isUnhatchedEgg("JADE_DRAGON", 100)).toBe(false);
    expect(isUnhatchedEgg("GOLDEN_DRAGON", 1)).toBe(true);
    expect(isUnhatchedEgg("MONKEY", 50)).toBe(false);
  });

  it("Jade Dragon (custom type-1 leveling) exceeds level 100", () => {
    const { level, maxLevel } = petLevel(
      "JADE_DRAGON",
      "LEGENDARY",
      100_000_000,
    );
    expect(maxLevel).toBeGreaterThan(100);
    expect(level).toBeGreaterThan(100);
  });
});

describe("calculatePetStats", () => {
  it("calculates Monkey foraging fortune correctly", () => {
    // Legendary Monkey lvl 100 -> factor 0.6 * 100 = 60
    expect(calculatePetStats("MONKEY", "LEGENDARY", 100, 0, 0)).toEqual({
      foraging_fortune: 60,
      sweep: 0,
      foraging_wisdom: 0,
    });
    // Epic Monkey lvl 50 -> factor 0.45 * 50 = 22.5
    expect(calculatePetStats("MONKEY", "EPIC", 50, 0, 0)).toEqual({
      foraging_fortune: 22.5,
      sweep: 0,
      foraging_wisdom: 0,
    });
  });

  it("calculates Ocelot foraging wisdom correctly", () => {
    // Legendary Ocelot lvl 100 -> factor 0.3 * 100 = 30
    expect(calculatePetStats("OCELOT", "LEGENDARY", 100, 0, 0)).toEqual({
      foraging_fortune: 0,
      sweep: 0,
      foraging_wisdom: 30,
    });
  });

  it("calculates Sloth sweep stat correctly", () => {
    // Legendary Sloth lvl 100 -> 0.25 * 100 = 25 Sweep
    expect(calculatePetStats("SLOTH", "LEGENDARY", 100, 0, 0)).toEqual({
      foraging_fortune: 0,
      sweep: 25,
      foraging_wisdom: 0,
    });
  });

  it("calculates Frog base sweep stat correctly", () => {
    expect(calculatePetStats("FROG", "MYTHIC", 100, 0, 0)).toEqual({
      foraging_fortune: 0,
      sweep: 10,
      foraging_wisdom: 0,
    });
  });

  it("calculates Giraffe foraging wisdom correctly", () => {
    // Giraffe lvl 100 -> 100 / 20 = 5
    expect(calculatePetStats("GIRAFFE", "LEGENDARY", 100, 0, 0)).toEqual({
      foraging_fortune: 0,
      sweep: 0,
      foraging_wisdom: 5,
    });
    // Giraffe lvl 50 -> 50 / 20 = 2
    expect(calculatePetStats("GIRAFFE", "LEGENDARY", 50, 0, 0)).toEqual({
      foraging_fortune: 0,
      sweep: 0,
      foraging_wisdom: 2,
    });
  });

  it("returns zero stats for unhatched dragon eggs", () => {
    expect(calculatePetStats("JADE_DRAGON", "LEGENDARY", 50, 10_000_000, 5)).toEqual({
      foraging_fortune: 0,
      sweep: 0,
      foraging_wisdom: 0,
    });
  });

  it("calculates Jade Dragon stats correctly when hatched", () => {
    // Lvl 100, 10M Mangrove collection (8 digits), 5 maxed pets, otherSweep 100
    // base = 25 + 0.25 * 100 = 50
    // Jade Scale: +15 * 8 = 120 Fortune, +4 * 8 = 32 Sweep
    // Dragon's Pride: (100 other Sweep + 32 pet Sweep) / 5 = 132 / 5 = 26.4 Fortune
    // Symbiosis: 5 maxed pets * 4 = 20 Fortune
    // Total Fortune = 50 + 120 + 26.4 + 20 = 216.4
    // Total Sweep = 32
    expect(calculatePetStats("JADE_DRAGON", "LEGENDARY", 100, 10_000_000, 5, 100)).toEqual({
      foraging_fortune: 216.4,
      sweep: 32,
      foraging_wisdom: 0,
    });
  });
});
