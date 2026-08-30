import type { BarStat } from "@/lib/engine/itemUpgrades";

/**
 * Stat presentation, shared by the server-rendered card summary and the
 * client-rendered card body.
 *
 * It lives in a plain module ON PURPOSE. It used to sit in the "use client"
 * body file, and importing a non-component value from a client module into a
 * server component gives you a client-reference stub, not the object — every
 * ItemCard threw `Cannot read properties of undefined (reading 'text')` during
 * SSR and rendered as an error boundary.
 */
export const STAT_META: Record<BarStat, { symbol: string; text: string }> = {
  fortune: { symbol: "☘", text: "text-coin" },
  sweep: { symbol: "∮", text: "text-canopy" },
  timber: { symbol: "⁋", text: "text-timber" },
  wisdom: { symbol: "☯", text: "text-whisper" },
  count: { symbol: "", text: "text-bone" },
};

/** Category bars are grouped by stat, in this order. */
export const STAT_GROUPS: { stat: BarStat; title: string }[] = [
  { stat: "fortune", title: "Foraging Fortune" },
  { stat: "sweep", title: "Sweep" },
  // Timber sits next to Sweep: both are per-cut mechanics, and Timber is only
  // meaningful when read alongside it.
  { stat: "timber", title: "Timber" },
  { stat: "wisdom", title: "Foraging Wisdom" },
  { stat: "count", title: "Other" },
];
