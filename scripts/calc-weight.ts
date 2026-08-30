import { FORAGING_MAX_LEVEL, FORAGING_MAX_XP } from "../src/data/xpTable";
import { hotfPerks } from "../src/data/hotf";
import { foragingAttributeShards } from "../src/data/shards";

console.log("FORAGING_MAX_LEVEL:", FORAGING_MAX_LEVEL);
console.log("FORAGING_MAX_XP:", FORAGING_MAX_XP);

const totalTokens = hotfPerks.reduce((sum, p) => sum + p.maxLevel, 0);
console.log("Max HOTF Perk Tokens:", totalTokens);

const maxAttrLevels = foragingAttributeShards.length * 10;
console.log("Max Foraging Attribute Levels:", maxAttrLevels);
