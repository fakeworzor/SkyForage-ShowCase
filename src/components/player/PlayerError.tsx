import Link from "next/link";
import type { PlayerBundle } from "@/lib/player";

const MESSAGES: Record<string, { title: string; body: string }> = {
  not_found: {
    title: "Player not found",
    body: "No Minecraft account has that username — check the spelling.",
  },
  no_profiles: {
    title: "No SkyBlock profiles",
    body: "This player exists but has never played Hypixel SkyBlock (or their profiles are hidden).",
  },
  rate_limited: {
    title: "Too many lookups right now",
    body: "The Hypixel API rate limit was reached. Give it a minute and try again.",
  },
  // Operator-side problems: never say "try again later", because waiting will
  // never fix either of these.
  no_key: {
    title: "Lookups are unavailable",
    body: "This site isn't configured with a Hypixel API key right now. It needs a fix on our end — retrying won't help.",
  },
  invalid_key: {
    title: "Lookups are unavailable",
    body: "Hypixel rejected this site's API key. It needs to be renewed on our end — retrying won't help.",
  },
  blocked: {
    title: "Blocked by Hypixel",
    body: "Hypixel refused the request from our server (not a key problem). This one is on our end to fix.",
  },
  down: {
    title: "Hypixel API unavailable",
    body: "Hypixel's API didn't respond properly. It's usually brief — try again shortly.",
  },
};

export default function PlayerError({
  bundle,
}: {
  bundle: Extract<PlayerBundle, { ok: false }>;
}) {
  const msg = MESSAGES[bundle.reason] ?? MESSAGES.down;
  return (
    <div className="max-w-lg mx-auto text-center py-20">
      <p className="text-5xl mb-4" aria-hidden>
        🪵
      </p>
      <h1 className="font-pixel text-3xl text-canopy mb-2">{msg.title}</h1>
      <p className="text-fog text-sm mb-6">
        {msg.body}
        {bundle.reason === "rate_limited" && bundle.retryAfter
          ? ` (~${bundle.retryAfter}s)`
          : ""}
      </p>
      <Link
        href="/"
        className="px-4 py-2 rounded-lg bg-canopy text-bark font-semibold text-sm hover:bg-sap transition-colors"
      >
        Back to search
      </Link>
    </div>
  );
}
