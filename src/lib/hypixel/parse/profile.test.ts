import { describe, it, expect, vi } from "vitest";
vi.mock("server-only", () => ({}));

import { parseMember, calculateForagingLevelCap } from "./profile";
import { getItemStats } from "@/lib/calc/itemStats";
import { stripMcCodes } from "@/lib/mc";
import { fixture } from "@/test/fixtures";

describe("parseMember - API setting visibility", () => {
  it("reports hidden skills as null, never as level 0", async () => {
    // the no-skills fixture has the Skills toggle off: `player_data.experience` is absent
    // from the payload entirely. Collapsing that to 0 renders him as "Foraging
    // 0", which reads as no progress rather than no data.
    const filePath = fixture("NO_SKILLS");
    if (!filePath) return;

    const parsed = await parseMember(filePath);
    expect(parsed.apiSettings.skills).toBe(false);
    expect(parsed.foragingXp).toBeNull();
    expect(parsed.huntingXp).toBeNull();
    expect(parsed.apiSettings.collections).toBe(false);
    // Inventory is shared on this profile — the flags are independent.
    expect(parsed.apiSettings.inventory).toBe(true);
  });

  it("keeps a genuine zero distinguishable from hidden data", async () => {
    // the no-Hunting fixture shares skills, but has never trained Hunting: the block is
    // present and the key is missing, which is a real 0 rather than "unknown".
    const filePath = fixture("NO_HUNTING");
    if (!filePath) return;

    const parsed = await parseMember(filePath);
    expect(parsed.apiSettings.skills).toBe(true);
    expect(parsed.huntingXp).toBe(0);
    expect(parsed.foragingXp).toBeGreaterThan(0);
  });
});

describe("parseMember - David's Cloak milestone stats", () => {
  it("surfaces the API's live milestone-boosted lore values, not a reconstructed formula", async () => {
    const filePath = fixture("MID");
    if (!filePath) {
      // Dumps are gitignored; skip where the fixture isn't present.
      return;
    }

    const rawMember = filePath;
    const parsed = await parseMember(rawMember);
    const cloakEntry = parsed.foundGear.find(
      (g) => g.item.itemId === "DAVIDS_CLOAK",
    );
    expect(cloakEntry).toBeDefined();

    // The cloak's lore carries the live milestone-boosted values the game shows
    // in-game; the parser must pass them through UNTOUCHED (the old
    // floor(forestHunts/50) reconstruction wrongly reported Fortune as +14).
    //
    // Asserted against the lore itself rather than frozen numbers: these dumps
    // are regenerated from a live profile, so a hardcoded +52 silently rots
    // into a failure the moment the owner earns another Forest Hunt (it did —
    // Fortune moved 52 -> 55 between 2026-07-20 and 2026-08-06). The invariant
    // under test is "lore in == stat out", which never rots.
    const stats = getItemStats(cloakEntry!.item);
    const loreValue = (label: string): number | null => {
      for (const line of cloakEntry!.item.lore) {
        const m = stripMcCodes(line).match(
          new RegExp(`${label}:\\s*\\+([\\d.]+)`),
        );
        if (m) return Number(m[1]);
      }
      return null;
    };

    expect(loreValue("Sweep")).not.toBeNull();
    expect(stats.current.sweep).toBe(loreValue("Sweep"));
    expect(stats.current.foraging_fortune).toBe(loreValue("Foraging Fortune"));
    expect(stats.current.foraging_wisdom).toBe(loreValue("Foraging Wisdom"));
    // Guard the actual regression: Fortune must reflect milestones, not the
    // tiny booster-only figure the old reconstruction produced.
    expect(stats.current.foraging_fortune).toBeGreaterThan(20);
  });

  it("never reports a David's Cloak below its own booster floor", async () => {
    // Originally this asserted the "stale loadout copy" path: Hypixel used to
    // serialize a stored cloak's lore with milestone bonuses STRIPPED (Sweep
    // +2, Fortune +5, Wisdom +0.5 — booster only), and the parser rebuilt
    // Sweep/Wisdom from attributeMenuValue while leaving Fortune honest.
    //
    // As of the 2026-08-06 dump that is no longer the shape Hypixel serves —
    // this profile's loadout copy now carries the FULL milestone lore
    // (Sweep +101, Fortune +52). The specific stripped-lore fixture no longer
    // exists to test against, so this asserts the property that mattered:
    // whichever shape arrives, the parser never under-reports the cloak down
    // to its booster-only floor.
    const filePath = fixture("LATE");
    if (!filePath) {
      return;
    }

    const rawMember = filePath;
    const parsed = await parseMember(rawMember);
    const cloakEntry = parsed.foundGear.find(
      (g) => g.item.itemId === "DAVIDS_CLOAK",
    );
    expect(cloakEntry).toBeDefined();

    const stats = getItemStats(cloakEntry!.item);
    // Sweep/Wisdom come from attribute-stack milestones — either read straight
    // from lore or rebuilt from attributeMenuValue; both must clear the
    // booster-only floor (Sweep 2, Wisdom 0.5).
    expect(stats.current.sweep).toBeGreaterThan(50);
    expect(stats.current.foraging_wisdom).toBeGreaterThanOrEqual(5);
  });
});

describe("calculateForagingLevelCap - collections and contest milestones", () => {
  it("calculates level cap correctly from collections and contest milestones", () => {
    // Base level cap
    expect(calculateForagingLevelCap()).toBe(50);

    // Fig Log IX (150k) adds +1
    expect(calculateForagingLevelCap({ FIG_LOG: 150000 })).toBe(51);

    // Fig IX + Mangrove IX + Helix IX add +3 total (53)
    expect(
      calculateForagingLevelCap({
        FIG_LOG: 150000,
        MANGROVE_LOG: 150000,
        HELIX_LOG: 150000,
      }),
    ).toBe(53);

    // Contests Agatha / Miria milestones add up to +4 (max 57)
    expect(
      calculateForagingLevelCap(
        { FIG_LOG: 150000, MANGROVE_LOG: 150000, HELIX_LOG: 150000 },
        { agatha: 6000, miria: 6000 },
      ),
    ).toBe(57);
  });

  it("calculates correct caps on real profile dumps", async () => {
    const midPath = fixture("MID");
    if (midPath) {
      const parsed = await parseMember(midPath);
      // the mid-game fixture has Fig + Mangrove 150k + Agatha milestone 5 = Cap 54 (level 54, not 57)
      expect(parsed.foragingLevelCap).toBe(54);
    }

    const latePath = fixture("LATE");
    if (latePath) {
      const parsed = await parseMember(latePath);
      // the late-game fixture has all 3 log collections 150k + Agatha & Miria milestone 5 = Cap 57
      expect(parsed.foragingLevelCap).toBe(57);
    }
  });
});
