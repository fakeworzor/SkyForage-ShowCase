import skills from "./generated/skills.json";

export interface SkillLevelRow {
  level: number;
  totalExpRequired: number;
  unlocks: string[];
}

export const FORAGING_MAX_LEVEL: number = skills.FORAGING.maxLevel;
export const HUNTING_MAX_LEVEL: number = skills.HUNTING.maxLevel;

export const foragingLevels: SkillLevelRow[] = skills.FORAGING.levels;
export const huntingLevels: SkillLevelRow[] = skills.HUNTING.levels;

export const FORAGING_MAX_XP: number =
  foragingLevels[foragingLevels.length - 1].totalExpRequired;

/** Level (integer) reached at `totalXp`, plus progress into the next level. Cap defaults to table max. */
export function skillLevelFromXp(
  levels: SkillLevelRow[],
  totalXp: number,
  maxAllowedLevel?: number,
): {
  level: number;
  currentLevelXp: number;
  nextLevelXp: number | null; // XP still needed for next level; null at cap
  progress: number; // 0..1 into next level; 1 at cap
} {
  let level = 0;
  let prevTotal = 0;
  const cap = maxAllowedLevel ?? levels[levels.length - 1].level;

  for (const row of levels) {
    if (row.level > cap) break;
    if (totalXp >= row.totalExpRequired) {
      level = row.level;
      prevTotal = row.totalExpRequired;
      if (level === cap) {
        return {
          level: cap,
          currentLevelXp: 0,
          nextLevelXp: null,
          progress: 1,
        };
      }
    } else {
      const span = row.totalExpRequired - prevTotal;
      const into = totalXp - prevTotal;
      return {
        level,
        currentLevelXp: into,
        nextLevelXp: span - into,
        progress: span > 0 ? into / span : 0,
      };
    }
  }
  return { level: Math.min(level, cap), currentLevelXp: 0, nextLevelXp: null, progress: 1 };
}

/** Total XP needed to go from `fromXp` to reach `targetLevel`. */
export function xpToLevel(
  levels: SkillLevelRow[],
  fromXp: number,
  targetLevel: number,
): number {
  const row = levels.find((r) => r.level === targetLevel);
  if (!row) return 0;
  return Math.max(0, row.totalExpRequired - fromXp);
}
