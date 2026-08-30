import { describe, expect, it } from "vitest";
import { planXp, totalXpAtLevel } from "./xp";
import { FORAGING_MAX_LEVEL, FORAGING_MAX_XP } from "@/data/xpTable";

describe("planXp", () => {
  // 0.27 raised the Foraging cap 54 -> 57 (Helix Log collection tier IX grants
  // "+1 Foraging Level Cap"). This value comes from generated/skills.json, so
  // it moves whenever `npm run sync-resources` is re-run against a new patch.
  it("uses the real resources-API table (foraging caps at 57)", () => {
    expect(FORAGING_MAX_LEVEL).toBe(57);
    expect(FORAGING_MAX_XP).toBe(91_572_425);
  });

  it("computes XP needed from zero to cap", () => {
    const plan = planXp(0, FORAGING_MAX_LEVEL);
    expect(plan.currentLevel).toBe(0);
    expect(plan.xpNeeded).toBe(FORAGING_MAX_XP);
  });

  it("computes remaining XP mid-level", () => {
    const level10Xp = totalXpAtLevel(10);
    const plan = planXp(level10Xp + 100, 11);
    expect(plan.currentLevel).toBe(10);
    expect(plan.xpNeeded).toBe(totalXpAtLevel(11) - level10Xp - 100);
  });

  it("returns 0 XP needed when already at or past the target", () => {
    expect(planXp(totalXpAtLevel(20), 15).xpNeeded).toBe(0);
  });

  it("derives hours from xp/hour", () => {
    const plan = planXp(0, 1, 50);
    expect(plan.hours).toBe(1); // level 1 = 50 XP
  });
});
