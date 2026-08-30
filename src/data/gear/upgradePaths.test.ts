import { describe, it, expect } from "vitest";
import { getUpgradeTargets } from "@/data/gear/upgradePaths";

describe("getUpgradeTargets — what an item can become", () => {
  it("follows the ladder transitively", () => {
    // Fig Hew crafts into a Figstone Splitter, which crafts into a Helix
    // Chopper — so a Fig Hew's real ceiling is the Chopper's.
    expect(getUpgradeTargets("FIG_AXE")).toEqual(
      expect.arrayContaining(["FIGSTONE_AXE", "HELIX_CHOPPER"]),
    );
    expect(getUpgradeTargets("FIGSTONE_AXE")).toEqual(["HELIX_CHOPPER"]);
    expect(getUpgradeTargets("TREECAPITATOR_AXE")).toEqual(["HELIX_CHOPPER"]);
  });

  it("walks armor ladders to the Helix set", () => {
    expect(getUpgradeTargets("PARK_HELMET")).toEqual(
      expect.arrayContaining(["CANOPY_HELMET", "FIG_HELMET", "HELIX_ARMOR_HELMET"]),
    );
  });

  it("returns nothing for an item at the top, or off the ladder", () => {
    expect(getUpgradeTargets("HELIX_CHOPPER")).toEqual([]);
    // Slots are NOT ladders: a Mangrove Locket cannot be crafted into a
    // Honeycomb Necklace, so it must keep its own ceiling. Measuring it
    // against the slot's best is what produced an unreachable "10/30".
    expect(getUpgradeTargets("MANGROVE_LOCKET")).toEqual([]);
    expect(getUpgradeTargets("MANGROVE_GRIPPERS")).toEqual([]);
  });

  it("does have a ladder for the one belt that has one", () => {
    expect(getUpgradeTargets("MANGROVE_VINE")).toEqual(["TORRHUS_BELT"]);
  });
});
