"use client";

import { useState } from "react";
import { FORAGING_MAX_LEVEL } from "@/data/xpTable";
import { planXp, totalXpAtLevel } from "@/lib/calc/xp";
import { fmt, fmtHours } from "@/lib/format";
import NumberInput from "@/components/ui/NumberInput";

export default function XpCalculator() {
  const [mode, setMode] = useState<"level" | "xp">("level");
  const [currentLevel, setCurrentLevel] = useState(30);
  const [currentXp, setCurrentXp] = useState(0);
  const [target, setTarget] = useState(FORAGING_MAX_LEVEL);
  const [xpPerHour, setXpPerHour] = useState(500_000);

  const fromXp = mode === "level" ? totalXpAtLevel(currentLevel) : currentXp;
  const plan = planXp(fromXp, target, xpPerHour);

  return (
    <div className="grid lg:grid-cols-[280px_1fr] gap-6">
      <div className="bg-moss border border-thicket rounded-xl p-5 h-fit space-y-4">
        <div className="flex p-0.5 rounded-lg border border-thicket bg-glade/40 text-sm">
          {(["level", "xp"] as const).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => setMode(m)}
              className={`flex-1 py-1.5 rounded-md font-medium transition-all cursor-pointer ${
                mode === m ? "bg-canopy/10 text-canopy font-semibold" : "text-fog hover:text-bone"
              }`}
            >
              {m === "level" ? "By level" : "By total XP"}
            </button>
          ))}
        </div>
        {mode === "level" ? (
          <NumberInput
            label="Current Foraging level"
            value={currentLevel}
            onChange={setCurrentLevel}
            min={0}
            max={FORAGING_MAX_LEVEL}
          />
        ) : (
          <NumberInput
            label="Current total Foraging XP"
            value={currentXp}
            onChange={setCurrentXp}
          />
        )}
        <NumberInput
          label="Target level"
          value={target}
          onChange={setTarget}
          min={1}
          max={FORAGING_MAX_LEVEL}
          hint={`Cap is ${FORAGING_MAX_LEVEL} since the Foraging Update`}
        />
        <NumberInput
          label="XP per hour"
          value={xpPerHour}
          onChange={setXpPerHour}
          step={50_000}
          hint="Optional — for the time estimate"
        />
      </div>

      <div className="space-y-4">
        <div className="grid sm:grid-cols-2 gap-4">
          <div className="bg-moss border border-thicket rounded-xl p-5">
            <h3 className="text-sm text-fog mb-1">XP needed</h3>
            <p className="font-pixel text-4xl text-canopy">
              {fmt(plan.xpNeeded)}
            </p>
          </div>
          <div className="bg-moss border border-thicket rounded-xl p-5">
            <h3 className="text-sm text-fog mb-1">Time at {fmt(xpPerHour)} XP/h</h3>
            <p className="font-pixel text-4xl text-sap">
              {plan.hours !== null && plan.xpNeeded > 0
                ? fmtHours(plan.hours)
                : plan.xpNeeded === 0
                  ? "done ✓"
                  : "—"}
            </p>
          </div>
        </div>
        <p className="text-xs text-fog">
          XP table pulled from the official Hypixel resources API (game version
          is synced automatically). Foraging Wisdom increases your XP/hour, not
          the XP required.
        </p>
      </div>
    </div>
  );
}
