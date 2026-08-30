/**
 * Regenerates src/data/generated/ from the keyless Hypixel resources API.
 * Run with: npm run sync-resources
 */
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { FORAGING_PET_TYPES } from "../src/data/pets";
import { axes } from "../src/data/gear/axes";
import { armorSets } from "../src/data/gear/armor";
import { equipment } from "../src/data/gear/equipment";

const OUT_DIR = path.join(process.cwd(), "src", "data", "generated");

interface RawSkillLevel {
  level: number;
  totalExpRequired: number;
  unlocks: string[];
}

async function fetchJson(url: string) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url} → HTTP ${res.status}`);
  const json = await res.json();
  if (!json.success) throw new Error(`${url} → success=false`);
  return json;
}

async function main() {
  await mkdir(OUT_DIR, { recursive: true });

  const skillsRes = await fetchJson(
    "https://api.hypixel.net/v2/resources/skyblock/skills",
  );
  const pickSkill = (id: string) => {
    const s = skillsRes.skills[id];
    if (!s) throw new Error(`skill ${id} missing from resources API`);
    return {
      name: s.name as string,
      maxLevel: s.maxLevel as number,
      levels: (s.levels as RawSkillLevel[]).map((l) => ({
        level: l.level,
        totalExpRequired: l.totalExpRequired,
        unlocks: l.unlocks,
      })),
    };
  };
  const skills = {
    lastUpdated: skillsRes.lastUpdated as number,
    gameVersion: skillsRes.version as string,
    FORAGING: pickSkill("FORAGING"),
    HUNTING: pickSkill("HUNTING"),
  };
  await writeFile(
    path.join(OUT_DIR, "skills.json"),
    JSON.stringify(skills, null, 2),
  );
  console.log(
    `skills.json: foraging max ${skills.FORAGING.maxLevel}, hunting max ${skills.HUNTING.maxLevel} (game ${skills.gameVersion})`,
  );

  const collectionsRes = await fetchJson(
    "https://api.hypixel.net/v2/resources/skyblock/collections",
  );
  const foraging = collectionsRes.collections?.FORAGING;
  if (!foraging) throw new Error("FORAGING collections missing");
  await writeFile(
    path.join(OUT_DIR, "collections.json"),
    JSON.stringify(
      { lastUpdated: collectionsRes.lastUpdated, FORAGING: foraging },
      null,
      2,
    ),
  );
  console.log(
    `collections.json: ${Object.keys(foraging.items ?? {}).length} foraging collections`,
  );

  // Pet leveling tables (not in the official API) — from the NEU data repo,
  // the de-facto community source also used by SkyCrypt.
  const petsRes = await fetch(
    "https://raw.githubusercontent.com/NotEnoughUpdates/NotEnoughUpdates-REPO/master/constants/pets.json",
  );
  if (!petsRes.ok) throw new Error(`NEU pets.json → HTTP ${petsRes.status}`);
  const pets = await petsRes.json();
  const petLevels = {
    source:
      "https://github.com/NotEnoughUpdates/NotEnoughUpdates-REPO/blob/master/constants/pets.json",
    pet_rarity_offset: pets.pet_rarity_offset,
    pet_levels: pets.pet_levels,
    custom_pet_leveling: pets.custom_pet_leveling,
  };
  await writeFile(
    path.join(OUT_DIR, "petLevels.json"),
    JSON.stringify(petLevels, null, 2),
  );
  console.log(
    `petLevels.json: ${petLevels.pet_levels.length} level steps, ${Object.keys(petLevels.custom_pet_leveling ?? {}).length} custom pets`,
  );

  // In-game pet tooltip templates (displayname + lore with {LVL}/{STAT}/{N}
  // placeholders) and the level-1/level-100 numbers to interpolate them —
  // exactly what NEU uses to render 1:1 pet tooltips.
  const NEU = "https://raw.githubusercontent.com/NotEnoughUpdates/NotEnoughUpdates-REPO/master";
  const TIERS = ["COMMON", "UNCOMMON", "RARE", "EPIC", "LEGENDARY", "MYTHIC"];
  const petnumsRes = await fetch(`${NEU}/constants/petnums.json`);
  if (!petnumsRes.ok) throw new Error(`petnums.json → HTTP ${petnumsRes.status}`);
  const petnums = await petnumsRes.json();

  const templates: Record<
    string,
    Record<string, { displayname: string; lore: string[] }>
  > = {};
  const nums: Record<string, unknown> = {};
  let templateCount = 0;
  for (const type of FORAGING_PET_TYPES) {
    templates[type] = {};
    if (petnums[type]) nums[type] = petnums[type];
    for (let tier = 0; tier < TIERS.length; tier++) {
      const res = await fetch(
        `${NEU}/items/${encodeURIComponent(`${type};${tier}`)}.json`,
      );
      if (!res.ok) continue; // rarity doesn't exist for this pet
      const item = await res.json();
      if (!item.displayname || !item.lore) continue;
      templates[type][TIERS[tier]] = {
        displayname: item.displayname,
        lore: item.lore,
      };
      templateCount++;
    }
  }
  await writeFile(
    path.join(OUT_DIR, "petLore.json"),
    JSON.stringify(
      {
        source: "https://github.com/NotEnoughUpdates/NotEnoughUpdates-REPO",
        templates,
        nums,
      },
      null,
      2,
    ),
  );
  console.log(
    `petLore.json: ${templateCount} tooltip templates for ${FORAGING_PET_TYPES.length} pets`,
  );

  // Item blueprints — the official per-item structural definitions used by
  // the dynamic max-stat calculator: gemstone slot layout, tier, category,
  // native stats. Keyless official endpoint.
  const itemsRes = await fetchJson(
    "https://api.hypixel.net/v2/resources/skyblock/items",
  );
  const gearIds = new Set<string>([
    ...axes.map((a) => a.itemId),
    ...armorSets.flatMap((s) => s.pieceItemIds),
    ...equipment.map((e) => e.itemId),
  ]);
  const blueprints: Record<string, unknown> = {};
  for (const item of itemsRes.items as Array<Record<string, unknown>>) {
    const id = item.id as string;
    if (!gearIds.has(id)) continue;
    blueprints[id] = {
      // Display name straight from the API — the authority on in-game names,
      // which do drift (MANGROVE_VINE renders as "Moonglade Belt"). Anything
      // showing a name to a user should read this rather than hardcode one.
      name: item.name ?? null,
      tier: item.tier ?? null,
      category: item.category ?? null,
      stats: item.stats ?? {},
      gemstone_slots: item.gemstone_slots ?? [],
    };
  }
  const missing = [...gearIds].filter((id) => !(id in blueprints));
  await writeFile(
    path.join(OUT_DIR, "itemBlueprints.json"),
    JSON.stringify(
      { lastUpdated: itemsRes.lastUpdated, blueprints, missing },
      null,
      2,
    ),
  );
  console.log(
    `itemBlueprints.json: ${Object.keys(blueprints).length}/${gearIds.size} gear blueprints` +
      (missing.length ? ` (missing from API: ${missing.join(", ")})` : ""),
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
