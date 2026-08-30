"use client";

import { useMemo, useState } from "react";
import {
  hotfPerks,
  hotfTotalCost,
  PERK_LAYOUT,
  perkCurrency,
  type WhisperCurrency,
  type WhisperTotals,
} from "@/data/hotf";
import type { WhisperPool } from "@/lib/hypixel/parse/profile";
import { fmt } from "@/lib/format";
import ItemIcon from "@/components/ui/ItemIcon";

/** Display metadata for the two 0.27 whisper pools. */
const CURRENCY_META: Record<
  WhisperCurrency,
  { label: string; short: string; text: string }
> = {
  forest: { label: "Forest Whispers", short: "Forest", text: "text-whisper" },
  desert: { label: "Desert Whispers", short: "Desert", text: "text-desert" },
};
const CURRENCIES: WhisperCurrency[] = ["forest", "desert"];

const clampLevel = (id: string, lvl: number) => {
  const perk = hotfPerks.find((p) => p.id === id);
  const max = perk?.maxLevel ?? 0;
  return Math.max(0, Math.min(lvl, max));
};

export default function HotfTreeView({
  perkLevels,
  whispers,
  tokens,
}: {
  perkLevels: Record<string, number>;
  /** Per-pool unspent balances; a null pool means "not exposed", not zero. */
  whispers: { forest: WhisperPool | null; desert: WhisperPool | null } | null;
  tokens: number | null;
}) {
  const [selectedPerkId, setSelectedPerkId] = useState<string>("sweep");
  // The "demo" plan: a mutable target the user pluses/minuses. Seeded from the
  // player's real tree so they can add on to what they already have.
  const [demo, setDemo] = useState<Record<string, number>>(() => ({
    ...perkLevels,
  }));

  const setDemoLevel = (id: string, lvl: number) =>
    setDemo((d) => ({ ...d, [id]: clampLevel(id, lvl) }));

  const resetToMyTree = () => setDemo({ ...perkLevels });
  const clearAll = () =>
    setDemo(Object.fromEntries(hotfPerks.map((p) => [p.id, 0])));
  const maxAll = () =>
    setDemo(Object.fromEntries(hotfPerks.map((p) => [p.id, p.maxLevel])));

  const selectedPerk =
    hotfPerks.find((p) => p.id === selectedPerkId) || hotfPerks[0];
  const selCurrent = clampLevel(selectedPerk.id, perkLevels[selectedPerk.id] ?? 0);
  const selDemo = clampLevel(selectedPerk.id, demo[selectedPerk.id] ?? 0);

  // Whispers to reach the plan from the CURRENT tree (only counts increases —
  // you can't refund whispers already spent), plus the from-scratch total.
  const plan = useMemo(() => {
    // Costs are accumulated PER CURRENCY. Forest Whispers (tiers 1-3) and
    // Desert Whispers (tiers 4-8) can't be substituted for one another, so a
    // single combined "needed" figure would be unspendable and misleading.
    const needed: WhisperTotals = { forest: 0, desert: 0 };
    const planTotal: WhisperTotals = { forest: 0, desert: 0 };
    let unknownNeeded = 0;
    let unknownTotal = 0;
    let hasDowngrade = false;
    let tokensUsed = 0; // each unlocked perk node costs 1 Token of the Forest
    for (const perk of hotfPerks) {
      const cur = clampLevel(perk.id, perkLevels[perk.id] ?? 0);
      const dem = clampLevel(perk.id, demo[perk.id] ?? 0);
      const currency = perkCurrency(perk.tier);
      if (dem > 0) tokensUsed++;
      const demCost = hotfTotalCost(perk, dem);
      if (dem > 0) {
        if (demCost === null) unknownTotal++;
        else planTotal[currency] += demCost;
      }
      if (dem > cur) {
        const curCost = hotfTotalCost(perk, cur);
        if (demCost === null || curCost === null) unknownNeeded++;
        else needed[currency] += demCost - curCost;
      } else if (dem < cur) {
        hasDowngrade = true;
      }
    }
    return {
      needed,
      planTotal,
      unknownNeeded,
      unknownTotal,
      hasDowngrade,
      tokensUsed,
    };
  }, [demo, perkLevels]);

  /** Unspent balance for a pool, or null when the API doesn't expose it. */
  const unspentOf = (c: WhisperCurrency): number | null =>
    whispers?.[c]?.unspent ?? null;
  const anyNeeded = plan.needed.forest > 0 || plan.needed.desert > 0;

  // Tokens of the Forest cap at 18: 16 from tree levels + 2 from Center of the
  // Forest (+1 at Lvl 1, +1 at Lvl 5). The Center tokens are PART of the 18, so
  // a plan reaches up to 18 nodes if it builds Center.
  const MAX_TREE_TOKENS = 16;
  const cotfLevel = clampLevel(
    "center_of_the_forest",
    demo["center_of_the_forest"] ?? 0,
  );
  const cotfGrant = cotfLevel >= 5 ? 2 : cotfLevel >= 1 ? 1 : 0;
  const tokensAvailable = MAX_TREE_TOKENS + cotfGrant; // ≤ 18
  const overTokens = plan.tokensUsed > tokensAvailable;

  // Per-perk added cost for the selected perk (plan vs. current).
  const selDelta = (() => {
    if (selDemo <= selCurrent) return 0;
    const d = hotfTotalCost(selectedPerk, selDemo);
    const c = hotfTotalCost(selectedPerk, selCurrent);
    return d === null || c === null ? null : d - c;
  })();

  const nodes = Object.entries(PERK_LAYOUT).map(([id, layout]) => {
    const perk = hotfPerks.find((p) => p.id === id)!;
    const current = clampLevel(id, perkLevels[id] ?? 0);
    const level = clampLevel(id, demo[id] ?? 0);
    return {
      id,
      perk,
      layout,
      current,
      level,
      isSelected: selectedPerkId === id,
      isActive: level > 0,
      isPlanned: level > current, // demo above what the player owns
    };
  });

  return (
    <div className="grid lg:grid-cols-12 gap-6 items-start">
      {/* Visual Tree Card */}
      <div className="lg:col-span-8 bg-moss border border-thicket rounded-2xl p-6 relative shadow-2xl flex flex-col items-center">
        {/* Subtle grid backing texture */}
        <div className="absolute inset-0 bg-[linear-gradient(rgba(39,39,42,0.1)_1px,transparent_1px),linear-gradient(90deg,rgba(39,39,42,0.1)_1px,transparent_1px)] bg-[size:24px_24px] pointer-events-none opacity-50" />

        {/* Header + demo controls */}
        <div className="relative z-10 w-full flex flex-wrap items-center justify-between gap-2 mb-4">
          <div>
            <h3 className="text-sm font-semibold text-bone">Demo tree planner</h3>
            <p className="text-[11px] text-fog">
              Seeded from your tree — planned upgrades glow blue.
            </p>
          </div>
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={resetToMyTree}
              className="px-2.5 h-7 rounded-md bg-glade border border-thicket text-[10px] font-bold uppercase tracking-wider text-fog hover:text-bone hover:border-canopy/40 transition-all cursor-pointer"
              title="Reset the plan to your actual tree"
            >
              My tree
            </button>
            <button
              type="button"
              onClick={maxAll}
              className="px-2.5 h-7 rounded-md bg-glade border border-thicket text-[10px] font-bold uppercase tracking-wider text-fog hover:text-bone hover:border-canopy/40 transition-all cursor-pointer"
              title="Set every perk to max"
            >
              Max all
            </button>
            <button
              type="button"
              onClick={clearAll}
              className="px-2.5 h-7 rounded-md bg-glade border border-thicket text-[10px] font-bold uppercase tracking-wider text-fog hover:text-bone hover:border-canopy/40 transition-all cursor-pointer"
              title="Clear the plan to zero"
            >
              Clear
            </button>
          </div>
        </div>

        <div className="relative w-full max-w-[620px] z-10 select-none bg-[#151518] p-3 rounded-xl border border-thicket/80 shadow-inner">
          <div className="flex items-center justify-between px-1 pb-2 border-b border-thicket/50 mb-3">
            <span className="font-pixel text-xs text-bone tracking-wide">Heart of the Forest</span>
            <span className="text-[10px] font-mono text-fog/70">8 Tiers · 36 Nodes</span>
          </div>
          {/* 9-column × 8-row full GUI grid matching Minecraft menu */}
          <div
            className="grid gap-1.5 justify-center"
            style={{
              gridTemplateColumns: "repeat(9, minmax(0, 1fr))",
              gridTemplateRows: "repeat(8, minmax(0, 1fr))",
            }}
          >
            {Array.from({ length: 8 }, (_, rIndex) => {
              const r = rIndex + 1;
              return Array.from({ length: 9 }, (_, cIndex) => {
                const c = cIndex + 1;
                const node = nodes.find(
                  (n) => n.layout.row === r && n.layout.col === c,
                );

                if (!node) {
                  return (
                    <div
                      key={`empty-${r}-${c}`}
                      className="w-8 h-8 sm:w-11 sm:h-11 rounded-md border border-thicket/30 bg-[#0d0d0f]/60 justify-self-center align-self-center pointer-events-none"
                    />
                  );
                }

                const { id, perk, layout, level, isSelected, isActive, isPlanned } =
                  node;

                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setSelectedPerkId(id)}
                    className={`relative justify-self-center align-self-center w-8 h-8 sm:w-11 sm:h-11 rounded-md border-2 flex items-center justify-center transition-all cursor-pointer hover:scale-105 active:scale-95 ${
                      isSelected
                        ? "border-coin bg-coin/20 shadow-[0_0_14px_rgba(251,191,36,0.6)] scale-110 z-20"
                        : isPlanned
                          ? "border-whisper bg-whisper/15 hover:border-whisper shadow-[0_0_8px_rgba(96,165,250,0.3)]"
                          : isActive
                            ? "border-canopy bg-canopy/15 hover:border-canopy shadow-[0_0_8px_rgba(16,185,129,0.2)]"
                            : "border-thicket/80 bg-bark hover:border-fog/50 hover:bg-glade"
                    }`}
                    title={`${perk.name} (plan ${level}/${perk.maxLevel})`}
                  >
                    <ItemIcon itemId={layout.icon} size={20} alt={perk.name} />

                    {/* Level text badge */}
                    <span
                      className={`absolute -bottom-1 -right-1 text-[8px] font-pixel px-1 rounded-xs border font-mono select-none ${
                        isPlanned
                          ? "bg-whisper border-whisper text-bark font-bold"
                          : isActive
                            ? "bg-canopy border-canopy text-bark font-bold"
                            : "bg-thicket border-thicket text-fog"
                      }`}
                    >
                      {level}
                    </span>
                  </button>
                );
              });
            })}
          </div>
        </div>
      </div>

      {/* Perk Details / Plan Card */}
      <div className="lg:col-span-4 bg-moss border border-thicket rounded-2xl p-5 shadow-2xl flex flex-col gap-5 relative min-h-[400px]">
        <div>
          <span className="text-[10px] font-bold uppercase tracking-wider text-fog/60 font-mono">
            Tier {selectedPerk.tier} Perk
          </span>
          <h3 className="font-pixel text-xl text-bone mt-0.5 flex items-center gap-2">
            <ItemIcon
              itemId={PERK_LAYOUT[selectedPerk.id]?.icon || "BARRIER"}
              size={22}
            />
            {selectedPerk.name}
          </h3>
        </div>

        <div className="flex-1 space-y-4">
          {/* Plan level editor for the selected perk */}
          <div>
            <span className="text-[10px] font-bold uppercase tracking-wider text-fog/60 block mb-1">
              Plan level
              <span className="text-fog/50 font-normal normal-case">
                {" "}
                · you have {selCurrent}
              </span>
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setDemoLevel(selectedPerk.id, selDemo - 1)}
                disabled={selDemo === 0}
                aria-label={`decrease ${selectedPerk.name}`}
                className="w-8 h-8 rounded-md bg-glade border border-thicket text-fog hover:text-bone hover:border-canopy/40 transition-all active:scale-95 disabled:opacity-30 cursor-pointer flex items-center justify-center font-bold text-lg"
              >
                −
              </button>
              <div className="flex-1 text-center">
                <span className="font-pixel text-2xl text-whisper">
                  {selDemo}
                </span>
                <span className="text-xs text-fog"> / {selectedPerk.maxLevel}</span>
              </div>
              <button
                type="button"
                onClick={() => setDemoLevel(selectedPerk.id, selDemo + 1)}
                disabled={selDemo === selectedPerk.maxLevel}
                aria-label={`increase ${selectedPerk.name}`}
                className="w-8 h-8 rounded-md bg-glade border border-thicket text-fog hover:text-bone hover:border-canopy/40 transition-all active:scale-95 disabled:opacity-30 cursor-pointer flex items-center justify-center font-bold text-lg"
              >
                +
              </button>
              <button
                type="button"
                onClick={() =>
                  setDemoLevel(
                    selectedPerk.id,
                    selDemo === selectedPerk.maxLevel ? selCurrent : selectedPerk.maxLevel,
                  )
                }
                className="px-2.5 h-8 rounded-md bg-glade border border-thicket text-[10px] font-bold uppercase tracking-wider text-fog hover:text-bone hover:border-canopy/40 transition-all cursor-pointer"
              >
                {selDemo === selectedPerk.maxLevel ? "reset" : "max"}
              </button>
            </div>
            <div className="h-1.5 bg-glade border border-thicket rounded-full overflow-hidden mt-2">
              <div
                className="h-full bg-whisper"
                style={{
                  width: `${(selDemo / selectedPerk.maxLevel) * 100}%`,
                }}
              />
            </div>
            {selDemo > selCurrent && (
              <p className="text-[11px] text-fog mt-1 font-mono">
                {selDelta === null ? (
                  <span className="italic">cost not documented</span>
                ) : (
                  <>
                    +{fmt(selDelta)} whispers to raise this perk from {selCurrent}{" "}
                    → {selDemo}
                  </>
                )}
              </p>
            )}
          </div>

          <div>
            <span className="text-[10px] font-bold uppercase tracking-wider text-fog/60 block mb-1">
              Description
            </span>
            <p className="text-xs text-bone/95 leading-relaxed bg-glade/40 border border-thicket/50 p-3 rounded-lg font-mono">
              {selectedPerk.effectText}
            </p>
          </div>

          {/* Plan cost summary — one block per whisper pool, never summed */}
          <div className="rounded-lg border border-whisper/30 bg-whisper/5 p-3 space-y-2">
            <span className="text-[10px] font-bold uppercase tracking-wider text-whisper/80 block">
              Whispers needed for this plan
            </span>

            {CURRENCIES.map((c) => {
              const meta = CURRENCY_META[c];
              const need = plan.needed[c];
              const have = unspentOf(c);
              if (need === 0) return null;
              return (
                <div key={c} className="space-y-0.5">
                  <p className={`font-pixel text-2xl ${meta.text}`}>
                    {fmt(need)}
                    <span className="text-xs text-fog font-sans ml-1.5">
                      {meta.label}
                    </span>
                  </p>
                  {have === null ? (
                    <p className="text-[11px] text-fog font-mono">
                      Your {meta.short} balance isn&apos;t shared by this
                      profile&apos;s API settings.
                    </p>
                  ) : have < need ? (
                    <p className="text-[11px] text-red-400 font-mono">
                      You have {fmt(have)} unspent — short by {fmt(need - have)}.
                    </p>
                  ) : (
                    <p className="text-[11px] text-sap font-mono">
                      You have {fmt(have)} unspent — enough to buy this now ✓
                    </p>
                  )}
                </div>
              );
            })}

            <p className="text-[11px] text-fog font-mono">
              from your current tree
              {plan.unknownNeeded > 0 &&
                ` · +${plan.unknownNeeded} undocumented`}
            </p>

            {!anyNeeded && (
              <p className="text-[11px] text-fog font-mono">
                Plan is at or below your current tree — nothing to buy.
              </p>
            )}
            {plan.hasDowngrade && (
              <p className="text-[10px] text-fog/70 font-mono">
                Perks set below what you own don&apos;t refund whispers.
              </p>
            )}
            <div className="pt-1.5 border-t border-whisper/15 text-[10px] font-mono text-fog space-y-1">
              <div className="flex justify-between">
                <span>Full plan from scratch:</span>
                <span className="text-bone">
                  <span className="text-whisper">
                    {fmt(plan.planTotal.forest)}
                  </span>{" "}
                  F ·{" "}
                  <span className="text-desert">
                    {fmt(plan.planTotal.desert)}
                  </span>{" "}
                  D{plan.unknownTotal > 0 && "+"}
                </span>
              </div>
              <div className="flex justify-between">
                <span>
                  Tokens of the Forest (1 per perk)
                  {cotfGrant > 0 && (
                    <span className="text-sap"> · +{cotfGrant} from Center</span>
                  )}
                  :
                </span>
                <span
                  className={
                    overTokens ? "text-red-400 font-semibold" : "text-sap"
                  }
                >
                  {plan.tokensUsed}
                  {tokensAvailable !== null && ` / ${tokensAvailable}`}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Currency indicators */}
        <div className="border-t border-thicket/50 pt-3 text-[10px] font-mono text-fog space-y-1">
          {CURRENCIES.map((c) => {
            const have = unspentOf(c);
            const meta = CURRENCY_META[c];
            return (
              <div key={c} className="flex justify-between">
                <span>Unspent {meta.label}:</span>
                <span className={`${meta.text} font-semibold`}>
                  {have === null ? "not shared" : fmt(have)}
                </span>
              </div>
            );
          })}
          {tokens !== null && (
            <div className="flex justify-between">
              <span>Tokens Spent:</span>
              <span className="text-sap font-semibold">{fmt(tokens)}</span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
