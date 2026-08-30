import type { Metadata } from "next";
import Link from "next/link";
import {
  CATEGORY_LABELS,
  guides,
  type GuideCategory,
  type GuideMetadata,
} from "@/content/guides";

export const metadata: Metadata = {
  title: "Guides",
  description:
    "Practical Hypixel SkyBlock foraging guides: Galatea progression, tree chop order, gear, and Heart of the Forest priorities.",
};

export default async function GuidesPage() {
  const loaded = await Promise.all(
    guides.map(async (g) => ({
      slug: g.slug,
      meta: (await g.load()).metadata,
    })),
  );

  const byCategory = new Map<GuideCategory, { slug: string; meta: GuideMetadata }[]>();
  for (const g of loaded) {
    const list = byCategory.get(g.meta.category) ?? [];
    list.push(g);
    byCategory.set(g.meta.category, list);
  }

  return (
    <div>
      <h1 className="font-pixel text-4xl text-canopy mb-2">Guides</h1>
      <p className="text-xs text-fog italic mb-6">
        Disclaimer: The guides below represent personal opinions and strategies. Please do not flame me.
      </p>
      <div className="space-y-8">
        {Array.from(byCategory.entries()).map(([category, entries]) => (
          <section key={category}>
            <h2 className="text-sm uppercase tracking-wider text-fog mb-3">
              {CATEGORY_LABELS[category]}
            </h2>
            <div className="grid sm:grid-cols-2 gap-4">
              {entries
                .sort((a, b) => a.meta.order - b.meta.order)
                .map(({ slug, meta }) => (
                  <Link
                    key={slug}
                    href={`/guides/${slug}`}
                    className="group bg-moss border border-thicket rounded-xl p-5 hover:border-canopy transition-colors"
                  >
                    <h3 className="font-pixel text-2xl group-hover:text-canopy transition-colors mb-1">
                      {meta.title}
                    </h3>
                    <p className="text-sm text-fog">{meta.description}</p>
                    <p className="text-xs text-fog mt-2">
                      updated for {meta.updatedFor}
                    </p>
                  </Link>
                ))}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}
