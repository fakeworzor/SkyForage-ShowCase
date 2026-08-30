import { NextResponse } from "next/server";
import { usernameToUuid } from "@/lib/hypixel/mojang";
import { getProfiles } from "@/lib/hypixel/client";
import { runtimeSnapshot } from "@/lib/diagnostics";

export const runtime = "edge";

/**
 * A 403 from Hypixel is ambiguous: it is returned both for a rejected API key
 * and by the Cloudflare WAF in front of api.hypixel.net when it decides the
 * caller is a bot. `client.ts` collapses both into ApiKeyMissingError, which is
 * why production says "key" when the key may be fine. These probes fetch the
 * same endpoint with different headers and report the raw response so the two
 * causes can be told apart:
 *
 *   {"success":false,"cause":"Invalid API key"}  → genuinely the key
 *   HTML / cf-mitigated / "Just a moment"        → WAF blocking the Worker
 *
 * The spoofed desktop-Chrome UA that client.ts sends is itself a prime bot
 * signal from a datacenter ASN, so an honest UA is probed alongside it.
 */
const VARIANTS: Array<{ label: string; headers: Record<string, string> }> = [
  {
    label: "client.ts (spoofed Chrome UA)",
    headers: {
      "User-Agent":
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36",
      Accept: "application/json",
    },
  },
  {
    label: "honest UA",
    headers: {
      "User-Agent": "SkyForage/1.0 (+https://skyforage.pages.dev)",
      Accept: "application/json",
    },
  },
  { label: "no UA header", headers: { Accept: "application/json" } },
];

/** Response headers worth seeing; never includes anything we sent. */
const ECHO_HEADERS = ["server", "cf-ray", "cf-mitigated", "content-type", "retry-after"];

/**
 * Gate. This route spends the site's Hypixel API key: every call makes four
 * key-authenticated requests (three header probes plus `getProfiles`), so left
 * open it is a one-line way for anyone to burn the key's rate limit — and the
 * repository being public advertises that the route exists.
 *
 * In development it stays open, because that is where it earns its keep. In
 * production it requires `DEBUG_LOOKUP_TOKEN` to be set AND matched by
 * `?token=`, and answers 404 (not 403) otherwise so a probe cannot even
 * confirm the endpoint is here.
 */
function authorized(searchParams: URLSearchParams): boolean {
  if (process.env.NODE_ENV !== "production") return true;
  const expected = process.env.DEBUG_LOOKUP_TOKEN;
  return !!expected && searchParams.get("token") === expected;
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  if (!authorized(searchParams)) {
    return new NextResponse("Not Found", { status: 404 });
  }
  const name = searchParams.get("name");
  if (!name) {
    return NextResponse.json({ error: "missing ?name=" }, { status: 400 });
  }

  // Presence only — never echo any part or the length of the secret; this
  // endpoint is publicly reachable.
  const key = process.env.HYPIXEL_API_KEY;
  const debugInfo: Record<string, unknown> = {
    name,
    has_api_key: !!key,
    // Capability differences vs. local Node — `has_buffer: false` alone
    // explains an empty-gear production site (see nbt.ts / nodejs_compat).
    runtime: runtimeSnapshot(),
  };

  try {
    debugInfo.step = "mojang_lookup";
    const profileData = await usernameToUuid(name);
    debugInfo.uuid = profileData.uuid;
    debugInfo.username = profileData.username;

    // Raw probes first — these never throw, so they still report when the
    // normal client path below blows up.
    if (key) {
      debugInfo.step = "raw_probes";
      debugInfo.probes = await Promise.all(
        VARIANTS.map(async (v) => {
          try {
            const res = await fetch(
              `https://api.hypixel.net/v2/skyblock/profiles?uuid=${profileData.uuid}`,
              { headers: { "API-Key": key, ...v.headers }, cache: "no-store" },
            );
            const body = (await res.text()).slice(0, 300);
            return {
              variant: v.label,
              status: res.status,
              headers: Object.fromEntries(
                ECHO_HEADERS.map((h) => [h, res.headers.get(h)]).filter(([, x]) => x),
              ),
              body,
            };
          } catch (e) {
            return {
              variant: v.label,
              threw: e instanceof Error ? e.message : String(e),
            };
          }
        }),
      );
    }

    debugInfo.step = "profiles_lookup";
    const profiles = await getProfiles(profileData.uuid);
    debugInfo.profiles_count = profiles.length;
    debugInfo.profiles = profiles.map((p) => ({
      profile_id: p.profile_id,
      cute_name: p.cute_name,
      selected: p.selected,
    }));

    return NextResponse.json({ ok: true, debugInfo });
  } catch (err) {
    const e = err instanceof Error ? err : null;
    return NextResponse.json(
      {
        ok: false,
        step: debugInfo.step,
        error_message: e?.message ?? String(err),
        error_name: e?.name,
        // No `error_stack`: stack traces name internal paths and module
        // structure, which is free reconnaissance on a public deployment.
        debugInfo,
      },
      { status: 500 }
    );
  }
}
