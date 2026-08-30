import type { Sourced } from "@/lib/types/stats";

export interface TreePart {
  name: string;
  /** 0 = legacy tree with no Toughness mechanic (Sweep applies directly). */
  toughness: number;
}

export interface Tree extends Sourced {
  id: string;
  name: string;
  island: "the_park" | "galatea";
  /** Correct chop order ("Style"). Cutting out of order is penalized on Galatea. */
  style?: string;
  parts: TreePart[];
  logItemId: string;
  /** Bazaar product ID of the enchanted form (verified against live bazaar). */
  enchantedLogItemId: string;
  /** Key into generated/collections.json FORAGING items. */
  collectionId: string;
  hasTreeGift: boolean;
}

const WIKI_SWEEP = "https://hypixelskyblock.minecraft.wiki/w/Sweep";
const WIKI_GALATEA = "https://hypixelskyblock.minecraft.wiki/w/Galatea";
const WIKI_FIG_TREE = "https://hypixelskyblock.minecraft.wiki/w/Fig_Tree";
const WIKI_HELIX_TREE = "https://hypixelskyblock.minecraft.wiki/w/Helix_Tree";
const VERIFIED = "2026-07-17";
/** 0.27 "Torrhus Canyon & Critter Safari", released 2026-08-04. */
const VERIFIED_027 = "2026-08-06";

const parkTree = (
  id: string,
  name: string,
  logItemId: string,
  enchantedLogItemId: string,
  collectionId: string,
): Tree => ({
  id,
  name,
  island: "the_park",
  parts: [{ name: "Tree", toughness: 0 }],
  logItemId,
  enchantedLogItemId,
  collectionId,
  hasTreeGift: false,
  sourceUrl: WIKI_SWEEP,
  verifiedAt: VERIFIED,
});

export const trees: Tree[] = [
  {
    id: "fig",
    name: "Fig Tree",
    island: "galatea",
    style: "Trunk → Branches",
    // 0.27 raised Fig toughness 7 → 10 ("Increased Fig Tree toughness from
    // 7 -> 10", patch notes 2026-08-04). The wiki publishes ONE number per
    // tree — the trunk's — so Branches at half the trunk is INFERRED from the
    // ratio this file already encoded (and which Mangrove also follows:
    // branches 25 = half of trunk 50). Not independently sourced.
    parts: [
      { name: "Trunk", toughness: 10 },
      { name: "Branches", toughness: 5 },
    ],
    logItemId: "FIG_LOG",
    enchantedLogItemId: "ENCHANTED_FIG_LOG",
    collectionId: "FIG_LOG",
    hasTreeGift: true,
    sourceUrl: WIKI_FIG_TREE,
    verifiedAt: VERIFIED_027,
  },
  {
    id: "mangrove",
    name: "Mangrove Tree",
    island: "galatea",
    style: "Branches → Trunk → Roots",
    parts: [
      { name: "Branches", toughness: 25 },
      { name: "Trunk", toughness: 50 },
      { name: "Roots", toughness: 50 },
    ],
    logItemId: "MANGROVE_LOG",
    enchantedLogItemId: "ENCHANTED_MANGROVE_LOG",
    collectionId: "MANGROVE_LOG",
    hasTreeGift: true,
    sourceUrl: WIKI_GALATEA,
    verifiedAt: VERIFIED,
  },
  {
    id: "helix",
    name: "Helix Tree",
    island: "galatea",
    // "The player starts with the Beige logs (Stripped Birch Wood) and then
    // the Red logs (Stripped Mangrove Wood)" — /w/Helix_Tree.
    style: "Beige → Red",
    // ⚠️ The wiki publishes a single toughness for this tree (150) and no
    // per-part split. Both parts therefore carry 150 rather than a guessed
    // ratio: if the Beige part is in fact softer, this OVER-states the Sweep
    // needed, which is the safe direction to be wrong in (a player following
    // it is over-geared, never under-geared). Re-verify if the wiki ever
    // publishes per-part numbers.
    parts: [
      { name: "Beige", toughness: 150 },
      { name: "Red", toughness: 150 },
    ],
    logItemId: "HELIX_LOG",
    enchantedLogItemId: "ENCHANTED_HELIX_LOG",
    collectionId: "HELIX_LOG",
    // Confirmed from live profile data: `foraging.tree_gifts.HELIX` is present
    // alongside FIG and MANGROVE (observed in a late-game profile dump, 2026-08-06).
    hasTreeGift: true,
    sourceUrl: WIKI_HELIX_TREE,
    verifiedAt: VERIFIED_027,
  },
  parkTree("oak", "Oak Tree", "LOG", "ENCHANTED_OAK_LOG", "LOG"),
  parkTree("spruce", "Spruce Tree", "LOG:1", "ENCHANTED_SPRUCE_LOG", "LOG:1"),
  parkTree("birch", "Birch Tree", "LOG:2", "ENCHANTED_BIRCH_LOG", "LOG:2"),
  parkTree("jungle", "Jungle Tree", "LOG:3", "ENCHANTED_JUNGLE_LOG", "LOG:3"),
  parkTree("acacia", "Acacia Tree", "LOG_2", "ENCHANTED_ACACIA_LOG", "LOG_2"),
  parkTree("dark_oak", "Dark Oak Tree", "LOG_2:1", "ENCHANTED_DARK_OAK_LOG", "LOG_2:1"),
];

export const treeById = (id: string) => trees.find((t) => t.id === id);
