"use client";

import Link from "next/link";
import SearchBar from "@/components/search/SearchBar";
import { SweepIcon, ChartIcon, CoinsIcon } from "@/components/ui/icons";

const featureCards = [
  {
    title: "Sweep & Fortune Stats",
    desc: "Itemized stat totals across gear, pets, trees, and HOTF perks.",
    icon: (
      <svg className="w-4 h-4 text-canopy" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M13 10V3L4 14h7v7l9-11h-7z" />
      </svg>
    ),
  },
  {
    title: "Heart of the Forest",
    desc: "Node perk levels, whisper upgrade costs, and tree progression.",
    icon: (
      <svg className="w-4 h-4 text-sap" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M12 21v-4m0 0L7 12h3L6 8h4L12 3l2 5h4l-4 4h3l-5 5z" />
      </svg>
    ),
  },
  {
    title: "Foraging Attributes",
    desc: "Active attribute shards, level tiers, and Foraging Fortune stats.",
    icon: (
      <svg className="w-4 h-4 text-amber-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
      </svg>
    ),
  },
  {
    title: "Gear & Upgrades",
    desc: "Axe, armor, gems, reforges, and cost-per-stat calculations.",
    icon: (
      <svg className="w-4 h-4 text-coin" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M9 12l2 2 4-4M7.835 4.697a3.42 3.42 0 001.946-.806 3.42 3.42 0 014.438 0 3.42 3.42 0 001.946.806 3.42 3.42 0 013.138 3.138 3.42 3.42 0 00.806 1.946 3.42 3.42 0 010 4.438 3.42 3.42 0 00-.806 1.946 3.42 3.42 0 01-3.138 3.138 3.42 3.42 0 00-1.946.806 3.42 3.42 0 01-4.438 0 3.42 3.42 0 00-1.946-.806 3.42 3.42 0 01-3.138-3.138 3.42 3.42 0 00-.806-1.946 3.42 3.42 0 010-4.438 3.42 3.42 0 00.806-1.946 3.42 3.42 0 013.138-3.138z" />
      </svg>
    ),
  },
];

const tools = [
  {
    href: "/calculators/sweep",
    title: "Sweep Breakpoints",
    desc: "Sweep requirements per tree Toughness tier.",
    Icon: SweepIcon,
    color: "text-canopy",
  },
  {
    href: "/calculators/xp",
    title: "XP Calculator",
    desc: "XP & tree counts to target Foraging levels.",
    Icon: ChartIcon,
    color: "text-sap",
  },
  {
    href: "/calculators/profit",
    title: "Profit per Hour",
    desc: "Bazaar-based coin rate per tree type.",
    Icon: CoinsIcon,
    color: "text-coin",
  },
];

export default function Home() {
  return (
    <div className="flex flex-col items-center gap-10 pb-12 max-w-4xl mx-auto">
      {/* Primary Hero Section - Player Search */}
      <section className="w-full text-center pt-8 pb-4 flex flex-col items-center">
        <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-canopy/10 border border-canopy/30 text-canopy text-xs font-semibold uppercase tracking-wider mb-5">
          <span className="w-2 h-2 rounded-full bg-canopy animate-pulse" />
          Hypixel SkyBlock Foraging Inspector
        </div>

        <h1 className="font-pixel text-5xl sm:text-7xl text-canopy mb-4 tracking-wide">
          SKYFORAGE
        </h1>

        <p className="text-fog text-base sm:text-lg max-w-xl mb-8 leading-relaxed">
          Lookup any player&apos;s Foraging profile — view detailed Sweep &amp; Fortune totals,
          Heart of the Forest perks, Foraging attribute shards, and gear breakdowns.
        </p>

        {/* Hero Search Bar */}
        <div className="w-full max-w-2xl sm:max-w-3xl">
          <SearchBar />
        </div>
      </section>

      {/* Feature Capabilities Summary - Compact non-button informational grid */}
      <section className="w-full">
        <div className="flex items-center justify-between mb-3 px-1">
          <h2 className="text-xs font-bold uppercase tracking-wider text-fog/70">
            Player Profile Capabilities
          </h2>
          <span className="text-[11px] text-canopy font-medium">Live Hypixel API</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {featureCards.map((card) => (
            <div
              key={card.title}
              className="bg-bark/40 border border-thicket/50 rounded-lg p-3.5 cursor-default select-none flex flex-col justify-between"
            >
              <div>
                <div className="flex items-center gap-2 mb-1.5">
                  <div className="w-6 h-6 rounded bg-glade/50 border border-thicket/60 flex items-center justify-center shrink-0">
                    {card.icon}
                  </div>
                  <h3 className="text-xs font-bold text-bone/90 tracking-wide">{card.title}</h3>
                </div>
                <p className="text-[11px] text-fog/75 leading-snug">{card.desc}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Galatea Progression Guides Callout */}
      <section className="w-full bg-glade border border-thicket rounded-xl p-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <span className="px-2 py-0.5 rounded bg-sap/20 text-sap text-[10px] font-bold uppercase tracking-wider border border-sap/30">
              Galatea Guide
            </span>
            <h3 className="font-pixel text-2xl text-bone">New to Galatea?</h3>
          </div>
          <p className="text-xs sm:text-sm text-fog">
            Learn tree chop progression, Toughness breakpoints, and gear recommendations.
          </p>
        </div>
        <Link
          href="/guides"
          className="shrink-0 px-4 py-2 rounded-lg bg-canopy text-bark font-semibold text-sm hover:bg-sap transition-colors"
        >
          Read Guides &rarr;
        </Link>
      </section>

      {/* Calculators & Secondary Tools Section - Always Visible */}
      <section className="w-full border-t border-thicket/50 pt-6">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h2 className="text-sm font-semibold text-bone flex items-center gap-2">
              Calculators &amp; Tools
            </h2>
            <p className="text-xs text-fog/70">
              Breakpoints, XP levelling, and Bazaar profit estimation.
            </p>
          </div>
        </div>

        <div className="grid sm:grid-cols-3 gap-3">
          {tools.map((t) => (
            <Link
              key={t.href}
              href={t.href}
              className="bg-moss/60 border border-thicket rounded-xl p-4 hover:border-canopy/60 transition-all flex flex-col justify-between group"
            >
              <div>
                <div className="flex items-center gap-2 mb-2">
                  <t.Icon className={`w-5 h-5 ${t.color}`} />
                  <h3 className="font-pixel text-lg text-bone group-hover:text-canopy transition-colors">
                    {t.title}
                  </h3>
                </div>
                <p className="text-xs text-fog">{t.desc}</p>
              </div>
              <div className="mt-4 text-xs text-canopy font-medium flex items-center gap-1 group-hover:translate-x-0.5 transition-transform">
                <span>Open tool</span>
                <span>&rarr;</span>
              </div>
            </Link>
          ))}
        </div>
      </section>
    </div>
  );
}
