import "server-only";
import { cache } from "react";
import { getProfiles } from "@/lib/hypixel/client";
import { usernameToUuid } from "@/lib/hypixel/mojang";
import {
  ApiKeyInvalidError,
  ApiKeyMissingError,
  HypixelBlockedError,
  NoProfilesError,
  PlayerNotFoundError,
  RateLimitedError,
} from "@/lib/hypixel/errors";
import {
  parseProfile,
  type ParsedProfile,
} from "@/lib/hypixel/parse/profile";
import { buildStatContext, type StatContext } from "@/lib/engine/statContext";
import { diag, runtimeSnapshot } from "@/lib/diagnostics";

export interface ProfileRef {
  slug: string; // lowercased cute_name
  name: string;
  selected: boolean;
  gameMode: string | null;
}

export type PlayerBundle =
  | {
      ok: true;
      username: string;
      uuid: string;
      profiles: ProfileRef[];
      profile: ParsedProfile;
      ctx: StatContext;
    }
  | {
      ok: false;
      name: string;
      reason:
        | "not_found"
        | "no_profiles"
        | "rate_limited"
        | "no_key"
        | "invalid_key"
        | "blocked"
        | "down";
      retryAfter?: number;
    };

export const getPlayerBundle = cache(
  async (name: string, profileSlug?: string): Promise<PlayerBundle> => {
    try {
      const { uuid, username } = await usernameToUuid(name);
      const rawProfiles = await getProfiles(uuid);

      const withMember = rawProfiles.filter((p) => p.members[uuid]);
      if (withMember.length === 0) return { ok: false, name, reason: "no_profiles" };

      const refs: ProfileRef[] = withMember.map((p) => ({
        slug: (p.cute_name ?? p.profile_id).toLowerCase(),
        name: p.cute_name ?? "Unknown",
        selected: p.selected ?? false,
        gameMode: p.game_mode ?? null,
      }));

      const target =
        (profileSlug &&
          withMember.find(
            (p) => (p.cute_name ?? p.profile_id).toLowerCase() === profileSlug,
          )) ||
        withMember.find((p) => p.selected) ||
        withMember[0];

      const profile = await parseProfile(target, uuid);
      if (!profile) return { ok: false, name, reason: "no_profiles" };

      return {
        ok: true,
        username,
        uuid,
        profiles: refs,
        profile,
        ctx: buildStatContext(profile.member),
      };
    } catch (err) {
      const e = err instanceof Error ? err : null;
      diag("lookup_failed", {
        name,
        error_name: e?.name ?? "unknown",
        error_message: e?.message ?? String(err),
        body_snippet: err instanceof HypixelBlockedError ? err.bodySnippet : undefined,
        ...runtimeSnapshot(),
      });
      if (err instanceof PlayerNotFoundError)
        return { ok: false, name, reason: "not_found" };
      if (err instanceof NoProfilesError)
        return { ok: false, name, reason: "no_profiles" };
      if (err instanceof RateLimitedError)
        return {
          ok: false,
          name,
          reason: "rate_limited",
          retryAfter: err.retryAfterSeconds,
        };
      if (err instanceof ApiKeyMissingError)
        return { ok: false, name, reason: "no_key" };
      if (err instanceof ApiKeyInvalidError)
        return { ok: false, name, reason: "invalid_key" };
      if (err instanceof HypixelBlockedError)
        return { ok: false, name, reason: "blocked" };
      return { ok: false, name, reason: "down" };
    }
  },
);
