import { z } from "zod";
import type { RawMember, RawProfile } from "../client";
import { decodeInventory, type McItem } from "../nbt";
import { axes as axesData, isAxeItemId } from "@/data/gear/axes";
import { armorSets } from "@/data/gear/armor";
import { equipment as equipmentData } from "@/data/gear/equipment";
import { stripMcCodes } from "@/lib/mc";
import { diag, runtimeSnapshot } from "@/lib/diagnostics";

/**
 * Everything Foraging-Update-related is OPTIONAL by design: Hypixel has not
 * documented the new member fields (HOTF tree, Whispers, Hunting Box), and
 * some may not be exposed at all yet. Parsers must degrade to null, never
 * throw, so the UI can render an honest "not exposed by the API" state.
 * Run `npx tsx scripts/dump-profile.ts <name>` to discover real field names.
 */

const memberSchema = z
  .object({
    player_data: z
      .object({
        experience: z.record(z.string(), z.number()).optional(),
      })
      .optional(),
    collection: z.record(z.string(), z.number()).optional(),
    pets_data: z
      .object({
        pets: z
          .array(
            z.object({
              type: z.string(),
              tier: z.string(),
              exp: z.number().optional(),
              active: z.boolean().optional(),
              heldItem: z.string().nullish(),
            }),
          )
          .optional(),
      })
      .optional(),
    inventory: z
      .object({
        inv_contents: z.object({ data: z.string() }).optional(),
        inv_armor: z.object({ data: z.string() }).optional(),
        equipment_contents: z.object({ data: z.string() }).optional(),
        ender_chest_contents: z.object({ data: z.string() }).optional(),
        wardrobe_contents: z.object({ data: z.string() }).optional(),
        personal_vault_contents: z.object({ data: z.string() }).optional(),
        backpack_contents: z
          .record(z.string(), z.object({ data: z.string() }))
          .optional(),
      })
      .optional(),
  })
  .loose();

export interface ParsedPet {
  type: string;
  tier: string;
  exp: number;
  active: boolean;
  heldItem: string | null;
}

/** One whisper pool. `unspent` is what the player can actually spend now. */
export interface WhisperPool {
  unspent: number;
  /** Lifetime earned, when the API exposes a `total`; null when it doesn't. */
  total: number | null;
  /**
   * Whispers actually spent, summed across the five Center-of-the-Forest tree
   * layers. This is Hypixel's own figure and therefore beats reconstructing it
   * from perk levels × our cost curves — that reconstruction matched the API
   * exactly for Forest but was 3× off for Desert on a real profile, because
   * the 0.27 cost curves for the upper tiers aren't published yet.
   */
  spent: number;
}

export interface HotfState {
  /** perk id (as named by the API) → level */
  perks: Record<string, number>;
  /**
   * 0.27 split whispers into two non-interchangeable pools. A pool is null when
   * the API doesn't expose it — which is NOT the same as zero, and is the normal
   * state for `desert` on a profile that hasn't been played since the update.
   */
  whispers: { forest: WhisperPool | null; desert: WhisperPool | null } | null;
  tokens: number | null;
}

/** Where a gear piece was found: "Equipped", "Inventory", "Wardrobe",
 *  "Ender Chest", "Personal Vault", "Backpack N", or a loadout set label
 *  like `Loadout: Foraging` / `Armor Set 3`. */
export type GearSource = string;

export interface FoundGear {
  item: McItem;
  source: GearSource;
}

/**
 * Which Hypixel API toggles the player has enabled (SkyBlock Menu → Settings →
 * API Settings). A disabled toggle removes the whole block from the payload,
 * which is indistinguishable from a genuine zero unless we track presence
 * explicitly — so the UI can say "hidden" instead of rendering a false 0.
 *
 * Caveat: these blocks are also absent on a profile the player has never
 * actually played, so "false" means "not exposed", not strictly "toggled off".
 * User-facing copy must cover both readings.
 */
export interface ApiSettings {
  /** `player_data.experience` — every skill's XP, incl. Foraging and Hunting. */
  skills: boolean;
  /** `collection` — collection amounts. */
  collections: boolean;
  /** `inventory.inv_contents` — inventory, ender chest, backpacks, vault, loadouts. */
  inventory: boolean;
}

export interface ParsedMember {
  /** null = skill XP not exposed (see `apiSettings.skills`), NOT level 0. */
  foragingXp: number | null;
  /** null = not exposed. Distinguish "hidden" from "no Hunting XP yet" via
   *  `apiSettings.skills`: skills on + missing key = a genuine zero. */
  huntingXp: number | null;
  /** Empty when `apiSettings.collections` is false — absent, not all-zero. */
  collections: Record<string, number>;
  apiSettings: ApiSettings;
  pets: ParsedPet[];
  inventoryAvailable: boolean;
  axes: McItem[];
  armor: McItem[];
  equipment: McItem[];
  /** Every foraging-relevant axe/armor/equipment piece found across the
   *  player's inventory, wardrobe, ender chest, backpacks and vault. */
  foundGear: FoundGear[];
  /** null = not exposed by the API (or not discovered yet). */
  hotf: HotfState | null;
  /** attribute id → syphoned level; null = not exposed by the API. */
  attributes: Record<string, number> | null;
  /** list of owned shards; null = not exposed by the API. */
  shards: Array<{ type: string; amount_owned: number }> | null;
  /** Fig/Mangrove/Helix tree gift milestone tiers claimed; 0s if missing. */
  treeGiftMilestones: { fig: number; mangrove: number; helix: number };
  /** Calculated effective Foraging level cap (50 base + unlocks from Fig/Mangrove/Helix collections IX + Agatha/Miria contest milestones 4/5, max 57). */
  foragingLevelCap: number;
  /** Starlyn contest personal best scores; null if not exposed. */
  starlynPersonalBests: Record<string, number> | null;
}

export function calculateForagingLevelCap(
  collections?: Record<string, number>,
  starlynPB?: Record<string, number>,
  unlockedTiers?: string[],
): number {
  let cap = 50;
  const coll = collections ?? {};
  const tiers = new Set(unlockedTiers ?? []);

  // Collections (+1 cap each at Tier IX / 150k logs)
  if ((coll["FIG_LOG"] ?? 0) >= 150000 || tiers.has("FIG_LOG_9") || tiers.has("LOG_2:1_9")) cap += 1;
  if ((coll["MANGROVE_LOG"] ?? 0) >= 150000 || tiers.has("MANGROVE_LOG_9")) cap += 1;
  if ((coll["HELIX_LOG"] ?? 0) >= 150000 || tiers.has("HELIX_LOG_9")) cap += 1;

  // Starlyn Contests / Agatha & Miria Milestones (+1 cap per milestone 4 & 5)
  if (starlynPB) {
    const agatha = starlynPB["agatha"] ?? 0;
    const miria = starlynPB["miria"] ?? 0;
    if (agatha >= 3000) cap += 1;
    if (agatha >= 6000) cap += 1;
    if (miria >= 3000) cap += 1;
    if (miria >= 6000) cap += 1;
  }

  return Math.min(57, cap);
}

export interface ParsedProfile {
  profileId: string;
  profileName: string;
  gameMode: string | null;
  selected: boolean;
  member: ParsedMember;
}

/** Candidate member keys for the undocumented HOTF node, checked in order. */
const HOTF_KEYS = ["forest", "hotf", "heart_of_the_forest", "foraging_core"];
/** Candidate member keys for the undocumented Hunting Box / attributes node. */
const ATTRIBUTE_KEYS = ["hunting_box", "attributes", "shards"];

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

/**
 * Reads one pool out of the 0.27 `foraging_core.whispers` shape:
 *
 *   { forest: { "1": {spent}, … "5": {spent}, total }, desert: { … } }
 *
 * The numbered keys are the five Center-of-the-Forest tree layers; unspent is
 * `total − Σ spent`. `total` is OMITTED entirely when the player has never
 * earned that currency (seen on a real profile for `desert`), so a missing
 * total alongside a present pool object is a genuine zero, not hidden data.
 */
function readWhisperPool(node: unknown): WhisperPool | null {
  if (!isRecord(node)) return null;
  const total = typeof node.total === "number" ? node.total : null;
  let spent = 0;
  for (const [k, v] of Object.entries(node)) {
    if (!/^\d+$/.test(k) || !isRecord(v)) continue;
    if (typeof v.spent === "number") spent += v.spent;
  }
  return { unspent: Math.max(0, (total ?? 0) - spent), total, spent };
}

function findHotf(member: RawMember): HotfState | null {
  const skillTree = member.skill_tree;
  const perks: Record<string, number> = {};
  let tokens: number | null = null;
  let whispers: HotfState["whispers"] = null;

  if (isRecord(skillTree)) {
    const nodes = skillTree.nodes;
    if (isRecord(nodes) && isRecord(nodes.foraging)) {
      for (const [k, v] of Object.entries(nodes.foraging)) {
        if (typeof v === "number" && Number.isInteger(v)) {
          perks[k] = v;
        }
      }
    }
    const tokensSpent = skillTree.tokens_spent;
    if (isRecord(tokensSpent) && typeof tokensSpent.forest === "number") {
      tokens = tokensSpent.forest;
    }
  }

  const foragingCore = member.foraging_core;
  if (isRecord(foragingCore)) {
    if (isRecord(foragingCore.whispers)) {
      // 0.27 schema.
      whispers = {
        forest: readWhisperPool(foragingCore.whispers.forest),
        desert: readWhisperPool(foragingCore.whispers.desert),
      };
    } else {
      // Pre-0.27 schema, still served for profiles not played since the update.
      // Desert stays null — genuinely unknown, never 0.
      const total = foragingCore.forests_whispers;
      const spent = foragingCore.forests_whispers_spent;
      if (typeof total === "number") {
        whispers = {
          forest: {
            unspent: Math.max(0, total - (typeof spent === "number" ? spent : 0)),
            total,
            spent: typeof spent === "number" ? spent : 0,
          },
          desert: null,
        };
      }
    }
  }

  if (Object.keys(perks).length === 0) {
    for (const key of HOTF_KEYS) {
      const node = member[key];
      if (!isRecord(node)) continue;
      const perksNode = isRecord(node.perks) ? node.perks : node;
      for (const [k, v] of Object.entries(perksNode)) {
        if (typeof v === "number" && Number.isInteger(v)) perks[k] = v;
      }
      const num = (v: unknown) => (typeof v === "number" ? v : null);
      tokens = num(node.tokens) ?? num(node.tokens_of_the_forest);
    }
  }

  if (Object.keys(perks).length > 0 || whispers !== null || tokens !== null) {
    return {
      perks,
      whispers,
      tokens,
    };
  }

  return null;
}

function findAttributes(member: RawMember): Record<string, number> | null {
  for (const key of ATTRIBUTE_KEYS) {
    const node = member[key];
    if (!isRecord(node)) continue;
    const levels: Record<string, number> = {};
    const source = isRecord(node.stacks)
      ? node.stacks
      : isRecord(node.attributes)
      ? node.attributes
      : node;
    for (const [k, v] of Object.entries(source)) {
      if (typeof v === "number") levels[k] = v;
    }
    if (Object.keys(levels).length > 0) return levels;
  }
  return null;
}

function findShards(member: RawMember): Array<{ type: string; amount_owned: number }> | null {
  const sNode = member.shards;
  if (!isRecord(sNode)) return null;
  if (Array.isArray(sNode.owned)) {
    return sNode.owned
      .filter((item): item is Record<string, unknown> => isRecord(item))
      .map((item) => ({
        type: typeof item.type === "string" ? item.type : "UNKNOWN",
        amount_owned: typeof item.amount_owned === "number" ? item.amount_owned : 0,
      }));
  }
  return null;
}

// Shared with the rest of the app — see isAxeItemId for why a bare regex
// is not sufficient (HELIX_CHOPPER matches none of the old patterns).
const AXE_ID_HINT = { test: (id: string) => isAxeItemId(id) };
/**
 * A Sweep STAT LINE — "Sweep: +25", not a passing mention of the word.
 *
 * Sweep is the discriminator, and Foraging Fortune deliberately is not.
 * Combat axes carry Foraging Fortune too: a Daedalus Blade, a Ragnarock and a
 * Halberd of the Shredded in one profile each read `Foraging Fortune: §6+60`
 * while none of them has a Sweep line, so a Fortune-or-Sweep test dropped all
 * three into the Axes list. Every real foraging axe grants Sweep, so an
 * uncatalogued one still shows up.
 */
const SWEEP_STAT_LINE = /^Sweep:/;

/** Item IDs from the game-data files: known foraging armor + equipment. */
const KNOWN_GEAR_IDS = new Set<string>([
  ...axesData.map((a) => a.itemId),
  ...armorSets.flatMap((s) => s.pieceItemIds),
  ...equipmentData.map((e) => e.itemId),
]);

export function isForagingGear(item: McItem): boolean {
  if (KNOWN_GEAR_IDS.has(item.itemId)) return true;
  // Unknown axes count only if their lore carries a Sweep stat line — this
  // keeps combat axes (Daedalus, Ragnarock, Halberd of the Shredded…) out of
  // the foraging lists even though they do grant Foraging Fortune.
  if (!AXE_ID_HINT.test(item.itemId)) return false;
  return item.lore.some((line) => SWEEP_STAT_LINE.test(stripMcCodes(line).trim()));
}

/**
 * The 2026 update replaced the wardrobe with member-level `loadout` armor and
 * equipment sets: numbered sets with per-slot single-item blobs plus an
 * `equipped_set` pointer, and named loadouts referencing set ids. Contents
 * only appear when the player's wardrobe API toggle is on.
 */
async function parseLoadoutSets(
  raw: RawMember,
  safeDecode: (data: string | undefined) => Promise<McItem[]>,
): Promise<FoundGear[]> {
  const lo = raw.loadout;
  if (!isRecord(lo)) return [];

  const setNames = { armor: new Map<number, string>(), equipment: new Map<number, string>() };
  if (isRecord(lo.loadouts)) {
    for (const entry of Object.values(lo.loadouts)) {
      if (!isRecord(entry) || typeof entry.name !== "string") continue;
      if (typeof entry.armor_set_id === "number")
        setNames.armor.set(entry.armor_set_id, entry.name);
      if (typeof entry.equipment_set_id === "number")
        setNames.equipment.set(entry.equipment_set_id, entry.name);
    }
  }

  const out: FoundGear[] = [];
  for (const kind of ["armor", "equipment"] as const) {
    const group = lo[kind];
    if (!isRecord(group)) continue;
    const equippedSet =
      typeof group.equipped_set === "number" ? group.equipped_set : null;
    for (const [key, set] of Object.entries(group)) {
      if (!/^\d+$/.test(key) || !isRecord(set)) continue;
      const setId = Number(key);
      // The equipped set's items already come from inv_armor / equipment_contents.
      if (setId === equippedSet) continue;
      for (const [slotKey, slotVal] of Object.entries(set)) {
        if (slotKey === "id") continue;
        if (!isRecord(slotVal) || typeof slotVal.data !== "string") continue;
        const items = await safeDecode(slotVal.data);
        const name = setNames[kind].get(setId);
        const source = name
          ? `Loadout: ${name}`
          : `${kind === "armor" ? "Armor" : "Equipment"} Set ${setId}`;
        out.push(...items.map((item) => ({ item, source })));
      }
    }
  }
  return out;
}

export async function parseMember(raw: RawMember): Promise<ParsedMember> {
  const member = memberSchema.parse(raw);

  const inventory = member.inventory;
  const inventoryAvailable = Boolean(inventory?.inv_contents?.data);

  // Presence of the whole block is the signal — Hypixel omits it entirely when
  // the toggle is off, and an omitted block must never collapse to 0 downstream.
  const experience = member.player_data?.experience;
  const apiSettings: ApiSettings = {
    skills: experience !== undefined,
    collections: member.collection !== undefined,
    inventory: inventoryAvailable,
  };

  let decodeFailures = 0;
  const safeDecode = async (data: string | undefined): Promise<McItem[]> => {
    if (!data) return [];
    try {
      // David's Cloak scales with Forest Hunt / Attribute Stack milestones. The
      // Hypixel API already serializes the live, milestone-boosted stats into
      // the item's lore (e.g. "Foraging Fortune: +52 (+5)"), which itemStats
      // reads directly — so we trust that lore rather than reconstructing it.
      // A prior version recomputed Fortune as floor(forestHunts / 50), which
      // badly undercounted it (real +52 → shown +14); do not fabricate here.
      return await decodeInventory(data);
    } catch (err) {
      // Swallowing this is how gear silently disappears in production: on
      // Workers without the `nodejs_compat` flag `Buffer` is undefined
      // (nbt.ts), every container decodes to nothing, and the UI happily
      // reports "you don't own it". Count and log instead of hiding it.
      decodeFailures++;
      diag("nbt_decode_failed", {
        error: err instanceof Error ? err.message : String(err),
        has_buffer: runtimeSnapshot().has_buffer,
        hint: "If has_buffer is false, set the nodejs_compat flag on the Pages project — all gear will be missing without it.",
      });
      return [];
    }
  };

  const backpacks = Object.entries(inventory?.backpack_contents ?? {});
  const [
    invItems,
    armor,
    equipment,
    enderChest,
    wardrobe,
    vault,
    loadoutGear,
    ...backpackItems
  ] = await Promise.all([
    safeDecode(inventory?.inv_contents?.data),
    safeDecode(inventory?.inv_armor?.data),
    safeDecode(inventory?.equipment_contents?.data),
    safeDecode(inventory?.ender_chest_contents?.data),
    safeDecode(inventory?.wardrobe_contents?.data), // legacy pre-loadout field
    safeDecode(inventory?.personal_vault_contents?.data),
    parseLoadoutSets(raw, safeDecode),
    ...backpacks.map(([, blob]) => safeDecode(blob.data)),
  ]);

  const foundGear: FoundGear[] = [
    ...armor.map((item) => ({ item, source: "Equipped" })),
    ...equipment.map((item) => ({ item, source: "Equipped" })),
    ...loadoutGear,
    ...invItems.map((item) => ({ item, source: "Inventory" })),
    ...wardrobe.map((item) => ({ item, source: "Wardrobe" })),
    ...enderChest.map((item) => ({ item, source: "Ender Chest" })),
    ...vault.map((item) => ({ item, source: "Personal Vault" })),
    ...backpackItems.flatMap((items, i) =>
      items.map((item) => ({
        item,
        source: `Backpack ${Number(backpacks[i][0]) + 1}`,
      })),
    ),
  ].filter(({ item }) => isForagingGear(item));

  // The signature to watch: the API served inventory blobs but nothing came
  // out of them. Locally this logs healthy counts, so comparing one line of
  // local tail against production pinpoints a runtime-capability problem.
  if (decodeFailures > 0 || (inventoryAvailable && invItems.length === 0)) {
    diag("gear_decode_summary", {
      decode_failures: decodeFailures,
      inventory_available: inventoryAvailable,
      decoded_inventory_items: invItems.length,
      decoded_armor: armor.length,
      foraging_gear_found: foundGear.length,
      ...runtimeSnapshot(),
    });
  }

  return {
    // With the block present, a missing skill key is a real 0 (seen on profiles
    // that simply never trained Hunting); with it absent we know nothing.
    foragingXp: experience ? experience.SKILL_FORAGING ?? 0 : null,
    huntingXp: experience ? experience.SKILL_HUNTING ?? 0 : null,
    collections: member.collection ?? {},
    apiSettings,
    pets: (member.pets_data?.pets ?? []).map((p) => ({
      type: p.type,
      tier: p.tier,
      exp: p.exp ?? 0,
      active: p.active ?? false,
      heldItem: p.heldItem ?? null,
    })),
    inventoryAvailable,
    axes: invItems.filter((i) => AXE_ID_HINT.test(i.itemId)),
    armor: armor.reverse(), // API stores boots-first; show helmet-first
    equipment,
    foundGear,
    hotf: findHotf(raw),
    attributes: findAttributes(raw),
    shards: findShards(raw),
    treeGiftMilestones: (() => {
      // BUG FIX (2026-08-06): this read `member.tree_gifts`, which does not
      // exist — the real path is `member.foraging.tree_gifts`, confirmed
      // against live dumps. Every profile silently reported all-zero
      // milestones. The old top-level path is still checked as a fallback in
      // case it was ever valid on an older schema.
      const rawRecord = raw as Record<string, unknown>;
      const foragingNode = rawRecord.foraging;
      const treeGiftsNode = isRecord(foragingNode)
        ? foragingNode.tree_gifts
        : rawRecord.tree_gifts;
      if (isRecord(treeGiftsNode)) {
        const milestones = treeGiftsNode.milestone_tier_claimed;
        if (isRecord(milestones)) {
          const n = (v: unknown) => (typeof v === "number" ? v : 0);
          return {
            fig: n(milestones.FIG),
            mangrove: n(milestones.MANGROVE),
            helix: n(milestones.HELIX),
          };
        }
      }
      return { fig: 0, mangrove: 0, helix: 0 };
    })(),
    starlynPersonalBests: (() => {
      const rawRecord = raw as Record<string, unknown>;
      const foragingNode = isRecord(rawRecord.foraging) ? rawRecord.foraging : null;
      const starlynNode = foragingNode && isRecord(foragingNode.starlyn) ? foragingNode.starlyn : null;
      if (starlynNode && isRecord(starlynNode.personal_bests)) {
        const out: Record<string, number> = {};
        for (const [k, v] of Object.entries(starlynNode.personal_bests)) {
          if (typeof v === "number") out[k] = v;
        }
        return out;
      }
      return null;
    })(),
    foragingLevelCap: (() => {
      const rawRecord = raw as Record<string, unknown>;
      const foragingNode = isRecord(rawRecord.foraging) ? rawRecord.foraging : null;
      const starlynNode = foragingNode && isRecord(foragingNode.starlyn) ? foragingNode.starlyn : null;
      const starlynPB = starlynNode && isRecord(starlynNode.personal_bests)
        ? (starlynNode.personal_bests as Record<string, number>)
        : undefined;
      const playerDataNode = isRecord(rawRecord.player_data) ? rawRecord.player_data : null;
      const unlockedTiers = playerDataNode && Array.isArray(playerDataNode.unlocked_coll_tiers)
        ? (playerDataNode.unlocked_coll_tiers as string[])
        : undefined;

      return calculateForagingLevelCap(
        member.collection ?? undefined,
        starlynPB,
        unlockedTiers,
      );
    })(),
  };
}

export async function parseProfile(
  profile: RawProfile,
  uuid: string,
): Promise<ParsedProfile | null> {
  const rawMember = profile.members[uuid];
  if (!rawMember) return null;
  return {
    profileId: profile.profile_id,
    profileName: profile.cute_name ?? "Unknown",
    gameMode: profile.game_mode ?? null,
    selected: profile.selected ?? false,
    member: await parseMember(rawMember),
  };
}
