import petLoreData from "@/data/generated/petLore.json";

/**
 * Renders the exact in-game pet tooltip from NEU's templates: lore lines with
 * {LVL}, {STAT_NAME} and {N} placeholders, interpolated linearly between the
 * level-1 and level-100 values (or the pet's stats_levelling_curve range,
 * e.g. Jade Dragon scales its stats over levels 101-200 after hatching).
 */

interface LevelNums {
  otherNums: number[];
  statNums: Record<string, number>;
}
interface PetNums {
  "1": LevelNums;
  "100": LevelNums;
  stats_levelling_curve?: string; // "min:max:type"
}
interface Template {
  displayname: string;
  lore: string[];
}

const templates = petLoreData.templates as Record<
  string,
  Record<string, Template>
>;
const nums = petLoreData.nums as Record<string, Record<string, PetNums>>;

/** Format like the game: up to 2 decimals, no trailing zeros. */
function fmtNum(n: number): string {
  return (Math.round(n * 100) / 100).toString();
}

function lerp(a: number, b: number, f: number): number {
  return a + (b - a) * f;
}

export function renderPetLore(
  petType: string,
  tier: string,
  level: number,
): { title: string; lore: string[] } | null {
  const type = petType.toUpperCase();
  const rarity = tier.toUpperCase();
  const template = templates[type]?.[rarity];
  if (!template) return null;

  const n = nums[type]?.[rarity];
  let fraction = 0;
  if (n) {
    let min = 1;
    let max = 100;
    if (n.stats_levelling_curve) {
      const [a, b] = n.stats_levelling_curve.split(":");
      min = Number(a) || 1;
      max = Number(b) || 100;
    }
    fraction = max > min ? Math.min(1, Math.max(0, (level - min) / (max - min))) : 0;
  }

  const substitute = (line: string): string =>
    line.replace(/\{([A-Z0-9_]+)\}/g, (match, key: string) => {
      if (key === "LVL") return String(level);
      if (!n) return match;
      if (/^\d+$/.test(key)) {
        const idx = Number(key);
        const a = n["1"].otherNums[idx];
        const b = n["100"].otherNums[idx];
        return a !== undefined && b !== undefined
          ? fmtNum(lerp(a, b, fraction))
          : match;
      }
      const a = n["1"].statNums[key];
      const b = n["100"].statNums[key];
      return a !== undefined && b !== undefined
        ? fmtNum(lerp(a, b, fraction))
        : match;
    });

  return {
    title: substitute(template.displayname),
    lore: template.lore.map(substitute),
  };
}
