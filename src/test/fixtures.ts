import fs from "node:fs";
import path from "node:path";

/**
 * Profile fixtures for the tests that need a real SkyBlock member.
 *
 * The fixtures themselves are private profile snapshots — they contain another
 * player's entire inventory — so they are gitignored and never published. Tests
 * that need one therefore SKIP by default rather than fail.
 *
 * To run them, dump your own profiles and point the matching variable at one:
 *
 *   npx tsx scripts/dump-profile.ts <your-name>
 *   SKYFORAGE_FIXTURE_MAXED=dumps/<file>.json npm test
 *
 * Each role describes the shape of profile the assertions expect, because the
 * expectations are specific: pointing MAXED at a fresh account will fail rather
 * than skip, which is the honest outcome — the test is asserting real numbers.
 */
export type FixtureRole =
  /** Late-game: maxed Helix gear, capped attributes, near-100% weight. */
  | "MAXED"
  /** Late-game, different account: all three log collections, level cap 57. */
  | "LATE"
  /** Mid-game: partial gear, level cap 54. */
  | "MID"
  /** Skills API toggle OFF — `player_data.experience` absent entirely. */
  | "NO_SKILLS"
  /** Shares skills but has never trained Hunting. */
  | "NO_HUNTING"
  /** Inventory API toggle OFF — gear cannot be read. */
  | "HIDDEN";

/** Absolute path of a configured fixture, or null when it is not set up. */
export function fixturePath(role: FixtureRole): string | null {
  const configured = process.env[`SKYFORAGE_FIXTURE_${role}`];
  if (!configured) return null;
  const abs = path.isAbsolute(configured)
    ? configured
    : path.join(process.cwd(), configured);
  return fs.existsSync(abs) ? abs : null;
}

/**
 * Parsed fixture JSON, or null when the fixture is not configured.
 *
 * Typed loosely on purpose: a raw Hypixel member is an undocumented bag of
 * fields, and the parsers under test are exactly what gives it a shape. This
 * matches what `JSON.parse` handed callers before the fixtures moved behind
 * this helper.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function fixture(role: FixtureRole): any | null {
  const p = fixturePath(role);
  return p ? JSON.parse(fs.readFileSync(p, "utf-8")) : null;
}
