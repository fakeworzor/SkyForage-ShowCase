/**
 * Custom inline SVG icons for SkyForage — no emoji, no external assets (CSP-safe,
 * theme-aware). Brand mark uses the theme colour tokens; tool icons inherit
 * `currentColor` so callers tint them with `text-*` classes.
 */

type IconProps = { className?: string };

/** SkyForage logo: a tilted leaf (pointed tip, stem, veined) cut into a rounded
 *  emerald tile. */
export function BrandMark({ className }: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      className={className}
      role="img"
      aria-label="SkyForage"
    >
      <rect
        x="0.5"
        y="0.5"
        width="23"
        height="23"
        rx="6.5"
        fill="var(--color-canopy)"
      />
      <g transform="rotate(-13 12 12)">
        {/* stem / petiole */}
        <path
          d="M12 18.4V22"
          stroke="var(--color-bark)"
          strokeWidth="1.5"
          strokeLinecap="round"
        />
        {/* leaf blade — pointed tip at top, rounded base at bottom */}
        <path
          d="M12 3C16.9 6 18.6 11.5 15.1 16.6 14 18.2 12.9 19.1 12 19.6 11.1 19.1 10 18.2 8.9 16.6 5.4 11.5 7.1 6 12 3Z"
          fill="var(--color-bark)"
        />
        {/* curved midrib + branching side veins */}
        <path
          d="M12 5.2C11.7 9.6 12.3 14 12 18.2M12 9l2.5-2M12 9 9.5 7M12 12.4l2.9-2.1M12 12.4 9.1 10.3M12 15.6l2.2-1.7M12 15.6 9.8 13.9"
          stroke="var(--color-sap)"
          strokeWidth="0.95"
          strokeLinecap="round"
          fill="none"
        />
      </g>
    </svg>
  );
}

/** Breakpoint gauge — a sweep arc with threshold ticks + a needle. For the
 *  Sweep Breakpoints tool. */
export function SweepIcon({ className }: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden
    >
      {/* the sweep arc */}
      <path d="M5.5 17.5A8 8 0 1 1 18.5 17.5" />
      {/* breakpoint ticks */}
      <path d="M8 6.7 8.95 8.25" />
      <path d="M12 5.1V7.1" />
      <path d="M16 6.7 15.05 8.25" />
      {/* needle to the next breakpoint + hub */}
      <path d="M12 12.4 15 7.4" />
      <circle cx="12" cy="12.4" r="1.35" fill="currentColor" stroke="none" />
    </svg>
  );
}

/** Rising bars — for the XP Calculator tool. */
export function ChartIcon({ className }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden>
      <rect x="3.6" y="13" width="3.6" height="7" rx="1.1" />
      <rect x="10.2" y="8.5" width="3.6" height="11.5" rx="1.1" />
      <rect x="16.8" y="4.5" width="3.6" height="15.5" rx="1.1" />
    </svg>
  );
}

/** Coin stack — for the Profit per Hour tool. */
export function CoinsIcon({ className }: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden
    >
      <ellipse cx="12" cy="6.5" rx="6.5" ry="2.8" />
      <path d="M5.5 6.5v4c0 1.55 2.9 2.8 6.5 2.8s6.5-1.25 6.5-2.8v-4" />
      <path d="M5.5 10.5v4c0 1.55 2.9 2.8 6.5 2.8s6.5-1.25 6.5-2.8v-4" />
    </svg>
  );
}
