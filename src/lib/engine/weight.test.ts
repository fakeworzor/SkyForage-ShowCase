import { describe, it, expect, vi } from "vitest";
vi.mock("server-only", () => ({}));

import { parseMember } from "@/lib/hypixel/parse/profile";
import {
  saturating,
  linear,
  countableXp,
  computeForagingWeight,
  buildForagingWeight,
  maxStatCeilings,
  maxWhisperSpend,
  maxAttributeLevels,
  FORAGING_ATTR_IDS,
  WEIGHT_BUDGET,
  MAX_WEIGHT,
} from "./weight";
import { attributeShards, foragingAttributeShards } from "@/data/shards";
import { FORAGING_MAX_LEVEL, FORAGING_MAX_XP, foragingLevels } from "@/data/xpTable";
import { fixture } from "@/test/fixtures";

describe("saturating curve", () => {
  it("is exactly 0 at zero and exactly 1 at the target", () => {
    expect(saturating(0, 1000)).toBe(0);
    expect(saturating(1000, 1000)).toBeCloseTo(1, 10);
  });

  it("clamps beyond the target rather than exceeding 1", () => {
    expect(saturating(10_000, 1000)).toBe(1);
  });

  it("is front-loaded — half the target is worth more than half the weight", () => {
    expect(saturating(500, 1000)).toBeGreaterThan(0.5);
    // ...but not so front-loaded that the late game stops mattering. This is
    // the property that the old k=4.6 curve failed (it gave 91% at half).
    expect(saturating(500, 1000)).toBeLessThan(0.8);
  });

  it("is monotonic", () => {
    let prev = -1;
    for (let x = 0; x <= 1000; x += 50) {
      const v = saturating(x, 1000);
      expect(v).toBeGreaterThanOrEqual(prev);
      prev = v;
    }
  });

  it("degrades safely on a zero/negative target", () => {
    expect(saturating(5, 0)).toBe(1);
    expect(saturating(0, 0)).toBe(0);
    expect(linear(5, 0)).toBe(1);
  });
});

describe("ceilings are attainable by construction", () => {
  it("attribute target tracks the shard data, not a hand-written list", () => {
    // Two bugs in one line, historically: the max was hardcoded to 450 ("15
    // shards × 10 × 3") while the tracked array held 11 ids, so a fully-maxed
    // player scored 73% — and the array itself had gone stale, missing the
    // four foraging attributes 0.27 added.
    const expected = FORAGING_ATTR_IDS.reduce((sum, id) => {
      const shard = attributeShards.find((s) => s.attributeId === id);
      return sum + (shard?.maxLevel ?? 0);
    }, 0);
    expect(maxAttributeLevels()).toBe(expected);
    expect(maxAttributeLevels()).toBe(FORAGING_ATTR_IDS.length * 10);
    // Every non-hunting shard is scored — this is what drifting broke before.
    expect([...FORAGING_ATTR_IDS].sort()).toEqual(
      foragingAttributeShards.map((s) => s.attributeId).sort(),
    );
    // ...and the budget is exactly 1 point per attribute level.
    expect(WEIGHT_BUDGET.attributes / maxAttributeLevels()).toBe(1);
  });

  it("a player at every ceiling scores exactly 100%", () => {
    const ceil = maxStatCeilings();
    const whisper = maxWhisperSpend();
    const w = computeForagingWeight({
      foragingXp: Number.MAX_SAFE_INTEGER,
      foragingLevelCap: FORAGING_MAX_LEVEL,
      forestEarned: whisper.forest,
      desertEarned: whisper.desert,
      tokens: 999,
      totalFortune: ceil.fortune,
      totalSweep: ceil.sweep,
      attrLevels: maxAttributeLevels(),
    });
    expect(w.pct).toBeCloseTo(100, 6);
    expect(w.total).toBeCloseTo(MAX_WEIGHT, 6);
    for (const c of w.components) {
      expect(c.value).toBeCloseTo(c.max, 6);
    }
  });

  it("an empty profile scores 0", () => {
    const w = computeForagingWeight({
      foragingXp: 0,
      forestEarned: 0,
      desertEarned: 0,
      tokens: 0,
      totalFortune: 0,
      totalSweep: 0,
      attrLevels: 0,
    });
    expect(w.total).toBe(0);
    expect(w.pct).toBe(0);
  });

  it("XP past an unlocked level cap does not score", () => {
    // A real profile sits on 173M Foraging XP hard-capped at level 54. Scoring
    // raw XP handed it the full 250/250 for levels it has not unlocked.
    const at54 = foragingLevels.find((r) => r.level === 54)!.totalExpRequired;
    expect(countableXp(173_804_004, 54)).toBe(at54);
    expect(countableXp(173_804_004, FORAGING_MAX_LEVEL)).toBe(FORAGING_MAX_XP);
    // Below the cap, raw XP passes through untouched.
    expect(countableXp(1_000_000, 54)).toBe(1_000_000);

    const capped = computeForagingWeight({
      foragingXp: 173_804_004,
      foragingLevelCap: 54,
      forestEarned: 0,
      desertEarned: 0,
      tokens: 0,
      totalFortune: 0,
      totalSweep: 0,
      attrLevels: 0,
    });
    const skill = capped.components.find((c) => c.id === "skillXp")!;
    expect(skill.value).toBeLessThan(skill.max);
    expect(skill.hint).toContain("Level cap 54");
  });

  it("budgets sum to MAX_WEIGHT and no single axis dominates", () => {
    const sum = Object.values(WEIGHT_BUDGET).reduce((s, v) => s + v, 0);
    expect(sum).toBe(MAX_WEIGHT);
    // The old formula let Skill XP take 915 of 2915 (31%) purely because the
    // raw XP magnitude leaked in via `/100_000`.
    for (const v of Object.values(WEIGHT_BUDGET)) {
      expect(v / MAX_WEIGHT).toBeLessThanOrEqual(0.25);
    }
  });

  it("whisper targets are never below what a real maxed player has spent", () => {
    const w = maxWhisperSpend();
    expect(w.forest).toBeGreaterThanOrEqual(8_502_079);
    expect(w.desert).toBeGreaterThanOrEqual(42_476_264);
  });
});

describe("real profiles", () => {
  // These read live dumps, which are gitignored — skip cleanly when absent.
  const lime = fixture("MAXED");

  it.skipIf(!lime)("the maxed fixture (near-maxed) scores 95%+", async () => {
    const member = await parseMember(lime);
    const w = buildForagingWeight(member);

    // The headline requirement: a player who has maxed the content must be
    // told so. Under the previous formula this profile scored 89.6%, held
    // down by ceilings that could not be reached.
    expect(w.pct).toBeGreaterThan(95);
    expect(w.pct).toBeLessThanOrEqual(100);

    // ...and it must be earned across the board, not carried by one axis.
    for (const c of w.components) {
      expect(c.value / c.max).toBeGreaterThan(0.75);
    }

    // This profile has finished the forest half of the tree and has all 15
    // foraging attributes at level 10 — both must read as complete, not 79%.
    const forest = w.components.find((c) => c.id === "forestWhispers")!;
    const attrs = w.components.find((c) => c.id === "attributes")!;
    expect(forest.value).toBeCloseTo(forest.max, 6);
    expect(attrs.value).toBeCloseTo(attrs.max, 6);
    expect(attrs.raw).toBe(FORAGING_ATTR_IDS.length * 10);
  });

  it.skipIf(!lime)("every component of a maxed profile is individually attainable", async () => {
    const member = await parseMember(lime);
    const w = buildForagingWeight(member);
    for (const c of w.components) {
      expect(c.value).toBeLessThanOrEqual(c.max + 1e-9);
      expect(c.rawTarget).toBeGreaterThan(0);
    }
  });

  it("a profile with hidden API toggles scores low but never negative or NaN", async () => {
    const hidden = fixture("HIDDEN");
    if (!hidden) return;
    const member = await parseMember(hidden);
    const w = buildForagingWeight(member);
    expect(Number.isFinite(w.pct)).toBe(true);
    expect(w.pct).toBeGreaterThanOrEqual(0);
    expect(w.pct).toBeLessThan(50);
  });

  it.skipIf(!lime)("discriminates between a late-game and a maxed profile", async () => {
    const late = fixture("LATE");
    if (!late) return;
    const maxed = buildForagingWeight(await parseMember(lime));
    const lateW = buildForagingWeight(await parseMember(late));
    // A metric where "strong but unfinished" and "finished" look the same is
    // useless. Require real daylight between them.
    expect(maxed.pct - lateW.pct).toBeGreaterThan(10);
  });
});
