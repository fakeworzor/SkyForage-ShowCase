import {
  foragingLevels,
  skillLevelFromXp,
  xpToLevel,
  FORAGING_MAX_LEVEL,
} from "@/data/xpTable";

export interface XpPlan {
  currentLevel: number;
  targetLevel: number;
  xpNeeded: number;
  /** With `xpPerHour`, hours to reach the target. */
  hours: number | null;
}

export function planXp(
  currentTotalXp: number,
  targetLevel: number,
  xpPerHour?: number,
): XpPlan {
  const target = Math.min(Math.max(1, targetLevel), FORAGING_MAX_LEVEL);
  const { level } = skillLevelFromXp(foragingLevels, currentTotalXp);
  const xpNeeded = xpToLevel(foragingLevels, currentTotalXp, target);
  return {
    currentLevel: level,
    targetLevel: target,
    xpNeeded,
    hours: xpPerHour && xpPerHour > 0 ? xpNeeded / xpPerHour : null,
  };
}

/** Total XP for a given level, for "I am level N" input instead of raw XP. */
export function totalXpAtLevel(level: number): number {
  if (level <= 0) return 0;
  const row = foragingLevels.find((r) => r.level === level);
  return row ? row.totalExpRequired : 0;
}
