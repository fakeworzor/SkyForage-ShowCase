import { describe, it, expect } from "vitest";
import {
  equipment,
  EQUIPMENT_SLOTS,
  BEST_EQUIPMENT_IDS,
} from "./equipment";
import { allBestInSlotPlaceholders, isBestInSlotItemId } from "./bestInSlot";
import { getSlotBisItemId } from "./upgradePaths";

describe("best-in-slot equipment", () => {
  it("has exactly one pick per slot — a player wears four pieces", () => {
    // Bracelets are not a fifth slot; they share the gloves slot. Six items
    // were being starred on the gear page, which is two more than anyone can
    // equip at once.
    expect(EQUIPMENT_SLOTS).toHaveLength(4);
    expect(BEST_EQUIPMENT_IDS).toHaveLength(EQUIPMENT_SLOTS.length);

    const slots = BEST_EQUIPMENT_IDS.map(
      (id) => equipment.find((e) => e.itemId === id)?.slot,
    );
    // Every pick resolves to a real piece...
    expect(slots.every(Boolean), `unknown id in BEST_EQUIPMENT_IDS: ${slots}`).toBe(true);
    // ...and covers each slot exactly once.
    expect([...slots].sort()).toEqual([...EQUIPMENT_SLOTS].sort());
  });

  it("picks the strongest piece the data knows about for each slot", () => {
    for (const id of BEST_EQUIPMENT_IDS) {
      const pick = equipment.find((e) => e.itemId === id)!;
      const pickFf =
        pick.bonuses.find((b) => b.stat === "foraging_fortune")?.amount ?? 0;
      for (const rival of equipment.filter((e) => e.slot === pick.slot)) {
        const rivalFf =
          rival.bonuses.find((b) => b.stat === "foraging_fortune")?.amount ?? 0;
        // Milestone-driven pieces (David's Cloak, Safari Belt) carry 0 flat
        // Fortune, so only compare where the pick has a flat stat line.
        if (pickFf > 0) {
          expect(
            pickFf,
            `${rival.itemId} (+${rivalFf}) beats the pick ${id} (+${pickFf})`,
          ).toBeGreaterThanOrEqual(rivalFf);
        }
      }
    }
  });

  it("stars exactly the items it recommends — no hand-maintained second list", () => {
    const placeholders = allBestInSlotPlaceholders().map((p) => p.itemId);
    for (const id of placeholders) expect(isBestInSlotItemId(id)).toBe(true);
    // The pieces we explicitly do NOT recommend must not be starred.
    for (const id of ["MANGROVE_LOCKET", "MANGROVE_GRIPPERS", "TORRHUS_BELT", "MANGROVE_VINE"]) {
      expect(isBestInSlotItemId(id), `${id} should not be starred`).toBe(false);
    }
    expect(placeholders.filter((id) => equipment.some((e) => e.itemId === id)))
      .toHaveLength(4);
  });

  it("routes every equipment slot to its own best-in-slot item", () => {
    expect(getSlotBisItemId("MANGROVE_LOCKET")).toBe("HONEYCOMB_NECKLACE");
    expect(getSlotBisItemId("MANGROVE_GRIPPERS")).toBe("VEILSHROOM_BRACELET");
    expect(getSlotBisItemId("MANGROVE_VINE")).toBe("SAFARI_BELT");
    expect(getSlotBisItemId("DAVIDS_CLOAK")).toBe("DAVIDS_CLOAK");
  });
});
