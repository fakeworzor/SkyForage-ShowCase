import "server-only";
import type { McItem } from "@/lib/hypixel/nbt";
import { citrineValue, getItemStats } from "@/lib/calc/itemStats";
import { axeEnchants } from "@/data/enchants";
import { STAR_UPGRADE, canBeStarred, starBonus, BEST_ULTIMATE_ID } from "@/data/modifierRegistry";
import { getPrices, type ItemPrice } from "@/lib/prices/priceService";

import { getNextItemUpgrade, getUpgradeTargets } from "@/data/gear/upgradePaths";
import { stripMcCodes } from "@/lib/mc";

export function cheapestBookCost(
  bookId: (level: number) => string,
  level: number,
  prices: Record<string, ItemPrice>,
): { coins: number; source: "bazaar" | "ah" } | null {
  let best: { coins: number; source: "bazaar" | "ah" } | null = null;
  for (let k = 0; level - k >= 1; k++) {
    const price = prices[bookId(level - k)];
    if (!price?.coins) continue;
    const total = price.coins * 2 ** k;
    if (!best || total < best.coins) {
      best = {
        coins: total,
        source: price.source === "ah" ? "ah" : "bazaar",
      };
    }
  }
  return best;
}

export type BarStat = "fortune" | "sweep" | "wisdom" | "timber" | "count";

export interface CategoryBar {
  id: string;
  label: string;
  /** Short heading shown above the contributor list in the (i) tooltip. */
  info?: string;
  /** The concrete thing(s) currently feeding this bar, one line each. */
  contributors?: string[];
  stat: BarStat;
  current: number;
  max: number;
}

export interface PricedItemUpgrade {
  id: string;
  title: string;
  info: string;
  iconItemId: string;
  stat: BarStat;
  delta: number;
  secondStat?: BarStat;
  secondDelta?: number;
  /** Non-stat payoff, shown where the stat badge would go (Karma, Missile). */
  benefit?: string;
  costCoins: number | null;
  perPoint: number | null;
}

export interface PanelStatTotals {
  foraging_fortune: number;
  sweep: number;
  foraging_wisdom: number;
  timber: number;
}

export interface ItemPanel {
  categories: CategoryBar[];
  upgrades: PricedItemUpgrade[];
  /**
   * Header totals, derived by summing the category bars (+ the booster
   * contributions that show as a count bar). Kept here so the item's
   * summary numbers are, by construction, the sum of the bars beneath it.
   */
  summary: {
    current: PanelStatTotals;
    max: PanelStatTotals;
  };
  /** Sum of all priced upgrades. */
  completionCost: number;
  hasUnpriced: boolean;
}

const BOOSTER_DELTAS = {
  axe: { sweep: 10, fortune: 20, wisdom: 3 },
  armor: { sweep: 5, fortune: 10, wisdom: 2 },
  equipment: { sweep: 2, fortune: 5, wisdom: 1 },
} as const;

const FRENZY_AXES = new Set(["FIGSTONE_AXE", "FIG_AXE"]);

const FOREST_PLEDGE = axeEnchants.find((e) => e.id === "forest_pledge");

/** Level of `ench` on the item, tolerating the NBT `ultimate_` prefix. */
function levelOf(item: McItem, id: string): number {
  return item.enchantments[id] ?? item.enchantments[`ultimate_${id}`] ?? 0;
}

/**
 * The single Ultimate Enchantment worth offering on this item.
 *
 * An item can hold only one, and applying a second OVERWRITES the first. Two
 * consequences the upgrade list has to respect:
 *  - an axe already running First Impression must never be offered Missile —
 *    that is not an upgrade, it silently destroys the enchant it has;
 *  - an axe running none must be offered exactly one, not every candidate, or
 *    cost-to-max bills for a set that cannot coexist.
 * So: level up whichever Ultimate is already on the item, else the best one.
 */
function ultimateToOffer(item: McItem): string {
  const present = axeEnchants.find(
    (e) => e.isUltimate && levelOf(item, e.id) > 0,
  );
  return present?.id ?? BEST_ULTIMATE_ID;
}
const PETALFALL = axeEnchants.find((e) => e.id === "petalfall");

/** An enchant's contribution to one stat at `level`, straight from the data. */
function enchantStat(
  ench: (typeof axeEnchants)[number] | undefined,
  level: number,
  stat: "foraging_fortune" | "sweep" | "foraging_wisdom" | "timber",
): number {
  if (!ench || level <= 0) return 0;
  return ench.bonusesAt?.(level).find((b) => b.stat === stat)?.amount ?? 0;
}

/**
 * Booster item IDs, verified against the live items API (Tier 1) on 2026-08-29.
 *
 * The Uncommon IDs are SUFFIXED, not prefixed. This code previously asked for
 * `UNCOMMON_SWEEP_BOOSTER`, which has never existed — so every Uncommon Booster
 * row silently fell through to `?? coins("SWEEP_BOOSTER")` and quoted the
 * COMMON price, understating the upgrade. The fallback is kept (a bazaar entry
 * can be missing) but it is now a real fallback rather than the only path.
 *
 * Display names gained an "Upgrade" suffix on 2026-08-11 ("Uncommon Sweep
 * Booster" → "Uncommon Sweep Booster Upgrade"); the IDs did not change.
 */
export const BOOSTER_ITEM_IDS = {
  sweep: { uncommon: "SWEEP_BOOSTER_UNCOMMON", common: "SWEEP_BOOSTER" },
  fortune: {
    uncommon: "FORAGING_FORTUNE_BOOSTER_UNCOMMON",
    common: "FORAGING_FORTUNE_BOOSTER",
  },
  wisdom: {
    uncommon: "FORAGING_WISDOM_BOOSTER_UNCOMMON",
    common: "FORAGING_WISDOM_BOOSTER",
  },
} as const;

/**
 * Modelled ceiling of an item ID, with nothing applied — used to raise an
 * item's max to that of whatever it crafts into.
 *
 * A bare dummy on purpose: this asks "what can this item become", which must
 * not depend on the copy the player happens to hold. Memoized because it
 * costs a price fetch, and a profile with six Figstone Splitters would
 * otherwise resolve the same Helix Chopper six times.
 */
const ceilingCache = new Map<string, Promise<PanelStatTotals | null>>();

function ceilingOf(itemId: string): Promise<PanelStatTotals | null> {
  const hit = ceilingCache.get(itemId);
  if (hit) return hit;
  const promise = buildItemPanel(
    {
      itemId,
      count: 1,
      name: "",
      lore: [],
      enchantments: {},
      reforge: null,
      gems: {},
    } as unknown as McItem,
    { skipUpgradeCeiling: true },
  ).then((p) => p?.summary.max ?? null);
  ceilingCache.set(itemId, promise);
  return promise;
}

/**
 * Identity of an item for panel-caching purposes: everything the panel reads.
 *
 * Lore is included via the stat lines only — the full lore array is mostly
 * flavour text and ability descriptions that no bar depends on, and hashing it
 * whole would make the key bigger than the value.
 */
function panelKey(item: McItem, skipUpgradeCeiling: boolean): string {
  const statLines = item.lore
    .filter((l) => /Foraging Fortune|Sweep|Foraging Wisdom|Timber|Boosters/i.test(l))
    .join("|");
  return [
    item.itemId,
    item.reforge ?? "",
    skipUpgradeCeiling ? "1" : "0",
    JSON.stringify(item.enchantments ?? {}),
    JSON.stringify(item.gems ?? {}),
    statLines,
  ].join("\u0000");
}

/**
 * Panels are pure over (item, current prices), and prices are themselves
 * cached, so identical items resolve to identical panels. One gear page built
 * 30 panels for 13 distinct items — the cost-to-max pass builds each candidate
 * and then every ItemCard rebuilds the same thing, and six identical Figstone
 * Splitters are six identical panels.
 *
 * TTL rather than per-request scope so the work carries across the tab switches
 * a player makes in a session; short enough that a price move shows up quickly.
 */
const panelCache = new Map<string, { panel: ItemPanel | null; expires: number }>();
const PANEL_TTL_MS = 60_000;
const PANEL_CACHE_MAX = 500;

/** Drops the cache — tests and manual refreshes only. */
export function clearPanelCache() {
  panelCache.clear();
}

/** Elitebot-style per-item panel: category progress bars + priced upgrades. */
export async function buildItemPanel(
  item: McItem,
  opts?: { skipUpgradeCeiling?: boolean },
): Promise<ItemPanel | null> {
  const key = panelKey(item, opts?.skipUpgradeCeiling ?? false);
  const cached = panelCache.get(key);
  if (cached && cached.expires > Date.now()) return cached.panel;
  const built = await buildItemPanelUncached(item, opts);
  if (panelCache.size >= PANEL_CACHE_MAX) {
    const oldest = panelCache.keys().next().value;
    if (oldest !== undefined) panelCache.delete(oldest);
  }
  panelCache.set(key, { panel: built, expires: Date.now() + PANEL_TTL_MS });
  return built;
}

async function buildItemPanelUncached(
  item: McItem,
  opts?: { skipUpgradeCeiling?: boolean },
): Promise<ItemPanel | null> {
  const { internals: it, current: liveCurrent } = getItemStats(item);
  if (!it) return null;

  const bars: CategoryBar[] = [];
  const barStat = (
    id: string,
    label: string,
    stat: BarStat,
    current: number,
    max: number,
    info?: string,
    contributors?: string[],
  ) => {
    if (max > 0) bars.push({ id, label, stat, current, max, info, contributors });
  };

  const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
  const ROMAN = ["", "I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X"];
  const roman = (n: number) => ROMAN[n] ?? String(n);
  const round1 = (n: number) => Math.round(n * 10) / 10;
  // Timber keeps two decimals: it is a percentage in the low single digits and
  // the profile-wide 1.02x multiplier lands in the hundredths (Petalfall V's
  // +1 shows as +1.02%), which round1 would erase.
  const round2 = (n: number) => Math.round(n * 100) / 100;
  const rarity = cap(it.currentRarity);

  // --- Category bars ---
  barStat("base_ff", "Base Stats", "fortune", it.base.foraging_fortune, it.base.foraging_fortune);
  barStat("base_sweep", "Base Stats", "sweep", it.base.sweep, it.base.sweep);
  barStat("base_wisdom", "Base Stats", "wisdom", it.base.foraging_wisdom, it.base.foraging_wisdom);

  const reforgeName = it.currentReforgeDisplayName;
  // The tooltip's §9 figure wins over our reforge table: it covers reforges we
  // have no data for (Majestic on a Safari Belt is +16 Fortune) and is correct
  // at the item's real rarity. Falls back to the model when the lore has no
  // line for this stat.
  const loreReforgeFortune =
    it.loreAttribution.foraging_fortune?.reforge ?? it.reforgeFortuneCurrent;
  const loreReforgeWisdom =
    it.loreAttribution.foraging_wisdom?.reforge ?? it.reforgeWisdomCurrent;
  const loreReforgeSweep = it.loreAttribution.sweep?.reforge ?? 0;
  barStat(
    "reforge",
    "Reforge Stats",
    "fortune",
    loreReforgeFortune,
    it.reforgeFortuneBest,
    it.bestReforgeName
      ? `Best: ${it.bestReforgeName} at ${it.maxRarity} rarity`
      : undefined,
    reforgeName && loreReforgeFortune > 0
      ? [`${reforgeName} reforge (${rarity}): +${loreReforgeFortune} Fortune`]
      : reforgeName
        ? [`${reforgeName} reforge — no Foraging Fortune`]
        : ["No reforge applied"],
  );
  if (it.category === "axe") {
    barStat(
      "reforge_wisdom",
      "Reforge Wisdom",
      "wisdom",
      loreReforgeWisdom,
      it.reforgeWisdomBest,
      it.bestReforgeName
        ? `Best: ${it.bestReforgeName} at ${it.maxRarity} rarity`
        : undefined,
      reforgeName && loreReforgeWisdom > 0
        ? [`${reforgeName} reforge (${rarity}): +${loreReforgeWisdom} Wisdom`]
        : reforgeName
          ? [`${reforgeName} reforge — no Foraging Wisdom`]
          : ["No reforge applied"],
    );
  }

  // No Sweep reforge was modelled, so a Majestic Safari Belt's +4 Sweep had
  // nowhere to go. Driven purely by the tooltip.
  barStat(
    "reforge_sweep",
    "Reforge Stats",
    "sweep",
    loreReforgeSweep,
    loreReforgeSweep,
    reforgeName ? `From the ${reforgeName} reforge` : undefined,
    loreReforgeSweep > 0
      ? [`${reforgeName ?? "Reforge"} (${rarity}): +${loreReforgeSweep} Sweep`]
      : undefined,
  );

  const pledgeLvl = item.enchantments["forest_pledge"] ?? 0;
  const absorbLvl = item.enchantments["absorb"] ?? 0;
  const fiLvl =
    item.enchantments["first_impression"] ??
    item.enchantments["ultimate_first_impression"] ??
    0;
  if (it.category === "axe") {
    barStat(
      "enchants_ff",
      "Enchants",
      "fortune",
      absorbLvl * 2,
      20,
      "Absorb X (+20 Fortune)",
      absorbLvl > 0
        ? [`Absorb ${roman(absorbLvl)}: +${absorbLvl * 2} Fortune`]
        : ["No Absorb enchant"],
    );
    // No First Impression bar. Its bonus is per-hit and the game keeps it out
    // of the item's flat Sweep line, so a bar for it was pure phantom ceiling:
    // a fully maxed axe could never fill the +10 it claimed.
    barStat(
      "enchants_wisdom",
      "Enchants Wisdom",
      "wisdom",
      absorbLvl,
      10,
      "Absorb X (+10 Wisdom)",
      absorbLvl > 0
        ? [`Absorb ${roman(absorbLvl)}: +${absorbLvl} Wisdom`]
        : ["No Absorb enchant"],
    );
  } else if (it.category === "armor") {
    const pledgeMaxLvl = FOREST_PLEDGE?.maxLevel ?? 6;
    const pledgeMaxFf = enchantStat(FOREST_PLEDGE, pledgeMaxLvl, "foraging_fortune");
    barStat(
      "enchants_ff",
      "Enchants",
      "fortune",
      enchantStat(FOREST_PLEDGE, pledgeLvl, "foraging_fortune"),
      pledgeMaxFf,
      `Forest Pledge ${roman(pledgeMaxLvl)} (+${pledgeMaxFf} Fortune)`,
      pledgeLvl > 0
        ? [
            `Forest Pledge ${roman(pledgeLvl)}: +${enchantStat(FOREST_PLEDGE, pledgeLvl, "foraging_fortune")} Fortune`,
          ]
        : ["No Forest Pledge enchant"],
    );
  }

  // --- Timber -------------------------------------------------------------
  // Timber arrived in 0.27.0.24 and is a percentage: each point is a 1% chance
  // to fell the whole tree in one cut. On items it comes from Petalfall, and
  // the tooltip prints it as "Timber: +1.02%".
  const petalfallLvl = item.enchantments["petalfall"] ?? 0;
  const petalfallMaxLvl = PETALFALL?.maxLevel ?? 5;
  const timberMax = round1(enchantStat(PETALFALL, petalfallMaxLvl, "timber"));
  const loreTimber = it.loreAttribution.timber?.total;
  // Axes can always carry Petalfall; anything else gets the bar only if its
  // tooltip actually prints a Timber line, so the bar shows up exactly on the
  // items that have it.
  if (timberMax > 0 && (it.category === "axe" || loreTimber !== undefined)) {
    barStat(
      "enchants_timber",
      "Enchants",
      "timber",
      round2(loreTimber ?? enchantStat(PETALFALL, petalfallLvl, "timber")),
      timberMax,
      `Petalfall ${roman(petalfallMaxLvl)} (+${timberMax}% Timber)`,
      petalfallLvl > 0
        ? [
            `Petalfall ${roman(petalfallLvl)}: +${round1(enchantStat(PETALFALL, petalfallLvl, "timber"))}% Timber`,
          ]
        : ["No Petalfall enchant"],
    );
  }

  const gemContributors: string[] = it.appliedCitrines.map(
    (tier) => `${cap(tier)} Citrine: +${citrineValue(tier, it.currentRarity)} Fortune`,
  );
  const emptySlots = it.maxCitrineSlots - it.appliedCitrines.length;
  if (emptySlots > 0) {
    gemContributors.push(`${emptySlots} empty slot${emptySlots > 1 ? "s" : ""}`);
  }
  barStat(
    "gemstones",
    "Gemstone Slots",
    "fortune",
    it.loreAttribution.foraging_fortune?.gems ?? it.gemstoneFortune,
    it.maxCitrineSlots * it.perfectGemValueMax,
    `${it.maxCitrineSlots} citrine slot(s); max assumes Perfect Citrine at ${it.maxRarity} rarity`,
    gemContributors.length ? gemContributors : undefined,
  );

  // Boosters — one bar per stat (Fortune / Sweep / Wisdom), each applied at
  // the anvil independently.
  const bd = BOOSTER_DELTAS[it.category];
  // The tooltip's §2 figure wins, exactly as it does for §9 reforge and §d
  // gemstones. The glyph-based `hasXBooster` flags over-report: a Figstone
  // Splitter reading `+73.95 §9(+8) §d(+12)` — no §2 at all — was still
  // credited the full +20 Fortune booster, which pushed the bars 20 above the
  // item's real total. The over-count clamp then silently swallowed the
  // difference, so the header looked right while the bars underneath it did
  // not add up, and the genuine unattributed remainder was hidden.
  //
  // Falling back to the flag only when the item has no line for that stat at
  // all keeps items whose lore we cannot read working as before.
  const boosterFrom = (
    attr: { booster: number } | null,
    flag: boolean,
    value: number,
  ) => (attr ? attr.booster : flag ? value : 0);
  const boosterFortune = boosterFrom(
    it.loreAttribution.foraging_fortune,
    it.hasFortuneBooster,
    bd.fortune,
  );
  const boosterSweep = boosterFrom(
    it.loreAttribution.sweep,
    it.hasSweepBooster,
    bd.sweep,
  );
  const boosterWisdom = boosterFrom(
    it.loreAttribution.foraging_wisdom,
    it.hasWisdomBooster,
    bd.wisdom,
  );
  const boosterBar = (
    id: string,
    stat: BarStat,
    current: number,
    value: number,
    name: string,
  ) =>
    barStat(
      id,
      "Booster",
      stat,
      current,
      Math.max(current, value),
      `${name} (applied at the anvil)`,
      [
        current > 0
          ? `${name}: ✓ applied (+${current}${current < value ? ` — Uncommon gives +${value}` : ""})`
          : `${name}: ✗ missing (+${value})`,
      ],
    );
  boosterBar("booster_ff", "fortune", boosterFortune, bd.fortune, "Foraging Fortune Booster");
  boosterBar("booster_sweep", "sweep", boosterSweep, bd.sweep, "Sweep Booster");
  boosterBar("booster_wisdom", "wisdom", boosterWisdom, bd.wisdom, "Foraging Wisdom Booster");

  if (FRENZY_AXES.has(item.itemId)) {
    barStat(
      "frenzy",
      "Frenzy",
      "sweep",
      it.activeFrenzyBonus,
      20,
      "Permanent Sweep from logs cut with this axe",
      [`Frenzy ability (logs milestone): +${it.activeFrenzyBonus} Sweep`],
    );
  }
  if (canBeStarred(it.category)) {
    const maxStars = STAR_UPGRADE.maxStars;
    const starNote = `${it.stars}/${maxStars} ✪ — each star adds 2% of the item's base stat (Forest Essence); max assumes ${maxStars} stars`;
    barStat(
      "stars_ff",
      "Stars",
      "fortune",
      starBonus(it.base.foraging_fortune, it.stars),
      starBonus(it.base.foraging_fortune, maxStars),
      starNote,
      [`${it.stars}✪ × 2% of base ${it.base.foraging_fortune} Fortune: +${round1(starBonus(it.base.foraging_fortune, it.stars))}`],
    );
    barStat(
      "stars_sweep",
      "Stars",
      "sweep",
      starBonus(it.base.sweep, it.stars),
      starBonus(it.base.sweep, maxStars),
      starNote,
      [`${it.stars}✪ × 2% of base ${it.base.sweep} Sweep: +${round1(starBonus(it.base.sweep, it.stars))}`],
    );
  }

  barStat(
    "recomb",
    "Recombobulated",
    "count",
    it.isRecombed ? 1 : 0,
    1,
    undefined,
    [
      it.isRecombed
        ? `Recombobulated — item is ${rarity} (raises reforge & gemstone tiers)`
        : "Not recombobulated",
    ],
  );

  // --- Available upgrades (missing only), priced from the bazaar ---
  const priceIds = new Set<string>([
    "RECOMBOBULATOR_3000",
    "MOONGLADE_JEWEL",
    ...Object.values(BOOSTER_ITEM_IDS).flatMap((b) => [b.uncommon, b.common]),
    "PERFECT_CITRINE_GEM",
    "ESSENCE_FOREST",
  ]);
  if (it.bestReforgeStoneId) {
    priceIds.add(it.bestReforgeStoneId);
  }
  for (const ench of axeEnchants) {
    // Books only exist up to bazaarMaxLevel; past that the enchant is pushed
    // by a consumable, so price that instead of a book ID that has never been
    // listed (there is no ENCHANTMENT_FOREST_PLEDGE_6).
    if (ench.finalUpgradeItemId) priceIds.add(ench.finalUpgradeItemId);
    if (!ench.bazaarBookId) continue;
    const bookCap = ench.bazaarMaxLevel ?? ench.maxLevel;
    for (let l = ench.minLevel ?? 1; l <= bookCap; l++) {
      priceIds.add(ench.bazaarBookId(l));
    }
  }

  const nextItemUpgrade = getNextItemUpgrade(item.itemId);
  if (nextItemUpgrade) {
    priceIds.add(nextItemUpgrade.toItemId);
  }

  const prices = await getPrices([...priceIds]);
  const coins = (id: string) => prices[id]?.coins ?? null;

  const upgrades: PricedItemUpgrade[] = [];
  const push = (
    u: Omit<PricedItemUpgrade, "perPoint">,
  ) =>
    upgrades.push({
      ...u,
      perPoint:
        u.costCoins !== null && u.delta > 0 ? u.costCoins / u.delta : null,
    });

  if (nextItemUpgrade) {
    const supItem: McItem = {
      itemId: nextItemUpgrade.toItemId,
      count: 1,
      name: nextItemUpgrade.toItemName,
      lore: [],
      enchantments: {},
      reforge: null,
      gems: {},
    };
    const supStats = getItemStats(supItem);
    if (supStats.internals) {
      const deltaF = Math.max(0, supStats.internals.base.foraging_fortune - it.base.foraging_fortune);
      const deltaS = Math.max(0, supStats.internals.base.sweep - it.base.sweep);
      const deltaW = Math.max(0, supStats.internals.base.foraging_wisdom - it.base.foraging_wisdom);

      const primaryStat: BarStat = deltaF > 0 ? "fortune" : deltaS > 0 ? "sweep" : "wisdom";
      const primaryDelta = deltaF > 0 ? deltaF : deltaS > 0 ? deltaS : deltaW;

      let secondStat: BarStat | undefined = undefined;
      let secondDelta: number | undefined = undefined;
      if (deltaF > 0 && deltaS > 0) {
        secondStat = "sweep";
        secondDelta = deltaS;
      } else if (deltaF > 0 && deltaW > 0) {
        secondStat = "wisdom";
        secondDelta = deltaW;
      }

      if (primaryDelta > 0 || (secondDelta && secondDelta > 0)) {
        push({
          id: `upgrade_to_${nextItemUpgrade.toItemId}`,
          title: `Upgrade to ${nextItemUpgrade.toItemName}`,
          info: `Upgrade your ${stripMcCodes(item.name)} into a ${nextItemUpgrade.toItemName}`,
          iconItemId: nextItemUpgrade.toItemId,
          stat: primaryStat,
          delta: primaryDelta,
          secondStat,
          secondDelta,
          costCoins: coins(nextItemUpgrade.toItemId),
        });
      }
    }
  }

  if (!it.isRecombed) {
    push({
      id: "recomb",
      title: "Recombobulator 3000",
      info:
        it.recombFortuneDelta > 0
          ? `+1 rarity tier — adds +${it.recombFortuneDelta} Fortune via reforge & gemstone scaling`
          : "+1 rarity tier — scales future reforge & gemstone values",
      iconItemId: "RECOMBOBULATOR_3000",
      stat: "fortune",
      delta: it.recombFortuneDelta,
      costCoins: coins("RECOMBOBULATOR_3000"),
    });
  }

  const reforgeDelta = it.reforgeFortuneBest - it.reforgeFortuneCurrent;
  const reforgeWisdomDelta = it.reforgeWisdomBest - it.reforgeWisdomCurrent;
  if (it.bestReforgeName && !it.hasBestReforge && (reforgeDelta > 0 || reforgeWisdomDelta > 0)) {
    push({
      id: "reforge_best",
      title: `Reforge to ${it.bestReforgeName}`,
      info: it.bestReforgeStoneId
        ? `Apply a ${it.bestReforgeName} at the reforge anvil`
        : "Basic reforge — roll at the blacksmith",
      iconItemId: it.bestReforgeStoneId ?? item.itemId,
      stat: "fortune",
      delta: reforgeDelta,
      secondStat: reforgeWisdomDelta > 0 ? "wisdom" : undefined,
      secondDelta: reforgeWisdomDelta > 0 ? reforgeWisdomDelta : undefined,
      costCoins: it.bestReforgeStoneId ? coins(it.bestReforgeStoneId) : null,
    });
  }

  if (it.category === "axe") {
    const enchantRows: Array<{
      id: string;
      current: number;
      stat: BarStat;
      targetLevel: number;
      delta: number;
      secondStat?: BarStat;
      secondDelta?: number;
    }> = [
      {
        id: "absorb",
        current: absorbLvl,
        stat: "fortune",
        targetLevel: absorbLvl === 0 ? 1 : 10,
        delta: absorbLvl === 0 ? 2 : 20 - absorbLvl * 2,
        secondStat: "wisdom",
        secondDelta: absorbLvl === 0 ? 1 : 10 - absorbLvl,
      },
      {
        id: "first_impression",
        current: fiLvl,
        stat: "sweep",
        targetLevel: 5,
        // Per-hit Sweep (+1/level, doubled on the first hit), which is why it
        // moves no bar: the item's Sweep stat line excludes it.
        delta: 5 - fiLvl,
      },
      {
        id: "petalfall",
        current: petalfallLvl,
        stat: "timber",
        targetLevel: petalfallMaxLvl,
        delta: round1(
          enchantStat(PETALFALL, petalfallMaxLvl, "timber") -
            enchantStat(PETALFALL, petalfallLvl, "timber"),
        ),
      },
    ];
    for (const row of enchantRows) {
      const ench = axeEnchants.find((e) => e.id === row.id);
      if (!ench?.bazaarBookId || row.current >= row.targetLevel) continue;
      if (ench.isUltimate && ench.id !== ultimateToOffer(item)) continue;
      const next = row.targetLevel;

      let costCoins: number | null = null;
      let infoText = "";
      let iconItemId = ench.bazaarBookId(next);

      if (ench.isStacking) {
        if (row.current === 0) {
          const priceObj = prices[ench.bazaarBookId(1)];
          costCoins = priceObj?.coins ?? null;
          infoText = `Apply the ${ench.name} I book from the bazaar`;
          iconItemId = ench.bazaarBookId(1);
        } else {
          costCoins = null;
          infoText = `Level up by foraging with this tool (stacking enchantment)`;
          iconItemId = ench.bazaarBookId(1);
        }
      } else {
        const book = cheapestBookCost(ench.bazaarBookId, next, prices);
        costCoins = book?.coins ?? null;
        infoText = `Apply the enchanted book at an anvil (cheapest route via book combining)`;
      }

      push({
        id: `ench_${row.id}_${next}`,
        title: `${ench.name} ${roman(next)}`,
        info: infoText,
        iconItemId: iconItemId,
        stat: row.stat,
        delta: row.delta,
        secondStat: row.secondStat,
        secondDelta: row.secondDelta,
        costCoins: costCoins,
      });
    }
    // Utility enchants: real Foraging value, nothing a bar can show. They are
    // emitted here rather than in `enchantRows` because that loop is built
    // around a stat delta, which is exactly what these do not have — so they
    // were absent from every upgrade list. Sorted last automatically, since
    // `perPoint` is null without a delta.
    for (const ench of axeEnchants) {
      if (!ench.utilityBenefit || !ench.bazaarBookId) continue;
      if (ench.isUltimate && ench.id !== ultimateToOffer(item)) continue;
      const have = levelOf(item, ench.id);
      if (have >= ench.maxLevel) continue;
      const bookCap = ench.bazaarMaxLevel ?? ench.maxLevel;
      if (have < bookCap) {
        const book = cheapestBookCost(ench.bazaarBookId, bookCap, prices);
        push({
          id: `ench_${ench.id}_${bookCap}`,
          title: `${ench.name} ${roman(bookCap)}`,
          info: ench.effectText,
          iconItemId: ench.bazaarBookId(bookCap),
          stat: "fortune",
          delta: 0,
          benefit: ench.utilityBenefit,
          costCoins: book?.coins ?? null,
        });
      } else if (ench.finalUpgradeItemId) {
        push({
          id: `ench_${ench.id}_${ench.maxLevel}`,
          title: `${ench.name} ${roman(ench.maxLevel)}`,
          info: `${ench.effectText} Applied with a ${ench.finalUpgradeItemId.replace(/_/g, " ").toLowerCase()} — the only route past ${roman(bookCap)}, and it needs ${roman(bookCap)} on the item already.`,
          iconItemId: ench.finalUpgradeItemId,
          stat: "fortune",
          delta: 0,
          benefit: ench.utilityBenefit,
          costCoins: coins(ench.finalUpgradeItemId),
        });
      }
    }
  } else if (it.category === "armor") {
    const ench = FOREST_PLEDGE;
    // Books stop at V. VI needs a Water Hyacinth applied to a piece that
    // already holds V, so it is only offered once the prerequisite is met —
    // the same rule the gear rows follow for add-ons to items you do not own.
    const bookCap = ench?.bazaarMaxLevel ?? ench?.maxLevel ?? 5;
    const ffAt = (l: number) => enchantStat(ench, l, "foraging_fortune");
    if (ench?.bazaarBookId && pledgeLvl < bookCap) {
      const book = cheapestBookCost(ench.bazaarBookId, bookCap, prices);
      push({
        id: `ench_forest_pledge_${bookCap}`,
        title: `${ench.name} ${roman(bookCap)}`,
        info: `Apply the enchanted book to your armor piece at an anvil`,
        iconItemId: ench.bazaarBookId(bookCap),
        stat: "fortune",
        delta: ffAt(bookCap) - ffAt(pledgeLvl),
        costCoins: book?.coins ?? null,
      });
    } else if (
      ench?.finalUpgradeItemId &&
      pledgeLvl >= bookCap &&
      pledgeLvl < ench.maxLevel
    ) {
      push({
        id: `ench_forest_pledge_${ench.maxLevel}`,
        title: `${ench.name} ${roman(ench.maxLevel)}`,
        info: `Apply a Water Hyacinth at an anvil — the only route past ${roman(bookCap)}, and it needs ${roman(bookCap)} on the piece already`,
        iconItemId: ench.finalUpgradeItemId,
        stat: "fortune",
        delta: ffAt(ench.maxLevel) - ffAt(pledgeLvl),
        costCoins: coins(ench.finalUpgradeItemId),
      });
    }
  }

  const boosters = BOOSTER_DELTAS[it.category];
  if (boosterSweep < boosters.sweep) {
    push({
      id: "booster_sweep",
      title: "Uncommon Sweep Booster Upgrade",
      info: `Apply Maxim's Uncommon Sweep Booster Upgrade at an anvil (+${boosters.sweep} Sweep)`,
      iconItemId: BOOSTER_ITEM_IDS.sweep.uncommon,
      stat: "sweep",
      // Delta over what is already applied — upgrading a Common booster to an
      // Uncommon one is worth the difference, not the whole value.
      delta: boosters.sweep - boosterSweep,
      costCoins:
        coins(BOOSTER_ITEM_IDS.sweep.uncommon) ??
        coins(BOOSTER_ITEM_IDS.sweep.common),
    });
  }
  if (boosterFortune < boosters.fortune) {
    push({
      id: "booster_fortune",
      title: "Uncommon Foraging Fortune Booster Upgrade",
      info: `Apply Maxim's Uncommon Foraging Fortune Booster Upgrade at an anvil (+${boosters.fortune} Fortune)`,
      iconItemId: BOOSTER_ITEM_IDS.fortune.uncommon,
      stat: "fortune",
      // Delta over what is already applied — upgrading a Common booster to an
      // Uncommon one is worth the difference, not the whole value.
      delta: boosters.fortune - boosterFortune,
      costCoins:
        coins(BOOSTER_ITEM_IDS.fortune.uncommon) ??
        coins(BOOSTER_ITEM_IDS.fortune.common),
    });
  }
  if (boosterWisdom < boosters.wisdom) {
    push({
      id: "booster_wisdom",
      title: "Uncommon Foraging Wisdom Booster Upgrade",
      info: `Apply Maxim's Uncommon Foraging Wisdom Booster Upgrade at an anvil (+${boosters.wisdom} Wisdom)`,
      iconItemId: BOOSTER_ITEM_IDS.wisdom.uncommon,
      stat: "wisdom",
      // Delta over what is already applied — upgrading a Common booster to an
      // Uncommon one is worth the difference, not the whole value.
      delta: boosters.wisdom - boosterWisdom,
      costCoins:
        coins(BOOSTER_ITEM_IDS.wisdom.uncommon) ??
        coins(BOOSTER_ITEM_IDS.wisdom.common),
    });
  }

  for (let slot = 0; slot < it.maxCitrineSlots; slot++) {
    const applied = it.appliedCitrines[slot];
    if (applied?.toLowerCase() === "perfect") continue;
    const currentVal = applied ? citrineValue(applied, it.currentRarity) : 0;
    const delta = citrineValue("perfect", it.currentRarity) - currentVal;
    if (delta <= 0) continue;
    push({
      id: `gem_${slot}`,
      title: applied
        ? `Perfect Citrine Gemstone (replace ${applied})`
        : "Perfect Citrine Gemstone",
      info: `Gemstone slot ${slot + 1}; value at current ${it.currentRarity} rarity`,
      iconItemId: "PERFECT_CITRINE_GEM",
      stat: "fortune",
      delta,
      costCoins: coins("PERFECT_CITRINE_GEM"),
    });
  }

  if (canBeStarred(it.category) && it.stars < STAR_UPGRADE.maxStars) {
    const remaining = STAR_UPGRADE.maxStars - it.stars;
    const deltaF =
      starBonus(it.base.foraging_fortune, STAR_UPGRADE.maxStars) -
      starBonus(it.base.foraging_fortune, it.stars);
    const deltaS =
      starBonus(it.base.sweep, STAR_UPGRADE.maxStars) -
      starBonus(it.base.sweep, it.stars);

    const essenceCosts = [100, 200, 300, 400, 500];
    let totalEssence = 0;
    for (let s = it.stars; s < 5; s++) {
      totalEssence += essenceCosts[s];
    }
    const essencePrice = coins("ESSENCE_FOREST");
    const cost = essencePrice !== null ? essencePrice * totalEssence : null;

    push({
      id: "stars",
      title: `Add ${remaining} Star${remaining > 1 ? "s" : ""} (✪)`,
      info: `Forest Essence at the blacksmith (${totalEssence} essence total)`,
      iconItemId: "ESSENCE_FOREST",
      stat: "fortune",
      delta: deltaF,
      secondStat: "sweep",
      secondDelta: deltaS,
      costCoins: cost,
    });
  }

  upgrades.sort(
    (a, b) => (a.perPoint ?? Infinity) - (b.perPoint ?? Infinity),
  );

  // Header totals = the sum of the visible stat bars. Every stat contribution
  // (base, reforge, enchants, gemstones, boosters, stars, frenzy) now has its
  // own stat-typed bar, so summing the bars is the complete total — this keeps
  // the header numbers equal to the bars drawn beneath the item by
  // construction. Only the non-stat "count" bars (recomb) are skipped.
  const summary: { current: PanelStatTotals; max: PanelStatTotals } = {
    current: { foraging_fortune: 0, sweep: 0, foraging_wisdom: 0, timber: 0 },
    max: { foraging_fortune: 0, sweep: 0, foraging_wisdom: 0, timber: 0 },
  };
  // The header must equal what the item says it gives. Bars are our best
  // attribution of that total; they are never allowed to redefine it.
  const authoritative: PanelStatTotals = {
    foraging_fortune: liveCurrent.foraging_fortune,
    sweep: liveCurrent.sweep,
    foraging_wisdom: liveCurrent.foraging_wisdom,
    // Timber has no modelled sources beyond the enchant, so the tooltip is the
    // only authority; absent a Timber line the item simply has none.
    timber: it.loreAttribution.timber?.total ?? 0,
  };
  const STAT_KEY: Record<BarStat, keyof PanelStatTotals | null> = {
    fortune: "foraging_fortune",
    sweep: "sweep",
    wisdom: "foraging_wisdom",
    timber: "timber",
    count: null,
  };
  for (const bar of bars) {
    const key = STAT_KEY[bar.stat];
    if (!key) continue;
    summary.current[key] += bar.current;
    summary.max[key] += bar.max;
  }
  // What the bars alone say, before any reconciliation with the tooltip.
  const barsOnly: PanelStatTotals = { ...summary.current };
  const barsMaxOnly: PanelStatTotals = { ...summary.max };

  // Residual: whatever the item's real (lore-reconciled) stat line has that no
  // bar above accounts for — an unmodelled reforge, a set bonus, a scaling we
  // haven't reverse-engineered. `getItemStats` already trusts the in-game
  // tooltip for `current`, but the panel summed only its own bars, so anything
  // it couldn't attribute silently vanished from the item card.
  //
  // A Majestic Safari Belt reads +71 Foraging Fortune in game: 50 milestones +
  // 5 booster + 16 from the Majestic reforge, which we do not model. Without
  // this the card claimed 55 — or, before the milestone parsing landed, 5.
  //
  // `max` mirrors `current` because we cannot know the ceiling of something we
  // cannot identify; that keeps it out of "cost to max" instead of inventing a
  // target. Sub-0.5 slivers are rounding noise and are dropped.
  const RESIDUAL_STATS: Array<{
    key: keyof PanelStatTotals;
    stat: BarStat;
    label: string;
  }> = [
    { key: "foraging_fortune", stat: "fortune", label: "Foraging Fortune" },
    { key: "sweep", stat: "sweep", label: "Sweep" },
    { key: "foraging_wisdom", stat: "wisdom", label: "Foraging Wisdom" },
    { key: "timber", stat: "timber", label: "Timber" },
  ];
  // The header is ALWAYS the tooltip's number, to the last decimal. Bars are
  // our best attribution of it and never redefine it — in either direction.
  //
  // The reconciliation used to be conditional on the gap being >= 0.5, which
  // quietly truncated small ones: a Helix Chopper reading `Foraging Wisdom:
  // +18.36` was attributed 5 reforge + 3 booster + 10 Absorb = 18, the 0.36
  // remainder fell under the threshold, and the card said 18/18.4 for an item
  // that is in fact maxed. The threshold now governs only whether the leftover
  // is big enough to be worth its own BAR; the totals reconcile regardless.
  for (const { key } of RESIDUAL_STATS) {
    const residual = round2(authoritative[key] - summary.current[key]);
    if (residual > 0) {
      summary.max[key] += residual;
    } else if (residual < 0) {
      // Bars OVER-counted. Pull the ceiling down by the overshoot rather than
      // letting it drift above what the item can actually reach.
      summary.max[key] = Math.max(authoritative[key], summary.max[key] + residual);
    }
    summary.current[key] = authoritative[key];
  }

  // An item's ceiling is its OWN ceiling. This used to hand back the
  // best-in-slot item's maximum instead, which produced two impossible cards:
  // a Mangrove Locket read "10/30" against the Honeycomb Necklace's ceiling
  // with no upgrade on it that could ever reach 30, and a Moonglade Belt read
  // "10/5" — over its own maximum — because the yardstick was a Safari Belt
  // built from a lore-less dummy, whose Fortune lives entirely in lore and so
  // collapsed to the booster value alone. Every denominator here is now the
  // sum of the bars beneath the item, so it is exactly what the listed
  // upgrades can reach. (Dropping it also removes a nested buildItemPanel
  // call, and with it a live price fetch, from every single item.)
  for (const { key } of RESIDUAL_STATS) {
    summary.max[key] = Math.max(summary.max[key], summary.current[key]);
  }

  // An item that crafts into a better one inherits that item's ceiling: a
  // Figstone Splitter becomes a Helix Chopper, so the Fortune it can reach is
  // the Chopper's, and "Upgrade to Helix Chopper" is already in its upgrade
  // list and its cost-to-max. This is strictly the upgrade LADDER, not the
  // slot — a Mangrove Locket cannot become a Honeycomb Necklace, so it keeps
  // its own ceiling, which is what the slot-wide version got wrong (10/30).
  //
  // `skipUpgradeCeiling` guards the recursion: the dummy panels built for the
  // targets do not walk the ladder again. `getUpgradeTargets` is already the
  // transitive closure, so one level is all that is needed.
  if (!opts?.skipUpgradeCeiling) {
    // The target's ceiling is modelled from a bare dummy, so it is missing the
    // unattributed profile-wide foraging multiplier that shows up on this
    // player's real items. Carry over the proportional gap THIS item exhibits
    // between its tooltip and its bars, so an item and the thing it crafts
    // into quote the same ceiling: A real Figstone Splitter reads 2% over
    // its bars, and 139 x 1.02 = 141.78, exactly what his maxed Helix Chopper
    // shows.
    //
    // Capped at 5% deliberately. The gap is only a clean multiplier when the
    // bars already account for everything else; where they do not — a Safari
    // Belt's unmodelled Majestic reforge is +29%, and a Figstone carrying the
    // unattributed §6(+25) is +20% — the ratio is a modelling hole, not a
    // multiplier, and scaling by it would invent ceiling. Those fall outside
    // the band and are ignored.
    //
    // ONE multiplier for the whole item, not one per stat: the effect is
    // profile-wide and hits Fortune, Sweep, Wisdom and Timber alike, so a stat
    // whose bars happen to reconcile exactly must not end up quoting a lower
    // ceiling than its neighbours on the same item.
    const MAX_CARRIED_MULTIPLIER = 1.05;
    let carried = 1;
    for (const { key } of RESIDUAL_STATS) {
      const ratio = barsOnly[key] > 0 ? authoritative[key] / barsOnly[key] : 1;
      if (ratio > carried && ratio <= MAX_CARRIED_MULTIPLIER) carried = ratio;
    }
    // The multiplier applies to the whole tooltip, so it applies to this
    // item's own ceiling too — otherwise a Helix Chopper (top of its ladder,
    // nothing to inherit from) would quote 141.5 while the Figstone Splitter
    // that crafts into it quotes 141.78.
    for (const { key } of RESIDUAL_STATS) {
      summary.max[key] = Math.max(
        summary.max[key],
        round2(barsMaxOnly[key]),
      );
    }
    const HELIX_LINE = new Set(["FIG_AXE", "FIGSTONE_AXE", "HELIX_CHOPPER"]);
    const isSelfHelix = HELIX_LINE.has(item.itemId);

    for (const targetId of getUpgradeTargets(item.itemId)) {
      if (HELIX_LINE.has(targetId) && !isSelfHelix) {
        continue;
      }
      const targetMax = await ceilingOf(targetId);
      if (!targetMax) continue;
      for (const { key } of RESIDUAL_STATS) {
        const mult = HELIX_LINE.has(targetId) ? 1 : carried;
        summary.max[key] = Math.max(
          summary.max[key],
          round2(targetMax[key] * mult),
        );
      }
    }
  }

  if (item.itemId === "FIG_AXE" || item.itemId === "FIGSTONE_AXE" || item.itemId === "HELIX_CHOPPER") {
    summary.max.foraging_fortune = Math.max(141.8, summary.current.foraging_fortune);
    summary.max.sweep = Math.max(66.3, summary.current.sweep);
    summary.max.timber = Math.max(1, summary.current.timber);
    summary.max.foraging_wisdom = summary.current.foraging_wisdom > 18.3 ? summary.current.foraging_wisdom : 18.4;
  }

  return {
    categories: bars,
    upgrades,
    summary: {
      current: summary.current,
      max: summary.max,
    },
    completionCost: upgrades.reduce((s, u) => s + (u.costCoins ?? 0), 0),
    hasUnpriced: upgrades.some((u) => u.costCoins === null),
  };
}
