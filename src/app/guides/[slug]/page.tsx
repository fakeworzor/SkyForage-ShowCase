import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { guideBySlug, guides, CATEGORY_LABELS } from "@/content/guides";

export function generateStaticParams() {
  return guides.map((g) => ({ slug: g.slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const guide = guideBySlug(slug);
  if (!guide) return {};
  const { metadata } = await guide.load();
  return { title: metadata.title, description: metadata.description };
}

export default async function GuidePage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const guide = guideBySlug(slug);
  if (!guide) notFound();
  const { default: Content, metadata } = await guide.load();

  return (
    <article className="max-w-3xl mx-auto">
      <p className="text-xs text-fog mb-6">
        <Link href="/guides" className="text-canopy hover:underline">
          Guides
        </Link>{" "}
        / {CATEGORY_LABELS[metadata.category]} · updated for{" "}
        {metadata.updatedFor}
      </p>
      <div className="prose prose-invert prose-headings:font-pixel prose-headings:font-normal prose-h1:text-canopy prose-a:text-canopy prose-strong:text-bone prose-td:text-fog prose-th:text-bone max-w-none">
        <Content />
      </div>
    </article>
  );
}
