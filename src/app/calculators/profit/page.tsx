import type { Metadata } from "next";
import ProfitCalculator from "@/components/calculators/ProfitCalculator";

export const metadata: Metadata = {
  title: "Foraging Profit Calculator",
  description:
    "Coins per hour from each Hypixel SkyBlock tree, using live Bazaar prices and your Sweep and Foraging Fortune.",
};

export default function ProfitPage() {
  return (
    <div>
      <h1 className="font-pixel text-4xl text-canopy mb-2">Profit per Hour</h1>
      <p className="text-fog text-sm mb-6 max-w-2xl">
        Estimate coins per hour by tree from your Sweep, Foraging Fortune and
        chopping speed, priced live from the Bazaar.
      </p>
      <ProfitCalculator />
    </div>
  );
}
