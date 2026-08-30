import { describe, it, expect, vi } from "vitest";
vi.mock("server-only", () => ({}));

import { parseMember } from "@/lib/hypixel/parse/profile";
import { buildStatContext } from "./statContext";
import { buildUpgradeReport } from "./recommender";
import { getItemStats } from "@/lib/calc/itemStats";
import {
  findOwnedInferiorItem,
  findOwnedInferiorItems,
  getPreviousItemUpgrades,
} from "@/data/gear/upgradePaths";
import { fixture } from "@/test/fixtures";

describe("upgrade ladder traversal", () => {
  it("returns every predecessor of a branching item, not just the first row", () => {
    // The Helix Chopper is reachable from a Treecapitator OR a Figstone Axe.
    // The old single-`find` lookup returned whichever was listed first, so a
    // player holding the other one was told they had no upgrade path.
    const prev = getPreviousItemUpgrades("HELIX_CHOPPER").map((p) => p.fromItemId);
    expect(prev).toContain("TREECAPITATOR_AXE");
    expect(prev).toContain("FIGSTONE_AXE");
  });

  it("finds an owned predecessor on either branch", () => {
    expect(
      findOwnedInferiorItem("HELIX_CHOPPER", new Set(["FIGSTONE_AXE"]))?.fromItemId,
    ).toBe("FIGSTONE_AXE");
    expect(
      findOwnedInferiorItem("HELIX_CHOPPER", new Set(["TREECAPITATOR_AXE"]))?.fromItemId,
    ).toBe("TREECAPITATOR_AXE");
  });

  it("walks several rungs up the ladder", () => {
    // Park → Canopy → Fig → Helix: owning the Park piece still counts.
    const found = findOwnedInferiorItem("HELIX_ARMOR_HELMET", new Set(["PARK_HELMET"]));
    expect(found?.fromItemId).toBe("PARK_HELMET");
  });

  it("reports the nearest predecessor first and lists all owned ones", () => {
    const all = findOwnedInferiorItems(
      "HELIX_ARMOR_HELMET",
      new Set(["PARK_HELMET", "FIG_HELMET"]),
    );
    expect(all.map((p) => p.fromItemId)).toEqual(["FIG_HELMET", "PARK_HELMET"]);
    expect(all[0].depth).toBeLessThan(all[1].depth);
  });

  it("terminates on an unknown item and on a cycle-free miss", () => {
    expect(findOwnedInferiorItem("HELIX_CHOPPER", new Set())).toBeNull();
    expect(findOwnedInferiorItem("NOT_A_REAL_ITEM", new Set(["FIG_AXE"]))).toBeNull();
  });
});

describe("upgrade report", () => {
  const lime = fixture("LATE");

  it.skipIf(!lime)("never offers an add-on for gear the player doesn't own", async () => {
    const member = await parseMember(lime);
    const { candidates } = await buildUpgradeReport(member, buildStatContext(member));
    const owned = new Set(
      member.foundGear.filter((g) => g.source !== "Unowned").map((g) => g.item.itemId),
    );

    // You cannot socket a gemstone into an item you have never held. These used
    // to be emitted with an "(Unowned)" suffix and sorted by coins-per-point
    // against real upgrades, which floated impossible purchases to the top.
    for (const c of candidates) {
      if (!c.id.startsWith("item_upgrade_")) continue;
      const targetsOwnedItem = [...owned].some((id) =>
        c.id.startsWith(`item_upgrade_${id}_`),
      );
      expect(targetsOwnedItem, `${c.id} targets unowned gear`).toBe(true);
    }
  }, 120_000);

  it.skipIf(!lime)("prices each acquisition exactly once", async () => {
    const member = await parseMember(lime);
    const { candidates } = await buildUpgradeReport(member, buildStatContext(member));

    // The reported bug: "Upgrade to Torrhus Belt on Moonglade Belt" and
    // "Upgrade Moonglade Belt → Torrhus Belt" were the same 40.6m purchase
    // listed twice, with different stat deltas.
    const acquisitions = candidates.filter((c) => c.id.startsWith("buy_base_"));
    const targets = acquisitions.map((c) => c.id.slice("buy_base_".length));
    expect(new Set(targets).size).toBe(targets.length);

    for (const t of targets) {
      const dupes = candidates.filter((c) => c.id.endsWith(`_upgrade_to_${t}`));
      expect(dupes, `duplicate acquisition row for ${t}`).toHaveLength(0);
    }
  }, 120_000);

  it.skipIf(!lime)("measures the gain against the gear actually held in that slot", async () => {
    const member = await parseMember(lime);
    const { candidates } = await buildUpgradeReport(member, buildStatContext(member));
    const helmet = candidates.find((c) => c.id === "buy_base_HELIX_ARMOR_HELMET");
    expect(helmet).toBeDefined();

    // This profile wears a Fig Helmet. The old code only looked for
    // `source === "Equipped"`, found nothing (the gear is in a loadout), and
    // credited the Helix Helmet's whole 45-Fortune stat line as the gain.
    const ff = helmet!.deltas.find((d) => d.stat === "foraging_fortune")?.amount ?? 0;
    expect(ff).toBeGreaterThan(0);
    expect(ff).toBeLessThan(45);
  }, 120_000);

  it.skipIf(!lime)("takes the cheaper route and doesn't re-buy inherited add-ons", async () => {
    const member = await parseMember(lime);
    const { candidates } = await buildUpgradeReport(member, buildStatContext(member));

    for (const c of candidates.filter((c) => c.id.startsWith("buy_base_"))) {
      if (c.maxedCostCoins === null || c.maxedCostCoins === undefined) continue;

      // Owning it fully maxed is never cheaper than owning it bare.
      expect(c.maxedCostCoins).toBeGreaterThanOrEqual(c.costCoins ?? 0);

      // Whichever route is shown must be the cheaper one.
      if (c.otherRouteCostCoins !== null && c.otherRouteCostCoins !== undefined) {
        expect(c.maxedCostCoins).toBeLessThan(c.otherRouteCostCoins);
        expect(c.route).toBe("upgrade");
      }
      // Inheriting add-ons is the only thing that makes the upgrade route
      // cheaper, so a saving must be backed by a non-empty carry-over list.
      if (c.route === "upgrade" && c.otherRouteCostCoins) {
        expect(c.carriedOver?.length ?? 0).toBeGreaterThan(0);
      }
    }
  }, 120_000);
});

describe("the report covers only best-in-slot gear", () => {
  const raw = fixture("MAXED");

  it.skipIf(!raw)("ignores spare copies and worse items in the same slot", async () => {
    // Axes were already narrowed to the active one, but armor and equipment
    // were not: every spare Mangrove Locket, Moonglade Belt and loadout copy of
    // David's Cloak got its own upgrade rows, so the report recommended coins
    // spent on gear the player will never wear.
    const member = await parseMember(raw);
    const ctx = buildStatContext(member);
    const report = await buildUpgradeReport(member, ctx);
    const text = report.candidates
      .map((c) => `${c.title ?? ""} ${("itemName" in c && c.itemName) || ""}`)
      .join(" | ");

    for (const worse of [
      "Mangrove Locket",
      "Mangrove Grippers",
      "Moonglade Belt",
      "Figstone",
      "Treecapitator",
    ]) {
      expect(text, `${worse} should not be recommended over the slot's best`).not.toContain(
        worse,
      );
    }
    // The slot winners are still covered.
    expect(text).toContain("Safari Belt");
  }, 120_000);

  it.skipIf(!raw)("picks the active axe by real stats, not by base data", async () => {
    // Two Helix Choppers score identically on `axeData` base bonuses, so a
    // strict `>` gave the slot to whichever came first in the inventory. That
    // put "Absorb X" in the report for a player whose best Chopper already has
    // Absorb X — and disagreed with the ★ on the Gear tab.
    const member = await parseMember(raw);
    const ctx = buildStatContext(member);
    const choppers = member.foundGear.filter(
      (g) => g.item.itemId === "HELIX_CHOPPER" && g.source !== "Unowned",
    );
    if (choppers.length < 2) return;
    const best = choppers
      .map((g) => ({ g, ff: getItemStats(g.item).current.foraging_fortune }))
      .sort((a, b) => b.ff - a.ff)[0];
    expect(ctx.activeAxe).toBe(best.g.item);
  }, 120_000);
});
