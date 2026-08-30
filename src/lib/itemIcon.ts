/**
 * Icons bundled as static assets in `public/item-icons/`. These have no
 * icon source reachable from Cloudflare's edge: Coflnet's CDN 500s them
 * (vanilla items, pet eggs) and the SkyBlock wiki blocks datacenter IPs, so
 * the proxy could only ever return the missing-texture placeholder for them.
 * Serving a committed PNG guarantees they render in production.
 */
export const BUNDLED_ICONS = new Set([
  "MUSHROOM_STEW", // Half Full perk
  "GOLDEN_AXE", // Sweep perk
  "JADE_DRAGON_EGG",
  "FIG_LOG",
  "MANGROVE_LOG",
  "HELIX_LOG",
  "ENCHANTED_HELIX_LOG",
  "HELIX_CHOPPER",
  "HELIX_ARMOR_HELMET",
  "HELIX_ARMOR_CHESTPLATE",
  "HELIX_ARMOR_LEGGINGS",
  "HELIX_ARMOR_BOOTS",
  "TORRHUS_BELT",
  "SAFARI_BELT",
  "RUBY_VEILSHROOM",
  "HONEYCOMB",
  "HONEYCOMB_NECKLACE",
  "VEILSHROOM_BRACELET",
  "PET_SLOTH",
  "SWEEP_BOOSTER",
  "COMMON_SWEEP_BOOSTER",
  "UNCOMMON_SWEEP_BOOSTER",
  "FORAGING_FORTUNE_BOOSTER",
  "COMMON_FORAGING_FORTUNE_BOOSTER",
  "UNCOMMON_FORAGING_FORTUNE_BOOSTER",
  "FORAGING_WISDOM_BOOSTER",
  "COMMON_FORAGING_WISDOM_BOOSTER",
  "UNCOMMON_FORAGING_WISDOM_BOOSTER",
  "SHARD_FIREFOX",
  "SHARD_HAWK",
  "SHARD_VULTURE",
  "SHARD_HARPY",
  "WATER_HYACINTH",
]);

/** Path to the Minecraft "missing texture" placeholder (magenta/black). */
export const MISSING_TEXTURE_URL = "/item-icons/_missing.png";

/**
 * Item ID → icon URL. Bundled IDs resolve to a committed static PNG; everything
 * else goes through our /api/item-icon proxy, which falls back across Coflnet's
 * icon CDN, SkyCrypt, and the wiki's official item renders.
 */
export function itemIconUrl(itemId: string): string {
  if (BUNDLED_ICONS.has(itemId)) return `/item-icons/${itemId}.png`;
  return `/api/item-icon/${encodeURIComponent(itemId)}`;
}

/**
 * Item IDs whose wiki file name can't be derived by title-casing the ID.
 * (The derivation heuristic: FIGSTONE_AXE → "Figstone_Splitter".)
 */
export const WIKI_NAME_OVERRIDES: Record<string, string> = {
  TREECAPITATOR_AXE: "Treecapitator",
  DAVIDS_CLOAK: "David's_Cloak",
  // API IDs verified from live NBT; display names differ:
  FIGSTONE_AXE: "Figstone_Splitter",
  FIG_AXE: "Fig_Hew",
  FIG_LOG: "Stripped_Spruce_Log",
  ENCHANTED_FIG_LOG: "Enchanted_Stripped_Spruce_Log",
  MANGROVE_LOG: "Mangrove_Log",
  ENCHANTED_MANGROVE_LOG: "Enchanted_Mangrove_Log",
  HELIX_ARMOR_HELMET: "Helix_Helmet",
  HELIX_ARMOR_CHESTPLATE: "Helix_Chestplate",
  HELIX_ARMOR_LEGGINGS: "Helix_Leggings",
  HELIX_ARMOR_BOOTS: "Helix_Boots",
  PARK_HELMET: "Park_Helmet",
  PARK_CHESTPLATE: "Park_Chestplate",
  PARK_LEGGINGS: "Park_Pants",
  PARK_BOOTS: "Park_Boots",
  MANGROVE_VINE: "Moonglade_Belt",
  COMMON_SWEEP_BOOSTER: "Sweep_Booster",
  UNCOMMON_SWEEP_BOOSTER: "Sweep_Booster",
  COMMON_FORAGING_FORTUNE_BOOSTER: "Fortune_Booster",
  UNCOMMON_FORAGING_FORTUNE_BOOSTER: "Fortune_Booster",
  COMMON_FORAGING_WISDOM_BOOSTER: "Wisdom_Booster",
  UNCOMMON_FORAGING_WISDOM_BOOSTER: "Wisdom_Booster",
  SWEEP_BOOSTER: "Sweep_Booster",
  FORAGING_FORTUNE_BOOSTER: "Fortune_Booster",
  FORAGING_WISDOM_BOOSTER: "Wisdom_Booster",
  SHARD_FIREFOX: "Firefox_Shard",
  SHARD_HAWK: "Hawk_Shard",
  SHARD_VULTURE: "Vulture_Shard",
  SHARD_HARPY: "Harpy_Shard",
  LOG: "Oak_Log",
  "LOG:1": "Spruce_Log",
  "LOG:2": "Birch_Log",
  "LOG:3": "Jungle_Log",
  LOG_2: "Acacia_Log",
  "LOG_2:1": "Dark_Oak_Log",
};

const SMALL_WORDS = new Set(["OF", "THE", "AND"]);

const RARITY_SUFFIX = /_(COMMON|UNCOMMON|RARE|EPIC|LEGENDARY|MYTHIC)$/;

function titleCase(id: string): string {
  return id
    .split(/[_:]/)
    .filter(Boolean)
    .map((w, i) =>
      i > 0 && SMALL_WORDS.has(w)
        ? w.toLowerCase()
        : w.charAt(0) + w.slice(1).toLowerCase(),
    )
    .join("_");
}

/** FIGSTONE_AXE → Figstone_Splitter (wiki file-name convention). */
export function wikiFileName(itemId: string): string {
  const override = WIKI_NAME_OVERRIDES[itemId];
  if (override) return override;
  // PET_ITEM_FORAGING_SKILL_BOOST_COMMON → Foraging_Skill_Boost
  if (itemId.startsWith("PET_ITEM_")) {
    return titleCase(itemId.slice("PET_ITEM_".length).replace(RARITY_SUFFIX, ""));
  }
  // PET_JADE_DRAGON → Jade_Dragon_Pet (wiki names pet files "<Name>_Pet")
  if (itemId.startsWith("PET_")) {
    return `${titleCase(itemId.slice("PET_".length))}_Pet`;
  }
  return titleCase(itemId);
}
