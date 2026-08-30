import type { Metadata } from "next";
import XpCalculator from "@/components/calculators/XpCalculator";

export const metadata: Metadata = {
  title: "Foraging XP Calculator",
  description:
    "How much XP to your target Foraging level in Hypixel SkyBlock, using the live official XP table (cap 54).",
};

export default function XpPage() {
  return (
    <div>
      <h1 className="font-pixel text-4xl text-canopy mb-2">XP Calculator</h1>
      <p className="text-fog text-sm mb-6 max-w-2xl">
        Exact XP remaining to any Foraging level, straight from the official
        skill table.
      </p>
      <XpCalculator />
    </div>
  );
}
