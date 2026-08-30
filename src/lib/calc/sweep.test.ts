import { describe, expect, it } from "vitest";
import {
  breakpoints,
  logsPerChop,
  sweepForLogs,
  GALATEA_MAX_EXTRA_LOGS,
  isPostAugustPatchUnverified,
} from "./sweep";

describe("logsPerChop — toughness 0 (Park trees)", () => {
  it("maps sweep directly to extra logs", () => {
    expect(logsPerChop(0, 0)).toBe(1);
    expect(logsPerChop(1, 0)).toBe(2);
    expect(logsPerChop(10, 0)).toBe(11);
  });

  it("caps at 36 logs (sweep 35)", () => {
    expect(logsPerChop(35, 0)).toBe(36);
    expect(logsPerChop(100, 0)).toBe(36);
  });

  it("never returns less than 1", () => {
    expect(logsPerChop(-5, 0)).toBe(1);
  });
});

describe("logsPerChop — toughness > 0 (Galatea, approximate)", () => {
  it("is monotonically non-decreasing in sweep", () => {
    for (const toughness of [3.5, 7, 25, 50]) {
      let prev = 0;
      for (let sweep = 0; sweep <= 500; sweep += 5) {
        const logs = logsPerChop(sweep, toughness);
        expect(logs).toBeGreaterThanOrEqual(prev);
        prev = logs;
      }
    }
  });

  it("higher toughness never yields more logs at the same sweep", () => {
    for (let sweep = 10; sweep <= 300; sweep += 10) {
      expect(logsPerChop(sweep, 50)).toBeLessThanOrEqual(
        logsPerChop(sweep, 7),
      );
    }
  });

  it("returns at least 1 log even below the toughness threshold", () => {
    expect(logsPerChop(1, 50)).toBeGreaterThanOrEqual(1);
  });
});

describe("sweepForLogs", () => {
  it("inverts logsPerChop for toughness 0", () => {
    expect(sweepForLogs(10, 0)).toBe(9);
    expect(sweepForLogs(36, 0)).toBe(35);
    expect(sweepForLogs(37, 0)).toBeNull();
  });

  it("is consistent with logsPerChop for Galatea toughness", () => {
    for (const toughness of [7, 25, 50]) {
      for (let logs = 2; logs <= 8; logs++) {
        const sweep = sweepForLogs(logs, toughness);
        if (sweep === null) continue;
        expect(logsPerChop(sweep, toughness)).toBeGreaterThanOrEqual(logs);
        if (sweep > 0) {
          expect(logsPerChop(sweep - 1, toughness)).toBeLessThan(logs);
        }
      }
    }
  });
});

describe("breakpoints", () => {
  it("produces an ascending table", () => {
    const rows = breakpoints(50);
    expect(rows.length).toBeGreaterThan(0);
    for (let i = 1; i < rows.length; i++) {
      expect(rows[i].sweepNeeded).toBeGreaterThan(rows[i - 1].sweepNeeded);
      expect(rows[i].logs).toBe(rows[i - 1].logs + 1);
    }
  });
});

describe("Galatea log cap (2026-08-24 patch)", () => {
  it("stops at 21 logs on Galatea no matter how much Sweep is stacked", () => {
    // "Maximum amount of logs broken on Galatea is decreased from 35 to 20."
    // Before this, the code shared the toughness-0 cap and claimed 36.
    for (const toughness of [3.5, 7, 25, 50, 150]) {
      expect(logsPerChop(100_000, toughness)).toBe(1 + GALATEA_MAX_EXTRA_LOGS);
      expect(logsPerChop(1e9, toughness)).toBeLessThanOrEqual(21);
    }
  });

  it("leaves toughness-0 trees at their own 36-log cap", () => {
    expect(logsPerChop(100_000, 0)).toBe(36);
  });

  it("reports unreachable log counts as null rather than a fake Sweep number", () => {
    expect(sweepForLogs(21, 25)).not.toBeNull();
    expect(sweepForLogs(22, 25)).toBeNull();
    expect(sweepForLogs(36, 25)).toBeNull();
    // ...but toughness 0 still reaches 36.
    expect(sweepForLogs(36, 0)).toBe(35);
  });

  it("never lists an unreachable breakpoint for a Galatea tree", () => {
    for (const toughness of [7, 50, 150]) {
      const rows = breakpoints(toughness);
      expect(rows.length).toBeGreaterThan(0);
      expect(Math.max(...rows.map((r) => r.logs))).toBeLessThanOrEqual(21);
    }
    expect(Math.max(...breakpoints(0).map((r) => r.logs))).toBe(36);
  });

  it("flags every Galatea figure as fitted to the pre-patch formula", () => {
    expect(isPostAugustPatchUnverified(50)).toBe(true);
    expect(isPostAugustPatchUnverified(150)).toBe(true);
    expect(isPostAugustPatchUnverified(0)).toBe(false);
  });
});
