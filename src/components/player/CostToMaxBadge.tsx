import { fmtAbbrev } from "@/lib/format";

/**
 * "Est. cost to max: <coins>" badge shown next to a section header.
 * `unpriced` appends a "+" (some steps have no price and aren't in the sum).
 */
export default function CostToMaxBadge({
  cost,
  unpriced,
  label = "Est. cost to max",
}: {
  cost: number;
  unpriced: boolean;
  label?: string;
}) {
  return (
    <span className="text-xs text-fog shrink-0 whitespace-nowrap">
      {label}:{" "}
      <span className="font-mono font-semibold text-coin">
        {cost > 0
          ? `${fmtAbbrev(cost)}${unpriced ? "+" : ""} coins`
          : unpriced
            ? "unpriced"
            : "Maxed ✓"}
      </span>
    </span>
  );
}
