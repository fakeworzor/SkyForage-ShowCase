"use client";

import { useMemo, useState } from "react";
import { trees } from "@/data/trees";
import { logsPerChop } from "@/lib/calc/sweep";
import {
  bestLogValue,
  fortuneMultiplier,
  profitPerHour,
} from "@/lib/calc/profit";
import { usePrices } from "@/lib/prices/usePrices";
import { fmt, fmtAbbrev, fmtDecimal } from "@/lib/format";
import NumberInput from "@/components/ui/NumberInput";
import ItemIcon from "@/components/ui/ItemIcon";

export default function ProfitCalculator() {
  const [treeId, setTreeId] = useState("fig");
  const [sweep, setSweep] = useState(50);
  const [fortune, setFortune] = useState(100);
  const [chopsPerMinute, setChopsPerMinute] = useState(40);

  const tree = trees.find((t) => t.id === treeId) ?? trees[0];
  const priceIds = useMemo(
    () => trees.flatMap((t) => [t.logItemId, t.enchantedLogItemId]),
    [],
  );
  const { prices, error } = usePrices(priceIds);

  const raw = prices?.[tree.logItemId]?.instaSell ?? null;
  const enchanted = prices?.[tree.enchantedLogItemId]?.instaSell ?? null;
  const value = bestLogValue(raw, enchanted);

  // Average logs/chop across the tree's parts (each part chopped in turn).
  const avgLogs =
    tree.parts.reduce((sum, p) => sum + logsPerChop(sweep, p.toughness), 0) /
    tree.parts.length;

  const est = value
    ? profitPerHour(
        chopsPerMinute,
        avgLogs,
        fortuneMultiplier(fortune),
        value.coinsPerLog,
      )
    : null;

  return (
    <div className="grid lg:grid-cols-[280px_1fr] gap-6">
      <div className="bg-moss border border-thicket rounded-xl p-5 h-fit space-y-4">
        <label className="block">
          <span className="flex items-center gap-2 text-sm text-fog mb-1">
            Tree
            <ItemIcon
              itemId={
                value?.betterAs === "enchanted"
                  ? tree.enchantedLogItemId
                  : tree.logItemId
              }
              size={18}
              alt=""
            />
          </span>
          <select
            value={treeId}
            onChange={(e) => setTreeId(e.target.value)}
            className="w-full bg-glade/50 border border-thicket rounded-lg px-3 py-2 text-bone focus:outline-none focus:border-canopy focus:ring-1 focus:ring-canopy/30 transition-all cursor-pointer"
          >
            {trees.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
        </label>
        <NumberInput label="Your Sweep" value={sweep} onChange={setSweep} />
        <NumberInput
          label="Foraging Fortune"
          value={fortune}
          onChange={setFortune}
          hint="100 fortune = double logs"
        />
        <NumberInput
          label="Chops per minute"
          value={chopsPerMinute}
          onChange={setChopsPerMinute}
          hint="How fast you actually swing at trees"
        />
      </div>

      <div className="space-y-4">
        <div className="grid sm:grid-cols-3 gap-4">
          <div className="bg-moss border border-thicket rounded-xl p-5">
            <h3 className="text-sm text-fog mb-1">Logs / hour</h3>
            <p className="font-pixel text-3xl text-bone">
              {est ? fmtAbbrev(est.logsPerHour) : "—"}
            </p>
          </div>
          <div className="bg-moss border border-thicket rounded-xl p-5">
            <h3 className="text-sm text-fog mb-1">Coins / log</h3>
            <p className="font-pixel text-3xl text-bone">
              {value ? fmtDecimal(value.coinsPerLog, 2) : "—"}
            </p>
            {value && (
              <p className="text-xs text-fog mt-1">
                selling {value.betterAs === "enchanted" ? "enchanted (÷160)" : "raw"}
              </p>
            )}
          </div>
          <div className="bg-moss border border-thicket rounded-xl p-5">
            <h3 className="text-sm text-fog mb-1">Coins / hour</h3>
            <p className="font-pixel text-3xl text-coin">
              {est ? fmtAbbrev(est.coinsPerHour) : "—"}
            </p>
          </div>
        </div>

        {error && (
          <p className="text-sm text-rarity-legendary">
            Bazaar prices are unavailable right now — try again in a minute.
          </p>
        )}
        {!error && !prices && (
          <p className="text-sm text-fog">Loading live bazaar prices…</p>
        )}
        {prices && !value && (
          <p className="text-sm text-fog">
            No bazaar price found for {tree.name} logs.
          </p>
        )}

        <div className="bg-glade border border-thicket rounded-xl p-5 text-xs text-fog space-y-2">
          <p>
            Uses live insta-sell prices (refreshed every 2 minutes), picking the
            better of raw logs vs enchanted logs at the 160:1 craft ratio.
          </p>
          <p>
            Logs per chop averages the tree&apos;s parts ({tree.parts
              .map((p) => `${p.name}: ${fmt(logsPerChop(sweep, p.toughness))}`)
              .join(", ")}). Tree Gift drops and event buffs are not included
            yet, so treat this as a floor for Galatea trees.
          </p>
        </div>
      </div>
    </div>
  );
}
