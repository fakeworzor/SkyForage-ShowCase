"use client";

import { useState } from "react";
import { STAT_LABELS, type StatId } from "@/lib/types/stats";
import { fmtAbbrev, fmtDecimal } from "@/lib/format";
import ItemIcon from "@/components/ui/ItemIcon";
import type { UpgradeCandidate } from "@/lib/engine/recommender";

const TARGET_STATS: StatId[] = ["foraging_fortune", "sweep", "hunter_fortune"];

const STAT_COLORS: Partial<Record<StatId, string>> = {
  foraging_fortune: "text-coin",
  sweep: "text-canopy",
  hunter_fortune: "text-hunter",
};

const STAT_HOVER_COLORS: Partial<Record<StatId, string>> = {
  foraging_fortune: "hover:text-coin",
  sweep: "hover:text-canopy",
  hunter_fortune: "hover:text-hunter",
};

function costPerPoint(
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

function CoinUpgradeTable({
  stat,
  candidates,
}: {
  stat: StatId;
  candidates: UpgradeCandidate[];
}) {
  const rows = candidates
    .map((c) => ({ c, cpp: costPerPoint(c, stat) }))
    .filter(
      ({ c, cpp }) =>
        // An acquisition row can be flat on the bare item yet a large gain once
        // finished (a bare Helix Chopper is barely ahead of a fully-kitted
        // Figstone), so the maxed figure keeps the row visible.
        (c.deltas.some((d) => d.stat === stat && d.amount > 0) ||
          (c.maxedDeltas ?? []).some((d) => d.stat === stat && d.amount > 0)) &&
        (cpp !== null || c.priceSource === "unpriced" || c.maxedCostCoins != null),
    )
    .sort((a, b) => (a.cpp ?? Infinity) - (b.cpp ?? Infinity));

  if (rows.length === 0)
    return (
      <p className="text-sm text-fog">
        Nothing left to recommend for {STAT_LABELS[stat]} from the modeled
        sources — nice.
      </p>
    );

  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="text-left text-fog border-b border-thicket/85">
            <th className="py-2.5 pr-4 text-[10px] font-bold uppercase tracking-wider text-fog/60">Upgrade</th>
            <th className="py-2.5 pr-4 text-[10px] font-bold uppercase tracking-wider text-fog/60">+{STAT_LABELS[stat]}</th>
            <th className="py-2.5 pr-4 text-[10px] font-bold uppercase tracking-wider text-fog/60">Cost (Coins)</th>
            <th className="py-2.5 pr-4 text-[10px] font-bold uppercase tracking-wider text-fog/60">Coins / Point</th>
            <th
              className="py-2.5 pr-4 text-[10px] font-bold uppercase tracking-wider text-fog/60"
              title="What it costs to own this item with every gemstone, enchant, reforge and booster on it — and how much better than your current gear that finished item would be."
            >
              Finish It
            </th>
            <th className="py-2.5 text-[10px] font-bold uppercase tracking-wider text-fog/60">How</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(({ c, cpp }) => {
            const delta = c.deltas
              .filter((d) => d.stat === stat)
              .reduce((s, d) => s + d.amount, 0);
            const cost = c.costCoins;
            const maxedDelta = (c.maxedDeltas ?? [])
              .filter((d) => d.stat === stat)
              .reduce((s, d) => s + d.amount, 0);
            return (
              <tr key={c.id} className="border-b border-thicket/40 hover:bg-glade/30 transition-colors align-top">
                <td className="py-2.5 pr-4 text-bone font-medium">
                  <span className="flex items-center gap-2">
                    {c.iconItemId ? (
                      <ItemIcon itemId={c.iconItemId} size={20} />
                    ) : (
                      <span className="w-5 text-center" aria-hidden>
                        🌳
                      </span>
                    )}
                    <span className="mc-symbols">
                      {c.title}
                      {c.conditional && (
                        <span
                          className="text-coin ml-1"
                          title="situational effect"
                        >
                          ◆
                        </span>
                      )}
                    </span>
                  </span>
                  {c.carriedOver && c.carriedOver.length > 0 && (
                    <p className="text-[10px] text-canopy/80 mt-1 pl-7 leading-snug">
                      Keeps {c.carriedOver.join(", ")} — not paid for again
                    </p>
                  )}
                </td>
                <td className={`py-2.5 pr-4 ${STAT_COLORS[stat] ?? "text-sap"} font-semibold`}>+{fmtDecimal(delta, 1)}</td>
                <td className="py-2.5 pr-4">
                  {cost !== null && cost !== undefined ? (
                    <span className="text-coin font-medium">
                      {fmtAbbrev(cost)}
                    </span>
                  ) : (
                    <span className="text-fog">?</span>
                  )}
                </td>
                <td className="py-2.5 pr-4 text-bone/90">
                  {cpp !== null ? fmtAbbrev(cpp) : "—"}
                </td>
                <td className="py-2.5 pr-4 min-w-[13rem]">
                  {c.maxedCostCoins !== null && c.maxedCostCoins !== undefined ? (
                    <>
                      <span className="block">
                        <span className="text-coin font-medium">
                          {fmtAbbrev(c.maxedCostCoins)}
                        </span>
                        <span className="text-[10px] text-fog/60"> in total</span>
                      </span>
                      {maxedDelta > 0 && (
                        <span className="block">
                          <span className={`${STAT_COLORS[stat] ?? "text-sap"} font-semibold`}>
                            +{fmtDecimal(maxedDelta, 1)}
                          </span>
                          <span className="text-[10px] text-fog/60">
                            {" "}
                            {STAT_LABELS[stat]} over your current gear
                          </span>
                        </span>
                      )}
                      <span className="block text-[10px] text-fog/60 leading-snug mt-0.5">
                        {c.route === "upgrade" && c.routeFromItemName
                          ? `Cheapest by converting your ${c.routeFromItemName}`
                          : "Buy it, then add every upgrade"}
                        {c.otherRouteCostCoins !== null &&
                          c.otherRouteCostCoins !== undefined && (
                            <>
                              {" "}
                              — buying a new one instead costs{" "}
                              {fmtAbbrev(c.otherRouteCostCoins)}
                            </>
                          )}
                      </span>
                    </>
                  ) : (
                    <span className="text-fog/40">—</span>
                  )}
                </td>
                <td className="py-2.5 text-fog/80 mc-symbols">{c.actionText}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function WhisperUpgradeTable({
  stat,
  candidates,
}: {
  stat: StatId;
  candidates: UpgradeCandidate[];
}) {
  const rows = candidates
    .map((c) => {
      const nextDelta = c.hotfNextDeltas?.find((d) => d.stat === stat)?.amount ?? 0;
      const nextCost = c.hotfNextCost ?? 0;
      const nextCpp = nextDelta > 0 ? nextCost / nextDelta : null;

      const maxDelta = c.hotfMaxDeltas?.find((d) => d.stat === stat)?.amount ?? 0;
      const maxCost = c.hotfMaxCost ?? 0;

      return { c, nextDelta, nextCost, nextCpp, maxDelta, maxCost };
    })
    .filter(({ nextDelta }) => nextDelta > 0)
    .sort((a, b) => (a.nextCpp ?? Infinity) - (b.nextCpp ?? Infinity));

  if (rows.length === 0)
    return (
      <p className="text-sm text-fog">
        Nothing left to recommend for {STAT_LABELS[stat]} from the modeled
        sources — nice.
      </p>
    );

  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="text-left text-fog border-b border-thicket/85">
            <th className="py-2.5 pr-4 text-[10px] font-bold uppercase tracking-wider text-fog/60">Upgrade</th>
            <th className="py-2.5 pr-4 text-[10px] font-bold uppercase tracking-wider text-fog/60">Next Level</th>
            <th className="py-2.5 pr-4 text-[10px] font-bold uppercase tracking-wider text-fog/60">Cost (Next)</th>
            <th className="py-2.5 pr-4 text-[10px] font-bold uppercase tracking-wider text-fog/60">To Max</th>
            <th className="py-2.5 pr-4 text-[10px] font-bold uppercase tracking-wider text-fog/60">Cost (To Max)</th>
            <th className="py-2.5 text-[10px] font-bold uppercase tracking-wider text-fog/60">How</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(({ c, nextDelta, nextCost, maxDelta, maxCost }) => {
            const isUnopened = nextCost === 0;
            return (
              <tr key={c.id} className="border-b border-thicket/40 hover:bg-glade/30 transition-colors">
                {/* Upgrade Title */}
                <td className="py-2.5 pr-4 text-bone font-medium">
                  <span className="flex items-center gap-2">
                    <span className="w-5 text-center" aria-hidden>
                      🌳
                    </span>
                    <span className="mc-symbols">
                      {c.title}
                      {c.conditional && (
                        <span
                          className="text-coin ml-1"
                          title="situational effect"
                        >
                          ◆
                        </span>
                      )}
                    </span>
                  </span>
                </td>
                
                {/* Next Level stat delta */}
                <td className={`py-2.5 pr-4 ${STAT_COLORS[stat] ?? "text-sap"} font-semibold`}>
                  +{fmtDecimal(nextDelta, 1)}
                </td>
                
                {/* Next Level cost */}
                <td className="py-2.5 pr-4">
                  {isUnopened ? (
                    <span className="text-canopy font-medium">1 Token</span>
                  ) : (
                    <span
                      className={`${c.whisperCurrency === "desert" ? "text-desert" : "text-whisper"} font-medium`}
                    >
                      {fmtAbbrev(nextCost)}{" "}
                      {c.whisperCurrency === "desert" ? "Desert" : "Forest"}
                    </span>
                  )}
                </td>
                
                {/* To Max stat delta */}
                <td className={`py-2.5 pr-4 ${STAT_COLORS[stat] ?? "text-sap"} font-semibold`}>
                  +{fmtDecimal(maxDelta, 1)}
                </td>
                
                {/* To Max cost */}
                <td className="py-2.5 pr-4">
                  {maxCost === 0 ? (
                    <span className="text-canopy font-medium">1 Token</span>
                  ) : (
                    <span
                      className={`${c.whisperCurrency === "desert" ? "text-desert" : "text-whisper"} font-medium`}
                    >
                      {fmtAbbrev(maxCost)}{" "}
                      {c.whisperCurrency === "desert" ? "Desert" : "Forest"}
                      {isUnopened && (
                        <span className="text-canopy text-xs font-semibold ml-1">
                          + 1 Token
                        </span>
                      )}
                    </span>
                  )}
                </td>

                <td className="py-2.5 text-fog/80 mc-symbols text-xs">{c.actionText}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

export default function UpgradesView({
  candidates,
}: {
  candidates: UpgradeCandidate[];
}) {
  const [activeTab, setActiveTab] = useState<StatId>("foraging_fortune");

  const coinCandidates = candidates.filter((c) => c.priceSource !== "whispers");
  const whisperCandidates = candidates.filter((c) => c.priceSource === "whispers");

  return (
    <div className="space-y-6">
      {/* Sub-tabs menu */}
      <div className="flex border-b border-thicket gap-1 pb-1">
        {TARGET_STATS.map((stat) => (
          <button
            key={stat}
            type="button"
            onClick={() => setActiveTab(stat)}
            className={`px-4 py-2 text-xs font-semibold rounded-t-lg transition-colors border-t border-x -mb-[5px] ${
              activeTab === stat
                ? `bg-moss border-thicket ${STAT_COLORS[stat] ?? "text-bone"} font-bold`
                : `border-transparent text-fog ${STAT_HOVER_COLORS[stat] ?? "hover:text-bone"}`
            }`}
          >
            {STAT_LABELS[stat]}
          </button>
        ))}
      </div>

      {/* Main coin-cost upgrades table */}
      <section>
        <h2 className="font-pixel text-xl text-bone mb-3">
          Cheapest <span className={STAT_COLORS[activeTab] ?? "text-bone"}>{STAT_LABELS[activeTab]}</span> (coins)
        </h2>
        <div className="bg-moss border border-thicket rounded-xl p-5">
          <CoinUpgradeTable stat={activeTab} candidates={coinCandidates} />
          <div className="text-[10px] text-fog/60 leading-relaxed mt-4 pt-3 border-t border-thicket/40 space-y-1.5">
            <p>
              <strong className="text-fog/80">Cost</strong> and{" "}
              <strong className="text-fog/80">Coins&nbsp;/&nbsp;Point</strong>{" "}
              are for that one purchase on its own — the bare item, or the
              single gemstone/enchant/booster.
            </p>
            <p>
              <strong className="text-fog/80">Finish It</strong> is the other
              end of the job: what you&apos;d spend to end up holding that item
              with <em>everything</em> on it, and how much stronger than your
              current gear you&apos;d be once you did. It always takes the
              cheaper of two routes — converting gear you already own (its
              reforge, gems, enchants and boosters come with it, so you
              don&apos;t buy them twice) or buying a fresh one and adding
              everything yourself.
            </p>
            <p>
              Upgrades for gear you don&apos;t own yet aren&apos;t listed on
              their own, since you can&apos;t apply them until you have the
              item — their cost is already inside that item&apos;s Finish It
              price. Stars are assumed not to carry across an upgrade.
            </p>
          </div>
        </div>
      </section>

      {/* Whisper-cost upgrades table (conditional if any exist for this stat) */}
      {(() => {
        const relevantWhisper = whisperCandidates.filter((c) =>
          c.deltas.some((d) => d.stat === activeTab && d.amount > 0),
        );
        if (relevantWhisper.length === 0) return null;

        return (
          <section>
            <h2 className="font-pixel text-xl text-bone mb-3">
              Whisper upgrades for <span className={STAT_COLORS[activeTab] ?? "text-bone"}>{STAT_LABELS[activeTab]}</span>
            </h2>
            <div className="bg-moss border border-thicket rounded-xl p-5">
              <WhisperUpgradeTable stat={activeTab} candidates={relevantWhisper} />
            </div>
          </section>
        );
      })()}
    </div>
  );
}
