"use client";

import { useState } from "react";
import { trees } from "@/data/trees";
import {
  breakpoints,
  logsPerChop,
  isExtrapolatedToughness,
  isPostAugustPatchUnverified,
  SWEEP_FORMULA_CHANGED_AT,
  GALATEA_MAX_EXTRA_LOGS,
  MAX_FITTED_TOUGHNESS,
} from "@/lib/calc/sweep";
import NumberInput from "@/components/ui/NumberInput";
import ItemIcon from "@/components/ui/ItemIcon";

export default function SweepCalculator() {
  const [sweep, setSweep] = useState(50);
  const [treeId, setTreeId] = useState("fig");
  const tree = trees.find((t) => t.id === treeId) ?? trees[0];
  const isGalatea = tree.island === "galatea";
  // 0.27's Helix Tree (toughness 150) sits far outside the range the community
  // Sweep fit was derived from, so its numbers get a stronger caveat.
  const extrapolated = tree.parts.some((p) => isExtrapolatedToughness(p.toughness));
  // Every Galatea figure comes from a curve fitted BEFORE the 2026-08-24 Sweep
  // rework. The replacement formula has not been published by anyone.
  const preRework = tree.parts.some((p) => isPostAugustPatchUnverified(p.toughness));

  return (
    <div className="grid lg:grid-cols-[280px_1fr] gap-6">
      <div className="bg-moss border border-thicket rounded-xl p-5 h-fit space-y-4">
        <NumberInput label="Your Sweep" value={sweep} onChange={setSweep} />
        <label className="block">
          <span className="flex items-center gap-2 text-sm text-fog mb-1">
            Tree
            <ItemIcon itemId={tree.logItemId} size={18} alt="" />
          </span>
          <select
            value={treeId}
            onChange={(e) => setTreeId(e.target.value)}
            className="w-full bg-glade/50 border border-thicket rounded-lg px-3 py-2 text-bone focus:outline-none focus:border-canopy focus:ring-1 focus:ring-canopy/30 transition-all cursor-pointer"
          >
            {trees.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name} ({t.island === "galatea" ? "Galatea" : "The Park"})
              </option>
            ))}
          </select>
        </label>
        {tree.style && (
          <p className="text-xs text-fog">
            Chop order: <span className="text-sap">{tree.style}</span>
          </p>
        )}
      </div>

      <div className="space-y-6">
        {preRework && (
          <div className="text-xs text-red-300 border border-red-500/40 bg-red-500/10 rounded-xl p-4 flex items-start gap-3">
            <span className="text-base leading-none">⚠</span>
            <p>
              <strong className="text-red-400">
                Hypixel changed the Sweep formula on {SWEEP_FORMULA_CHANGED_AT}.
              </strong>{" "}
              The patch notes say only &quot;improved the Sweep formula&quot; and
              the replacement has not been published anywhere, so the curve below
              is still the community fit to the <em>old</em> one. The log cap it
              also introduced ({GALATEA_MAX_EXTRA_LOGS} extra logs on Galatea) is
              applied. Check Swoop&apos;s in-game menu before spending on Sweep.
            </p>
          </div>
        )}

        {extrapolated && (
          <div className="text-xs text-coin border border-coin/30 bg-coin/10 rounded-xl p-4 flex items-start gap-3">
            <span className="text-base leading-none">⚠</span>
            <p>
              <strong>Extrapolated estimate (Toughness 150):</strong> The community Sweep formula was fitted against trees up to Toughness {MAX_FITTED_TOUGHNESS} (Mangrove). The Helix Tree is Toughness 150 — 3× beyond any fitted data point. Treat these numbers as an estimate until in-game breakpoints are measured.
            </p>
          </div>
        )}

        <div className="grid sm:grid-cols-2 gap-4">
          {tree.parts.map((part) => (
            <div
              key={part.name}
              className="bg-moss border border-thicket rounded-xl p-5"
            >
              <h3 className="text-sm text-fog mb-1">
                {part.name}
                {part.toughness > 0 && (
                  <span className="ml-2 text-xs">
                    Toughness {part.toughness}
                  </span>
                )}
                {isExtrapolatedToughness(part.toughness) && (
                  <span
                    className="ml-2 text-[10px] font-bold uppercase tracking-wider text-coin"
                    title={`Beyond the fitted range (toughness ≤ ${MAX_FITTED_TOUGHNESS}) — estimate only`}
                  >
                    estimate
                  </span>
                )}
              </h3>
              <p className="font-pixel text-4xl text-canopy">
                {logsPerChop(sweep, part.toughness)}
                <span className="text-xl text-fog ml-2">logs / chop</span>
              </p>
            </div>
          ))}
        </div>

        {tree.parts.map((part) => {
          const currentLogs = logsPerChop(sweep, part.toughness);
          const remaining = 36 - currentLogs;
          const rows = breakpoints(part.toughness).filter(
            (r) => r.sweepNeeded > sweep,
          );

          return (
            <div
              key={part.name}
              className="bg-moss border border-thicket rounded-xl p-5"
            >
              <h3 className="font-pixel text-xl text-bone mb-1">
                Next breakpoints — {part.name}
              </h3>
              {remaining <= 0 ? (
                <p className="text-xs text-canopy font-semibold mt-2">
                  ★ Maximum cap of 36 logs per chop reached!
                </p>
              ) : (
                <>
                  <p className="text-xs text-fog mb-3">
                    {remaining} {remaining === 1 ? "breakpoint" : "breakpoints"} remaining until the maximum of 36 logs.
                  </p>
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead>
                        <tr className="text-left text-fog border-b border-thicket/80">
                          <th className="py-2.5 pr-4 text-[10px] font-bold uppercase tracking-wider text-fog/60">Logs / chop</th>
                          <th className="py-2.5 pr-4 text-[10px] font-bold uppercase tracking-wider text-fog/60">Sweep needed</th>
                          <th className="py-2.5 text-[10px] font-bold uppercase tracking-wider text-fog/60">Missing</th>
                        </tr>
                      </thead>
                      <tbody>
                        {rows.slice(0, 6).map((r) => (
                          <tr key={r.logs} className="border-b border-thicket/40 hover:bg-glade/30 transition-colors">
                            <td className="py-2.5 pr-4 text-canopy font-semibold">
                              {r.logs}
                            </td>
                            <td className="py-2.5 pr-4">{r.sweepNeeded}</td>
                            <td className="py-2.5 text-sap font-medium">
                              +{r.sweepNeeded - sweep}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </>
              )}
            </div>
          );
        })}

        {extrapolated && (
          <p className="text-xs text-coin border border-coin/30 bg-coin/5 rounded-lg p-3">
            ⚠ <strong>These numbers are an extrapolation, not a measurement.</strong>{" "}
            The community Sweep formula was fitted against trees up to Toughness{" "}
            {MAX_FITTED_TOUGHNESS} (Mangrove). The Helix Tree is Toughness 150 —
            about 3× beyond any data point the fit was built on, and no measured
            Helix breakpoints have been published to check it against. Treat the
            figures above as a rough lower bound and verify in-game before
            spending on Sweep for this tree.
          </p>
        )}

        {preRework && (
          <p className="text-xs text-fog/70 border border-thicket rounded-lg p-3">
            Galatea trees now cap at{" "}
            <strong className="text-bone">
              {GALATEA_MAX_EXTRA_LOGS} extra logs
            </strong>{" "}
            ({GALATEA_MAX_EXTRA_LOGS + 1} total) per chop, cut from 35 on{" "}
            {SWEEP_FORMULA_CHANGED_AT}. Sweep past that breakpoint does nothing
            for this tree, so the table stops there rather than listing rows you
            cannot reach.
          </p>
        )}

        {isGalatea && (
          <p className="text-xs text-fog">
            ⚠ Hypixel has not published the Sweep formula for trees with
            Toughness. These numbers use the community-fitted approximation
            from the{" "}
            <a
              href="https://hypixelskyblock.minecraft.wiki/w/Sweep"
              target="_blank"
              rel="noopener noreferrer"
              className="text-canopy hover:underline"
            >
              wiki
            </a>{" "}
            and can be off by a log near breakpoints.
          </p>
        )}
      </div>
    </div>
  );
}
