import "server-only";
import type { ParsedMember } from "@/lib/hypixel/parse/profile";
import type { StatBonus, StatId } from "@/lib/types/stats";
import { axes as axeData, isAxeItemId } from "@/data/gear/axes";
import { armorSets } from "@/data/gear/armor";
import { equipment as equipmentData } from "@/data/gear/equipment";
import {
  allBestInSlotPlaceholders,
  bestEquipmentPlaceholders,
} from "@/data/gear/bestInSlot";
import { findOwnedInferiorItems } from "@/data/gear/upgradePaths";
import {
  hotfPerks,
  hotfLevelCost,
  hotfTotalCost,
  PERK_LAYOUT,
  perkCurrency,
  type WhisperCurrency,
} from "@/data/hotf";
import { getPrices, type ItemPrice } from "@/lib/prices/priceService";
import type { StatContext } from "./statContext";
import { stripMcCodes } from "@/lib/mc";
import { buildItemPanel } from "@/lib/engine/itemUpgrades";
import { getItemStats } from "@/lib/calc/itemStats";
import { getLowestBinPet } from "@/lib/prices/auctions";
import { foragingAttributeShards, attributeLevel, SHARDS_TO_MAX } from "@/data/shards";
import { petLevel } from "@/lib/calc/pets";
import type { McItem } from "@/lib/hypixel/nbt";

export interface UpgradeCandidate {
  id: string;
  title: string;
  kind: "enchant" | "gear" | "equipment" | "hotf";
  /** Item ID for the texture icon; undefined for non-item upgrades (HOTF). */
  iconItemId?: string;
  actionText: string;
  deltas: StatBonus[];
  costCoins: number | null;
  costWhispers: number | null;
  /**
   * Which whisper pool `costWhispers` is denominated in. 0.27 split the
   * currency, so a bare number is ambiguous — Forest and Desert Whispers are
   * earned from different trees and cannot be substituted. Null for
   * coin-priced candidates.
   */
  whisperCurrency: WhisperCurrency | null;
  priceSource: "bazaar" | "ah" | "unpriced" | "whispers";
  conditional?: boolean;
  hotfNextCost?: number | null;
  hotfNextDeltas?: StatBonus[];
  hotfMaxCost?: number | null;
  hotfMaxDeltas?: StatBonus[];

  // --- Gear acquisition rows only -----------------------------------------
  /**
   * Total to own this item AND fully max it, by the cheaper of the two routes
   * below. `costCoins` is just the bare item; this is the finished article.
   */
  maxedCostCoins?: number | null;
  /**
   * Gain once fully maxed, measured against what the slot holds *right now*
   * (full current stats, not base). `deltas` is the bare-item base-line gain.
   */
  maxedDeltas?: StatBonus[];
  /**
   * "upgrade" — convert an owned predecessor, keeping its add-ons.
   * "buy" — start from a bare item and buy every add-on.
   * Whichever totals less; ties go to "upgrade".
   */
  route?: "upgrade" | "buy";
  /** What the upgrade route inherits, so it isn't paid for twice. */
  carriedOver?: string[];
  /** The item the "upgrade" route converts, for a plain-English explanation. */
  routeFromItemName?: string | null;
  /** Cost of the rejected route, so the comparison is visible. */
  otherRouteCostCoins?: number | null;
  /** True when the add-on rows for this item are folded into `maxedCostCoins`. */
  foldsAddOns?: boolean;
}

export interface UpgradeReport {
  candidates: UpgradeCandidate[];
  /** What the engine looked at, so gaps are explicit rather than silent. */
  sourcesConsidered: string[];
}

function diffBonuses(next: StatBonus[], current: StatBonus[]): StatBonus[] {
  const stats = new Set<StatId>([
    ...next.map((b) => b.stat),
    ...current.map((b) => b.stat),
  ]);
  const out: StatBonus[] = [];
  for (const stat of stats) {
    const sum = (list: StatBonus[]) =>
      list.filter((b) => b.stat === stat).reduce((s, b) => s + b.amount, 0);
    const delta = sum(next) - sum(current);
    if (delta > 0) out.push({ stat, amount: delta });
  }
  return out;
}


function getSlot(itemId: string): "helmet" | "chestplate" | "leggings" | "boots" | null {
  if (itemId.endsWith("HELMET") || itemId.endsWith("CAP") || itemId.endsWith("MASK")) return "helmet";
  if (itemId.endsWith("CHESTPLATE") || itemId.endsWith("MAIL")) return "chestplate";
  if (itemId.endsWith("LEGGINGS") || itemId.endsWith("TROUSERS")) return "leggings";
  if (itemId.endsWith("BOOTS") || itemId.endsWith("STRIDERS")) return "boots";
  return null;
}

/**
 * Equipment slot from the gear data rather than a hardcoded ID list — 0.27
 * added two more belts (Torrhus and Safari), and a literal table here would
 * have silently treated both as slotless.
 */
const EQUIP_SLOT_BY_ID = new Map(
  equipmentData.map((e) => [e.itemId, e.slot === "necklace" ? "neck" : e.slot]),
);

function getEquipSlot(itemId: string): string | null {
  return EQUIP_SLOT_BY_ID.get(itemId) ?? null;
}

/**
 * Which equipment slot an item competes for. Used to find the item a purchase
 * would actually replace — the old code only looked at `source === "Equipped"`
 * and, when it found nothing, credited the new item's *entire* stat line as the
 * gain. That reported "Buy Helix Helmet: +45 Fortune" to a player already
 * wearing a Fig Helmet worth 30 of it.
 */
function slotKeyOf(itemId: string): string | null {
  if (isAxeItemId(itemId)) return "axe";
  const armor = getSlot(itemId);
  if (armor) return `armor:${armor}`;
  const equip = getEquipSlot(itemId);
  if (equip) return `equip:${equip}`;
  return null;
}

/** Base stat line of an item, as a plain triple. */
function baseStatsOf(item: McItem | null) {
  const b = item ? getItemStats(item).internals?.base : null;
  return b ?? { foraging_fortune: 0, sweep: 0, foraging_wisdom: 0 };
}

/** Full *current* stat line (base + reforge + gems + enchants + …). */
function currentStatsOf(item: McItem | null) {
  const c = item ? getItemStats(item).current : null;
  return {
    foraging_fortune: c?.foraging_fortune ?? 0,
    sweep: c?.sweep ?? 0,
    foraging_wisdom: c?.foraging_wisdom ?? 0,
  };
}

type StatTriple = { foraging_fortune: number; sweep: number; foraging_wisdom: number };

function positiveDeltas(next: StatTriple, current: StatTriple): StatBonus[] {
  const out: StatBonus[] = [];
  const ff = next.foraging_fortune - current.foraging_fortune;
  const sw = next.sweep - current.sweep;
  const wis = next.foraging_wisdom - current.foraging_wisdom;
  if (ff > 0) out.push({ stat: "foraging_fortune", amount: ff });
  if (sw > 0) out.push({ stat: "sweep", amount: sw });
  if (wis > 0) out.push({ stat: "foraging_wisdom", amount: wis });
  return out;
}

/**
 * Add-on rows that do NOT survive converting one item into another, so the
 * upgrade route still has to pay for them.
 *
 * Stars are re-applied per item — the Forest Essence spent on a Fig Chestplate
 * does not follow it into a Helix Chestplate. Treating an unknown as
 * non-carrying overstates the upgrade cost, which is the safe direction for a
 * "which route is cheaper" comparison: it never talks someone into the upgrade
 * route on a saving that doesn't exist.
 */
const NON_CARRYING_UPGRADE_IDS = new Set(["stars"]);

export async function buildUpgradeReport(
  member: ParsedMember,
  ctx: StatContext,
): Promise<UpgradeReport> {
  const candidates: UpgradeCandidate[] = [];
  const sourcesConsidered = [
    "Axe upgrade ladder (Seriously Damaged → Helix Chopper)",
    "Axe/Armor/Equipment upgrades (Reforges, Recombs, Gems, Enchants, Boosters, Stars)",
    "Attribute Shards fusing (Foraging)",
    "Foraging Pets buying/maxing (Jade Dragon Symbiosis)",
    "Heart of the Forest perks (Forest & Desert Whispers)",
  ];

  // 1. Gather all price IDs needed
  const priceIds = new Set<string>();
  for (const axe of axeData) priceIds.add(axe.itemId);
  for (const set of armorSets) set.pieceItemIds.forEach((id) => priceIds.add(id));
  for (const eq of equipmentData) priceIds.add(eq.itemId);
  for (const shard of foragingAttributeShards) priceIds.add(shard.shardId);
  const prices = await getPrices([...priceIds]);

  const priceOf = (itemId: string): ItemPrice =>
    prices[itemId] ?? { coins: null, source: "unpriced" };

  // 2. Fetch pet prices from live BIN
  const petSpec: Record<string, { name: string; maxRarity: string; maxLevel: number }> = {
    MONKEY: { name: "Monkey", maxRarity: "LEGENDARY", maxLevel: 100 },
    OCELOT: { name: "Ocelot", maxRarity: "LEGENDARY", maxLevel: 100 },
    FROG: { name: "Frog", maxRarity: "MYTHIC", maxLevel: 100 },
    SLOTH: { name: "Sloth", maxRarity: "LEGENDARY", maxLevel: 100 },
    GIRAFFE: { name: "Giraffe", maxRarity: "LEGENDARY", maxLevel: 100 },
    LION: { name: "Lion", maxRarity: "LEGENDARY", maxLevel: 100 },
  };
  const petPriceEntries = await Promise.all(
    Object.entries(petSpec).map(async ([type, s]) => {
      const coins = await getLowestBinPet(type, s.maxRarity, s.maxLevel);
      return [type, coins] as const;
    })
  );
  const petPrices = Object.fromEntries(petPriceEntries);

  // 3. Build Gear items list (owned + missing best-in-slot placeholders)
  const gearItems: { item: McItem; source: string }[] = [];
  // `foundGear` can already carry "Unowned" placeholder entries, so filtering
  // on the source is required — otherwise a placeholder counts as owned, which
  // both suppresses its own acquisition row and lets it act as a prerequisite.
  const ownedIds = new Set(
    member.foundGear.filter((g) => g.source !== "Unowned").map((g) => g.item.itemId),
  );
  const isAxe = (itemId: string) => isAxeItemId(itemId);

  /**
   * Owned gear, reduced to ONE item per slot: the best copy the player has.
   *
   * Axes were already narrowed to the active one, but armor and equipment were
   * not — so a profile holding a spare Mangrove Locket, a Moonglade Belt and a
   * loadout copy of David's Cloak got upgrade rows for every one of them, and
   * the report recommended spending coins on gear the player will never wear.
   * The Upgrades tab now advises on the set actually in use, which is the same
   * item the Gear tab stars and the same one its cost-to-max badge prices.
   *
   * Ranked by the full current stat line, matching `itemStatScore` on the gear
   * page, so the two views cannot disagree about which copy is "the" item.
   */
  const scoreOwned = (item: McItem) => {
    const c = currentStatsOf(item);
    return c.foraging_fortune + c.sweep + c.foraging_wisdom;
  };
  const bestPerSlot = new Map<string, { item: McItem; source: string }>();
  const unslotted = new Map<string, { item: McItem; source: string }>();
  for (const g of member.foundGear) {
    if (g.source === "Unowned") continue;
    // The active axe wins its slot outright when we know it — that is the axe
    // the player is swinging, whatever else is in their chests.
    if (isAxe(g.item.itemId) && ctx.activeAxe && g.item !== ctx.activeAxe) continue;
    const key = slotKeyOf(g.item.itemId);
    const bucket = key ? bestPerSlot : unslotted;
    const bucketKey = key ?? g.item.itemId;
    const cur = bucket.get(bucketKey);
    if (!cur || scoreOwned(g.item) > scoreOwned(cur.item)) {
      bucket.set(bucketKey, { item: g.item, source: g.source });
    }
  }
  gearItems.push(...bestPerSlot.values(), ...unslotted.values());

  // Inject missing best-in-slot placeholders (shared with the gear page —
  // see src/data/gear/bestInSlot.ts; this used to be a second, independently
  // drifting copy of the same tables).
  for (const { itemId, item } of allBestInSlotPlaceholders()) {
    if (!ownedIds.has(itemId)) {
      gearItems.push({ source: "Unowned", item: item as McItem });
    }
  }


  const bestEquipIds = bestEquipmentPlaceholders().map((p) => p.itemId);

  /**
   * Items we emit an acquisition row for. Their own `upgrade_to_*` panel row is
   * suppressed below, otherwise the same purchase appears twice with different
   * numbers — "Upgrade to Torrhus Belt on Moonglade Belt (+5)" alongside
   * "Upgrade Moonglade Belt → Torrhus Belt (+10)", both costing 40.6m.
   */
  const acquisitionTargets = new Set(
    gearItems.filter((g) => g.source === "Unowned").map((g) => g.item.itemId),
  );

  // Best item the player actually owns per slot — the thing a purchase would
  // replace, and so the honest baseline for "how much does this gain me".
  const bestOwnedBySlot = new Map<string, McItem>();
  for (const { item, source } of gearItems) {
    if (source === "Unowned") continue;
    const key = slotKeyOf(item.itemId);
    if (!key) continue;
    const score = (i: McItem) => {
      const b = baseStatsOf(i);
      return b.foraging_fortune + b.sweep;
    };
    const cur = bestOwnedBySlot.get(key);
    if (!cur || score(item) > score(cur)) bestOwnedBySlot.set(key, item);
  }
  if (ctx.activeAxe) bestOwnedBySlot.set("axe", ctx.activeAxe);

  const panelCache = new Map<string, Awaited<ReturnType<typeof buildItemPanel>>>();
  const panelOf = async (item: McItem) => {
    const key = `${item.itemId}|${item.reforge ?? ""}|${JSON.stringify(item.gems)}|${JSON.stringify(item.enchantments)}|${item.lore.length}`;
    if (!panelCache.has(key)) panelCache.set(key, await buildItemPanel(item));
    return panelCache.get(key)!;
  };

  // Built from the full inventory, not `gearItems` — that list deliberately
  // drops every axe but the active one, which would hide a Treecapitator or
  // Figstone Axe sitting in a chest that is a perfectly good conversion source.
  const ownedItemById = new Map<string, McItem>();
  for (const g of member.foundGear) {
    if (g.source !== "Unowned" && !ownedItemById.has(g.item.itemId)) {
      ownedItemById.set(g.item.itemId, g.item);
    }
  }

  const mapPanelDeltas = (u: { stat: string; delta: number; secondStat?: string; secondDelta?: number }) => {
    const deltas: StatBonus[] = [];
    const mapStat = (s: string, d: number) => {
      if (s === "fortune") deltas.push({ stat: "foraging_fortune", amount: d });
      else if (s === "sweep") deltas.push({ stat: "sweep", amount: d });
      else if (s === "wisdom") deltas.push({ stat: "foraging_wisdom", amount: d });
    };
    mapStat(u.stat, u.delta);
    if (u.secondStat && u.secondDelta) mapStat(u.secondStat, u.secondDelta);
    return deltas;
  };

  // 4. Calculate upgrades for all gear items
  for (const { item, source } of gearItems) {
    const isUnowned = source === "Unowned";
    const panel = await panelOf(item);

    // ---- Unowned: ONE acquisition row, with the add-ons folded in ----------
    //
    // Add-ons are not separately actionable on an item you don't own — you
    // cannot socket a gemstone into a Helix Helmet you have never held. They
    // used to be listed as standalone rows ("Perfect Citrine on Helix Helmet
    // (Unowned)"), sorted by coins-per-point against real upgrades, which put
    // impossible purchases at the top of the table.
    if (isUnowned) {
      const price = priceOf(item.itemId);
      const slotKey = slotKeyOf(item.itemId);
      const currentItem = slotKey ? (bestOwnedBySlot.get(slotKey) ?? null) : null;

      const addOns = (panel?.upgrades ?? []).filter((u) => !u.id.startsWith("upgrade_to_"));
      const sumCost = (list: typeof addOns) =>
        list.reduce((s, u) => s + (u.costCoins ?? 0), 0);
      const itemCost = price.coins ?? 0;
      const buyFreshTotal = itemCost + sumCost(addOns);

      // Any owned item up the chain is a claim on this one — a Fig Helmet
      // counts toward a Helix Helmet even though the ladder runs
      // Park → Canopy → Fig → Helix. Where several are owned (the axe ladder
      // branches), take whichever converts cheapest: an add-on the predecessor
      // already carries is one this item doesn't have to buy.
      let best: {
        prereq: { fromItemId: string; fromItemName: string };
        carried: typeof addOns;
        total: number;
      } | null = null;
      for (const cand of findOwnedInferiorItems(item.itemId, ownedIds)) {
        const prereqItem = ownedItemById.get(cand.fromItemId);
        if (!prereqItem) continue;
        const prereqPanel = await panelOf(prereqItem);
        const stillNeeded = new Set((prereqPanel?.upgrades ?? []).map((u) => u.id));
        const carried = addOns.filter(
          (u) => !stillNeeded.has(u.id) && !NON_CARRYING_UPGRADE_IDS.has(u.id),
        );
        const carriedIds = new Set(carried.map((u) => u.id));
        const total = itemCost + sumCost(addOns.filter((u) => !carriedIds.has(u.id)));
        if (!best || total < best.total) best = { prereq: cand, carried, total };
      }

      // Cheaper of the two routes. The conversion itself is priced at the
      // target's market value — there's no recipe-cost feed — so the upgrade
      // route can only tie or win, and the saving shown is exactly the add-ons
      // inherited, never a discount on the item.
      const upgradeTotal = best?.total ?? buyFreshTotal;
      const carried = best?.carried ?? [];
      const prereq = best?.prereq ?? null;
      const useUpgrade = best !== null && upgradeTotal <= buyFreshTotal;
      const maxedCost = price.coins === null ? null : Math.min(upgradeTotal, buyFreshTotal);
      const otherCost = price.coins === null ? null : Math.max(upgradeTotal, buyFreshTotal);

      const deltas = positiveDeltas(baseStatsOf(item), baseStatsOf(currentItem));
      const maxedDeltas = panel
        ? positiveDeltas(panel.summary.max, currentStatsOf(currentItem))
        : [];

      if (deltas.length > 0 || maxedDeltas.length > 0) {
        candidates.push({
          id: `buy_base_${item.itemId}`,
          title: currentItem
            ? `Upgrade ${stripMcCodes(currentItem.name)} → ${stripMcCodes(item.name)}`
            : `Buy ${stripMcCodes(item.name)}`,
          kind: bestEquipIds.includes(item.itemId) ? "equipment" : "gear",
          iconItemId: item.itemId,
          actionText: useUpgrade
            ? `Convert your ${prereq!.fromItemName}${carried.length ? ` — keeps ${carried.length} upgrade${carried.length > 1 ? "s" : ""}` : ""}`
            : currentItem
              ? `Buy new, then add every upgrade yourself`
              : "Obtain first item in slot",
          deltas,
          costCoins: price.coins,
          costWhispers: null,
          whisperCurrency: null,
          priceSource: price.source === "unpriced" ? "unpriced" : "ah",
          maxedCostCoins: maxedCost,
          maxedDeltas,
          route: useUpgrade ? "upgrade" : "buy",
          carriedOver: carried.map((u) => u.title),
          routeFromItemName: useUpgrade && prereq ? prereq.fromItemName : null,
          otherRouteCostCoins: best && otherCost !== maxedCost ? otherCost : null,
          foldsAddOns: addOns.length > 0,
        });
      }
      continue; // add-on rows stay folded into the row above
    }

    // ---- Owned: each add-on is a real, independently actionable purchase ----
    if (!panel) continue;
    for (const u of panel.upgrades) {
      // Suppressed: the unowned target's own acquisition row already prices
      // this exact purchase, with a correct baseline and the add-ons folded in.
      if (u.id.startsWith("upgrade_to_")) {
        const toId = u.id.slice("upgrade_to_".length);
        if (acquisitionTargets.has(toId)) continue;
      }

      const deltas = mapPanelDeltas(u);
      if (deltas.length === 0) continue;

      candidates.push({
        id: `item_upgrade_${item.itemId}_${u.id}`,
        title: `${u.title} on ${stripMcCodes(item.name)}`,
        kind: bestEquipIds.includes(item.itemId) ? "equipment" : "gear",
        iconItemId: u.iconItemId,
        actionText: u.info,
        deltas,
        costCoins: u.costCoins,
        costWhispers: null,
        whisperCurrency: null,
        priceSource: u.costCoins !== null ? "ah" : "unpriced",
      });
    }
  }

  // 5. Calculate Attribute Shards fusing upgrades
  if (member.attributes) {
    for (const shard of foragingAttributeShards) {
      const maxShards = SHARDS_TO_MAX[shard.rarity];
      const fused = Math.min(member.attributes[shard.attributeId] ?? 0, maxShards);
      const remaining = Math.max(0, maxShards - fused);
      if (remaining === 0) continue;
      
      const price = priceOf(shard.shardId);
      const cost = price.coins !== null ? price.coins * remaining : null;
      
      if (shard.bonusesAt) {
        const currentLevel = attributeLevel(shard.rarity, fused);
        const currentBonuses = shard.bonusesAt(currentLevel);
        const maxBonuses = shard.bonusesAt(shard.maxLevel);
        const deltas = diffBonuses(maxBonuses, currentBonuses);
        
        if (deltas.length > 0) {
          candidates.push({
            id: `attribute_${shard.attributeId}`,
            title: `Max out ${shard.name} Attribute (Lvl ${currentLevel} → 10)`,
            kind: "enchant",
            iconItemId: shard.shardId,
            actionText: `Fuse ${remaining} × ${shard.shardName} to max level`,
            deltas,
            costCoins: cost,
            costWhispers: null,
          whisperCurrency: null,
            priceSource: price.source === "unpriced" ? "unpriced" : "bazaar",
          });
        }
      }
    }
  }

  // 6. Calculate Foraging Pets Symbiosis upgrades
  const uniqueMaxedForagingPets = (() => {
    const spec: Record<string, { maxRarity: string; maxLevel: number }> = {
      MONKEY: { maxRarity: "LEGENDARY", maxLevel: 100 },
      OCELOT: { maxRarity: "LEGENDARY", maxLevel: 100 },
      FROG: { maxRarity: "MYTHIC", maxLevel: 100 },
      SLOTH: { maxRarity: "LEGENDARY", maxLevel: 100 },
      GIRAFFE: { maxRarity: "LEGENDARY", maxLevel: 100 },
      LION: { maxRarity: "LEGENDARY", maxLevel: 100 },
      JADE_DRAGON: { maxRarity: "LEGENDARY", maxLevel: 200 },
    };
    const maxed = new Set<string>();
    for (const pet of member.pets) {
      const type = pet.type.toUpperCase();
      const s = spec[type];
      if (!s) continue;
      const info = petLevel(pet.type, pet.tier, pet.exp);
      if (info.level >= s.maxLevel && pet.tier.toUpperCase() === s.maxRarity) {
        maxed.add(type);
      }
    }
    return maxed;
  })();

  for (const [type, spec] of Object.entries(petSpec)) {
    const isMaxed = uniqueMaxedForagingPets.has(type);
    if (!isMaxed) {
      const price = petPrices[type] ?? null;
      candidates.push({
        id: `pet_symbiosis_${type}`,
        title: `Max out ${spec.name} Pet for Symbiosis`,
        kind: "gear",
        iconItemId: `PET_${type}`,
        actionText: `Contributes +4 Foraging Fortune to Jade Dragon Symbiosis perk`,
        deltas: [{ stat: "foraging_fortune", amount: 4 }],
        costCoins: price,
        costWhispers: null,
        whisperCurrency: null,
        priceSource: price !== null ? "ah" : "unpriced",
      });
    }
  }

  // 7. HOTF next levels (whispers, not coins)
  for (const perk of hotfPerks) {
    if (!perk.bonusesAt) continue;
    const current = member.hotf?.perks[perk.id] ?? 0;
    if (current >= perk.maxLevel) continue;

    const next = current + 1;
    const costNext = hotfLevelCost(perk, next);
    const deltasNext = diffBonuses(
      perk.bonusesAt(next),
      current > 0 ? perk.bonusesAt(current) : [],
    );

    const max = perk.maxLevel;
    const costMax = (hotfTotalCost(perk, max) ?? 0) - (current > 0 ? (hotfTotalCost(perk, current) ?? 0) : 0);
    const deltasMax = diffBonuses(
      perk.bonusesAt(max),
      current > 0 ? perk.bonusesAt(current) : [],
    );

    if (deltasNext.length === 0) continue;

    // Check connectivity for description text (do NOT filter out!)
    let connected = true;
    if (member.hotf !== null) {
      connected =
        perk.id === "sweep" ||
        current > 0 ||
        Object.entries(PERK_LAYOUT).some(([otherId, otherLayout]) => {
          if (otherId === perk.id) return false;
          const otherLevel = member.hotf!.perks[otherId] ?? 0;
          if (otherLevel <= 0) return false;
          const layout = PERK_LAYOUT[perk.id];
          if (!layout) return false;
          const dist = Math.abs(layout.row - otherLayout.row) + Math.abs(layout.col - otherLayout.col);
          return dist === 1;
        });
    }

    const currencyLabel =
      perkCurrency(perk.tier) === "forest" ? "Forest Whispers" : "Desert Whispers";
    let actionText = `buy with ${currencyLabel}`;
    if (member.hotf === null) {
      actionText = "level shown assumes 0 — API doesn't expose your tree";
    } else if (current === 0) {
      actionText = connected
        ? "unlock with 1 Token of the Forest"
        : "requires connecting adjacent nodes first (costs 1 Token)";
    }

    candidates.push({
      id: `hotf_${perk.id}`,
      title: `HOTF: ${perk.name}`,
      kind: "hotf",
      actionText,
      deltas: deltasNext,
      costCoins: null,
      costWhispers: costNext,
      whisperCurrency: perkCurrency(perk.tier),
      priceSource: "whispers",
      conditional: perk.conditional,
      hotfNextCost: costNext,
      hotfNextDeltas: deltasNext,
      hotfMaxCost: costMax,
      hotfMaxDeltas: deltasMax,
    });
  }

  return { candidates, sourcesConsidered };
}

/** Coins (or whispers) per point of `stat`; null when unpriced or irrelevant. */
export function costPerPoint(
  candidate: UpgradeCandidate,
  stat: StatId,
): number | null {
  const delta = candidate.deltas
    .filter((d) => d.stat === stat)
    .reduce((s, d) => s + d.amount, 0);
  if (delta <= 0) return null;
  const cost = candidate.costCoins ?? candidate.costWhispers;
  if (cost === null || cost === undefined) return null;
  return cost / delta;
}
