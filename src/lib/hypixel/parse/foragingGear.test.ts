import { describe, it, expect, vi } from "vitest";
vi.mock("server-only", () => ({}));

import { parseMember, isForagingGear } from "@/lib/hypixel/parse/profile";
import type { McItem } from "@/lib/hypixel/nbt";
import { fixture } from "@/test/fixtures";

const item = (itemId: string, lore: string[]): McItem =>
  ({
    itemId,
    count: 1,
    name: itemId,
    lore,
    enchantments: {},
    reforge: null,
    gems: {},
  }) as unknown as McItem;

describe("isForagingGear — combat axes are not foraging axes", () => {
  it("rejects a combat axe even though it grants Foraging Fortune", () => {
    // All three of these sat in one real profile's Axes list. Each carries a
    // genuine "Foraging Fortune: +60" line, so a Fortune-or-Sweep test let
    // them through; none of them has a Sweep line.
    for (const id of [
      "STARRED_DAEDALUS_AXE",
      "RAGNAROCK_AXE",
      "AXE_OF_THE_SHREDDED",
    ]) {
      expect(
        isForagingGear(item(id, ["§7Foraging Fortune: §6+60", "§7Damage: §c+400"])),
        `${id} should not count as foraging gear`,
      ).toBe(false);
    }
  });

  it("accepts an uncatalogued axe that has a Sweep stat line", () => {
    expect(
      isForagingGear(item("SOME_FUTURE_AXE", ["§7Sweep: §2+30", "§7Foraging Fortune: §6+40"])),
    ).toBe(true);
  });

  it("still accepts every catalogued foraging axe", () => {
    expect(isForagingGear(item("HELIX_CHOPPER", []))).toBe(true);
    expect(isForagingGear(item("FIGSTONE_AXE", []))).toBe(true);
  });
});

describe("a real profile's gear list", () => {
  const dump = fixture("MAXED");

  it.skipIf(!dump)("holds no combat weapons", async () => {
    const member = await parseMember(dump);
    const ids = member.foundGear.map((g) => g.item.itemId);
    for (const id of ["STARRED_DAEDALUS_AXE", "RAGNAROCK_AXE", "AXE_OF_THE_SHREDDED"]) {
      expect(ids, `${id} leaked into the gear list`).not.toContain(id);
    }
    expect(ids).toContain("HELIX_CHOPPER");
    expect(ids).toContain("TREECAPITATOR_AXE");
  }, 60_000);
});
