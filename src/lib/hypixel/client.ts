import "server-only";
import {
  ApiKeyInvalidError,
  ApiKeyMissingError,
  HypixelBlockedError,
  HypixelDownError,
  NoProfilesError,
  RateLimitedError,
} from "./errors";
import { diagFetch } from "@/lib/diagnostics";

export interface RawProfile {
  profile_id: string;
  cute_name?: string;
  selected?: boolean;
  game_mode?: string;
  members: Record<string, RawMember>;
}

/** Members are intentionally loose — new-update fields are undocumented. */
export type RawMember = Record<string, unknown>;

async function fetchProfiles(uuid: string): Promise<RawProfile[]> {
  const key = process.env.HYPIXEL_API_KEY;
  if (!key) throw new ApiKeyMissingError();

  const url = `https://api.hypixel.net/v2/skyblock/profiles?uuid=${uuid}`;
  // Raw payload includes every co-op member's full inventory (a 9-player
  // profile can hit 3MB+) and reliably exceeds the Data Cache's 2MB per-entry
  // limit, so `next.revalidate` here silently fails to cache on every request.
  // Fetch uncached and cache the slimmed result below.
  const init = { cache: "no-store" as const };

  // An honest UA, NOT a spoofed desktop-Chrome one. A datacenter ASN claiming
  // to be Chrome on Windows is a bot signature to the Cloudflare WAF in front
  // of api.hypixel.net — it reads as camouflage precisely because it can't be
  // true. Residential dev machines pass either way, which is what made this
  // "works locally, fails on Pages".
  let { res, body } = await diagFetch("hypixel.profiles", url, {
    ...init,
    headers: { "API-Key": key, "User-Agent": UA, Accept: "application/json" },
  });

  if (res.status === 429) {
    const retry = Number(res.headers.get("Retry-After") ?? "60");
    throw new RateLimitedError(Number.isFinite(retry) ? retry : 60);
  }

  if (res.status === 403) {
    // 403 is overloaded: a rejected key AND a WAF block look identical by
    // status. The body (already read by diagFetch) tells them apart.
    if (!isInvalidKeyBody(body ?? "")) {
      // Not a key rejection, so it's edge filtering — retry bare, which drops
      // the header combination most likely to have tripped it.
      ({ res, body } = await diagFetch("hypixel.profiles.retry-bare", url, {
        ...init,
        headers: { "API-Key": key },
      }));
      if (res.ok) return finish(res, uuid);
      if (res.status !== 403) throw new HypixelDownError(res.status);
      if (!isInvalidKeyBody(body ?? "")) {
        throw new HypixelBlockedError((body ?? "").slice(0, 300));
      }
    }
    throw new ApiKeyInvalidError();
  }

  if (!res.ok) throw new HypixelDownError(res.status);
  return finish(res, uuid);
}

const UA = "SkyForage/1.0 (+https://skyforage.pages.dev)";

/** Hypixel's own rejection, as opposed to an edge/WAF 403 (HTML, challenge…). */
function isInvalidKeyBody(body: string): boolean {
  return /invalid api key|"success"\s*:\s*false/i.test(body);
}

/** Shared success path for the primary and the bare-header retry. */
async function finish(res: Response, uuid: string): Promise<RawProfile[]> {
  const json = await res.json();
  if (!json.success) throw new HypixelDownError(500);
  const profiles: RawProfile[] = json.profiles ?? [];
  if (profiles.length === 0) throw new NoProfilesError(uuid);

  // Nothing downstream ever reads another co-op member's data — only
  // `members[uuid]` is used (see parse/profile.ts). Strip the rest so the
  // cached entry stays small (KBs, not MBs) regardless of party size.
  return profiles.map((p) => ({
    ...p,
    members: p.members[uuid] ? { [uuid]: p.members[uuid] } : {},
  }));
}

const profilesCache = new Map<string, { data: RawProfile[]; expires: number }>();

export function clearProfilesCache(uuid?: string) {
  if (uuid) {
    profilesCache.delete(uuid);
  } else {
    profilesCache.clear();
  }
}

export async function getProfiles(uuid: string): Promise<RawProfile[]> {
  const now = Date.now();
  const cached = profilesCache.get(uuid);
  if (cached && cached.expires > now) {
    return cached.data;
  }
  const data = await fetchProfiles(uuid);
  // 60s, up from 15s. The payload is multi-MB and uncacheable by the Data
  // Cache (see fetchProfiles), so every miss is a full refetch and re-parse of
  // every co-op member's inventory — the single largest cost of a cold page.
  // SkyBlock stats do not move meaningfully inside a minute, and a player who
  // wants fresher data reloads, which is what `clearProfilesCache` is for.
  profilesCache.set(uuid, { data, expires: now + 60_000 });
  return data;
}
