import "server-only";
import { PlayerNotFoundError } from "./errors";
import { diag, diagFetch } from "@/lib/diagnostics";

export interface MojangProfile {
  uuid: string; // undashed
  username: string; // correctly-cased
}

const BROWSER_HEADERS = {
  "User-Agent":
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36",
  Accept: "application/json",
};

// Edge-safe in-memory TTL cache (24h), matching the Map-cache pattern used in
// hypixel/client.ts and prices/bazaar.ts — no filesystem/KV/`next.revalidate`
// dependency, all of which are unavailable or unreliable on Cloudflare Pages.
const uuidCache = new Map<string, { data: MojangProfile; expires: number }>();
const UUID_TTL_MS = 86_400_000;

const undash = (id: string) => id.replace(/-/g, "");

/** Resolve a username → profile. Returns `null` for a definitive "no such
 *  player", or throws for a transient/blocked error (so the next resolver is
 *  tried). */
type Resolver = (name: string) => Promise<MojangProfile | null>;

// Mojang's own API (api.mojang.com) returns HTTP 403 to datacenter egress IPs
// such as Cloudflare Workers' — a residential IP (local dev) is unaffected,
// which is why lookups worked locally but failed in production. Datacenter-
// friendly Mojang mirrors are therefore tried first, with Mojang last as a
// fallback for environments where it is reachable.
const RESOLVERS: { label: string; resolve: Resolver }[] = [
  {
    label: "minetools",
    resolve: async (name) => {
      const { res } = await diagFetch(
        "mojang.minetools",
        `https://api.minetools.eu/uuid/${encodeURIComponent(name)}`,
        { headers: BROWSER_HEADERS, cache: "no-store" },
      );
      if (!res.ok) throw new Error(`Minetools → HTTP ${res.status}`);
      const json = (await res.json()) as {
        id?: string;
        name?: string;
        status?: string;
      };
      // Direct Mojang mirror: { id, name, status }. "ERR" ⇒ no such player.
      if (json.status === "ERR" || !json.id) return null;
      return { uuid: undash(json.id), username: json.name ?? name };
    },
  },
  {
    label: "playerdb",
    resolve: async (name) => {
      const { res } = await diagFetch(
        "mojang.playerdb",
        `https://playerdb.co/api/player/minecraft/${encodeURIComponent(name)}`,
        { headers: BROWSER_HEADERS, cache: "no-store" },
      );
      if (!res.ok) throw new Error(`PlayerDB → HTTP ${res.status}`);
      const json = (await res.json()) as {
        code?: string;
        data?: { player?: { raw_id?: string; username?: string } };
      };
      if (json.code === "minecraft.invalid_username") return null;
      const player = json.data?.player;
      if (json.code !== "player.found" || !player?.raw_id) {
        throw new Error(`PlayerDB → ${json.code ?? "unexpected response"}`);
      }
      return { uuid: undash(player.raw_id), username: player.username ?? name };
    },
  },
  {
    label: "mojang",
    resolve: async (name) => {
      const { res } = await diagFetch(
        "mojang.direct",
        `https://api.mojang.com/users/profiles/minecraft/${encodeURIComponent(name)}`,
        { headers: BROWSER_HEADERS, cache: "no-store" },
      );
      if (res.status === 404 || res.status === 204) return null;
      if (!res.ok) throw new Error(`Mojang → HTTP ${res.status}`);
      const json = (await res.json()) as { id?: string; name?: string };
      if (!json.id) return null;
      return { uuid: undash(json.id), username: json.name ?? name };
    },
  },
];

export async function usernameToUuid(name: string): Promise<MojangProfile> {
  if (!/^[A-Za-z0-9_]{1,16}$/.test(name)) throw new PlayerNotFoundError(name);

  const key = name.toLowerCase();
  const now = Date.now();
  const cached = uuidCache.get(key);
  if (cached && cached.expires > now) return cached.data;

  try {
    const profile = await Promise.any(
      RESOLVERS.map(async ({ label, resolve }) => {
        const p = await resolve(name);
        if (!p) throw new Error("not_found");
        // Which mirror answered is the thing that differs between a residential
        // dev machine (Mojang direct works) and datacenter egress (it 403s).
        diag("mojang_resolved", { resolver: label });
        return p;
      }),
    );
    uuidCache.set(key, { data: profile, expires: now + UUID_TTL_MS });
    return profile;
  } catch (err: unknown) {
    const aggregate = err as { errors?: Error[] };
    const errors = aggregate.errors ?? [];
    const isNotFound = errors.some((e) => e?.message === "not_found");
    if (isNotFound) throw new PlayerNotFoundError(name);
    diag("mojang_all_resolvers_failed", {
      errors: errors.map((e) => e?.message ?? String(e)),
    });
    throw new Error(
      `All username resolvers failed${
        errors[0]?.message ? `: ${errors[0].message}` : ""
      }`,
    );
  }
}
