import { BrandMark } from "@/components/ui/icons";

const TABS = [
  { slug: "", label: "Overview" },
  { slug: "gear", label: "Foraging" },
  { slug: "hotf", label: "HOTF" },
  { slug: "collections", label: "Collections" },
  { slug: "upgrades", label: "Upgrades" },
];

export default function PlayerLoading() {
  return (
    <div className="w-full max-w-6xl mx-auto animate-in fade-in duration-200">
      {/* Header Container - 1:1 match with PlayerHeader */}
      <div className="space-y-6 mb-8">
        <div className="relative overflow-hidden bg-moss border border-thicket rounded-2xl p-6 shadow-xl flex flex-col md:flex-row md:items-center justify-between gap-6">
          {/* Subtle decorative color glow */}
          <div className="absolute -top-12 -left-12 w-48 h-48 bg-canopy/5 rounded-full blur-3xl pointer-events-none" />

          <div className="flex items-center gap-5 relative z-10">
            {/* Branded Leaf Emblem Tile */}
            <div className="relative group shrink-0">
              <div className="absolute -inset-0.5 bg-gradient-to-r from-canopy to-sap rounded-xl blur-sm opacity-40 animate-pulse" />
              <div className="relative w-[64px] h-[64px] rounded-xl border border-thicket/80 bg-glade shadow-md flex items-center justify-center p-2 shrink-0">
                <BrandMark className="w-9 h-9 animate-pulse" />
              </div>
            </div>

            <div>
              <div className="flex items-center gap-3 mb-2">
                <div className="w-44 h-8 rounded-lg bg-glade/80 border border-thicket/40 animate-pulse" />
                <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider bg-canopy/10 border border-canopy/30 text-canopy flex items-center gap-1.5 shrink-0">
                  <span className="w-1.5 h-1.5 rounded-full bg-canopy animate-ping" />
                  Hypixel Sync
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2 text-xs">
                <div className="w-24 h-6 rounded-md bg-canopy/10 border border-canopy/20 animate-pulse" />
                <div className="w-24 h-6 rounded-md bg-sap/10 border border-sap/20 animate-pulse" />
                <div className="w-20 h-6 rounded-md bg-glade/40 border border-thicket/50 animate-pulse" />
              </div>
            </div>
          </div>

          {/* Header Actions Skeleton */}
          <div className="relative z-10 flex flex-col items-start md:items-end gap-3 shrink-0">
            <div className="w-32 h-7 rounded-lg bg-glade/40 border border-thicket/60 animate-pulse" />
            <div className="w-28 h-8 rounded-lg bg-glade/30 border border-thicket animate-pulse" />
          </div>
        </div>

        {/* Tabs Navigation - 1:1 match with real tabs */}
        <nav className="flex flex-wrap gap-2 border-b border-thicket/60 pb-3 select-none">
          {TABS.map((tab, i) => (
            <div
              key={tab.label}
              className={`px-4 py-2 text-xs font-semibold rounded-lg uppercase tracking-wider border transition-all ${
                i === 0
                  ? "bg-canopy/10 border-canopy/40 text-canopy shadow-sm"
                  : "bg-moss/40 border-thicket/60 text-fog/40"
              }`}
            >
              {tab.label}
            </div>
          ))}
        </nav>
      </div>

      {/* Overview Tab Content Skeleton - 1:1 match with real Overview tab */}
      <div className="space-y-6">
        {/* Long Horizontal Box 1: Foraging Skill Progress */}
        <div className="bg-moss border border-thicket rounded-xl p-5 shadow-lg space-y-3">
          <div className="flex items-baseline justify-between">
            <div className="w-24 h-4 bg-glade/60 rounded animate-pulse" />
            <div className="w-32 h-4 bg-glade/40 rounded animate-pulse" />
          </div>
          <div className="flex items-center gap-4">
            <div className="w-24 h-12 rounded bg-canopy/15 border border-canopy/30 animate-pulse shrink-0" />
            <div className="flex-1 space-y-2">
              <div className="h-3 bg-glade rounded-full overflow-hidden border border-thicket animate-pulse" />
              <div className="w-48 h-3 bg-glade/40 rounded animate-pulse" />
            </div>
          </div>
        </div>

        {/* Long Horizontal Box 2: Foraging Progression Weight */}
        <div className="bg-moss border border-thicket rounded-xl p-5 shadow-lg space-y-3">
          <div className="flex items-baseline justify-between">
            <div className="space-y-1">
              <div className="w-48 h-4 bg-glade/60 rounded animate-pulse" />
              <div className="w-40 h-3 bg-glade/30 rounded animate-pulse" />
            </div>
            <div className="w-28 h-8 rounded bg-whisper/15 border border-whisper/30 animate-pulse" />
          </div>
          <div className="h-3 bg-glade rounded-full overflow-hidden border border-thicket animate-pulse" />
          <div className="flex justify-between items-center">
            <div className="w-36 h-3 bg-glade/40 rounded animate-pulse" />
            <div className="w-12 h-3 bg-whisper/20 rounded animate-pulse" />
          </div>
        </div>

        {/* 4-Column Grid: Foraging Fortune, Sweep, Timber, Hunter Fortune Stat Breakdown */}
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4 items-start">
          <div className="bg-moss border border-thicket rounded-xl p-5 h-64 space-y-3">
            <div className="w-32 h-5 bg-glade/60 rounded animate-pulse" />
            <div className="w-20 h-8 bg-canopy/20 rounded animate-pulse" />
            <div className="space-y-2 pt-2 border-t border-thicket/50">
              <div className="h-4 bg-glade/30 rounded animate-pulse" />
              <div className="h-4 bg-glade/30 rounded animate-pulse" />
              <div className="h-4 bg-glade/30 rounded animate-pulse" />
            </div>
          </div>
          <div className="bg-moss border border-thicket rounded-xl p-5 h-64 space-y-3">
            <div className="w-24 h-5 bg-glade/60 rounded animate-pulse" />
            <div className="w-20 h-8 bg-canopy/20 rounded animate-pulse" />
            <div className="space-y-2 pt-2 border-t border-thicket/50">
              <div className="h-4 bg-glade/30 rounded animate-pulse" />
              <div className="h-4 bg-glade/30 rounded animate-pulse" />
              <div className="h-4 bg-glade/30 rounded animate-pulse" />
            </div>
          </div>
          <div className="bg-moss border border-thicket rounded-xl p-5 h-64 space-y-3">
            <div className="w-24 h-5 bg-glade/60 rounded animate-pulse" />
            <div className="w-20 h-8 bg-timber/20 rounded animate-pulse" />
            <div className="space-y-2 pt-2 border-t border-thicket/50">
              <div className="h-4 bg-glade/30 rounded animate-pulse" />
              <div className="h-4 bg-glade/30 rounded animate-pulse" />
              <div className="h-4 bg-glade/30 rounded animate-pulse" />
            </div>
          </div>
          <div className="bg-moss border border-thicket rounded-xl p-5 h-64 space-y-3">
            <div className="w-32 h-5 bg-glade/60 rounded animate-pulse" />
            <div className="w-20 h-8 bg-amber-400/20 rounded animate-pulse" />
            <div className="space-y-2 pt-2 border-t border-thicket/50">
              <div className="h-4 bg-glade/30 rounded animate-pulse" />
              <div className="h-4 bg-glade/30 rounded animate-pulse" />
              <div className="h-4 bg-glade/30 rounded animate-pulse" />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
