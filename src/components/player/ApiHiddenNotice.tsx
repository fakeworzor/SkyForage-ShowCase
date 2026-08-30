import type { ApiSettings } from "@/lib/hypixel/parse/profile";

export type ApiToggle = keyof ApiSettings;

/**
 * Hypixel drops a whole block from the payload when its API toggle is off, so
 * "hidden" and "zero" look identical downstream. Every surface that would
 * otherwise render a misleading 0 renders one of these instead.
 *
 * Copy deliberately says "isn't shared" rather than "you turned it off": the
 * same blocks are missing on a profile that was never played, and we can't
 * tell the two apart from the payload.
 */
const COPY: Record<ApiToggle, { label: string; toggle: string; lost: string }> = {
  skills: {
    label: "Skill levels",
    toggle: "Skills",
    lost: "Foraging and Hunting levels can't be read, so they aren't shown as 0 — they're simply unknown.",
  },
  collections: {
    label: "Collections",
    toggle: "Collection",
    lost: "Collection amounts can't be read, so every tier below is unknown rather than empty.",
  },
  inventory: {
    label: "Inventory",
    toggle: "Inventory",
    lost: "Gear, axes, armor and pet stats can't be read, so nothing here reflects what's actually owned.",
  },
};

/** "Skills", "Skills and Collection", "Skills, Collection and Inventory". */
export function formatToggleNames(toggles: ApiToggle[]): string {
  const names = toggles.map((t) => COPY[t].toggle);
  if (names.length <= 1) return names[0] ?? "";
  return `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
}

/** Full-width explainer, for a tab whose main content is unavailable. */
export function ApiHiddenNotice({ toggle }: { toggle: ApiToggle }) {
  const { label, toggle: name, lost } = COPY[toggle];
  return (
    <div className="bg-glade border border-amber-500/30 rounded-xl p-6 text-center">
      <p className="font-pixel text-2xl text-bone mb-2">{label} not shared</p>
      <p className="text-sm text-fog max-w-lg mx-auto leading-relaxed">
        {lost} This profile doesn&apos;t expose{" "}
        <strong className="text-whisper font-semibold">{name}</strong> through
        Hypixel&apos;s API — turn it on in-game via{" "}
        <span className="text-whisper">SkyBlock Menu → Settings → API Settings</span>{" "}
        (or the <code className="bg-moss px-1.5 py-0.5 rounded font-mono text-whisper border border-thicket">/api</code>{" "}
        command), then hit Refresh Data.
      </p>
    </div>
  );
}

/** Compact banner, for a tab that still has other content worth showing. */
export function ApiHiddenBanner({ toggles }: { toggles: ApiToggle[] }) {
  if (toggles.length === 0) return null;
  const plural = toggles.length > 1 ? "them" : "it";
  return (
    <div className="bg-glade/40 border border-amber-500/30 rounded-xl p-4 flex gap-3 text-fog text-xs leading-relaxed">
      <span className="text-amber-500 font-bold shrink-0">⚠️ API settings private</span>
      <div>
        This profile doesn&apos;t share{" "}
        <strong className="text-whisper font-semibold">
          {formatToggleNames(toggles)}
        </strong>{" "}
        through Hypixel&apos;s API, so anything below that depends on {plural} is
        missing — <em>not</em> zero. Enable {plural} in-game via{" "}
        <span className="text-whisper">SkyBlock Menu → Settings → API Settings</span>{" "}
        and hit Refresh Data for a complete picture.
      </div>
    </div>
  );
}

/** Inline stand-in for a single number we can't read (e.g. a level badge). */
export function ApiHiddenValue({
  toggle,
  className = "",
}: {
  toggle: ApiToggle;
  className?: string;
}) {
  return (
    <span
      className={`text-fog/70 ${className}`}
      title={`${COPY[toggle].label} aren't shared through Hypixel's API on this profile — this is unknown, not zero.`}
    >
      ?
    </span>
  );
}
