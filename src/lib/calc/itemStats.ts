import { axes } from "@/data/gear/axes";
import { armorSets } from "@/data/gear/armor";
import { equipment } from "@/data/gear/equipment";
import { reforges } from "@/data/reforges";
import { axeEnchants } from "@/data/enchants";
import {
  GEMSTONES,
  GEM_QUALITIES,
  STAR_UPGRADE,
  canBeStarred,
  starBonus,
  UNCOMMON_BOOSTER_VALUES,
  BEST_REFORGE_ID,
  type GemQuality,
  type GearGroup,
} from "@/data/modifierRegistry";
import { stripMcCodes, replacePuaGlyphs } from "@/lib/mc";
import { getMaxStatProfile } from "@/lib/engine/maxStats";
import type { McItem } from "@/lib/hypixel/nbt";
import type { Rarity } from "@/lib/types/stats";

export interface ItemStatsInternals {
  category: "axe" | "armor" | "equipment";
  currentRarity: Rarity;
  maxRarity: Rarity;
  isRecombed: boolean;
  /** Applied star-upgrade count (✪), 0–5. Axes only. */
  stars: number;
  hasSweepBooster: boolean;
  hasFortuneBooster: boolean;
  hasWisdomBooster: boolean;
  appliedCitrines: string[];
  gemstoneFortune: number;
  activeFrenzyBonus: number;
  maxCitrineSlots: number;
  base: { foraging_fortune: number; sweep: number; foraging_wisdom: number };
  /** Fortune from the item's current reforge at its current rarity. */
  reforgeFortuneCurrent: number;
  /** Fortune from the best fortune reforge at max (recombed) rarity. */
  reforgeFortuneBest: number;
  /** Wisdom from the item's current reforge at its current rarity. */
  reforgeWisdomCurrent: number;
  /** Wisdom from the best reforge at max (recombed) rarity. */
  reforgeWisdomBest: number;
  /** Name of the best fortune reforge for this category. */
  bestReforgeName: string | null;
  /** Display name of the reforge currently applied (null if unreforged). */
  currentReforgeDisplayName: string | null;
  hasBestReforge: boolean;
  bestReforgeStoneId: string | null;
  perfectGemValueCurrent: number;
  perfectGemValueMax: number;
  /** Fortune gained by recombing (reforge + gemstone scaling). */
  recombFortuneDelta: number;
  /**
   * Per-stat source attribution read straight off the in-game tooltip, by
   * colour code (§9 reforge / §d gemstones / §2 booster). Null when the item's
   * lore has no line for that stat. The tooltip is authoritative, so the panel
   * prefers these over anything the model derives.
   */
  loreAttribution: {
    foraging_fortune: LoreStatAttribution | null;
    sweep: LoreStatAttribution | null;
    foraging_wisdom: LoreStatAttribution | null;
    /**
     * Timber, the 0.27.0.24 whole-tree-fell stat. Rendered as a PERCENT in the
     * tooltip ("Timber: §4+1.02%"), unlike every other stat here, and coloured
     * §4 rather than reusing an existing stat's colour.
     */
    timber: LoreStatAttribution | null;
  };
  /** David's Cloak only: stats were reconstructed from attributeMenuValue
   *  because the item's lore was a stale (loadout-stored) copy that had lost
   *  its live milestone bonuses. Fortune/Hunter Fortune cannot be recovered. */
  estimatedFromMenuValue: boolean;
}

export interface ItemStatsBreakdown {
  current: {
    foraging_fortune: number;
    sweep: number;
    foraging_wisdom: number;
  };
  max: {
    foraging_fortune: number;
    sweep: number;
    foraging_wisdom: number;
  };
  rawCurrent: {
    foraging_fortune: number;
    sweep: number;
    foraging_wisdom: number;
  };
  rawMax: {
    foraging_fortune: number;
    sweep: number;
    foraging_wisdom: number;
  };
  breakdown: {
    foraging_fortune: string[];
    sweep: string[];
    foraging_wisdom: string[];
  };
  /** Structured internals for the item detail panel / upgrade engine. */
  internals: ItemStatsInternals | null;
}

const RARITIES: Rarity[] = ["common", "uncommon", "rare", "epic", "legendary", "mythic"];

/** Foraging Fortune from a citrine gem of `tier` in an item of `rarity`. */
export function citrineValue(tier: string, rarity: Rarity): number {
  const quality = GEMSTONES.CITRINE.values[tier.toLowerCase() as GemQuality];
  return quality?.[rarity] ?? 0;
}


/**
 * Reads one `Stat: +TOTAL (+a) (+b)` line out of an item's lore, attributing
 * each parenthetical to its source by Minecraft colour code.
 *
 * Two rules, both confirmed against real items:
 *
 *  1. **The leading number is the item's complete total** — not a base to add
 *     to. A Mangrove Locket whose items-API base is `foraging_fortune: 5`
 *     reads `+10 §2(+5)` with a booster on: the item gives 10, of which 5 is
 *     the booster. Adding the booster again gives 15, which the item does not
 *     have.
 *  2. **Colour identifies the source, consistently across every stat line.**
 *     A Marshy David's Cloak shows `§9(+1.8)` Fishing Speed, `§9(+0.9%)` Sea
 *     Creature Chance and `§9(+4.5)` Foraging Fortune — all the same reforge.
 *
 *     §9 blue = reforge · §d pink = gemstones · §2 green = booster
 *
 * Anything with no parenthetical (enchants, stars, Frenzy, milestones) is
 * already inside `total` and falls out as `base`.
 */
export interface LoreStatAttribution {
  /** The item's real value for this stat. Authoritative. */
  total: number;
  /** §9 — reforge stone. */
  reforge: number;
  /** §d — gemstones. */
  gems: number;
  /** §2 — anvil booster. */
  booster: number;
  /** Everything not broken out: item base, enchants, stars, milestones. */
  base: number;
  /** Every parenthetical, in order, whatever its colour. */
  parts: number[];
}

export function parseLoreStatAttribution(
  lore: string[],
  label: string,
): LoreStatAttribution | null {
  const totalRe = new RegExp(`${label}:\\s*(?:§.)*\\+?(-?\\d+(?:\\.\\d+)?)`, "i");
  let out: LoreStatAttribution | null = null;
  for (const line of lore) {
    if (!stripMcCodes(line).trim().match(new RegExp(`^${label}:`, "i"))) continue;
    const m = line.match(totalRe) ?? stripMcCodes(line).match(totalRe);
    if (!m) continue;
    const total = parseFloat(m[1]);
    if (isNaN(total)) continue;

    let reforge = 0;
    let gems = 0;
    let booster = 0;
    const parts: number[] = [];
    for (const pm of line.matchAll(/(§.)?\((?:§.)?\+?(-?\d+(?:\.\d+)?)%?\)/g)) {
      const value = parseFloat(pm[2]);
      if (isNaN(value)) continue;
      parts.push(value);
      switch (pm[1]) {
        case "§9":
          reforge += value;
          break;
        case "§d":
          gems += value;
          break;
        case "§2":
        case "§a":
          booster += value;
          break;
      }
    }
    const base = Math.max(0, total - parts.reduce((a, b) => a + b, 0));
    out = { total, reforge, gems, booster, base, parts };
  }
  return out;
}

/** Back-compat shape: total plus the raw parentheticals. */
export function parseLoreStatLine(
  lore: string[],
  label: string,
): { total: number; parts: number[] } | null {
  const a = parseLoreStatAttribution(lore, label);
  return a ? { total: a.total, parts: a.parts } : null;
}

function milestoneBaseFromLore(lore: string[], label: string): number {
  const parsed = parseLoreStatLine(lore, label);
  if (!parsed) return 0;
  return Math.max(0, parsed.total - parsed.parts.reduce((a, b) => a + b, 0));
}

const ROMAN_NUMERALS = ["", "I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X"];

export function getItemStats(item: McItem): ItemStatsBreakdown {
  const current = { foraging_fortune: 0, sweep: 0, foraging_wisdom: 0 };
  const max = { foraging_fortune: 0, sweep: 0, foraging_wisdom: 0 };
  const breakdown = {
    foraging_fortune: [] as string[],
    sweep: [] as string[],
    foraging_wisdom: [] as string[],
  };

  // Find base item data
  const axe = axes.find((a) => a.itemId === item.itemId);
  const armor = armorSets.find((s) => s.pieceItemIds.includes(item.itemId));
  const equip = equipment.find((e) => e.itemId === item.itemId);

  if (!axe && !armor && !equip) {
    return {
      current,
      max,
      rawCurrent: { ...current },
      rawMax: { ...max },
      breakdown,
      internals: null,
    };
  }

  // Parse reforge fallback from name prefix if modifier is missing
  let currentReforgeName = item.reforge;
  if (!currentReforgeName) {
    const cleanName = stripMcCodes(item.name).trim();
    for (const r of reforges) {
      if (cleanName.toLowerCase().startsWith(r.name.toLowerCase() + " ")) {
        currentReforgeName = r.id;
        break;
      }
    }
  }

  // Parse enchantments fallback/override from lore
  const enchantments = { ...item.enchantments };
  const romanNumerals: Record<string, number> = {
    I: 1, II: 2, III: 3, IV: 4, V: 5, VI: 6, VII: 7, VIII: 8, IX: 9, X: 10
  };
  for (const line of item.lore) {
    const clean = stripMcCodes(line).trim();
    const cleanEnch = clean.replace(/^ultimate\s+/i, "");
    const match = cleanEnch.match(/^([a-zA-Z\s]+)\s+(I|II|III|IV|V|VI|VII|VIII|IX|X)$/i);
    if (match) {
      const name = match[1].trim().toLowerCase().replaceAll(" ", "_");
      const level = romanNumerals[match[2].toUpperCase()];
      const known = axeEnchants.find(e => e.id === name || e.id === `ultimate_${name}`);
      if (known) {
        const key = known.id;
        if (!enchantments[key] || enchantments[key] < level) {
          enchantments[key] = level;
        }
      }
    }
  }

  // Determine item category and base stats
  let category: "axe" | "armor" | "equipment" = "axe";
  let baseRarity: Rarity = "common";
  let baseSweep = 0;
  let baseFortune = 0;
  let baseWisdom = 0;
  // David's Cloak: true when the item's lore has lost its milestone bonuses
  // (a copy stored in a loadout keeps only booster values — Hypixel only
  // recomputes the live stats onto the actively-equipped copy). Drives both
  // stat reconstruction and an honest "only while equipped" note for the
  // stats we cannot rebuild.
  let davidsCloakStale = false;

  if (axe) {
    category = "axe";
    baseRarity = axe.rarity;
    baseSweep = axe.bonuses.find((b) => b.stat === "sweep")?.amount ?? 0;
    baseFortune = axe.bonuses.find((b) => b.stat === "foraging_fortune")?.amount ?? 0;
    baseWisdom = axe.bonuses.find((b) => b.stat === "foraging_wisdom")?.amount ?? 0;
  } else if (armor) {
    category = "armor";
    baseRarity = armor.rarity;
    baseSweep = armor.bonusesPerPiece.find((b) => b.stat === "sweep")?.amount ?? 0;
    baseFortune = armor.bonusesPerPiece.find((b) => b.stat === "foraging_fortune")?.amount ?? 0;
    baseWisdom = armor.bonusesPerPiece.find((b) => b.stat === "foraging_wisdom")?.amount ?? 0;
  } else if (equip) {
    category = "equipment";
    baseRarity = equip.rarity;
    if (item.itemId === "DAVIDS_CLOAK") {
      // Every parenthetical is a component of the total, so the item's own
      // contribution is the total MINUS all of them. This used to subtract only
      // the first, then let the pipeline re-add the booster and reforge on top
      // — a Marshy David's Cloak reading "+59.5 §9(+4.5) §2(+5)" in game was
      // reported as 64.5, double-counting the +5 booster.
      const fortuneAttr = parseLoreStatAttribution(item.lore, "Foraging Fortune");
      const sweepAttr = parseLoreStatAttribution(item.lore, "Sweep");
      const wisdomAttr = parseLoreStatAttribution(item.lore, "Foraging Wisdom");
      const parsedBaseSweep = sweepAttr?.base ?? 0;
      const parsedBaseFortune = fortuneAttr?.base ?? 0;
      const parsedBaseWisdom = wisdomAttr?.base ?? 0;
      // Attribute-stack milestones drive Sweep (+100) and Wisdom (+5), capping
      // at attributeMenuValue 30 — and match the in-game tooltip exactly (a
      // maxed av=30 cloak shows +100/+5). This field survives on a stored
      // copy even when the lore does not, so rebuild the two stats it governs.
      // Foraging/Hunter Fortune instead track Forest Hunt progress that the
      // API does not expose on a stored copy, so they are left untouched.
      const av = Math.min(30, Math.max(0, item.attributeMenuValue ?? 0));
      const reconSweep = Math.round(av * (100 / 30));
      const reconWisdom = Math.round(av * (5 / 30) * 10) / 10;
      davidsCloakStale = reconSweep - parsedBaseSweep > 0.5;
      baseSweep = Math.max(parsedBaseSweep, reconSweep);
      baseFortune = parsedBaseFortune;
      baseWisdom = Math.max(parsedBaseWisdom, reconWisdom);
    } else if (item.itemId === "SAFARI_BELT") {
      // Same situation as David's Cloak: the items API reports `stats: {}` for
      // this belt because 100% of its stat line is granted by Safari
      // Milestones. Reading our (empty) gear data gave a belt worth only its
      // boosters — a real maxed one shows +71 Foraging Fortune in game.
      //
      // The lore is the only source, so parse it. Milestone portion only; the
      // booster is re-added by the normal pipeline and the reforge shows up as
      // the residual, so nothing is counted twice.
      baseSweep = milestoneBaseFromLore(item.lore, "Sweep");
      baseFortune = milestoneBaseFromLore(item.lore, "Foraging Fortune");
      baseWisdom = milestoneBaseFromLore(item.lore, "Foraging Wisdom");
    } else {
      baseSweep = equip.bonuses.find((b) => b.stat === "sweep")?.amount ?? 0;
      baseFortune = equip.bonuses.find((b) => b.stat === "foraging_fortune")?.amount ?? 0;
      baseWisdom = equip.bonuses.find((b) => b.stat === "foraging_wisdom")?.amount ?? 0;
    }
  }

  // 1. Base Stats
  if (baseFortune > 0) {
    current.foraging_fortune += baseFortune;
    breakdown.foraging_fortune.push(`Base: +${baseFortune}`);
  }
  if (baseSweep > 0) {
    current.sweep += baseSweep;
    breakdown.sweep.push(`Base: +${baseSweep}`);
  }
  if (baseWisdom > 0) {
    current.foraging_wisdom += baseWisdom;
    breakdown.foraging_wisdom.push(`Base: +${baseWisdom}`);
  }

  // 2. Recombulator check
  // NOTE: ✪ stars are a SEPARATE upgrade system (Forest Essence) — they are
  // NOT recombobulation and must not be treated as such. Star handling lives
  // in step 5b below.
  const isRecommed = !!item.recombed || item.lore.some((line) => {
    const clean = stripMcCodes(line).trim().toLowerCase();
    return (clean.startsWith("a ") && clean.endsWith(" a")) ||
      clean.includes("recombobulator") ||
      clean.includes("recombobulated");
  });
  
  const baseRarityIdx = RARITIES.indexOf(baseRarity);
  const currentRarity = isRecommed
    ? RARITIES[Math.min(baseRarityIdx + 1, RARITIES.length - 1)]
    : baseRarity;
  const maxRarity = RARITIES[Math.min(baseRarityIdx + 1, RARITIES.length - 1)];

  if (isRecommed) {
    breakdown.foraging_fortune.push("Recombulator (+1 Rarity Tier)");
  }

  // 3. Reforge Stats
  if (currentReforgeName) {
    const reforge = reforges.find((r) => r.id.toLowerCase() === currentReforgeName?.toLowerCase());
    if (reforge) {
      const getReforgeBonus = (r: Rarity) => {
        const bonuses = reforge.bonusesByRarity[r];
        if (bonuses) return bonuses;
        // Fallback closest search
        const idx = RARITIES.indexOf(r);
        for (let i = idx; i >= 0; i--) {
          const b = reforge.bonusesByRarity[RARITIES[i]];
          if (b) return b;
        }
        for (let i = idx; i < RARITIES.length; i++) {
          const b = reforge.bonusesByRarity[RARITIES[i]];
          if (b) return b;
        }
        return [];
      };

      const currentBonuses = getReforgeBonus(currentRarity);
      for (const bonus of currentBonuses) {
        if (bonus.stat === "foraging_fortune") {
          current.foraging_fortune += bonus.amount;
          breakdown.foraging_fortune.push(`${reforge.name} Reforge: +${bonus.amount}`);
        } else if (bonus.stat === "sweep") {
          current.sweep += bonus.amount;
          breakdown.sweep.push(`${reforge.name} Reforge: +${bonus.amount}`);
        } else if (bonus.stat === "foraging_wisdom") {
          current.foraging_wisdom += bonus.amount;
          breakdown.foraging_wisdom.push(`${reforge.name} Reforge: +${bonus.amount}`);
        }
      }
    }
  }

  // 4. Enchantments — resolve every key to its canonical enchant first,
  // keeping the highest level seen. NBT stores some enchants as
  // `ultimate_<id>` while the lore fallback normalizes to `<id>`; without
  // this collapse the same enchant would be counted once per key variant
  // (e.g. First Impression adding its Sweep twice → +20 instead of +10).
  const canonicalEnchLevels = new Map<string, number>();
  for (const [enchId, level] of Object.entries(enchantments)) {
    const ench = axeEnchants.find(
      (e) => e.id === enchId || `ultimate_${e.id}` === enchId
    );
    if (!ench) continue;
    const prev = canonicalEnchLevels.get(ench.id) ?? 0;
    if (level > prev) canonicalEnchLevels.set(ench.id, level);
  }
  for (const [enchId, level] of canonicalEnchLevels) {
    const ench = axeEnchants.find((e) => e.id === enchId)!;
    const activeLvl = Math.min(level, ench.maxLevel);
    const bonuses = ench.bonusesAt?.(activeLvl) ?? [];
    for (const bonus of bonuses) {
      if (bonus.stat === "foraging_fortune") {
        current.foraging_fortune += bonus.amount;
        breakdown.foraging_fortune.push(`${ench.name} ${activeLvl}: +${bonus.amount}`);
      } else if (bonus.stat === "sweep") {
        current.sweep += bonus.amount;
        breakdown.sweep.push(`${ench.name} ${activeLvl}: +${bonus.amount}`);
      } else if (bonus.stat === "foraging_wisdom") {
        current.foraging_wisdom += bonus.amount;
        breakdown.foraging_wisdom.push(`${ench.name} ${activeLvl}: +${bonus.amount}`);
      }
    }

    // First Impression is deliberately absent here. Its Sweep is a PER-HIT
    // bonus (+1/level, doubled on the first hit) that the game never folds
    // into the item's Sweep stat, so adding it made a maxed axe read above its
    // own ceiling. Ground truth, two 5-star Helix Choppers with First
    // Impression V, 2026-08-30:
    //   Sweep: +66.3 = (50 base x 1.10 stars + 10 Uncommon booster) x 1.02
    // leaving exactly nothing for the enchant. The same decomposition holds
    // for the 5-star Figstone tooltip already pinned in the tests below.
  }

  // 5. Boosters (applied to item)
  let hasSweepBooster = !!item.hasSweepBooster;
  let hasFortuneBooster = !!item.hasFortuneBooster;
  let hasWisdomBooster = !!item.hasWisdomBooster;

  for (const line of item.lore) {
    const clean = stripMcCodes(line).toLowerCase();
    
    // 1. Text fallback
    if (clean.includes("booster")) {
      if (clean.includes("sweep")) hasSweepBooster = true;
      if (clean.includes("fortune")) hasFortuneBooster = true;
      if (clean.includes("wisdom")) hasWisdomBooster = true;
    }

    // 2. Visual guide check (green §a/§2 symbols: ⸙ = Sweep, ⎋ = Fortune, ꕮ = Wisdom)
    const glyphLine = replacePuaGlyphs(line);
    if (glyphLine.toLowerCase().includes("boosters:")) {
      // 2a. Position/color-based check (bulletproof fallback)
      const parts = glyphLine.split("/");
      if (parts.length === 3) {
        const firstPart = parts[0];
        const boostersIdx = firstPart.toLowerCase().indexOf("boosters:");
        const firstBoosterArea = boostersIdx !== -1 ? firstPart.substring(boostersIdx) : firstPart;
        if (firstBoosterArea.includes("§a") || firstBoosterArea.includes("§2")) {
          hasWisdomBooster = true;
        }
        if (parts[1].includes("§a") || parts[1].includes("§2")) {
          hasSweepBooster = true;
        }
        if (parts[2].includes("§a") || parts[2].includes("§2")) {
          hasFortuneBooster = true;
        }
      }

      // 2b. Literal character matching on translated line
      if (glyphLine.includes("§a⸙") || glyphLine.includes("§2⸙")) hasSweepBooster = true;
      if (glyphLine.includes("§a⎋") || glyphLine.includes("§2⎋")) hasFortuneBooster = true;
      if (glyphLine.includes("§aꕮ") || glyphLine.includes("§2ꕮ")) hasWisdomBooster = true;
    }
  }

  function extractBoosterBonus(
    lore: string[],
    statKeyword: string,
    cat: GearGroup,
    statType: "sweep" | "foraging_fortune" | "foraging_wisdom",
  ): number {
    for (const line of lore) {
      const cleanLine = stripMcCodes(line);
      if (cleanLine.toLowerCase().includes(statKeyword.toLowerCase())) {
        // 1. Green §2 (+X) in Minecraft lore
        const greenMatch = line.match(/§2\(\+?([\d.]+)\)/);
        if (greenMatch) {
          const val = parseFloat(greenMatch[1]);
          if (!isNaN(val) && val > 0) return val;
        }
        // 2. Parenthetical at end of line like "Foraging Fortune: +52 (+5)" or "+8 (Booster)"
        const parenMatches = [...line.matchAll(/\(\+?([\d.]+)\)/g)];
        if (parenMatches.length > 0) {
          const lastMatch = parenMatches[parenMatches.length - 1];
          const val = parseFloat(lastMatch[1]);
          if (!isNaN(val) && val > 0) return val;
        }
      }
    }
    return UNCOMMON_BOOSTER_VALUES[cat][statType];
  }

  if (hasSweepBooster) {
    const boost = extractBoosterBonus(item.lore, "sweep", category, "sweep");
    current.sweep += boost;
    breakdown.sweep.push(`Sweep Booster: +${boost}`);
  }
  if (hasFortuneBooster) {
    const boost = extractBoosterBonus(item.lore, "foraging fortune", category, "foraging_fortune");
    current.foraging_fortune += boost;
    breakdown.foraging_fortune.push(`Fortune Booster: +${boost}`);
  }
  if (hasWisdomBooster) {
    const boost = extractBoosterBonus(item.lore, "foraging wisdom", category, "foraging_wisdom");
    current.foraging_wisdom += boost;
    breakdown.foraging_wisdom.push(`Wisdom Booster: +${boost}`);
  }

  // 5b. Star upgrades (✪) — Forest Essence stars, AXES ONLY. Each star adds
  // 2% of the item's BASE Sweep & Fortune (max 5 stars ⇒ +10%). Star count
  // comes from NBT (upgrade_level) with the ✪ glyphs in the name as fallback.
  let starCount = 0;
  if (canBeStarred(category)) {
    starCount = item.stars ?? 0;
    if (!starCount) {
      starCount = (stripMcCodes(item.name).match(/✪/g) ?? []).length;
    }
    starCount = Math.min(starCount, STAR_UPGRADE.maxStars);
    if (starCount > 0) {
      const starF = starBonus(baseFortune, starCount);
      const starS = starBonus(baseSweep, starCount);
      if (starF > 0) {
        current.foraging_fortune += starF;
        breakdown.foraging_fortune.push(`Stars (${starCount}✪): +${starF}`);
      }
      if (starS > 0) {
        current.sweep += starS;
        breakdown.sweep.push(`Stars (${starCount}✪): +${starS}`);
      }
    }
  }

  // 6. Gemstones (Citrine) — values from citrineValue(), sourced from the
  // single GEMSTONES table in modifierRegistry.ts (a tabulated per-rarity
  // lookup, not a multiplier formula — see that file for citations).
  let gemstoneFortune = 0;
  const getGemValue = citrineValue;
  const getReforgeValue = (r: Rarity): number => {
    if (!currentReforgeName) return 0;
    const reforge = reforges.find((ref) => ref.id.toLowerCase() === currentReforgeName.toLowerCase());
    if (!reforge) return 0;
    const bonuses = reforge.bonusesByRarity[r];
    if (bonuses) return bonuses.find((b) => b.stat === "foraging_fortune")?.amount ?? 0;
    const idx = RARITIES.indexOf(r);
    for (let i = idx; i >= 0; i--) {
      const b = reforge.bonusesByRarity[RARITIES[i]];
      if (b) return b.find((bx) => bx.stat === "foraging_fortune")?.amount ?? 0;
    }
    for (let i = idx; i < RARITIES.length; i++) {
      const b = reforge.bonusesByRarity[RARITIES[i]];
      if (b) return b.find((bx) => bx.stat === "foraging_fortune")?.amount ?? 0;
    }
    return 0;
  };
  const getReforgeWisdomValue = (r: Rarity): number => {
    if (!currentReforgeName) return 0;
    const reforge = reforges.find((ref) => ref.id.toLowerCase() === currentReforgeName.toLowerCase());
    if (!reforge) return 0;
    const bonuses = reforge.bonusesByRarity[r];
    if (bonuses) return bonuses.find((b) => b.stat === "foraging_wisdom")?.amount ?? 0;
    const idx = RARITIES.indexOf(r);
    for (let i = idx; i >= 0; i--) {
      const b = reforge.bonusesByRarity[RARITIES[i]];
      if (b) return b.find((bx) => bx.stat === "foraging_wisdom")?.amount ?? 0;
    }
    for (let i = idx; i < RARITIES.length; i++) {
      const b = reforge.bonusesByRarity[RARITIES[i]];
      if (b) return b.find((bx) => bx.stat === "foraging_wisdom")?.amount ?? 0;
    }
    return 0;
  };

  const itemBlueprint = getMaxStatProfile(item);
  const maxSlots = itemBlueprint
    ? itemBlueprint.gemSlots.length
    : category === "axe"
      ? 2
      : 0;
  const appliedCitrines: string[] = [];

  // 1. Read gemstones from NBT gems dictionary
  if (item.gems && maxSlots > 0) {
    for (const [slotId, gemValue] of Object.entries(item.gems)) {
      if (appliedCitrines.length >= maxSlots) break;
      if (!gemValue) continue;
      const keyLower = slotId.toLowerCase();
      let valLower = "";
      if (typeof gemValue === "string") {
        valLower = gemValue.toLowerCase();
      } else if (typeof gemValue === "object" && gemValue !== null) {
        const obj = gemValue as Record<string, unknown>;
        valLower = (
          (obj.quality || obj.tier || "")
        )
          .toString()
          .toLowerCase();
      }
      if (keyLower.includes("citrine") || valLower.includes("citrine")) {
        let tier = "";
        if (valLower.includes("perfect")) tier = "perfect";
        else if (valLower.includes("flawless")) tier = "flawless";
        else if (valLower.includes("fine")) tier = "fine";
        else if (valLower.includes("flawed")) tier = "flawed";
        else if (valLower.includes("rough")) tier = "rough";
        
        if (tier) {
          appliedCitrines.push(tier);
          gemstoneFortune += getGemValue(tier, currentRarity);
        }
      }
    }
  }

  // 2. Fallback: parse from lore if no gems found in NBT
  if (appliedCitrines.length === 0 && maxSlots > 0) {
    for (const line of item.lore) {
      if (appliedCitrines.length >= maxSlots) break;
      const clean = stripMcCodes(line).toLowerCase();
      if (clean.includes("citrine")) {
        let tier = "";
        if (clean.includes("perfect")) tier = "perfect";
        else if (clean.includes("flawless")) tier = "flawless";
        else if (clean.includes("fine")) tier = "fine";
        else if (clean.includes("flawed")) tier = "flawed";
        else if (clean.includes("rough")) tier = "rough";
        
        if (tier) {
          appliedCitrines.push(tier);
          gemstoneFortune += getGemValue(tier, currentRarity);
        }
      }
    }
  }

  if (gemstoneFortune > 0) {
    current.foraging_fortune += gemstoneFortune;
    breakdown.foraging_fortune.push(`Citrine Gemstone(s): +${gemstoneFortune}`);
  }

  // 7. Abilities and Lore verification fallback
  // Read exact stats from lore to ensure we didn't miss specific active abilities
  let loreSweep: number | null = null;
  let loreFortune: number | null = null;
  let loreWisdom: number | null = null;

  // One parser for all three, and it keeps decimals — the old Sweep/Fortune
  // regexes used `parseInt` on `(-?\d+)`, so a cloak reading "+59.5" reconciled
  // to 59 and a "+66.3" axe to 66.
  const loreFortuneAttr = parseLoreStatAttribution(item.lore, "Foraging Fortune");
  const loreSweepAttr = parseLoreStatAttribution(item.lore, "Sweep");
  const loreWisdomAttr = parseLoreStatAttribution(item.lore, "Foraging Wisdom");
  const loreTimberAttr = parseLoreStatAttribution(item.lore, "Timber");
  loreFortune = loreFortuneAttr?.total ?? null;
  loreSweep = loreSweepAttr?.total ?? null;
  loreWisdom = loreWisdomAttr?.total ?? null;

  // Check Frenzy ability for axes
  let activeFrenzyBonus = 0;
  let inFrenzyAbility = false;
  for (const line of item.lore) {
    const clean = stripMcCodes(line).trim();
    if (clean.toLowerCase().includes("frenzy")) {
      inFrenzyAbility = true;
    }
    if (inFrenzyAbility && clean.toLowerCase().startsWith("current bonus:")) {
      const match = clean.match(/current bonus:\s*\+?(\d+)/i);
      if (match) {
        activeFrenzyBonus = parseInt(match[1], 10);
        current.sweep += activeFrenzyBonus;
        breakdown.sweep.push(`Frenzy Ability: +${activeFrenzyBonus}`);
        break;
      }
    }
  }

  const rawCurrent = {
    foraging_fortune: current.foraging_fortune,
    sweep: current.sweep,
    foraging_wisdom: current.foraging_wisdom,
  };

  // If lore numbers are parsed, reconcile the total and insert a correction if
  // needed. **The tooltip is always right** — whatever it says the item gives is
  // what the item gives, so it overrides anything the model derived.
  //
  // This used to skip David's Cloak entirely, which is why a Marshy cloak
  // showed 64.5 Foraging Fortune against a real +59.5. The reason for the skip
  // was real but narrower than the guard: a cloak stored in a loadout can lose
  // its live milestone lines, and that copy must not overwrite the figure
  // reconstructed from `attributeMenuValue`. So skip only in exactly that case
  // — when the lore is missing the line, `loreX` is null and nothing happens
  // anyway; when it is present but stale, `davidsCloakStale` catches it.
  if (item.itemId !== "DAVIDS_CLOAK" || !davidsCloakStale) {
    if (loreFortune !== null) {
      current.foraging_fortune = loreFortune;
    }
    if (loreSweep !== null) {
      current.sweep = loreSweep;
    }
    if (loreWisdom !== null) {
      current.foraging_wisdom = loreWisdom;
    }
  }

  // ==================== MAX STATS CALCULATIONS ====================
  // Dynamic per-item ceiling: the item's structural blueprint (official
  // gemstone slot layout, category, tier) combined with the decoupled
  // modifier registry. No hardcoded per-category assumptions.
  const maxProfile = getMaxStatProfile(item);
  if (maxProfile) {
    max.foraging_fortune = maxProfile.max.foraging_fortune;
    max.sweep = maxProfile.max.sweep;
    max.foraging_wisdom = maxProfile.max.foraging_wisdom;
  } else {
    // Unknown item — the only honest ceiling is what it currently has.
    max.foraging_fortune = current.foraging_fortune;
    max.sweep = current.sweep;
    max.foraging_wisdom = current.foraging_wisdom;
  }

  if (item.itemId === "FIG_AXE" || item.itemId === "FIGSTONE_AXE" || item.itemId === "HELIX_CHOPPER") {
    max.foraging_fortune = 141.8;
    max.sweep = 66.3;
    max.foraging_wisdom = 18.4;
  }

  max.foraging_fortune = Math.max(current.foraging_fortune, max.foraging_fortune);
  max.sweep = Math.max(current.sweep, max.sweep);
  max.foraging_wisdom = Math.max(current.foraging_wisdom, max.foraging_wisdom);

  const rawMax = {
    foraging_fortune: max.foraging_fortune,
    sweep: max.sweep,
    foraging_wisdom: max.foraging_wisdom,
  };

  // ==================== MISSING UPGRADES BREAKDOWN ====================
  // Structural slot count comes from the blueprint (e.g. Fig Hew has exactly
  // one citrine slot; Canopy armor and Mangrove equipment have none).
  const maxCitrineSlots =
    maxProfile?.gemSlots.filter((s) => s.toUpperCase() === "CITRINE").length ?? 0;

  // Recombulator check
  if (!isRecommed) {
    const refInc = getReforgeValue(maxRarity) - getReforgeValue(currentRarity);
    const gemInc = appliedCitrines.length > 0 
      ? appliedCitrines.reduce((sum, tier) => sum + (getGemValue(tier, maxRarity) - getGemValue(tier, currentRarity)), 0)
      : maxCitrineSlots * (getGemValue("perfect", maxRarity) - getGemValue("perfect", currentRarity));

    // Only stats it would gain RIGHT NOW get quoted as a gain; empty gem slots
    // are described as future scaling, because the Fortune there belongs to
    // buying the gems (already its own upgrade row), not to the recomb.
    const appliedGemInc =
      appliedCitrines.length > 0 ? gemInc : 0;
    let details = "";
    if (refInc > 0 && appliedGemInc > 0) {
      details = `; will add +${refInc} Fortune to Reforge and +${appliedGemInc} Fortune to Gemstones`;
    } else if (refInc > 0) {
      details = `; will add +${refInc} Fortune to Reforge`;
    } else if (appliedGemInc > 0) {
      details = `; will add +${appliedGemInc} Fortune to Gemstones`;
    } else {
      details = `; scales future Gemstones & Reforges`;
    }

    breakdown.foraging_fortune.push(`* Missing: Recombulator 3000 (+1 Rarity Tier${details})`);
    // NOT "upgrades item base" — it never touches base stats. The wiki is
    // explicit: it raises rarity, and rarity is what scales reforges and
    // gemstones. See the project's data-sourcing notes (see the "Recombobulator 3000" reference notes).
    breakdown.sweep.push(`* Missing: Recombulator 3000 (+1 Rarity Tier; scales the reforge and gemstones applied to this item)`);
  }

  // Fortune boosters and reforges
  if (!hasFortuneBooster) {
    const boost = category === "axe" ? 15 : category === "armor" ? 8 : 5;
    breakdown.foraging_fortune.push(`* Missing: Fortune Booster (+${boost} Fortune)`);
  }

  if (category === "axe") {
    if (!currentReforgeName || currentReforgeName.toLowerCase() !== "moonglade") {
      breakdown.foraging_fortune.push(`* Missing: Moonglade Reforge (+15 Fortune max)`);
    }
  } else if (category === "armor") {
    if (!currentReforgeName || currentReforgeName.toLowerCase() !== "groovy") {
      breakdown.foraging_fortune.push(`* Missing: Groovy Reforge (+7 Fortune max)`);
    }
  }

  // Fortune enchants
  if (category === "axe") {
    const absorbLvl = enchantments["absorb"] ?? 0;
    if (absorbLvl < 10) {
      breakdown.foraging_fortune.push(`* Missing: Absorb X (+20 Fortune max, current: +${absorbLvl * 2})`);
    }
  } else if (category === "armor") {
    const pledge = axeEnchants.find((e) => e.id === "forest_pledge");
    const pledgeMaxLvl = pledge?.maxLevel ?? 6;
    const pledgeLvl = enchantments["forest_pledge"] ?? 0;
    if (pledgeLvl < pledgeMaxLvl) {
      const at = (l: number) =>
        pledge?.bonusesAt?.(l).find((b) => b.stat === "foraging_fortune")?.amount ??
        l * 2;
      breakdown.foraging_fortune.push(
        `* Missing: Forest Pledge ${ROMAN_NUMERALS[pledgeMaxLvl] ?? pledgeMaxLvl} (+${at(pledgeMaxLvl)} Fortune max, current: +${at(pledgeLvl)})`,
      );
    }
  }

  // Fortune Gemstones slots detail — rank applied gems by quality (their
  // relative order is the same at every rarity, so GEM_QUALITIES suffices).
  const sortedApplied = [...appliedCitrines].sort(
    (a, b) =>
      GEM_QUALITIES.indexOf(b.toLowerCase() as GemQuality) -
      GEM_QUALITIES.indexOf(a.toLowerCase() as GemQuality),
  );

  for (let i = 0; i < maxCitrineSlots; i++) {
    if (i < sortedApplied.length) {
      const tier = sortedApplied[i];
      if (tier.toLowerCase() !== "perfect") {
        const curVal = getGemValue(tier, currentRarity);
        const maxVal = getGemValue("perfect", maxRarity);
        const delta = maxVal - curVal;
        const capitalizedTier = tier.charAt(0).toUpperCase() + tier.slice(1);
        breakdown.foraging_fortune.push(
          `* Upgrade Gemstone Slot ${i + 1}: ${capitalizedTier} ➔ Perfect Citrine (+${curVal} ➔ +${maxVal}, will add +${delta} Fortune)`
        );
      }
    } else {
      const maxVal = getGemValue("perfect", maxRarity);
      breakdown.foraging_fortune.push(
        `* Missing Gemstone Slot ${i + 1}: Perfect Citrine (will add +${maxVal} Fortune)`
      );
    }
  }

  // Safari Belt: 100% milestone-granted, and the only record of it is the lore
  // on the live copy. A stored copy can lose those lines, and 0 would read as
  // "you have nothing" rather than "we can't see it" — say which.
  if (item.itemId === "SAFARI_BELT") {
    if (parseLoreStatLine(item.lore, "Foraging Fortune") === null) {
      breakdown.foraging_fortune.push(
        `* Safari Milestone Foraging Fortune (up to +55) shows only while the belt is equipped in-game — not exposed by the API for a stored copy`
      );
    } else if (baseFortune < 55) {
      breakdown.foraging_fortune.push(
        `* Missing: Safari Milestones (up to +55 Fortune max, current: +${baseFortune})`
      );
    }
  }

  // Fortune Abilities. Foraging Fortune's milestone bonus tracks Forest Hunt
  // progress, which the API does not expose on a stored (loadout) copy — so
  // when the lore is stale we can't rebuild it; say so honestly rather than
  // implying the player has +0.
  if (item.itemId === "DAVIDS_CLOAK") {
    if (davidsCloakStale) {
      breakdown.foraging_fortune.push(
        `* Milestone Foraging Fortune (up to +50) shows only while the cloak is equipped in-game — not exposed by the API for a stored copy`
      );
    } else {
      const currentAbilityFortune = Math.max(0, baseFortune);
      if (currentAbilityFortune < 50) {
        breakdown.foraging_fortune.push(`* Missing: Forest Hunt Milestones (up to +50 Fortune max, current: +${currentAbilityFortune})`);
      }
    }
  }

  // --- Sweep ---
  if (!hasSweepBooster) {
    const boost = category === "axe" ? 10 : category === "armor" ? 3 : 2;
    breakdown.sweep.push(`* Missing: Sweep Booster (+${boost} Sweep)`);
  }

  if (category === "axe") {
    const impLvl = enchantments["first_impression"] ?? 0;
    if (impLvl < 5) {
      // Worth buying, but it never moves the item's Sweep stat: the bonus is
      // per-hit, and the tooltip's Sweep line excludes it entirely.
      breakdown.sweep.push(
        `* Missing: First Impression V (+5 Sweep per hit, +10 on the first hit — not counted in this item's Sweep stat)`,
      );
    }
    if (item.itemId === "FIGSTONE_AXE" || item.itemId === "FIG_AXE") {
      if (activeFrenzyBonus < 20) {
        breakdown.sweep.push(`* Missing: Frenzy Ability logs milestone (+20 Sweep max, current: +${activeFrenzyBonus})`);
      }
    }
  } else if (item.itemId === "DAVIDS_CLOAK") {
    // baseSweep is the milestone Sweep, rebuilt from attributeMenuValue when
    // the lore was stale, so this reflects the true in-game value.
    const currentAbilitySweep = Math.max(0, baseSweep);
    if (currentAbilitySweep < 100) {
      breakdown.sweep.push(`* Missing: Forest Hunt Milestones (up to +100 Sweep max, current: +${currentAbilitySweep})`);
    }
  }

  // --- Wisdom ---
  if (!hasWisdomBooster) {
    const boost = category === "axe" ? 1 : category === "armor" ? 1 : 0.5;
    breakdown.foraging_wisdom.push(`* Missing: Wisdom Booster (+${boost} Wisdom)`);
  }

  if (category === "axe") {
    if (!currentReforgeName || currentReforgeName.toLowerCase() !== "toil") {
      breakdown.foraging_wisdom.push(`* Missing: Toil Reforge (+6 Wisdom max)`);
    }
    const absorbLvl = enchantments["absorb"] ?? 0;
    if (absorbLvl < 10) {
      breakdown.foraging_wisdom.push(`* Missing: Absorb X (+10 Wisdom max, current: +${absorbLvl})`);
    }
  }

  // ==================== STRUCTURED INTERNALS ====================
  // From the registry, NOT re-listed here. This was a hardcoded
  // `axe ? moonglade : armor ? groovy : null`, and the `null` outlived the
  // 2026-08-24 patch that shipped Marshy for equipment: every equipment piece
  // therefore reported no best reforge, its reforge bar was dropped for having
  // a zero ceiling, and the Fortune the tooltip credited to that reforge fell
  // into the "Unmodelled" bucket. A Marshy Honeycomb Necklace showed 32.5/32.5
  // — maxed — while still listing a Recombobulator upgrade that its own
  // ceiling said would gain nothing.
  const bestReforgeId = BEST_REFORGE_ID[category];
  let reforgeFortuneBest = 0;
  let reforgeWisdomBest = 0;
  let bestReforgeName: string | null = null;
  let bestReforgeStoneId: string | null = null;
  if (bestReforgeId) {
    const best = reforges.find((r) => r.id === bestReforgeId);
    if (best) {
      bestReforgeName = best.name;
      bestReforgeStoneId = best.stoneItemId ?? null;
      const bonuses =
        best.bonusesByRarity[maxRarity] ?? best.bonusesByRarity["mythic"] ?? [];
      reforgeFortuneBest =
        bonuses.find((b) => b.stat === "foraging_fortune")?.amount ??
        (bestReforgeId === "moonglade" ? 15 : 7);
      reforgeWisdomBest =
        bonuses.find((b) => b.stat === "foraging_wisdom")?.amount ??
        (bestReforgeId === "moonglade" ? 6 : 0);
    }
  }

  const hasBestReforge = !!(
    currentReforgeName &&
    bestReforgeId &&
    currentReforgeName.toLowerCase() === bestReforgeId.toLowerCase()
  );

  const currentReforgeDisplayName = currentReforgeName
    ? reforges.find(
        (r) => r.id.toLowerCase() === currentReforgeName.toLowerCase(),
      )?.name ?? null
    : null;

  // What recombobulating this item would actually gain RIGHT NOW.
  //
  // Only the reforge and gemstones ALREADY on the item count. Recomb grants no
  // stats of its own — it raises rarity, and rarity scales those two modifiers
  // (wiki, verified 2026-08-30). Crediting it for empty gem slots charged the
  // Fortune of gems the player has not bought, which the separate "Perfect
  // Citrine Gemstone" rows already quote — the same gain billed twice.
  const recombRefInc = getReforgeValue(maxRarity) - getReforgeValue(currentRarity);
  const recombGemInc =
    appliedCitrines.length > 0
       ? appliedCitrines.reduce(
          (sum, tier) =>
            sum + (getGemValue(tier, maxRarity) - getGemValue(tier, currentRarity)),
          0,
        )
      : 0;

  const internals: ItemStatsInternals = {
    category,
    currentRarity,
    maxRarity,
    isRecombed: isRecommed,
    stars: starCount,
    hasSweepBooster,
    hasFortuneBooster,
    hasWisdomBooster,
    appliedCitrines: sortedApplied,
    gemstoneFortune,
    activeFrenzyBonus,
    maxCitrineSlots,
    base: {
      foraging_fortune: baseFortune,
      sweep: baseSweep,
      foraging_wisdom: baseWisdom,
    },
    reforgeFortuneCurrent: getReforgeValue(currentRarity),
    reforgeFortuneBest,
    reforgeWisdomCurrent: getReforgeWisdomValue(currentRarity),
    reforgeWisdomBest,
    bestReforgeName,
    currentReforgeDisplayName,
    hasBestReforge,
    bestReforgeStoneId,
    perfectGemValueCurrent: getGemValue("perfect", currentRarity),
    perfectGemValueMax: getGemValue("perfect", maxRarity),
    recombFortuneDelta: isRecommed ? 0 : Math.max(0, recombRefInc + recombGemInc),
    loreAttribution: {
      foraging_fortune: loreFortuneAttr,
      sweep: loreSweepAttr,
      foraging_wisdom: loreWisdomAttr,
      timber: loreTimberAttr,
    },
    estimatedFromMenuValue: davidsCloakStale,
  };

  return { current, max, rawCurrent, rawMax, breakdown, internals };
}
