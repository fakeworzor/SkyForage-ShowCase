import { describe, expect, it } from "vitest";
import {
  bestLogValue,
  fortuneMultiplier,
  profitPerHour,
} from "./profit";

describe("bestLogValue", () => {
  it("prefers enchanted when 160:1 compression beats raw", () => {
    const v = bestLogValue(10, 2400); // enchanted worth 15/log
    expect(v).toEqual({ coinsPerLog: 15, betterAs: "enchanted" });
  });

  it("prefers raw when enchanted is a downgrade", () => {
    const v = bestLogValue(10, 800); // enchanted worth 5/log
    expect(v).toEqual({ coinsPerLog: 10, betterAs: "raw" });
  });

  it("returns null with no prices", () => {
    expect(bestLogValue(null, null)).toBeNull();
  });
});

describe("profitPerHour", () => {
  it("multiplies chops, logs, fortune and price", () => {
    const est = profitPerHour(60, 5, fortuneMultiplier(100), 10);
    // 60 chops/min * 60 min * 5 logs * 2x fortune * 10 coins
    expect(est.logsPerHour).toBe(36_000);
    expect(est.coinsPerHour).toBe(360_000);
  });
});

describe("fortuneMultiplier", () => {
  it("100 fortune doubles drops", () => {
    expect(fortuneMultiplier(100)).toBe(2);
    expect(fortuneMultiplier(0)).toBe(1);
    expect(fortuneMultiplier(-10)).toBe(1);
  });
});
