export class PlayerNotFoundError extends Error {
  constructor(name: string) {
    super(`No Minecraft player named "${name}"`);
    this.name = "PlayerNotFoundError";
  }
}

export class NoProfilesError extends Error {
  constructor(name: string) {
    super(`"${name}" has no SkyBlock profiles`);
    this.name = "NoProfilesError";
  }
}

export class RateLimitedError extends Error {
  retryAfterSeconds: number;
  constructor(retryAfterSeconds = 60) {
    super("Hypixel API rate limit reached");
    this.name = "RateLimitedError";
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

export class ApiKeyMissingError extends Error {
  constructor() {
    super("HYPIXEL_API_KEY is not configured on the server");
    this.name = "ApiKeyMissingError";
  }
}

/** 403 where Hypixel explicitly said the key was rejected. */
export class ApiKeyInvalidError extends Error {
  constructor() {
    super("Hypixel rejected HYPIXEL_API_KEY (invalid or revoked)");
    this.name = "ApiKeyInvalidError";
  }
}

/**
 * 403 that was NOT about the key — i.e. the Cloudflare WAF in front of
 * api.hypixel.net blocked the caller. Indistinguishable from a bad key by
 * status code alone, which is exactly why it needs its own type: the two want
 * completely different fixes.
 */
export class HypixelBlockedError extends Error {
  /** First chunk of the 403 body, for the debug endpoint / logs. */
  bodySnippet: string;
  constructor(bodySnippet: string) {
    super("Hypixel returned 403 without rejecting the key (request blocked)");
    this.name = "HypixelBlockedError";
    this.bodySnippet = bodySnippet;
  }
}

export class HypixelDownError extends Error {
  constructor(status: number) {
    super(`Hypixel API returned HTTP ${status}`);
    this.name = "HypixelDownError";
  }
}
