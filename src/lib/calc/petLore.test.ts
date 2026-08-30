import { describe, expect, it } from "vitest";
import { renderPetLore } from "./petLore";

describe("renderPetLore", () => {
  it("substitutes level into the title", () => {
    const r = renderPetLore("JADE_DRAGON", "LEGENDARY", 86);
    expect(r?.title).toBe("§7[Lvl 86] §6Jade Dragon");
  });

  it("uses level-1 stats for an unhatched Jade Dragon (curve starts at 101)", () => {
    const r = renderPetLore("JADE_DRAGON", "LEGENDARY", 86)!;
    expect(r.lore).toContain("§7Strength: §c+25");
    expect(r.lore).toContain("§7Foraging Fortune: §a+25");
    // otherNums[0] at curve minimum
    expect(r.lore.some((l) => l.includes("75.25"))).toBe(true);
  });

  it("interpolates Jade Dragon stats across the 101-200 curve", () => {
    const at200 = renderPetLore("JADE_DRAGON", "LEGENDARY", 200)!;
    expect(at200.lore).toContain("§7Strength: §c+50");
    const at150 = renderPetLore("JADE_DRAGON", "LEGENDARY", 150)!;
    const strength = at150.lore.find((l) => l.includes("Strength: §c+"))!;
    const value = Number(strength.match(/\+([\d.]+)/)![1]);
    expect(value).toBeGreaterThan(25);
    expect(value).toBeLessThan(50);
  });

  it("interpolates a normal pet across levels 1-100", () => {
    const r1 = renderPetLore("MONKEY", "LEGENDARY", 1)!;
    const r100 = renderPetLore("MONKEY", "LEGENDARY", 100)!;
    expect(r1.lore).not.toEqual(r100.lore);
    expect(r100.title).toContain("[Lvl 100]");
  });

  it("renders Sloth pet lore with abilities and interpolated stats", () => {
    const r100 = renderPetLore("SLOTH", "LEGENDARY", 100)!;
    expect(r100.title).toBe("§7[Lvl 100] §6Sloth");
    expect(r100.lore.some((l) => l.includes("Sweep: §2+25"))).toBe(true);
    expect(r100.lore.some((l) => l.includes("Foraging Fortune: §6+25"))).toBe(true);
    expect(r100.lore.some((l) => l.includes("Slow Start"))).toBe(true);
    expect(r100.lore.some((l) => l.includes("Stronk Arm"))).toBe(true);
    expect(r100.lore.some((l) => l.includes("Starlyn's Favorite"))).toBe(true);
  });

  it("returns null for unknown pet/rarity combos", () => {
    expect(renderPetLore("JADE_DRAGON", "COMMON", 5)).toBeNull();
    expect(renderPetLore("NOT_A_PET", "LEGENDARY", 5)).toBeNull();
  });
});
