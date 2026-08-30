"use client";

import { useState } from "react";
import ItemIcon from "@/components/ui/ItemIcon";
import McText from "@/components/player/McText";
import { fmtAbbrev } from "@/lib/format";
import {
  huntingAttributeShards,
  foragingAttributeShards,
  attributeLevel,
  SHARDS_TO_MAX,
  RARITY_RANK,
  type AttributeShard,
  type ShardRarity,
} from "@/data/shards";

type SortMode = "cost" | "rarity";

const RARITY_ORDER: ShardRarity[] = [
  "legendary",
  "epic",
  "rare",
  "uncommon",
  "common",
];

// SkyBlock rarity colours, tuned to stay legible on the dark card (the raw
// chat-code hexes — e.g. epic #aa00aa, common #aaaaaa — are too dim here).
// Applied inline so the colour always renders regardless of class generation.
const RARITY_STYLE: Record<ShardRarity, { color: string; label: string }> = {
  legendary: { color: "#ffb01f", label: "Legendary" },
  epic: { color: "#d264e6", label: "Epic" },
  rare: { color: "#5d8bff", label: "Rare" },
  uncommon: { color: "#55ff55", label: "Uncommon" },
  common: { color: "#c9c9d1", label: "Common" },
};

interface Row {
  shard: AttributeShard;
  /** Cumulative shards fused into this attribute (from the API). */
  fused: number;
  /** Derived level (0–maxLevel). */
  level: number;
  /** Total shards to max at this rarity. */
  maxShards: number;
  /** Shards still needed to max (dynamic). */
  remaining: number;
  /** Loose shards currently owned (not yet fused). */
  owned: number;
  /** Coin cost to finish maxing = bazaar price × remaining (null if unpriced). */
  costCoins: number | null;
}

function AttrCard({
  shard,
  fused,
  level,
  maxShards,
  remaining,
  owned,
  costCoins,
}: Row) {
  const maxed = remaining === 0;
  const notStarted = fused === 0; // attribute the player doesn't have yet
  const style = RARITY_STYLE[shard.rarity];
  return (
    <div
      className={`bg-glade border rounded-lg p-4 transition-all ${
        maxed
          ? // Maxed: distinct green-accented "done" look (border + glow).
            "border-sap/60 ring-1 ring-sap/20 hover:border-sap"
          : "border-thicket hover:border-thicket/60"
      }`}
    >
      <div className={notStarted ? "grayscale opacity-55 hover:grayscale-0 hover:opacity-100 transition-all duration-300" : ""}>
        {/* Header: icon · rarity-coloured name / rarity / shard · level */}
        <div className="flex items-start gap-3">
          <ItemIcon
            itemId={shard.shardId}
            size={40}
            alt={shard.shardName}
            className="mt-0.5 shrink-0"
          />
          <div className="min-w-0 flex-1">
            <div className="flex items-start justify-between gap-2">
              <p
                className="text-sm font-semibold leading-tight"
                style={{ color: style.color }}
              >
                {shard.name}
              </p>
              <span
                className={`shrink-0 font-mono text-[11px] px-1.5 py-0.5 rounded border ${
                  maxed
                    ? "border-sap/50 bg-sap/10 text-sap font-semibold"
                    : "border-thicket text-fog"
                }`}
              >
                {maxed ? "✓ " : ""}Lvl {level}/{shard.maxLevel}
              </span>
            </div>
            <p className="text-[11px] mt-1 leading-tight">
              <span className="font-semibold" style={{ color: style.color }}>
                {style.label}
              </span>
              <span className="text-fog"> · from </span>
              <span className="text-bone/80">{shard.shardName}</span>
            </p>
          </div>
        </div>

        {/* Effect description — in-game text at the CURRENT level */}
        <p className="text-xs leading-relaxed mt-3">
          <McText text={shard.effectAt(level)} />
        </p>
        {/* Target: the maxed-out bonus, shown while there's still headroom. */}
        {!maxed && (
          <p className="text-[11px] leading-relaxed mt-1 opacity-70">
            <span className="text-fog">At max (Lvl {shard.maxLevel}): </span>
            <McText text={shard.effectAt(shard.maxLevel)} />
          </p>
        )}
      </div>

      {/* Footer: cost to max (dynamic) · shards fused · owned */}

      {/* Footer: cost to max (dynamic) · shards fused · owned */}
      <div className="mt-3 pt-2.5 border-t border-thicket/50 space-y-1 text-[11px]">
        <div className="flex items-center justify-between">
          <span className="text-fog">Cost to max</span>
          {maxed ? (
            <span className="font-semibold text-sap">Maxed ✓</span>
          ) : costCoins !== null ? (
            <span className="font-mono font-semibold text-coin">
              {fmtAbbrev(costCoins)} coins
            </span>
          ) : (
            <span className="text-fog">unpriced</span>
          )}
        </div>
        <div className="flex items-center justify-between">
          <span className="text-fog">Shards fused</span>
          <span className="font-mono text-bone">
            {fused}/{maxShards}
            {!maxed && <span className="text-fog"> · {remaining} left</span>}
          </span>
        </div>
        <div className="flex items-center justify-between">
          <span className="text-fog">Owned</span>
          <span className="font-mono text-sap">×{owned}</span>
        </div>
      </div>
    </div>
  );
}

function ForagingAttributeCard({
  shard,
  fused,
  level,
  maxShards,
  remaining,
  owned,
  costCoins,
}: Row) {
  const maxed = remaining === 0;
  const notStarted = fused === 0;
  const style = RARITY_STYLE[shard.rarity];

  const isSweep =
    shard.attributeId === "unity_is_strength" ||
    shard.attributeId === "nocturnal_animal";
  const barColor = isSweep ? "bg-canopy" : "bg-sap";
  const barPct = Math.min(100, Math.round((level / shard.maxLevel) * 100));

  return (
    <details
      className={`bg-glade border rounded-lg overflow-hidden ${
        maxed ? "border-sap/60 ring-1 ring-sap/20 hover:border-sap" : "border-thicket"
      }`}
    >
      <summary className="px-4 py-2.5 cursor-pointer list-none text-sm hover:bg-moss transition-colors flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div
          className={`flex items-center gap-2.5 min-w-0 ${
            notStarted ? "opacity-50 grayscale hover:grayscale-0 hover:opacity-100 transition-all duration-300" : ""
          }`}
        >
          <ItemIcon itemId={shard.shardId} size={24} alt="" />
          <span
            className="truncate font-medium"
            style={{ color: style.color }}
          >
            {shard.name}
          </span>
          <span
            className={`shrink-0 font-mono text-[10px] px-1.5 py-0.5 rounded border ${
              maxed
                ? "border-sap/50 bg-sap/10 text-sap font-semibold"
                : "border-thicket text-fog bg-bark/30"
            }`}
          >
            {maxed ? "✓ " : ""}Lvl {level}/{shard.maxLevel}
          </span>
          {notStarted && (
            <span className="shrink-0 text-[10px] font-semibold uppercase tracking-wider rounded px-1.5 py-0.5 border text-fog border-fog/40 bg-fog/10 select-none font-mono">
              unowned
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-3 select-none shrink-0 sm:ml-auto">
          <div className="flex items-center gap-2 text-[11px]">
            <span className="text-fog">Cost to max</span>
            <span
              className={`tabular-nums font-mono font-semibold ${
                maxed ? "text-sap" : "text-coin"
              }`}
            >
              {maxed
                ? "Maxed ✓"
                : costCoins !== null
                  ? `${fmtAbbrev(costCoins)} coins`
                  : "unpriced"}
            </span>
            <div className="w-8 sm:w-10 h-1.5 rounded-full bg-black border border-thicket overflow-hidden">
              <div
                className={`h-full ${barColor} rounded-full`}
                style={{ width: `${barPct}%` }}
              />
            </div>
          </div>
        </div>
      </summary>

      <div className="border-t border-thicket/40 bg-glade p-4 space-y-6">
        {/* Header inside: framed icon, title, subtitle, completion price */}
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-start gap-4">
            <div className="bg-bark border border-thicket rounded-xl p-3 shrink-0">
              <ItemIcon itemId={shard.shardId} size={48} alt="" />
            </div>
            <div>
              <p className="text-base font-bold" style={{ color: style.color }}>
                {shard.name}
              </p>
              <p className="text-xs text-fog mt-1">
                <span className="font-semibold" style={{ color: style.color }}>
                  {style.label} Attribute
                </span>
                <span> · from </span>
                <span className="text-bone font-medium">{shard.shardName}</span>
              </p>
            </div>
          </div>
          <div className="text-right">
            <p className="text-xs text-fog">Cost to Max</p>
            <p className={`text-sm font-bold font-mono mt-1 ${maxed ? "text-sap" : "text-coin"}`}>
              {maxed ? "Maxed ✓" : costCoins !== null ? `${fmtAbbrev(costCoins)} coins` : "unpriced"}
            </p>
          </div>
        </div>

        {/* Current Effect Description */}
        <div>
          <h3 className="text-xs font-bold uppercase tracking-wider text-fog mb-1.5">
            Description
          </h3>
          <div className="bg-moss border border-thicket rounded-lg p-3 text-xs leading-relaxed">
            <p className="font-semibold text-bone mb-1">Current level bonus:</p>
            <McText text={shard.effectAt(level)} />
            {!maxed && (
              <div className="mt-2 pt-2 border-t border-thicket/40 text-fog">
                <span className="font-semibold">At max (Lvl {shard.maxLevel}): </span>
                <McText text={shard.effectAt(shard.maxLevel)} />
              </div>
            )}
          </div>
        </div>

        {/* Available Upgrades */}
        <div>
          <h3 className="text-xs font-bold uppercase tracking-wider text-fog mb-2">
            Available Upgrades
          </h3>
          {maxed ? (
            <p className="text-xs text-sap font-semibold">✓ Attribute is fully maxed out!</p>
          ) : (
            <ul className="space-y-2">
              <li className="bg-moss border border-thicket rounded-lg px-3.5 py-2.5 flex items-center gap-3">
                <ItemIcon itemId={shard.shardId} size={26} alt="" />
                <div className="text-xs text-bone flex-1 min-w-0">
                  <span className="font-semibold text-bone">
                    Fuse {remaining} × {shard.shardName}
                  </span>
                  <p className="text-fog mt-0.5 leading-snug">
                    Fuses the remaining shards to reach max Level 10.
                  </p>
                </div>
                <div className="shrink-0 text-right font-mono font-bold text-coin text-xs w-28">
                  {costCoins !== null ? `${fmtAbbrev(costCoins)} coins` : "unpriced"}
                </div>
              </li>
              
              {owned > 0 && (
                <li className="bg-moss border border-thicket rounded-lg px-3.5 py-2.5 flex items-center gap-3">
                  <ItemIcon itemId={shard.shardId} size={26} alt="" />
                  <div className="text-xs text-bone flex-1 min-w-0">
                    <span className="font-semibold text-sap">
                      Fuse Owned Shards (×{owned})
                    </span>
                    <p className="text-fog mt-0.5 leading-snug">
                      Apply the loose shards currently sitting in your inventory or storage.
                    </p>
                  </div>
                  <div className="shrink-0 text-right font-semibold text-sap text-xs w-28">
                    Free (Owned)
                  </div>
                </li>
              )}
            </ul>
          )}
        </div>

        {/* Shard stats summary info */}
        <div className="grid grid-cols-2 gap-4 text-xs pt-2 border-t border-thicket/30 text-fog">
          <div>
            <p>Shards Fused: <span className="font-mono text-bone">{fused}/{maxShards}</span></p>
          </div>
          <div className="text-right">
            <p>Unused Shards in Storage: <span className="font-mono text-sap">×{owned}</span></p>
          </div>
        </div>
      </div>
    </details>
  );
}

/**
 * Sortable grid or list of Hunting/Foraging attributes.
 */
export default function AttributeShardGrid({
  stacks,
  owned,
  prices,
  set = "foraging",
}: {
  /** attributeId → cumulative shards fused (Hypixel `attributes.stacks`). */
  stacks: Record<string, number>;
  /** shard item id (SHARD_*) → loose shards owned. */
  owned: Record<string, number>;
  /** shard item id (SHARD_*) → bazaar insta-buy price per shard (null = unpriced). */
  prices: Record<string, number | null>;
  /**
   * Which attribute set to render.
   */
  set?: "hunting" | "foraging";
}) {
  const [mode, setMode] = useState<SortMode>("cost");

  const shards: AttributeShard[] =
    set === "foraging" ? foragingAttributeShards : huntingAttributeShards;

  const rows: Row[] = shards.map((shard) => {
    const maxShards = SHARDS_TO_MAX[shard.rarity];
    const fused = Math.min(stacks[shard.attributeId] ?? 0, maxShards);
    const remaining = Math.max(0, maxShards - fused);
    const unit = prices[shard.shardId] ?? null;
    return {
      shard,
      fused,
      level: attributeLevel(shard.rarity, fused),
      maxShards,
      remaining,
      owned: owned[shard.shardId] ?? 0,
      costCoins: unit !== null ? unit * remaining : null,
    };
  });

  const byOwnedThenName = (a: Row, b: Row) =>
    b.owned - a.owned || a.shard.name.localeCompare(b.shard.name);

  // Cost-to-max ordering: cheapest coins first; maxed (nothing to buy) and
  // unpriced rows sink to the bottom.
  const costSortKey = (r: Row) =>
    r.remaining === 0 || r.costCoins === null ? Infinity : r.costCoins;

  // Foraging attributes are rendered as a list of expandable cards to fit
  // in with the rest of the Foraging tab layout.
  if (set === "foraging") {
    // Sorted by rarity, common → legendary; ties broken by name.
    const sorted = [...rows].sort(
      (a, b) =>
        RARITY_RANK[a.shard.rarity] - RARITY_RANK[b.shard.rarity] ||
        a.shard.name.localeCompare(b.shard.name),
    );
    return (
      <div className="space-y-2">
        {sorted.map((row) => (
          <ForagingAttributeCard key={row.shard.attributeId} {...row} />
        ))}
      </div>
    );
  }

  return (
    <div>
      <div className="flex items-center gap-2 mb-3">
        <span className="text-xs text-fog">Sort:</span>
        {(
          [
            ["cost", "Cost to max"],
            ["rarity", "By rarity"],
          ] as [SortMode, string][]
        ).map(([m, label]) => (
          <button
            key={m}
            type="button"
            onClick={() => setMode(m)}
            className={`text-xs px-2.5 py-1 rounded-md border transition-colors ${
              mode === m
                ? "border-canopy bg-canopy/15 text-bone"
                : "border-thicket text-fog hover:border-thicket/80 hover:text-bone"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {mode === "cost" ? (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {[...rows]
            .sort(
              (a, b) =>
                // cheapest coin cost to finish first; maxed & unpriced last
                costSortKey(a) - costSortKey(b) ||
                a.remaining - b.remaining ||
                b.owned - a.owned ||
                a.shard.name.localeCompare(b.shard.name),
            )
            .map((row) => (
              <AttrCard key={row.shard.attributeId} {...row} />
            ))}
        </div>
      ) : (
        <div className="space-y-5">
          {RARITY_ORDER.map((r) => {
            const group = rows
              .filter((row) => row.shard.rarity === r)
              .sort(byOwnedThenName);
            if (group.length === 0) return null;
            const style = RARITY_STYLE[r];
            return (
              <div key={r}>
                <h3 className="text-xs font-semibold uppercase tracking-wide mb-2 flex items-center gap-2">
                  <span style={{ color: style.color }}>{style.label}</span>
                  <span className="text-fog normal-case font-normal">
                    · {SHARDS_TO_MAX[r]} shards to max
                  </span>
                </h3>
                <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {group.map((row) => (
                    <AttrCard key={row.shard.attributeId} {...row} />
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
