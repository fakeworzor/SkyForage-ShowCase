export type GuideCategory =
  | "getting-started"
  | "galatea"
  | "gear"
  | "hotf"
  | "hunting";

export const CATEGORY_LABELS: Record<GuideCategory, string> = {
  "getting-started": "Getting Started",
  galatea: "Galatea & Moonglade Marsh",
  gear: "Gear Progression",
  hotf: "Heart of the Forest",
  hunting: "Attributes & Shards",
};

export interface GuideMetadata {
  title: string;
  description: string;
  category: GuideCategory;
  /** SkyBlock game version this guide was last checked against. */
  updatedFor: string;
  order: number;
}

export interface GuideModule {
  metadata: GuideMetadata;
  default: React.ComponentType;
}

export interface GuideEntry {
  slug: string;
  load: () => Promise<GuideModule>;
}

// MDX modules are typed by @types/mdx, which doesn't know about our exported
// `metadata`; the shape is enforced at build time by the guides page itself.
const mdx = (loader: () => Promise<unknown>) =>
  loader as () => Promise<GuideModule>;

/** A guide that isn't registered here doesn't exist — see the /new-guide skill. */
export const guides: GuideEntry[] = [
  { slug: "getting-started", load: mdx(() => import("./getting-started.mdx")) },
  { slug: "galatea-progression", load: mdx(() => import("./galatea-progression.mdx")) },
  { slug: "gear-upgrades", load: mdx(() => import("./gear-upgrades.mdx")) },
  { slug: "torrhus-canyon", load: mdx(() => import("./torrhus-canyon.mdx")) },
  { slug: "tree-styles", load: mdx(() => import("./tree-styles.mdx")) },
  { slug: "hotf-priorities", load: mdx(() => import("./hotf-priorities.mdx")) },
];

export const guideBySlug = (slug: string) =>
  guides.find((g) => g.slug === slug);
