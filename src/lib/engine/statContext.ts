import type { ParsedMember } from "@/lib/hypixel/parse/profile";
import type { McItem } from "@/lib/hypixel/nbt";
import { getItemStats } from "@/lib/calc/itemStats";
import { axes as axeData, isAxeItemId } from "@/data/gear/axes";
import { armorSets } from "@/data/gear/armor";
import { equipment as equipmentData } from "@/data/gear/equipment";
import { axeEnchants } from "@/data/enchants";
import { reforges } from "@/data/reforges";
import { hotfPerks } from "@/data/hotf";
import { attributeShards } from "@/data/shards";
import {
  foragingLevels,
  huntingLevels,
  skillLevelFromXp,
} from "@/data/xpTable";
import { RARITY_ORDER } from "@/lib/types/stats";
import { foragingPets } from "@/data/pets";
import { isUnhatchedEgg, petLevel, normalizeTier } from "@/lib/calc/pets";
import { stripMcCodes } from "@/lib/mc";
import type { StatSource } from "./statSources";

/**
 * Builds the list of quantifiable stat sources for a member. This powers the
 * Overview breakdowns and the upgrade recommender. Sources the site cannot
 * quantify yet (pets without level formulas, percentage perks) are reported
 * separately via `unquantified`.
 */
export interface StatContext {
  sources: StatSource[];
  /** Human-readable effects we know exist but can't total numerically. */
  unquantified: string[];
  /** The axe whose stats are counted (best in inventory), if any. */
  activeAxe: McItem | null;
}

// Delegates to the shared helper so new axes (e.g. HELIX_CHOPPER, whose ID
// contains neither "_AXE" nor "AXE_") are picked up automatically.
const AXE_HINT = { test: (id: string) => isAxeItemId(id) };

/** Pick the axe with the highest total flat stats from known axe data. */
/**
 * The axe the player is actually best off swinging.
 *
 * Ranked by the item's REAL stat line, not by the static base entry in
 * `axeData`. Two Helix Choppers score identically on base data, so a strict
 * `>` handed the slot to whichever happened to come first in the inventory —
 * which is how a player with a fully maxed Chopper got "Absorb X" recommended
 * on the copy that still needed it, while the Gear tab starred the other one.
 * Same ranking as `itemStatScore` on the gear page, so the tabs agree.
 */
function bestAxe(items: McItem[]): McItem | null {
  let best: McItem | null = null;
  let bestScore = -1;
  for (const item of items) {
    const data = axeData.find((a) => a.itemId === item.itemId);
    if (!data && !AXE_HINT.test(item.itemId)) continue; // not an axe
    const cur = getItemStats(item).current;
    const score =
      cur.foraging_fortune + cur.sweep + cur.foraging_wisdom ||
      (data ? data.bonuses.reduce((s, b) => s + b.amount, 0) : 0);
    if (score > bestScore) {
      bestScore = score;
      best = item;
    }
  }
  return best;
}

export function buildStatContext(member: ParsedMember): StatContext {
  const sources: StatSource[] = [];
  const unquantified: string[] = [];

  // Skill levels — Logger grants +4 Foraging Fortune per Foraging level
  // (per the official resources API unlock text); Hunting gives +1 Hunter
  // Fortune per level.
  // Skills hidden by the API toggle contribute an unknown amount, not zero —
  // surface that instead of quietly understating both stats.
  if (!member.apiSettings.skills) {
    unquantified.push(
      "Foraging & Hunting skill levels: not shared through this profile's Hypixel API settings, so their Fortune (+4 per Foraging level, +1 Hunter Fortune per Hunting level) is missing from the totals below — not zero.",
    );
  } else {
    const foragingLevel = skillLevelFromXp(foragingLevels, member.foragingXp ?? 0, member.foragingLevelCap).level;
    if (foragingLevel > 0) {
      sources.push({
        id: "skill_foraging",
        label: `Foraging ${foragingLevel} (Logger)`,
        kind: "skill",
        bonuses: [{ stat: "foraging_fortune", amount: 4 * foragingLevel }],
      });
    }
    const huntingLevel = skillLevelFromXp(huntingLevels, member.huntingXp ?? 0).level;
    if (huntingLevel > 0) {
      sources.push({
        id: "skill_hunting",
        label: `Hunting ${huntingLevel}`,
        kind: "skill",
        bonuses: [{ stat: "hunter_fortune", amount: huntingLevel }],
      });
    }
  }

  // Axe: best recognized axe found anywhere (inventory, wardrobe, storage…)
  // + its enchants and reforge.
  const activeAxe = bestAxe(
    member.foundGear.length > 0
      ? member.foundGear.map((g) => g.item)
      : member.axes,
  );
  if (activeAxe) {
    const data = axeData.find((a) => a.itemId === activeAxe.itemId);
    if (data) {
      sources.push({
        id: `axe_${data.itemId}`,
        label: data.name,
        kind: "gear",
        note: data.conditionalNote,
        bonuses: data.bonuses,
      });
    }
    for (const [enchId, level] of Object.entries(activeAxe.enchantments)) {
      const ench = axeEnchants.find(
        (e) => e.id === enchId || `ultimate_${e.id}` === enchId,
      );
      if (ench?.bonusesAt) {
        sources.push({
          id: `enchant_${enchId}`,
          label: `${ench.name} ${level}`,
          kind: "enchant",
          bonuses: ench.bonusesAt(Math.min(level, ench.maxLevel)),
        });
      }
    }
    if (activeAxe.reforge) {
      const reforge = reforges.find((r) => r.id === activeAxe.reforge);
      if (reforge) {
        // Exact value depends on item rarity, which NBT doesn't state
        // directly — use the highest documented value and flag it.
        const best = [...RARITY_ORDER]
          .reverse()
          .map((r) => reforge.bonusesByRarity[r])
          .find(Boolean);
        if (best) {
          sources.push({
            id: `reforge_${reforge.id}`,
            label: `${reforge.name} reforge`,
            kind: "reforge",
            note: "value assumes highest rarity — may be lower",
            bonuses: best,
          });
        }
      }
    }
  }

  // Armor: match worn pieces against known sets.
  for (const piece of member.armor) {
    const set = armorSets.find((s) => s.pieceItemIds.includes(piece.itemId));
    if (set) {
      sources.push({
        id: `armor_${piece.itemId}`,
        label: stripMcCodes(piece.name),
        kind: "gear",
        bonuses: set.bonusesPerPiece,
      });
    }
  }

  // Equipment pieces.
  for (const piece of member.equipment) {
    const data = equipmentData.find((e) => e.itemId === piece.itemId);
    if (data) {
      if (data.bonuses.length > 0) {
        sources.push({
          id: `equipment_${data.itemId}`,
          label: data.name,
          kind: "gear",
          note: data.conditionalNote,
          bonuses: data.bonuses,
        });
      } else if (data.conditionalNote) {
        unquantified.push(`${data.name}: ${data.conditionalNote}`);
      }
    }
  }

  // Heart of the Forest perks (if the API exposes the tree).
  if (member.hotf) {
    for (const [apiId, level] of Object.entries(member.hotf.perks)) {
      const perk = hotfPerks.find((p) => p.id === apiId);
      if (!perk || level <= 0) continue;
      const capped = Math.min(level, perk.maxLevel);
      if (perk.bonusesAt) {
        sources.push({
          id: `hotf_${perk.id}`,
          label: `HOTF: ${perk.name} ${capped}`,
          kind: "hotf",
          conditional: perk.conditional,
          bonuses: perk.bonusesAt(capped),
        });
      }
    }
  }

  // Attribute shards (if the API exposes the Hunting Box).
  if (member.attributes) {
    for (const [apiId, level] of Object.entries(member.attributes)) {
      const shard = attributeShards.find((s) => s.attributeId === apiId);
      if (!shard || level <= 0) continue;
      const capped = Math.min(level, shard.maxLevel);
      if (shard.bonusesAt) {
        sources.push({
          id: `shard_${shard.attributeId}`,
          label: `${shard.name} ${capped}`,
          kind: "shard",
          conditional: shard.conditional,
          bonuses: shard.bonusesAt(capped),
          note: stripMcCodes(shard.effectAt(capped)),
        });
      }
    }
  }

  // Active pet: compute its level from XP and use modeled stat formulas
  // where we have them; otherwise report it without faking numbers.
  const activePet = member.pets.find((p) => p.active);
  if (activePet) {
    const petData = foragingPets.find((p) => p.petType === activePet.type);
    const { level } = petLevel(activePet.type, activePet.tier, activePet.exp);
    const rarity = normalizeTier(activePet.tier);
    let bonuses = petData?.bonusesAt?.(level, rarity) ?? [];
    const petName = activePet.type.replaceAll("_", " ").toLowerCase();
    
    if (isUnhatchedEgg(activePet.type, level)) {
      unquantified.push(
        `${petData?.name ?? petName} Egg (Lvl ${level}) — hatches at Level 100 and grants no stats until then`,
      );
    } else {
      if (activePet.type === "JADE_DRAGON") {
        bonuses = [...bonuses];
        
        // Jade Scale: +15 Foraging Fortune and +4 Sweep per digit of Mangrove Collection (max 10M / 8 digits)
        if (!member.apiSettings.collections) {
          unquantified.push(
            "Jade Dragon (Jade Scale): scales with Mangrove Log collection, which isn't shared through this profile's Hypixel API settings — its Fortune and Sweep are missing from the totals below, not zero.",
          );
        }
        const mangroveColl = member.collections["MANGROVE_LOG"] ?? 0;
        const cappedColl = Math.min(mangroveColl, 10000000);
        const digits = cappedColl > 0 ? String(cappedColl).length : 0;
        if (digits > 0) {
          bonuses.push({ stat: "foraging_fortune", amount: 15 * digits });
          bonuses.push({ stat: "sweep", amount: 4 * digits });
        }

        // Dragon's Pride: +1 Foraging Fortune per 5 Sweep (calculated from other sources + Jade Scale)
        const otherSweep = sources.reduce(
          (sum, s) =>
            sum +
            s.bonuses
              .filter((b) => b.stat === "sweep")
              .reduce((sumB, b) => sumB + b.amount, 0),
          0
        );
        const totalSweep = otherSweep + (4 * digits);
        const prideFortune = totalSweep / 5;
        if (prideFortune > 0) {
          bonuses.push({ stat: "foraging_fortune", amount: Math.round(prideFortune * 10) / 10 });
        }

        // Symbiosis: +4 Foraging Fortune for every other unique maxed-out Foraging pet you own (Monkey, Ocelot, Frog, Sloth, Giraffe, Lion)
        const spec: Record<string, { maxRarity: string; maxLevel: number }> = {
          MONKEY: { maxRarity: "LEGENDARY", maxLevel: 100 },
          OCELOT: { maxRarity: "LEGENDARY", maxLevel: 100 },
          FROG: { maxRarity: "MYTHIC", maxLevel: 100 },
          SLOTH: { maxRarity: "LEGENDARY", maxLevel: 100 },
          GIRAFFE: { maxRarity: "LEGENDARY", maxLevel: 100 },
          LION: { maxRarity: "LEGENDARY", maxLevel: 100 },
        };
        const maxedTypes = new Set<string>();
        for (const p of member.pets) {
          const typeUpper = p.type.toUpperCase();
          const pSpec = spec[typeUpper];
          if (!pSpec) continue;
          const info = petLevel(p.type, p.tier, p.exp);
          const isMaxLevel = info.level >= pSpec.maxLevel;
          const isMaxRarity = p.tier.toUpperCase() === pSpec.maxRarity;
          if (isMaxLevel && isMaxRarity) {
            maxedTypes.add(typeUpper);
          }
        }
        const symbiosisBonus = maxedTypes.size * 4;
        if (symbiosisBonus > 0) {
          bonuses.push({ stat: "foraging_fortune", amount: symbiosisBonus });
        }
      }

      if (bonuses.length > 0) {
        sources.push({
          id: `pet_${activePet.type}`,
          label: `${petData?.name ?? activePet.type} (Lvl ${level} ${rarity})`,
          kind: "pet",
          bonuses,
        });
      } else if (petData) {
        unquantified.push(
          `${petData.name} (Lvl ${level} ${rarity}): ${petData.effectText}`,
        );
      }
    }
  }

  return { sources, unquantified, activeAxe };
}
