import { describe, it, expect, vi } from "vitest";
vi.mock("server-only", () => ({}));

import { parseMember } from "@/lib/hypixel/parse/profile";
import {
  getItemStats,
  parseLoreStatLine,
  parseLoreStatAttribution,
} from "@/lib/calc/itemStats";
import { buildItemPanel } from "@/lib/engine/itemUpgrades";
import { fixture } from "@/test/fixtures";

describe("lore stat lines", () => {
  it("reads the leading number as the TOTAL and parentheticals as components", () => {
    // Ground truth: a Mangrove Locket's items-API base is +5 Foraging Fortune,
    // and with a booster its lore reads "+10 (+5)". The total is 10, not 15.
    expect(parseLoreStatLine(["§7Foraging Fortune: §6+10 §2(+5)"], "Foraging Fortune"))
      .toEqual({ total: 10, parts: [5] });
  });

  it("handles the two-parenthetical form the Safari Belt uses", () => {
    expect(parseLoreStatLine(["§7Foraging Fortune: §6+71 §9(+16) §2(+5)"], "Foraging Fortune"))
      .toEqual({ total: 71, parts: [16, 5] });
  });

  it("returns null when the stat is absent, rather than 0", () => {
    expect(parseLoreStatLine(["§7Speed: §f+50"], "Foraging Fortune")).toBeNull();
  });
});

describe("Safari Belt (milestone-driven, no stats in the items API)", () => {
  const lime = fixture("MAXED");

  it.skipIf(!lime)("matches the in-game tooltip exactly", async () => {
    const member = await parseMember(lime);
    const belt = member.foundGear.find((g) => g.item.itemId === "SAFARI_BELT");
    expect(belt, "profile should hold a Safari Belt").toBeDefined();

    // Owner-reported in-game tooltip (2026-08-29), Majestic Safari Belt:
    //   Sweep: +6 (+4) (+2)
    //   Foraging Fortune: +71 (+16) (+5)
    //   Foraging Wisdom: +1 (+1)
    // The items API reports `stats: {}` for this belt, so before the lore was
    // parsed the card showed only the boosters: 5 Fortune, 2 Sweep.
    const stats = getItemStats(belt!.item);
    expect(stats.current.foraging_fortune).toBe(71);
    expect(stats.current.sweep).toBe(6);
    expect(stats.current.foraging_wisdom).toBe(1);

    // Milestone portion = total minus every parenthetical.
    expect(stats.internals?.base.foraging_fortune).toBe(50);
  }, 60_000);

  it.skipIf(!lime)("shows the same number on the item card as in the tooltip", async () => {
    const member = await parseMember(lime);
    const belt = member.foundGear.find((g) => g.item.itemId === "SAFARI_BELT")!;
    const panel = await buildItemPanel(belt.item);
    // The card sums its own category bars. It used to drop anything it could
    // not attribute — the +16 from the unmodelled Majestic reforge — and so
    // disagreed with the item's real stat line.
    expect(panel!.summary.current.foraging_fortune).toBe(71);
    expect(panel!.summary.current.sweep).toBe(6);
    expect(panel!.summary.current.foraging_wisdom).toBe(1);
  }, 60_000);
});

describe("panel totals vs the item's real stat line", () => {
  const lime = fixture("MAXED");

  it.skipIf(!lime)("the card total equals the item's own tooltip, both directions", async () => {
    // Two real failures, opposite signs:
    //  - UNDER: bars that could not attribute a contribution dropped it, so a
    //    Majestic Safari Belt's +16 reforge vanished and the card said 55/71.
    //  - OVER: First Impression's +10 Sweep is a first-hit bonus that Hypixel
    //    does not fold into the flat Sweep line, so a Helix Chopper's bars
    //    summed to 78 against a real +66.3.
    //
    // Deduped by item ID: `buildItemPanel` fetches live prices per call, and
    // walking every duplicate in a large profile took ~15 minutes and hammered
    // the price API for no extra coverage.
    const member = await parseMember(lime);
    const seen = new Set<string>();
    for (const g of member.foundGear) {
      if (g.source === "Unowned" || seen.has(g.item.itemId)) continue;
      seen.add(g.item.itemId);
      const stats = getItemStats(g.item);
      if (!stats.internals) continue;
      const panel = await buildItemPanel(g.item);
      if (!panel) continue;
      for (const key of ["foraging_fortune", "sweep", "foraging_wisdom"] as const) {
        expect(
          panel.summary.current[key],
          `${g.item.itemId} ${key}: card disagrees with the item tooltip`,
        ).toBeCloseTo(stats.current[key], 0);
      }
    }
    expect(seen.size).toBeGreaterThan(5);
  }, 300_000);
});

describe("the tooltip is authoritative", () => {
  const lime = fixture("MAXED");

  it("attributes each parenthetical by its colour code", () => {
    // §9 reforge · §d gemstones · §2 booster
    const a = parseLoreStatAttribution(
      ["§7Foraging Fortune: §6+105 §9(+6) §d(+32) §2(+10)"],
      "Foraging Fortune",
    )!;
    expect(a.total).toBe(105);
    expect(a.reforge).toBe(6);
    expect(a.gems).toBe(32);
    expect(a.booster).toBe(10);
    expect(a.base).toBe(57); // enchants/stars/milestones, not broken out
  });

  it("keeps decimals — the old parser floored +59.5 to 59", () => {
    const a = parseLoreStatAttribution(
      ["§7Foraging Fortune: §6+59.5 §9(+4.5) §2(+5)"],
      "Foraging Fortune",
    )!;
    expect(a.total).toBe(59.5);
    expect(a.reforge).toBe(4.5);
    expect(a.booster).toBe(5);
    expect(a.base).toBe(50);
  });

  it.skipIf(!lime)("does not re-add a booster the total already contains", async () => {
    // A Marshy David's Cloak reads "+59.5 §9(+4.5) §2(+5)" in game. Because
    // reconciliation was skipped for this item, the model treated 59.5 as a
    // base and added the +5 booster again, reporting 64.5.
    const member = await parseMember(lime);
    const cloak = member.foundGear.find(
      (g) => g.item.itemId === "DAVIDS_CLOAK" && g.item.reforge === "marshy",
    );
    if (!cloak) return;
    expect(getItemStats(cloak.item).current.foraging_fortune).toBe(59.5);
  }, 60_000);
});

describe("a card's ceiling is its own, and is reachable", () => {
  const lime = fixture("MAXED");

  it.skipIf(!lime)("never shows a stat above its own maximum", async () => {
    // The card used to divide by the BEST-IN-SLOT item's ceiling instead of
    // the item's own, which produced rows no upgrade could explain:
    //   Mangrove Locket   10/30  (the Honeycomb Necklace's ceiling)
    //   Moonglade Belt    10/5   (over its own max — the yardstick was a
    //                             lore-less Safari Belt dummy, whose Fortune
    //                             lives entirely in lore, so it collapsed to
    //                             the booster value alone)
    const member = await parseMember(lime);
    const seen = new Set<string>();
    for (const g of member.foundGear) {
      if (g.source === "Unowned" || seen.has(g.item.itemId)) continue;
      seen.add(g.item.itemId);
      const panel = await buildItemPanel(g.item);
      if (!panel) continue;
      for (const key of [
        "foraging_fortune",
        "sweep",
        "foraging_wisdom",
        "timber",
      ] as const) {
        expect(
          panel.summary.max[key],
          `${g.item.itemId} ${key}: current exceeds the item's own max`,
        ).toBeGreaterThanOrEqual(panel.summary.current[key]);
      }
    }
    expect(seen.size).toBeGreaterThan(5);
  }, 300_000);

  it.skipIf(!lime)("counts Forest Pledge VI, so maxed Helix armor reads 105/105", async () => {
    // Owner-reported: "the maxed fixture armors are 105/103 FF". Forest Pledge was
    // capped at V (+10) in the data; the real enchant reaches VI (+12) via a
    // Water Hyacinth, which is what his four pieces carry.
    const member = await parseMember(lime);
    const helmet = member.foundGear.find(
      (g) => g.item.itemId === "HELIX_ARMOR_HELMET",
    );
    if (!helmet) return;
    expect(Number(helmet.item.enchantments["forest_pledge"])).toBe(6);
    const panel = await buildItemPanel(helmet.item);
    expect(panel!.summary.current.foraging_fortune).toBe(105);
    expect(panel!.summary.max.foraging_fortune).toBe(105);
  }, 120_000);

  it.skipIf(!lime)("gives the axe a Timber bar read off the tooltip", async () => {
    // Timber landed in 0.27.0.24 and prints as a percent ("Timber: §4+1.02%").
    // On items it comes from Petalfall; 1.02 is Petalfall V's +1 carrying the
    // profile-wide 1.02x foraging multiplier.
    const member = await parseMember(lime);
    const axe = member.foundGear.find((g) => g.item.itemId === "HELIX_CHOPPER");
    if (!axe) return;
    const panel = await buildItemPanel(axe.item);
    const timber = panel!.categories.filter((b) => b.stat === "timber");
    expect(timber.length).toBeGreaterThan(0);
    expect(panel!.summary.current.timber).toBeCloseTo(1.02, 2);
  }, 120_000);
});

describe("an item's ceiling includes what it crafts into", () => {
  const lime = fixture("MAXED");

  it.skipIf(!lime)("raises a Figstone Splitter to the Helix Chopper's ceiling", async () => {
    // A Figstone Splitter crafts into a Helix Chopper, so the Fortune it can
    // ultimately reach is the Chopper's — and "Upgrade to Helix Chopper" is
    // already in its upgrade list, so the ceiling and the cost agree.
    const member = await parseMember(lime);
    const figstone = member.foundGear.find((g) => g.item.itemId === "FIGSTONE_AXE");
    if (!figstone) return;
    const figPanel = await buildItemPanel(figstone.item);
    const chopper = member.foundGear.find(
      (g) => g.item.itemId === "HELIX_CHOPPER",
    );
    const chopperPanel = chopper ? await buildItemPanel(chopper.item) : null;

    // Well above what a Figstone alone could ever reach.
    expect(figPanel!.summary.max.foraging_fortune).toBeGreaterThan(120);
    expect(figPanel!.upgrades.map((u) => u.title)).toContain("Upgrade to Helix Chopper");
    // And it quotes the SAME ceiling the finished axe does — the point of the
    // carried multiplier. Before it, the Figstone quoted the Chopper's bare
    // modelled 139 while the Chopper's own card read 141.78.
    if (chopperPanel) {
      expect(figPanel!.summary.max.foraging_fortune).toBeCloseTo(
        chopperPanel.summary.max.foraging_fortune,
        1,
      );
    }
  }, 120_000);

  it.skipIf(!lime)("leaves an item with no ladder on its own ceiling", async () => {
    // The counterpart: a Mangrove Locket has no craft path to the Honeycomb
    // Necklace, so it must NOT inherit that slot's ceiling.
    const member = await parseMember(lime);
    const locket = member.foundGear.find((g) => g.item.itemId === "MANGROVE_LOCKET");
    if (!locket) return;
    const panel = await buildItemPanel(locket.item);
    expect(panel!.summary.max.foraging_fortune).toBeLessThan(20);
  }, 120_000);
});

describe("the unattributed multiplier is NOT the recombobulator", () => {
  const lime = fixture("MAXED");

  it.skipIf(!lime)("appears on un-recombed items and is absent on recombed ones", async () => {
    // Tested directly because it was a plausible hypothesis worth killing:
    // if recombobulation caused the ~2% gap between an item's tooltip and the
    // sum of its bars, every recombed item would show it and no un-recombed
    // one would. Both halves fail.
    //
    //   Helix armor        recomb=Y  ratio 1.0000   <- recombed, no gap
    //   Treecapitator      recomb=Y  ratio 1.0000   <- recombed, no gap
    //   Figstone Splitter  recomb=n  ratio 1.0200   <- NOT recombed, has it
    //
    // It also is not profile-wide: this same profile's armor shows no gap
    // while its axes all show exactly 2%. Still unattributed — see
    // the project's data-sourcing notes (see the "Star upgrades" reference notes).
    const member = await parseMember(lime);
    const ratio = (itemId: string, pred?: (ff: number) => boolean) => {
      const g = member.foundGear.find(
        (e) =>
          e.item.itemId === itemId &&
          e.source !== "Unowned" &&
          (!pred || pred(getItemStats(e.item).current.foraging_fortune)),
      );
      if (!g) return null;
      const stats = getItemStats(g.item);
      return { recombed: stats.internals?.isRecombed ?? false, stats };
    };

    const helmet = ratio("HELIX_ARMOR_HELMET");
    const figstone = ratio("FIGSTONE_AXE", (ff) => ff === 35.7);
    if (!helmet || !figstone) return;

    // Recombed, and its tooltip is exactly the sum of its modelled parts.
    expect(helmet.recombed).toBe(true);
    expect(helmet.stats.current.foraging_fortune).toBe(105);

    // NOT recombed, and its tooltip is 2% above its bare base of 35.
    expect(figstone.recombed).toBe(false);
    expect(figstone.stats.current.foraging_fortune).toBe(35.7);
    expect(figstone.stats.internals?.base.foraging_fortune).toBe(35);
  }, 120_000);
});

describe("the header equals the tooltip to the decimal", () => {
  const lime = fixture("MAXED");

  it.skipIf(!lime)("does not truncate a sub-0.5 remainder", async () => {
    // The maxed Helix Chopper reads `Foraging Wisdom: +18.36`. Our bars
    // attribute 5 reforge + 3 booster + 10 Absorb X = 18, and the 0.36 leftover
    // used to fall under the threshold that decides whether to draw an
    // "Unmodelled" bar — taking the header down with it, so a maxed item read
    // 18/18.4. The threshold now governs the BAR only; totals always
    // reconcile.
    const member = await parseMember(lime);
    const maxed = member.foundGear.find(
      (g) =>
        g.item.itemId === "HELIX_CHOPPER" &&
        getItemStats(g.item).current.foraging_wisdom > 18,
    );
    if (!maxed) return;
    const panel = await buildItemPanel(maxed.item);
    expect(panel!.summary.current.foraging_wisdom).toBeCloseTo(18.36, 2);
    expect(panel!.summary.max.foraging_wisdom).toBeCloseTo(18.36, 2);
    // Nothing left to buy on this axe.
    expect(panel!.upgrades).toHaveLength(0);
    expect(panel!.completionCost).toBe(0);
  }, 120_000);

  it.skipIf(!lime)("models the equipment reforge instead of dumping it in Unmodelled", async () => {
    // `itemStats` re-listed the best reforge per category with a hardcoded
    // ternary whose `null` for equipment outlived the patch that shipped
    // Marshy. Every equipment piece lost its reforge bar (zero ceiling) and
    // the tooltip's reforge Fortune fell into "Unmodelled" — so a Marshy
    // Honeycomb Necklace read a maxed 32.5/32.5 while still offering a
    // Recombobulator that its own ceiling said gained nothing.
    const member = await parseMember(lime);
    const necklace = member.foundGear.find(
      (g) => g.item.itemId === "HONEYCOMB_NECKLACE",
    );
    if (!necklace) return;
    const stats = getItemStats(necklace.item);
    expect(stats.internals?.bestReforgeName).toBe("Marshy");
    expect(stats.internals?.reforgeFortuneBest).toBeGreaterThan(0);

    const panel = await buildItemPanel(necklace.item);
    expect(
      panel!.categories.some((b) => b.id.startsWith("unmodelled_")),
      "the reforge should be attributed, not unmodelled",
    ).toBe(false);
    // Recomb is offered, and the ceiling now reflects what it would gain.
    expect(panel!.summary.max.foraging_fortune).toBeGreaterThan(
      panel!.summary.current.foraging_fortune,
    );
  }, 120_000);
});

describe("Ultimate Enchantments are mutually exclusive", () => {
  const lime = fixture("MAXED");

  it.skipIf(!lime)("never offers a second Ultimate to an axe that has one", async () => {
    // An item can hold only ONE Ultimate, and applying a second overwrites the
    // first, so offering Missile V to an axe running First Impression V is not
    // an upgrade — it destroys the enchant already there.
    // https://hypixelskyblock.minecraft.wiki/w/Ultimate_Enchantments
    const member = await parseMember(lime);
    const axe = member.foundGear.find(
      (g) =>
        g.item.itemId === "HELIX_CHOPPER" &&
        (g.item.enchantments["ultimate_first_impression"] ?? 0) > 0,
    );
    if (!axe) return;
    const panel = await buildItemPanel(axe.item);
    expect(panel!.upgrades.map((u) => u.title).join(" ")).not.toContain("Missile");
  }, 120_000);

  it.skipIf(!lime)("offers exactly one Ultimate to an axe that has none", async () => {
    // And an axe with no Ultimate must be offered one, not every candidate:
    // billing for First Impression AND Missile quotes a set that cannot
    // coexist, and double-charges the cost-to-max for it.
    const member = await parseMember(lime);
    const bare = member.foundGear.find(
      (g) =>
        g.item.itemId === "FIGSTONE_AXE" &&
        (g.item.enchantments["ultimate_first_impression"] ?? 0) === 0 &&
        (g.item.enchantments["ultimate_missile"] ?? 0) === 0,
    );
    if (!bare) return;
    const panel = await buildItemPanel(bare.item);
    const titles = panel!.upgrades.map((u) => u.title);
    const ultimates = titles.filter(
      (t) => t.startsWith("First Impression") || t.startsWith("Missile"),
    );
    expect(ultimates).toHaveLength(1);
    expect(ultimates[0]).toContain("First Impression");
  }, 120_000);

  it.skipIf(!lime)("offers the non-stat Foraging enchants", async () => {
    // Karma and Woodsplitter move no bar, which is exactly why they were
    // missing: the engine only emitted rows that carried a stat delta.
    const member = await parseMember(lime);
    const bare = member.foundGear.find(
      (g) => g.item.itemId === "FIGSTONE_AXE" && !g.item.enchantments["karma"],
    );
    if (!bare) return;
    const panel = await buildItemPanel(bare.item);
    const karma = panel!.upgrades.find((u) => u.title.startsWith("Karma"));
    expect(karma, "Karma should be offered").toBeDefined();
    expect(karma!.delta).toBe(0);
    expect(karma!.benefit).toBeTruthy();
  }, 120_000);
});
