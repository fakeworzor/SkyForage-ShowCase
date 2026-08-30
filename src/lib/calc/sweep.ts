/**
 * Sweep ↔ logs math.
 *
 * Toughness-0 trees (Forest, The Park): Sweep maps directly to extra logs,
 * capped at +35 for 36 logs per chop.
 * Source: https://hypixelskyblock.minecraft.wiki/w/Sweep (retrieved 2026-08-29)
 *
 * Toughness > 0 (Galatea): Hypixel has not published the formula. The wiki
 * carries a community-fitted approximation:
 *   logs ≈ 0.515 + 3.245·ln(sweep + 0.646) − 1.708·ln(toughness)
 * Treat every output for toughness > 0 as approximate.
 *
 * ⚠️ The 2026-08-24 patch ("Improved the Sweep formula — Swoop's menu now
 * reflects the new, more intuitive formula") changed the underlying curve and
 * NOBODY HAS PUBLISHED THE REPLACEMENT. The fit above predates it, so every
 * Galatea number here is a pre-patch approximation of a formula the game no
 * longer uses. The one concrete figure that did get published is the new cap,
 * applied below. Callers must surface `isPostAugustPatchUnverified()`.
 *
 * For reference, the closest thing to an authoritative pre-patch formula is a
 * Hypixel staff post (mrkeith, Discord, 2026-07-21) that the wiki keeps in an
 * HTML comment on the Sweep page:
 *
 *   if (toughness <= 1) return min(MAX, (int) sweep);
 *   x      = (sweep + sweep^0.5 - toughness) / toughness^0.511;
 *   blocks = log10(1 + x^1.9) * 4;
 *   return min(MAX, blocks);            // MAX = 35
 *
 * Note it uses sqrt(SWEEP) where our fit uses sqrt(TOUGHNESS) — so the curve
 * we ship may never have matched the game. Re-derive both from measured
 * breakpoints before trusting Galatea output again.
 */

export const MAX_DIRECT_SWEEP = 35;

/**
 * Most extra logs a single chop can yield on Galatea (toughness > 0).
 *
 * Cut from 35 to 20 on 2026-08-24: "Maximum amount of logs broken on Galatea
 * is decreased from 35 to 20."
 * Source: https://hypixelskyblock.minecraft.wiki/w/Sweep § History
 *
 * Toughness-0 trees are unaffected and still reach 36 total logs.
 */
export const GALATEA_MAX_EXTRA_LOGS = 20;

/** Date of the Sweep rework the fitted curve below has NOT been updated for. */
export const SWEEP_FORMULA_CHANGED_AT = "2026-08-24";

/**
 * True when the number for this toughness comes from a curve fitted before the
 * 2026-08-24 Sweep rework. Only toughness > 0 (Galatea) used that curve.
 */
export function isPostAugustPatchUnverified(toughness: number): boolean {
  return toughness > 0;
}

/**
 * Highest tree toughness the community fit above was derived from.
 *
 * Every tree that existed when the approximation was published topped out at
 * Mangrove's 50. SkyBlock 0.27 added the Helix Tree at **150** — three times
 * beyond any fitted data point — so the curve is being extrapolated there, not
 * interpolated. A logarithmic fit extrapolated 3× out can be wrong by a wide
 * margin, and nobody has published measured Helix breakpoints to check it
 * against. Callers must surface `isExtrapolatedToughness()` in the UI rather
 * than presenting these numbers as settled.
 */
export const MAX_FITTED_TOUGHNESS = 50;

/** True when `toughness` is outside the range the Sweep fit was derived from. */
export function isExtrapolatedToughness(toughness: number): boolean {
  return toughness > MAX_FITTED_TOUGHNESS;
}

export function logsPerChop(sweep: number, toughness: number): number {
  if (sweep < 0) sweep = 0;
  if (toughness <= 0) {
    return 1 + Math.floor(Math.min(sweep, MAX_DIRECT_SWEEP));
  }
  if (sweep === 0) return 1;
  const innerTerm = sweep - toughness + Math.sqrt(toughness) + 0.646;
  if (innerTerm <= 0) return 1;
  const extraLogs =
    0.515 + 3.245 * Math.log(innerTerm) - 1.708 * Math.log(toughness);
  return (
    1 +
    Math.min(GALATEA_MAX_EXTRA_LOGS, Math.max(0, Math.floor(extraLogs)))
  );
}

/** Minimum Sweep needed to cut `targetLogs` per chop; null if unreachable. */
export function sweepForLogs(
  targetLogs: number,
  toughness: number,
): number | null {
  if (targetLogs <= 1) return 0;
  if (toughness <= 0) {
    return targetLogs - 1 <= MAX_DIRECT_SWEEP ? targetLogs - 1 : null;
  }
  // Galatea caps at 20 extra logs (21 total) since 2026-08-24 — anything above
  // that is unreachable no matter how much Sweep you stack.
  if (targetLogs - 1 > GALATEA_MAX_EXTRA_LOGS) return null;
  const lnSweep =
    (targetLogs - 1 - 0.515 + 1.708 * Math.log(toughness)) / 3.245;
  const sweep = Math.ceil(
    Math.exp(lnSweep) - 0.646 + toughness - Math.sqrt(toughness),
  );
  // Cap breakpoint table at plausible in-game sweep values.
  return sweep <= 100000 ? Math.max(0, sweep) : null;
}

export interface Breakpoint {
  logs: number;
  sweepNeeded: number;
}

/** Ascending breakpoint table for a tree part. */
export function breakpoints(toughness: number): Breakpoint[] {
  const rows: Breakpoint[] = [];
  const maxLogs =
    toughness > 0 ? 1 + GALATEA_MAX_EXTRA_LOGS : 1 + MAX_DIRECT_SWEEP;
  for (let logs = 2; logs <= maxLogs; logs++) {
    const s = sweepForLogs(logs, toughness);
    if (s === null) continue;
    rows.push({ logs, sweepNeeded: s });
  }
  return rows;
}
