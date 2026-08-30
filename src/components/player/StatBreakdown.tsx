import { STAT_LABELS, type StatId } from "@/lib/types/stats";
import {
  amountFor,
  sourcesFor,
  totalStat,
  type StatSource,
} from "@/lib/engine/statSources";
import { fmtDecimal } from "@/lib/format";

const STAT_COLORS: Partial<Record<StatId, string>> = {
  foraging_fortune: "text-coin",
  sweep: "text-canopy",
  hunter_fortune: "text-hunter",
  timber: "text-timber",
};

const getStatStyle = (stat: StatId) => {
  if (stat === "hunter_fortune") {
    return { color: "#ff55ff" };
  }
  return {};
};

export default function StatBreakdown({
  stat,
  sources,
}: {
  stat: StatId;
  sources: StatSource[];
}) {
  const relevant = sourcesFor(sources, stat);
  const unconditional = totalStat(sources, stat, { includeConditional: false });

  return (
    <details className="bg-moss border border-thicket rounded-xl overflow-hidden group">
      <summary className="p-5 cursor-pointer list-none flex items-center justify-between gap-3 hover:bg-glade/50 transition-colors">
        <div>
          <span className={`text-sm font-bold block ${STAT_COLORS[stat] ?? "text-fog"}`} style={getStatStyle(stat)}>
            {STAT_LABELS[stat]}
          </span>
          <span className="text-[10px] text-fog/60 font-medium block mt-0.5">
            Base stat (unconditional)
          </span>
        </div>
        <span
          className={`font-pixel text-3xl ${STAT_COLORS[stat] ?? "text-bone"}`}
          style={getStatStyle(stat)}
        >
          {fmtDecimal(unconditional, 1)}
        </span>
      </summary>
      <div className="px-5 pb-4 border-t border-thicket/50">
        {relevant.length === 0 ? (
          <p className="text-sm text-fog pt-3">
            No recognized sources — gear may be unrecognized or the inventory
            API disabled.
          </p>
        ) : (
          <ul className="pt-3 space-y-1.5">
            {relevant.map((s) => (
              <li key={s.id} className="flex justify-between gap-3 text-sm">
                <span className="text-fog mc-symbols">
                  {s.label}
                  {s.conditional && (
                    <span className="text-coin ml-1 font-bold" title="situational">
                      ◆
                    </span>
                  )}
                  {s.note && (
                    <span className="block text-xs text-fog/60 mt-0.5 mc-symbols">{s.note}</span>
                  )}
                </span>
                <span
                  className={`${
                    s.conditional ? "text-fog/50 font-normal italic" : (STAT_COLORS[stat] ?? "text-sap") + " font-semibold"
                  } shrink-0`}
                  style={s.conditional ? {} : getStatStyle(stat)}
                >
                  +{fmtDecimal(amountFor(s, stat), 1)}
                  {s.conditional && (
                    <span className="text-[10px] text-fog/40 ml-1 not-italic">
                      {s.id === "shard_nocturnal_animal"
                        ? "(Night only)"
                        : s.id === "hotf_early_bird"
                        ? "(Day only)"
                        : s.id === "shard_fig_sharpening"
                        ? "(Fig only)"
                        : s.id === "shard_mangrove_sharpening"
                        ? "(Mangrove only)"
                        : s.id === "shard_moonglade_mastery"
                        ? "(Moonglade only)"
                        : "(cond.)"}
                    </span>
                  )}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </details>
  );
}
