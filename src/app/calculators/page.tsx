import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Calculators",
  description:
    "Foraging calculators for Hypixel SkyBlock: Sweep breakpoints, XP to level, profit per hour, and Heart of the Forest planning.",
};

const calculators = [
  {
    href: "/calculators/sweep",
    title: "Sweep Breakpoints",
    desc: "Logs per chop for your Sweep against each tree's Toughness, with the next breakpoints to aim for.",
    icon: "🪓",
  },
  {
    href: "/calculators/xp",
    title: "XP Calculator",
    desc: "XP remaining to any Foraging level (cap 54), with time estimates.",
    icon: "📈",
  },
  {
    href: "/calculators/profit",
    title: "Profit per Hour",
    desc: "Coins per hour by tree using live Bazaar prices.",
    icon: "💰",
  },

];

export default function CalculatorsPage() {
  return (
    <div>
      <h1 className="font-pixel text-4xl text-canopy mb-6">Calculators</h1>
      <div className="grid sm:grid-cols-2 gap-4">
        {calculators.map((c) => (
          <Link
            key={c.href}
            href={c.href}
            className="group bg-moss border border-thicket rounded-xl p-5 hover:border-canopy transition-colors"
          >
            <div className="flex items-center gap-3 mb-2">
              <span className="text-2xl" aria-hidden>
                {c.icon}
              </span>
              <h2 className="font-pixel text-2xl group-hover:text-canopy transition-colors">
                {c.title}
              </h2>
            </div>
            <p className="text-sm text-fog">{c.desc}</p>
          </Link>
        ))}
      </div>
    </div>
  );
}
