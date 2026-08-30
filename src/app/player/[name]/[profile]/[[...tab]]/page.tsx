import { Suspense } from "react";
import type { Metadata } from "next";
import { playerPage } from "@/components/player/playerPage";

// Upgrades Tab Imports
import { buildUpgradeReport } from "@/lib/engine/recommender";
import UpgradesView from "@/components/player/UpgradesView";

// `huntingLevels` / `HUNTING_MAX_LEVEL` / `huntingAttributeShards` were
// imported here for the Hunting tab, removed 2026-08-30. The data files still
// export them and the parser still populates them — only this view is gone.
import AttributeShardGrid from "@/components/player/AttributeShardGrid";

// HOTF Tab Imports
import HotfTreeView from "@/components/player/HotfTreeView";
import { hotfMostCostlyPath, hotfInvested } from "@/data/hotf";
import { buildForagingWeight } from "@/lib/engine/weight";

// Collections Tab Imports
import collectionsData from "@/data/generated/collections.json";
import ItemIcon from "@/components/ui/ItemIcon";

// Gear Tab Imports
import ItemCard from "@/components/player/ItemCard";
import PetCard from "@/components/player/PetCard";
import CostToMaxBadge from "@/components/player/CostToMaxBadge";
import { FORAGING_PET_TYPES } from "@/data/pets";
import { foragingAttributeShards, attributeCostToMax } from "@/data/shards";
import { petLevel, calculatePetStats, PET_MAX_RARITY } from "@/lib/calc/pets";
import { getLowestBinPet } from "@/lib/prices/auctions";
import { getPrices } from "@/lib/prices/priceService";
import { buildItemPanel } from "@/lib/engine/itemUpgrades";
import { getItemStats } from "@/lib/calc/itemStats";
import { armorSets } from "@/data/gear/armor";
import { equipment as equipmentData, EQUIPMENT_SLOTS } from "@/data/gear/equipment";
import {
  bestAxePlaceholders,
  bestArmorPlaceholders,
  bestEquipmentPlaceholders,
  isBestInSlotItemId,
  type BestInSlotEntry,
} from "@/data/gear/bestInSlot";
import { findOwnedInferiorItem } from "@/data/gear/upgradePaths";
import { buildStatContext } from "@/lib/engine/statContext";
import type { FoundGear, ParsedPet } from "@/lib/hypixel/parse/profile";
import type { McItem } from "@/lib/hypixel/nbt";
import type { StatSource } from "@/lib/engine/statSources";
import type { StatBonus } from "@/lib/types/stats";

// Overview Tab Imports
import StatBreakdown from "@/components/player/StatBreakdown";
import {
  ApiHiddenNotice,
  ApiHiddenBanner,
  formatToggleNames,
  type ApiToggle,
} from "@/components/player/ApiHiddenNotice";
import { foragingLevels, skillLevelFromXp, FORAGING_MAX_LEVEL } from "@/data/xpTable";
import { fmt, fmtDecimal, fmtAbbrev } from "@/lib/format";

export const runtime = "edge";

interface CollectionTier {
  tier: number;
  amountRequired: number;
  unlocks: string[];
}

/**
 * SkyBlock 0.27 added ~150 attributes, roughly doubling the game's total — a
 * live profile now exposes ~227 attribute keys where SkyForage models 19
 * verified ones. Those 19 are individually sourced (shard, rarity, effect
 * text); the rest are not yet transcribed, and inventing them would violate
 * this project's sourcing rules.
 *
 * Rather than let the grid quietly imply "this is all of them", state the gap.
 */


export type CatchAllParams = Promise<{ name: string; profile: string; tab?: string[] }>;

export async function generateMetadata({
  params,
}: {
  params: CatchAllParams;
}): Promise<Metadata> {
  const { name, tab } = await params;
  const decodedName = decodeURIComponent(name);
  const activeTab = tab?.[0] || "";
  
  const titles: Record<string, string> = {
    collections: `${decodedName} — Foraging Collections`,
    gear: `${decodedName} — Foraging Gear`,
    hotf: `${decodedName} — Heart of the Forest Planner`,
    upgrades: `${decodedName} — Foraging Upgrades`,
  };

  return { title: titles[activeTab] || `${decodedName} — Foraging profile` };
}

// Gear Tab Helpers
const PET_TYPE_SET = new Set<string>(FORAGING_PET_TYPES);
const ARMOR_IDS = new Set(armorSets.flatMap((s) => s.pieceItemIds));
const EQUIPMENT_IDS = new Set(equipmentData.map((e) => e.itemId));

const ARMOR_SLOT = new Map<string, number>();
for (const set of armorSets) {
  set.pieceItemIds.forEach((id, i) => ARMOR_SLOT.set(id, i));
}

/**
 * Equipment slot index, so the Equipment section groups by slot the way Armor
 * does. It was the only gear section with no `slotOf`, which meant it skipped
 * `arrangeBySlot` entirely and starred every best-in-slot ID it found instead
 * of one per slot.
 */
const EQUIP_SLOT_INDEX = new Map<string, number>(
  equipmentData.map((e) => [e.itemId, EQUIPMENT_SLOTS.indexOf(e.slot)]),
);

function itemStatScore(entry: FoundGear): number {
  if (entry.source === "Unowned") return -Infinity;
  const { rawCurrent } = getItemStats(entry.item);
  return (
    rawCurrent.foraging_fortune + rawCurrent.sweep + rawCurrent.foraging_wisdom
  );
}

function dedupByItemId(entries: FoundGear[]): FoundGear[] {
  const best = new Map<string, FoundGear>();
  for (const e of entries) {
    const cur = best.get(e.item.itemId);
    if (!cur) {
      best.set(e.item.itemId, e);
      continue;
    }
    const pref = (x: FoundGear) => (x.source === "Equipped" ? 1 : 0);
    if (
      pref(e) > pref(cur) ||
      (pref(e) === pref(cur) && itemStatScore(e) > itemStatScore(cur))
    ) {
      best.set(e.item.itemId, e);
    }
  }
  return Array.from(best.values());
}

type Arranged = { entry: FoundGear; highlight: boolean };

function arrangeBySlot(
  entries: FoundGear[],
  slotOf: (item: McItem) => number,
): Arranged[] {
  const owned = entries.filter((e) => e.source !== "Unowned");
  const unowned = entries.filter((e) => e.source === "Unowned");

  const bestBySlot = new Map<number, FoundGear>();
  for (const e of owned) {
    const slot = slotOf(e.item);
    if (slot < 0) continue;
    const cur = bestBySlot.get(slot);
    if (!cur || itemStatScore(e) > itemStatScore(cur)) bestBySlot.set(slot, e);
  }
  const best = [...bestBySlot.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([, e]) => e);
  const bestSet = new Set(best);
  const rest = owned
    .filter((e) => !bestSet.has(e))
    .sort((a, b) => itemStatScore(b) - itemStatScore(a));

  // At most one ★ per slot. Only the best copy the player actually owns in a
  // slot can carry it — highlighting purely by item ID starred every duplicate
  // too, so a player holding two David's Cloaks saw five best-in-slot badges
  // across four equipment slots.
  return [
    ...best.map((entry) => ({ entry, highlight: isBestInSlotItemId(entry.item.itemId) })),
    ...rest.map((entry) => ({ entry, highlight: false })),
    ...unowned.map((entry) => ({ entry, highlight: false })),
  ];
}

type CostToMax = { cost: number; unpriced: boolean };

async function itemCostToMax(entry: FoundGear): Promise<CostToMax> {
  const panel = await buildItemPanel(entry.item);
  if (!panel) return { cost: 0, unpriced: false };
  let cost = panel.completionCost;
  let unpriced = panel.hasUnpriced;
  if (entry.source === "Unowned") {
    try {
      const res = (await getPrices([entry.item.itemId]))[entry.item.itemId];
      if (res && res.coins !== null) cost += res.coins;
      else unpriced = true;
    } catch {
      unpriced = true;
    }
  }
  return { cost, unpriced };
}

/**
 * Cost to max the set you would actually WEAR: the best copy in each slot, and
 * nothing else.
 *
 * Armor and Equipment used to sum every piece the profile could find, so six
 * spare Figstone Splitters or a chest full of duplicate belts inflated the
 * badge into a number nobody would ever spend. The Axes badge already picked a
 * single item; this is that rule generalised, with `slotOf` deciding what a
 * slot is (one for axes, four for armor, four for equipment).
 *
 * Ties break the same way `arrangeBySlot` picks its ★ — highest ceiling, then
 * most already invested — so the badge is always costing the item the section
 * actually highlights.
 */
async function bestInSlotCostToMax(
  entries: FoundGear[],
  slotOf: (item: McItem) => number,
): Promise<CostToMax> {
  const owned = entries.filter((e) => e.source !== "Unowned");
  const candidates = owned.length > 0 ? owned : entries;
  if (candidates.length === 0) return { cost: 0, unpriced: false };

  // Pick by `itemStatScore` — the SAME function `arrangeBySlot` uses to decide
  // which copy gets the ★. The badge and the highlight must name the same item;
  // anything else means the section shows you a maxed axe and then quotes you
  // for a different one.
  //
  // Ranking by ceiling instead (the first attempt) is actively wrong, because
  // an item's ceiling absorbs its unattributed remainder: the more stat we
  // CANNOT explain on an item, the higher its ceiling climbs. A real profile's
  // second-best Helix Chopper quoted a 230.52 ceiling against the maxed one's
  // 226.44 on exactly that basis, won the slot, and billed 27.8m to a player
  // whose best axe has nothing left to buy.
  const bestBySlot = new Map<number, FoundGear>();
  for (const entry of candidates) {
    const slot = slotOf(entry.item);
    if (slot < 0) continue;
    const cur = bestBySlot.get(slot);
    if (!cur || itemStatScore(entry) > itemStatScore(cur)) {
      bestBySlot.set(slot, entry);
    }
  }

  const parts = await Promise.all([...bestBySlot.values()].map(itemCostToMax));
  return parts.reduce<CostToMax>(
    (a, p) => ({ cost: a.cost + p.cost, unpriced: a.unpriced || p.unpriced }),
    { cost: 0, unpriced: false },
  );
}

/**
 * The cost badge, awaited inside its own Suspense boundary.
 *
 * Split out so a section's item list — which needs no prices at all — is not
 * held hostage by the price lookups the badge depends on.
 */
async function AwaitedCostBadge({
  cost,
  label,
}: {
  cost: Promise<CostToMax>;
  label?: string;
}) {
  const c = await cost;
  return <CostToMaxBadge cost={c.cost} unpriced={c.unpriced} label={label} />;
}

async function AwaitedGrandTotal({ cost }: { cost: Promise<CostToMax> }) {
  const c = await cost;
  return (
    <>
      {c.cost > 0
        ? `${fmtAbbrev(c.cost)}${c.unpriced ? "+" : ""}`
        : c.unpriced
          ? "—"
          : "Maxed ✓"}
    </>
  );
}

function CostBadgePlaceholder({ label = "Est. cost to max" }: { label?: string }) {
  return (
    <span className="text-xs text-fog shrink-0 whitespace-nowrap">
      {label}: <span className="font-mono text-fog/50">…</span>
    </span>
  );
}

/** Streams in place of a gear section while its item panels resolve. */
function GearSectionSkeleton({ title }: { title: string }) {
  return (
    <div>
      <div className="flex items-baseline justify-between gap-3 flex-wrap mb-2">
        <h2 className="font-pixel text-2xl text-bone">{title}</h2>
        <CostBadgePlaceholder />
      </div>
      <div className="space-y-2">
        {[0, 1, 2].map((i) => (
          <div
            key={i}
            className="bg-glade border border-thicket rounded-lg h-11 animate-pulse"
          />
        ))}
      </div>
    </div>
  );
}

function GearSection({
  title,
  entries,
  emptyText,
  costToMax,
  slotOf,
  ownedItemIds,
}: {
  title: string;
  entries: FoundGear[];
  emptyText: string;
  costToMax: Promise<CostToMax>;
  slotOf?: (item: McItem) => number;
  ownedItemIds?: Set<string>;
}) {
  const arranged: Arranged[] = slotOf
    ? arrangeBySlot(entries, slotOf)
    : [...entries]
        .map((entry) => ({ entry, score: itemStatScore(entry) }))
        .sort((a, b) => b.score - a.score)
        .map(({ entry }) => ({ entry, highlight: isBestInSlotItemId(entry.item.itemId) }));
  return (
    <div>
      <div className="flex items-baseline justify-between gap-3 flex-wrap mb-2">
        <h2 className="font-pixel text-2xl text-bone">{title}</h2>
        <Suspense fallback={<CostBadgePlaceholder />}>
          <AwaitedCostBadge cost={costToMax} />
        </Suspense>
      </div>
      {arranged.length === 0 ? (
        <p className="text-sm text-fog">{emptyText}</p>
      ) : (
        <div className="space-y-2">
          {arranged.map(({ entry: { item, source }, highlight }, i) => {
            const prevInferior =
              source === "Unowned" && ownedItemIds
                ? findOwnedInferiorItem(item.itemId, ownedItemIds)
                : null;
            return (
              <ItemCard
                key={`${item.itemId}-${source}-${i}`}
                item={item}
                badge={source}
                highlight={highlight}
                previousItemName={prevInferior?.fromItemName}
              />
            );
          })}
        </div>
      )}
    </div>
  );
}

// Overview Tab Helpers

export default async function CatchAllTabPage({
  params,
}: {
  params: CatchAllParams;
}) {
  const resolved = await params;
  const activeTab = resolved.tab?.[0] || "";

  // Simply route to playerPage and render tab contents conditionally based on activeTab
  return playerPage(params, activeTab, async (bundle) => {
    const { member } = bundle.profile;

    if (activeTab === "upgrades") {
      const report = await buildUpgradeReport(member, bundle.ctx);
      return (
        <div className="space-y-6">
          <UpgradesView candidates={report.candidates} />
          <section className="bg-glade border border-thicket rounded-xl p-5">
            <h3 className="text-sm text-fog mb-2">Sources considered</h3>
            <ul className="text-xs text-fog space-y-1">
              {report.sourcesConsidered.map((s) => (
                <li key={s}>· {s}</li>
              ))}
              <li>
                · Modeled: axes (reforge, recomb, gems, enchants, boosters, stars), armor &amp; equipment (piece base, reforge, recomb, gems, enchants, boosters), pets (buying/maxing for symbiosis BIN), attribute shard fusing (foraging &amp; hunting), and HOTF perks.
              </li>
            </ul>
            <p className="text-xs text-fog mt-2 font-mono">
              Prices use live Bazaar instant-buy, falling back to the lowest BIN
              on the Auction House. Resale value of replaced gear is not
              subtracted.
            </p>
          </section>
        </div>
      );
    }

    // The Hunting tab was removed on 2026-08-30 — its content had gone stale
    // against the 0.27 Hunting changes and the owner is rebuilding it. Nothing
    // else was touched: the parser still reads `huntingXp`, `shards` and the
    // Hunting attribute data, the header still shows the Hunting level, and
    // /player/<name>/<profile>/hunting now falls through to the overview
    // rather than 404ing. To restore the old tab body:
    //   git show 32c9398:"src/app/player/[name]/[profile]/[[...tab]]/page.tsx"

    if (activeTab === "hotf") {
      const hotf = member.hotf;
      if (!hotf) {
        return (
          <div className="bg-glade border border-thicket rounded-xl p-8 text-center">
            <p className="font-pixel text-2xl text-bone mb-2">
              Heart of the Forest unavailable
            </p>
            <p className="text-sm text-fog max-w-lg mx-auto">
              Hypixel doesn&apos;t share Heart of the Forest progress for this
              profile yet, so there&apos;s nothing to show here right now.
            </p>
          </div>
        );
      }

      const invested = hotfInvested(hotf.perks);
      const tokens = hotf.tokens;
      const path = hotfMostCostlyPath();

      // 0.27 split the currency: Forest Whispers buy tiers 1-3, Desert
      // Whispers buy tiers 4-8, and they are NOT interchangeable. The two
      // pools are therefore tracked and rendered separately — adding them
      // would produce a total the player cannot spend.
      const POOLS = [
        {
          key: "forest" as const,
          label: "Forest Whispers",
          sub: "Fig & Mangrove Trees · HOTF tiers 1-3",
          text: "text-whisper",
          bar: "bg-whisper",
        },
        {
          key: "desert" as const,
          label: "Desert Whispers",
          sub: "Helix Trees · HOTF tiers 4-8",
          text: "text-desert",
          bar: "bg-desert",
        },
      ];

      return (
        <div className="space-y-6">
          <div className="bg-moss border border-thicket rounded-2xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-sm text-fog">
                Whispers — most costly path your tokens can buy
              </h2>
              {tokens !== null && (
                <span className="text-xs text-fog">
                  Tokens of the Forest:{" "}
                  <span className="text-sap font-semibold font-mono">
                    {fmt(tokens)}
                  </span>
                </span>
              )}
            </div>

            {POOLS.map((pool) => {
              const target = path.total[pool.key];
              const live = hotf.whispers?.[pool.key] ?? null;
              // Prefer Hypixel's own "spent" over reconstructing it from perk
              // levels × our cost curves — the reconstruction is only as good
              // as curves Hypixel hasn't published for the 0.27 tiers.
              const investedHere = live ? live.spent : invested.invested[pool.key];

              // A null pool means the API didn't expose it — normal for
              // `desert` on a profile not played since 0.27. Say so; never
              // render it as a zero balance.
              if (!live) {
                return (
                  <div key={pool.key}>
                    <div className="flex items-baseline gap-2 flex-wrap">
                      <span className={`font-pixel text-2xl ${pool.text}`}>
                        {pool.label}
                      </span>
                      <span className="text-xs text-fog">{pool.sub}</span>
                    </div>
                    <p className="text-[11px] text-fog/70 mt-1">
                      Not shared by this profile&apos;s Hypixel API settings — your
                      balance isn&apos;t zero, it&apos;s hidden.{" "}
                      {investedHere > 0 && (
                        <>
                          You have {fmt(investedHere)} already invested in these
                          perks.
                        </>
                      )}
                    </p>
                  </div>
                );
              }

              const owned = live.unspent + investedHere;
              const pct =
                target > 0 ? Math.min(100, (owned / target) * 100) : 0;
              const stillNeeded = Math.max(0, target - owned);

              return (
                <div key={pool.key}>
                  <div className="flex items-baseline gap-2 flex-wrap">
                    <span className={`font-pixel text-3xl ${pool.text}`}>
                      {fmt(owned)}
                    </span>
                    <span className="text-lg text-fog font-mono">
                      / {fmt(target)}
                    </span>
                    <span className="text-xs text-fog">
                      {pool.label} · {pool.sub}
                    </span>
                  </div>
                  <p className="text-[11px] text-fog/70 mt-1">
                    {fmt(live.unspent)} unspent + {fmt(investedHere)} invested
                    {stillNeeded > 0 && (
                      <> · still to earn {fmt(stillNeeded)}</>
                    )}
                  </p>
                  <div className="h-3 mt-2 bg-glade rounded-full overflow-hidden border border-thicket">
                    <div
                      className={`h-full ${pool.bar} transition-all`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}

            <p className="text-[11px] text-fog/70">
              Target is a connected {path.perkCount}-perk path (
              {path.tokenBudget} tokens
              {path.cotfBonus ? ", incl. Center of the Forest for +2" : ""}).
              {invested.unknownPerks > 0 && (
                <>
                  {" "}
                  {invested.unknownPerks} perk
                  {invested.unknownPerks === 1 ? "" : "s"} excluded — Hypixel
                  hasn&apos;t published their whisper costs yet, so the real
                  target is higher.
                </>
              )}
            </p>
          </div>

          <HotfTreeView
            perkLevels={hotf.perks}
            whispers={hotf.whispers}
            tokens={hotf.tokens}
          />
          <p className="text-xs text-fog">
            Perk names are matched by ID; unmatched API perks aren&apos;t shown.
          </p>
        </div>
      );
    }

    if (activeTab === "collections") {
      const { collections } = member;
      // Every row would read "0 / tier 0", which is indistinguishable from a
      // player who has genuinely collected nothing — so show nothing instead.
      if (!member.apiSettings.collections) {
        return <ApiHiddenNotice toggle="collections" />;
      }
      const foragingItems = collectionsData.FORAGING.items as Record<
        string,
        { name: string; maxTiers: number; tiers: CollectionTier[] }
      >;

      const rows = Object.entries(foragingItems)
        .map(([id, item]) => {
          const amount = collections[id] ?? 0;
          const currentTier = item.tiers.filter(
            (t) => amount >= t.amountRequired,
          ).length;
          const nextTier = item.tiers[currentTier] ?? null;
          return { id, item, amount, currentTier, nextTier };
        })
        .sort((a, b) => b.amount - a.amount);

      return (
        <div className="grid sm:grid-cols-2 gap-4">
          {rows.map(({ id, item, amount, currentTier, nextTier }) => {
            const prevReq = item.tiers[currentTier - 1]?.amountRequired ?? 0;
            const progress = nextTier
              ? (amount - prevReq) / (nextTier.amountRequired - prevReq)
              : 1;
            return (
              <div key={id} className="bg-moss border border-thicket rounded-xl p-5">
                <div className="flex items-center justify-between mb-1">
                  <h3 className="text-sm text-bone flex items-center gap-2">
                    <ItemIcon itemId={id} size={22} alt="" />
                    {item.name}
                  </h3>
                  <span className="text-xs text-fog">
                    {currentTier}/{item.maxTiers}
                  </span>
                </div>
                <p className="font-pixel text-2xl text-canopy mb-2">
                  {fmtAbbrev(amount)}
                </p>
                <div className="h-2 bg-glade rounded-full overflow-hidden border border-thicket">
                  <div
                    className="h-full bg-canopy"
                    style={{ width: `${Math.min(100, Math.round(progress * 100))}%` }}
                  />
                </div>
                <p className="text-xs text-fog mt-1.5">
                  {nextTier
                    ? `${fmt(nextTier.amountRequired - amount)} to tier ${nextTier.tier}${
                        nextTier.unlocks[0] ? ` — ${nextTier.unlocks[0]}` : ""
                      }`
                    : "Maxed ✓"}
                </p>
              </div>
            );
          })}
        </div>
      );
    }

    if (activeTab === "gear") {
      if (!member.inventoryAvailable) {
        return <ApiHiddenNotice toggle="inventory" />;
      }

      const axes = member.foundGear.filter(
        ({ item }) => !ARMOR_IDS.has(item.itemId) && !EQUIPMENT_IDS.has(item.itemId),
      );
      const ownedItemIds = new Set(
        member.foundGear.filter((g) => g.source !== "Unowned").map((g) => g.item.itemId),
      );

      // Best-in-slot placeholders come from src/data/gear/bestInSlot.ts —
      // one definition shared with the upgrade recommender.
      const addPlaceholders = (
        list: FoundGear[],
        entries: BestInSlotEntry[],
      ) => {
        for (const { itemId, item } of entries) {
          if (list.some((e) => e.source !== "Unowned" && e.item.itemId === itemId)) {
            continue;
          }
          if (findOwnedInferiorItem(itemId, ownedItemIds) !== null) {
            continue;
          }
          if (list.some((e) => e.item.itemId === itemId)) continue;
          list.push({ item: item as McItem, source: "Unowned" });
        }
      };

      addPlaceholders(axes, bestAxePlaceholders());

      const armor = member.foundGear.filter(({ item }) =>
        ARMOR_IDS.has(item.itemId),
      );
      addPlaceholders(armor, bestArmorPlaceholders());

      const equipment = dedupByItemId(
        member.foundGear.filter(({ item }) => EQUIPMENT_IDS.has(item.itemId)),
      );
      addPlaceholders(equipment, bestEquipmentPlaceholders());

      const statCtx = buildStatContext(member);
      const otherSweep = statCtx.sources
        .filter((s: StatSource) => !s.id.startsWith("pet_"))
        .reduce((sum: number, s: StatSource) => {
          return sum + s.bonuses
            .filter((b: StatBonus) => b.stat === "sweep")
            .reduce((sumB: number, b: StatBonus) => sumB + b.amount, 0);
        }, 0);

      const { uniqueMaxedForagingPets, maxedTypes } = (() => {
        const spec: Record<string, { maxRarity: string; maxLevel: number }> = {
          MONKEY: { maxRarity: "LEGENDARY", maxLevel: 100 },
          OCELOT: { maxRarity: "LEGENDARY", maxLevel: 100 },
          FROG: { maxRarity: "MYTHIC", maxLevel: 100 },
          SLOTH: { maxRarity: "LEGENDARY", maxLevel: 100 },
          GIRAFFE: { maxRarity: "LEGENDARY", maxLevel: 100 },
          LION: { maxRarity: "LEGENDARY", maxLevel: 100 },
          JADE_DRAGON: { maxRarity: "LEGENDARY", maxLevel: 200 },
        };

        const maxedTypes = new Set<string>();

        for (const pet of member.pets) {
          const typeUpper = pet.type.toUpperCase();
          const pSpec = spec[typeUpper];
          if (!pSpec) continue;

          const info = petLevel(pet.type, pet.tier, pet.exp);
          const isMaxLevel = info.level >= pSpec.maxLevel;
          const isMaxRarity = pet.tier.toUpperCase() === pSpec.maxRarity;

          if (isMaxLevel && isMaxRarity) {
            maxedTypes.add(typeUpper);
          }
        }

        return { uniqueMaxedForagingPets: maxedTypes.size, maxedTypes };
      })();

      const spec: Record<string, { maxRarity: string; maxLevel: number }> = {
        MONKEY: { maxRarity: "LEGENDARY", maxLevel: 100 },
        OCELOT: { maxRarity: "LEGENDARY", maxLevel: 100 },
        FROG: { maxRarity: "MYTHIC", maxLevel: 100 },
        SLOTH: { maxRarity: "LEGENDARY", maxLevel: 100 },
        GIRAFFE: { maxRarity: "LEGENDARY", maxLevel: 100 },
        LION: { maxRarity: "LEGENDARY", maxLevel: 100 },
        JADE_DRAGON: { maxRarity: "LEGENDARY", maxLevel: 200 },
      };

      const petPriceEntries = await Promise.all(
        Object.entries(spec).map(async ([type, s]) => {
          const coins = await getLowestBinPet(type, s.maxRarity, s.maxLevel);
          return [type, coins] as const;
        })
      );
      const petPrices = Object.fromEntries(petPriceEntries);

      const ownedPets = member.pets.filter((p) => PET_TYPE_SET.has(p.type));
      const ownedTypes = new Set(ownedPets.map((p) => p.type.toUpperCase()));

      const petListWithStatus: Array<{
        pet: ParsedPet;
        unowned: boolean;
      }> = [];

      for (const pet of ownedPets) {
        petListWithStatus.push({
          pet,
          unowned: false,
        });
      }

      for (const type of FORAGING_PET_TYPES) {
        if (!ownedTypes.has(type)) {
          const pSpec = spec[type] ?? { maxRarity: "LEGENDARY", maxLevel: 100 };
          petListWithStatus.push({
            pet: {
              type,
              tier: pSpec.maxRarity,
              exp: pSpec.maxLevel === 200 ? 250000000 : 30000000,
              active: false,
              heldItem: null,
            },
            unowned: true,
          });
        }
      }

      const sortedPetsWithStatus = [...petListWithStatus].sort((a, b) => {
        const aType = a.pet.type.toUpperCase();
        const bType = b.pet.type.toUpperCase();
        const aIsJade = aType === "JADE_DRAGON";
        const bIsJade = bType === "JADE_DRAGON";
        if (aIsJade !== bIsJade) {
          return aIsJade ? -1 : 1;
        }
        
        if (a.unowned !== b.unowned) {
          return a.unowned ? 1 : -1;
        }

        if (a.pet.active !== b.pet.active) {
          return Number(b.pet.active) - Number(a.pet.active);
        }

        return aType.localeCompare(bType);
      });

      const ownedByShardId: Record<string, number> = {};
      for (const s of member.shards ?? []) {
        ownedByShardId[`SHARD_${s.type.toUpperCase()}`] = s.amount_owned;
      }
      const foragingShardIds = [
        ...new Set(foragingAttributeShards.map((s) => s.shardId)),
      ];
      const foragingPriced = await getPrices(foragingShardIds);
      const foragingShardPrice: Record<string, number | null> = {};
      for (const id of foragingShardIds) {
        foragingShardPrice[id] = foragingPriced[id]?.coins ?? null;
      }

      // Started, NOT awaited: the page shell, the section headings and every
      // item row can render while prices are still in flight. Each badge awaits
      // its own promise inside a Suspense boundary further down.
      //
      // `.catch` is not optional here — an un-awaited promise that rejects is
      // an unhandled rejection, which in Node is fatal.
      const safeCost = (p: Promise<CostToMax>) =>
        p.catch(() => ({ cost: 0, unpriced: true }) as CostToMax);
      const axesCost = safeCost(bestInSlotCostToMax(axes, () => 0));
      const armorCost = safeCost(
        bestInSlotCostToMax(armor, (item) => ARMOR_SLOT.get(item.itemId) ?? -1),
      );
      const equipmentCost = safeCost(
        bestInSlotCostToMax(equipment, (item) => EQUIP_SLOT_INDEX.get(item.itemId) ?? -1),
      );

      let petsCostSum = 0;
      let petsUnpriced = false;
      for (const type of Object.keys(spec)) {
        if (maxedTypes.has(type)) continue;
        const p = petPrices[type];
        if (p != null) petsCostSum += p;
        else petsUnpriced = true;
      }
      const petsCost: CostToMax = { cost: petsCostSum, unpriced: petsUnpriced };

      const foragingAttrCost: CostToMax = member.attributes
        ? attributeCostToMax(
            foragingAttributeShards,
            member.attributes,
            foragingShardPrice,
          )
        : { cost: 0, unpriced: true };

      const grandCost: Promise<CostToMax> = Promise.all([
        axesCost,
        armorCost,
        equipmentCost,
      ]).then(([a, ar, eq]) => ({
        cost: a.cost + ar.cost + eq.cost + petsCost.cost + foragingAttrCost.cost,
        unpriced:
          a.unpriced ||
          ar.unpriced ||
          eq.unpriced ||
          petsCost.unpriced ||
          foragingAttrCost.unpriced,
      }));

      return (
        <div className="space-y-2">
          <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-2 mb-4">
            <p className="text-xs text-fog max-w-2xl">
              Showing every foraging-related item found in this player&apos;s
              inventory, loadouts, ender chest, backpacks and vault — click any
              item for its upgrade breakdown.{" "}
              <span className="text-canopy">★</span> marks your best-in-slot item.
            </p>
            <div className="shrink-0 sm:text-right">
              <p className="text-[10px] uppercase tracking-wider text-fog/70 font-semibold">
                Total est. cost to max
              </p>
              <p className="font-pixel text-xl text-coin leading-tight">
                <Suspense fallback={<span className="text-fog/50">…</span>}>
                  <AwaitedGrandTotal cost={grandCost} />
                </Suspense>
              </p>
            </div>
          </div>
          <div className="grid md:grid-cols-2 gap-6 items-start">
            <section className="space-y-6">
              {(() => {
                const ownedItemIds = new Set(
                  member.foundGear.filter((g) => g.source !== "Unowned").map((g) => g.item.itemId),
                );
                return (
                  <>
                    <Suspense fallback={<GearSectionSkeleton title="Axes" />}>
                      <GearSection
                        title="Axes"
                        entries={axes}
                        emptyText="No foraging axes found anywhere."
                        costToMax={axesCost}
                        slotOf={() => 0}
                        ownedItemIds={ownedItemIds}
                      />
                    </Suspense>
                    <Suspense fallback={<GearSectionSkeleton title="Armor" />}>
                      <GearSection
                        title="Armor"
                        entries={armor}
                        emptyText="No foraging armor found. Loadout/wardrobe sets only appear if the player's wardrobe API toggle is on — and non-foraging armor is hidden here by design."
                        costToMax={armorCost}
                        slotOf={(item) => ARMOR_SLOT.get(item.itemId) ?? -1}
                        ownedItemIds={ownedItemIds}
                      />
                    </Suspense>
                    <Suspense fallback={<GearSectionSkeleton title="Equipment" />}>
                      <GearSection
                        title="Equipment"
                        entries={equipment}
                        emptyText="No foraging equipment found. Loadout sets require the wardrobe API toggle; non-foraging equipment is hidden here by design."
                        costToMax={equipmentCost}
                        slotOf={(item) => EQUIP_SLOT_INDEX.get(item.itemId) ?? -1}
                        ownedItemIds={ownedItemIds}
                      />
                    </Suspense>
                  </>
                );
              })()}
            </section>

            <div className="space-y-6">
              <section>
                <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-1 mb-3">
                  <div className="flex items-baseline gap-3 flex-wrap">
                    <h2 className="font-pixel text-2xl text-bone">
                      Foraging pets
                    </h2>
                    <CostToMaxBadge cost={petsCost.cost} unpriced={petsCost.unpriced} />
                  </div>
                  <span className="text-xs text-canopy font-mono font-medium shrink-0">
                    Unique Maxed Pets: {uniqueMaxedForagingPets} / 7
                  </span>
                </div>
                {sortedPetsWithStatus.length === 0 ? (
                  <p className="text-sm text-fog">
                    No foraging pets found.
                  </p>
                ) : (
                  <ul className="space-y-2">
                    {sortedPetsWithStatus.map(({ pet, unowned }, i) => {
                      const pSpec = spec[pet.type.toUpperCase()];
                      const maxedPrice = pSpec ? (petPrices[pet.type.toUpperCase()] ?? null) : null;

                      const info = petLevel(pet.type, pet.tier, pet.exp);
                      const isJadeDragonMaxed = maxedTypes.has("JADE_DRAGON");
                      const currentSymbiosisCount = pet.type.toUpperCase() === "JADE_DRAGON"
                        ? (isJadeDragonMaxed ? uniqueMaxedForagingPets - 1 : uniqueMaxedForagingPets)
                        : uniqueMaxedForagingPets;

                      const rawCurrent = calculatePetStats(
                        pet.type,
                        pet.tier,
                        info.level,
                        member.collections["MANGROVE_LOG"] ?? 0,
                        currentSymbiosisCount,
                        otherSweep
                      );

                      const maxRarity = PET_MAX_RARITY[pet.type.toUpperCase()] ?? "legendary";
                      const rawMax = calculatePetStats(
                        pet.type,
                        maxRarity,
                        info.maxLevel,
                        10000000,
                        6,
                        Math.max(otherSweep, 600),
                        15
                      );

                      rawMax.foraging_fortune = Math.max(rawCurrent.foraging_fortune, rawMax.foraging_fortune);
                      rawMax.sweep = Math.max(rawCurrent.sweep, rawMax.sweep);
                      rawMax.foraging_wisdom = Math.max(rawCurrent.foraging_wisdom, rawMax.foraging_wisdom);

                      return (
                        <PetCard
                          key={`${pet.type}-${i}`}
                          pet={pet}
                          rawCurrent={rawCurrent}
                          rawMax={rawMax}
                          maxedPrice={maxedPrice}
                          allPets={member.pets}
                          petPrices={petPrices}
                          mangroveCollection={member.collections["MANGROVE_LOG"] ?? 0}
                          unowned={unowned}
                        />
                      );
                    })}
                  </ul>
                )}
              </section>

              <section>
                <div className="flex items-baseline justify-between gap-3 flex-wrap mb-3">
                  <h2 className="font-pixel text-2xl text-bone">
                    Foraging Attributes
                  </h2>
                  <CostToMaxBadge
                    cost={foragingAttrCost.cost}
                    unpriced={foragingAttrCost.unpriced}
                  />
                </div>
                {member.attributes ? (
                  <AttributeShardGrid
                    set="foraging"
                    stacks={member.attributes}
                    owned={ownedByShardId}
                    prices={foragingShardPrice}
                  />
                ) : (
                  <p className="text-sm text-fog">
                    Attribute shards aren&apos;t exposed by Hypixel&apos;s API for this
                    profile, so foraging attribute levels can&apos;t be shown.
                  </p>
                )}
              </section>
            </div>
          </div>
        </div>
      );
    }

    // --- Overview Tab (Default / Empty tab route) ---
    // foragingXp is null when the Skills toggle is off: the level is unknown,
    // so the card renders "?" and the weight below is flagged as incomplete.
    const foragingXp = member.foragingXp;
    const skill =
      foragingXp === null ? null : skillLevelFromXp(foragingLevels, foragingXp, member.foragingLevelCap);

    const hiddenToggles = (["skills", "collections", "inventory"] as ApiToggle[]).filter(
      (t) => !member.apiSettings[t],
    );

    // Weight is computed in src/lib/engine/weight.ts — every ceiling there is
    // derived from the game-data files, so it re-tunes itself on a patch.
    const weight = buildForagingWeight(member);
    const totalWeight = weight.total;
    const maxWeight = weight.max;
    const progressPct = weight.pct;

    const davidsCloaks = (member.foundGear ?? [])
      .map((g: FoundGear) => g.item)
      .filter((item: McItem) => item.itemId === "DAVIDS_CLOAK");
    const davidsCloakEstimated =
      davidsCloaks.length > 0 &&
      !davidsCloaks.some((c) => !getItemStats(c).internals?.estimatedFromMenuValue);


    return (
      <div className="space-y-6">
        <div className="bg-moss border border-thicket rounded-xl p-5">
          <div className="flex items-baseline justify-between mb-2">
            <h2 className="text-sm text-fog">Foraging</h2>
            <p className="text-sm text-fog">
              {skill === null ? "total XP not shared" : `${fmt(foragingXp!)} total XP`}
            </p>
          </div>
          <div className="flex items-center gap-4">
            <p className="font-pixel text-5xl text-canopy shrink-0">
              {skill === null ? <span className="text-fog/70">?</span> : skill.level}
              <span className="text-2xl text-fog">/{FORAGING_MAX_LEVEL}</span>
            </p>
            <div className="flex-1">
              <div className="h-3 bg-glade rounded-full overflow-hidden border border-thicket">
                <div
                  className="h-full bg-canopy"
                  style={{ width: `${Math.round((skill?.progress ?? 0) * 100)}%` }}
                />
              </div>
              <p className="text-xs text-fog mt-1">
                {skill === null
                  ? "Skill levels aren't shared through this profile's API settings — unknown, not level 0."
                  : skill.level >= FORAGING_MAX_LEVEL
                    ? "Max level reached"
                    : skill.level === member.foragingLevelCap
                      ? `Capped at Level ${member.foragingLevelCap} · Unlock log IX collections & Starlyn contest milestones to reach Level ${FORAGING_MAX_LEVEL}`
                      : `${fmt(skill.currentLevelXp)} into level — ${fmt(skill.nextLevelXp!)} XP to ${skill.level + 1}`}
              </p>
            </div>
          </div>
        </div>

        <ApiHiddenBanner toggles={hiddenToggles} />

        <div className="bg-moss border border-thicket rounded-xl p-5">
          <div className="flex items-baseline justify-between mb-2">
            <div>
              <h2 className="text-sm text-fog uppercase tracking-wider font-semibold">Foraging Progression Weight</h2>
              <p className="text-xs text-fog/60 mt-0.5">SkyForage Progress Estimation Metric</p>
            </div>
            <p className="font-pixel text-3xl text-whisper">
              {fmtDecimal(totalWeight, 1)}
              <span className="text-sm text-fog"> / {fmtDecimal(maxWeight, 1)}</span>
            </p>
          </div>
          
          <div className="h-3 bg-glade rounded-full overflow-hidden border border-thicket">
            <div
              className="h-full bg-whisper"
              style={{ width: `${Math.round(progressPct)}%` }}
            />
          </div>
          <div className="flex justify-between items-center text-xs text-fog mt-1">
            <span>Overall Foraging Progress</span>
            <span className="font-semibold text-whisper">{fmtDecimal(progressPct, 1)}%</span>
          </div>
          
          {hiddenToggles.length > 0 && (
            <div className="mt-3 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3.5 py-2.5 text-xs text-amber-200 leading-snug">
              <span className="font-semibold text-amber-400">Incomplete weight.</span>{" "}
              This profile doesn&apos;t share {formatToggleNames(hiddenToggles)}{" "}
              through Hypixel&apos;s API, so those contributions are counted as 0
              here — the real weight is higher, not this low. Enable them via
              SkyBlock Menu → Settings → API Settings and refresh.
            </div>
          )}

          {davidsCloakEstimated && (
            <div className="mt-3 rounded-lg border border-red-500/50 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-300 leading-snug">
              <span className="font-semibold text-red-400">Estimated weight.</span>{" "}
              Your David&apos;s Cloak isn&apos;t currently equipped, so its
              milestone stats are calculated, not fetched — Sweep is
              reconstructed and Foraging Fortune is undercounted. Equip the cloak
              in-game and refresh for an exact weight.
            </div>
          )}

          <details className="mt-4 pt-4 border-t border-thicket/50 text-xs text-fog">
            <summary className="cursor-pointer font-semibold text-bone hover:text-whisper transition-colors select-none">
              View Formula & Breakdown
            </summary>
            <div className="mt-3 space-y-2.5 bg-glade/40 border border-thicket/45 rounded-lg p-3 leading-relaxed">
              <p className="font-medium text-bone border-b border-thicket/40 pb-1.5 mb-1.5">
                Each component scores your progress toward a ceiling derived from
                the game data, then contributes up to its own weight budget.
                Stat-like components use a front-loaded curve (early progress is
                worth more per point than late); counts are linear.
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-2">
                {weight.components.map((c) => {
                  const pct = c.max > 0 ? (c.value / c.max) * 100 : 0;
                  return (
                    <div key={c.id}>
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="font-semibold text-bone">{c.label}</span>
                        <span className="font-mono text-whisper">
                          +{fmtDecimal(c.value, 1)}
                          <span className="text-[10px] text-fog/50">
                            {" "}/ {fmtDecimal(c.max, 0)}
                          </span>
                        </span>
                      </div>
                      <div className="h-1.5 mt-1 bg-glade rounded-full overflow-hidden border border-thicket/60">
                        <div
                          className="h-full bg-whisper/70"
                          style={{ width: `${Math.round(pct)}%` }}
                        />
                      </div>
                      <p className="text-[10px] text-fog/60 mt-0.5">
                        {fmtAbbrev(Math.round(c.raw))} / {fmtAbbrev(Math.round(c.rawTarget))} · {c.hint}
                      </p>
                    </div>
                  );
                })}
              </div>
              <div className="text-[10px] text-fog/60 border-t border-thicket/40 pt-1.5 mt-1 leading-relaxed">
                *This is a progress estimate, not a ranking — it&apos;s meant to show how close you are to maxing Foraging, not who is &quot;better&quot;. Every ceiling is derived from the game data and is deliberately reachable, but it&apos;s still an estimate built only from what the Hypixel API exposes. Two known gaps: seven Heart of the Forest perks have unpublished whisper costs, and in-game stats can read higher than shown here because Agatha&apos;s Power multipliers and contest bonuses aren&apos;t in the API.
              </div>
            </div>
          </details>
        </div>

        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4 items-start">
          <StatBreakdown stat="foraging_fortune" sources={bundle.ctx.sources} />
          <StatBreakdown stat="sweep" sources={bundle.ctx.sources} />
          {/* Timber is new in 0.27.0.24 — it unified the Petalfall enchant,
              the Timber HOTF perk and the Woodpecker shard into one stat. */}
          <StatBreakdown stat="timber" sources={bundle.ctx.sources} />
          <StatBreakdown stat="hunter_fortune" sources={bundle.ctx.sources} />
        </div>
        <p className="text-xs text-fog">
          *Note: The numbers shown above are <strong>base stats</strong> (unconditional verified totals from gear, pets, HOTF, and attributes), not situational or temporary in-game totals (◆ = situational). Click a stat card to see the full itemized breakdown — then check the <span className="text-canopy font-medium">Upgrades</span> tab for the cheapest ways to raise it.
        </p>

        {bundle.ctx.unquantified.length > 0 && (
          <div className="bg-glade border border-thicket rounded-xl p-5">
            <h3 className="text-sm text-fog mb-2">Known but not totaled</h3>
            <ul className="text-sm text-fog space-y-1">
              {bundle.ctx.unquantified.map((u) => (
                <li key={u}>· {u}</li>
              ))}
            </ul>
          </div>
        )}
      </div>
    );
  });
}
