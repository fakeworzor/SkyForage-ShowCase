import type { Metadata } from "next";
import SweepCalculator from "@/components/calculators/SweepCalculator";

export const metadata: Metadata = {
  title: "Sweep Breakpoint Calculator",
  description:
    "How many logs per chop your Sweep gets against each Hypixel SkyBlock tree's Toughness, and the next Sweep breakpoints to aim for.",
};

export default function SweepPage() {
  return (
    <div>
      <h1 className="font-pixel text-4xl text-canopy mb-2">
        Sweep Breakpoints
      </h1>
      <p className="text-fog text-sm mb-6 max-w-2xl">
        Sweep determines how many logs you cut per chop. Trees on Galatea have
        Toughness that resists it — pick a tree to see your logs per chop and
        the next breakpoints worth gearing for.
      </p>
      <SweepCalculator />
    </div>
  );
}
