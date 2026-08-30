import type { StatBonus, StatId } from "@/lib/types/stats";

export type SourceKind =
  | "skill"
  | "gear"
  | "enchant"
  | "reforge"
  | "pet"
  | "hotf"
  | "shard";

export interface StatSource {
  id: string;
  label: string;
  kind: SourceKind;
  /** Effect only applies situationally (island, time of day, daily cap…). */
  conditional?: boolean;
  note?: string;
  bonuses: StatBonus[];
}

export function totalStat(
  sources: StatSource[],
  stat: StatId,
  { includeConditional = true } = {},
): number {
  let total = 0;
  for (const s of sources) {
    if (!includeConditional && s.conditional) continue;
    for (const b of s.bonuses) if (b.stat === stat) total += b.amount;
  }
  return Math.round(total * 10) / 10;
}

export function sourcesFor(
  sources: StatSource[],
  stat: StatId,
): StatSource[] {
  return sources.filter((s) => s.bonuses.some((b) => b.stat === stat));
}

export function amountFor(source: StatSource, stat: StatId): number {
  return source.bonuses
    .filter((b) => b.stat === stat)
    .reduce((sum, b) => sum + b.amount, 0);
}
