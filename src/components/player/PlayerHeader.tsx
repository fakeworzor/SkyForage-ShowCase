"use client";

/* eslint-disable @next/next/no-img-element */
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { refreshProfile } from "@/app/actions";
import type { ProfileRef } from "@/lib/player";
import { foragingLevels, huntingLevels, skillLevelFromXp } from "@/data/xpTable";

const TABS = [
  { slug: "", label: "Overview" },
  { slug: "gear", label: "Foraging" },
  { slug: "hotf", label: "HOTF" },
  { slug: "collections", label: "Collections" },
  // Hunting tab removed 2026-08-30 pending a rebuild — see the note in
  // the player page. The Hunting LEVEL below is unaffected.
  { slug: "upgrades", label: "Upgrades" },
];

export default function PlayerHeader({
  username,
  uuid,
  profiles,
  currentProfileSlug,
  currentProfileName,
  foragingXp,
  huntingXp,
  foragingLevelCap,
  skillsShared,
  activeTab,
}: {
  username: string;
  uuid: string;
  profiles: ProfileRef[];
  currentProfileSlug: string;
  currentProfileName: string;
  foragingXp: number | null;
  huntingXp: number | null;
  foragingLevelCap?: number;
  skillsShared: boolean;
  activeTab: string;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  // With skills hidden these are null — render "?" rather than a level 0 that
  // reads as "this player has no progress".
  const foragingLevel =
    foragingXp === null ? null : skillLevelFromXp(foragingLevels, foragingXp, foragingLevelCap).level;
  const huntingLevel =
    huntingXp === null ? null : skillLevelFromXp(huntingLevels, huntingXp).level;
  const hiddenTitle =
    "Skill levels aren't shared through Hypixel's API on this profile — unknown, not zero.";
  const base = `/player/${encodeURIComponent(username)}/${currentProfileSlug}`;

  const handleRefresh = () => {
    startTransition(async () => {
      await refreshProfile();
      router.refresh();
    });
  };

  return (
    <div className="space-y-6 mb-8">
      {/* Profile Info Card */}
      <div className="relative overflow-hidden bg-moss border border-thicket rounded-2xl p-6 shadow-xl flex flex-col md:flex-row md:items-center justify-between gap-6">
        {/* Subtle decorative color glow */}
        <div className="absolute -top-12 -left-12 w-48 h-48 bg-canopy/5 rounded-full blur-3xl pointer-events-none" />

        <div className="flex items-center gap-5 relative z-10">
          <div className="relative group shrink-0">
            <div className="absolute -inset-0.5 bg-gradient-to-r from-canopy to-sap rounded-xl blur-sm opacity-20 group-hover:opacity-40 transition-opacity" />
            <img
              src={`https://mc-heads.net/avatar/${uuid}/64`}
              alt={`${username}'s head`}
              width={64}
              height={64}
              className="relative rounded-xl border border-thicket/80 bg-glade shadow-md"
            />
          </div>
          <div>
            <h1 className="font-pixel text-4xl text-bone leading-none mb-2 tracking-wide">
              {username}
            </h1>
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span
                className="px-2.5 py-1 rounded-md bg-canopy/10 text-canopy border border-canopy/20 font-semibold uppercase tracking-wider"
                title={foragingLevel === null ? hiddenTitle : undefined}
              >
                Foraging{" "}
                {foragingLevel ?? <span className="text-fog/70">?</span>}
              </span>
              <span
                className="px-2.5 py-1 rounded-md border font-semibold uppercase tracking-wider"
                style={{
                  color: "#ff55ff",
                  borderColor: "rgba(255, 85, 255, 0.2)",
                  backgroundColor: "rgba(255, 85, 255, 0.1)",
                }}
                title={huntingLevel === null ? hiddenTitle : undefined}
              >
                Hunting {huntingLevel ?? <span className="text-fog/70">?</span>}
              </span>
              <span className="text-fog bg-glade/40 border border-thicket/50 px-2 py-1 rounded-md font-mono">
                {currentProfileName}
              </span>
              {!skillsShared && (
                <span
                  className="px-2 py-1 rounded-md bg-amber-500/10 text-amber-500 border border-amber-500/30 font-semibold uppercase tracking-wider"
                  title={hiddenTitle}
                >
                  Skills API off
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Header Actions (Profile Switcher & Refresh Button) */}
        <div className="relative z-10 flex flex-col items-start md:items-end gap-3 shrink-0">
          {profiles.length > 1 && (
            <div className="flex flex-col items-start md:items-end gap-1.5">
              <span className="text-[10px] uppercase font-bold tracking-wider text-fog/60">
                Profiles
              </span>
              <nav className="flex flex-wrap items-center gap-1.5">
                {profiles.map((p) => {
                  const isActive = p.slug === currentProfileSlug;
                  return (
                    <Link
                      key={p.slug}
                      href={`/player/${encodeURIComponent(username)}/${p.slug}`}
                      prefetch={true}
                      className={`px-3 py-1.5 rounded-lg border text-xs font-medium transition-all ${
                        isActive
                          ? "bg-canopy/10 border-canopy/40 text-canopy shadow-sm"
                          : "bg-glade/30 border-thicket hover:text-bone hover:bg-glade/80 text-fog"
                      }`}
                    >
                      {p.name}
                      {p.selected && (
                        <span className="text-canopy ml-1" title="currently active in-game">
                          ●
                        </span>
                      )}
                    </Link>
                  );
                })}
              </nav>
            </div>
          )}

          <button
            onClick={handleRefresh}
            disabled={isPending}
            className={`px-3 py-1.5 rounded-lg border text-xs font-medium transition-all flex items-center gap-1.5 cursor-pointer disabled:cursor-not-allowed select-none ${
              isPending
                ? "bg-canopy/5 border-canopy/20 text-canopy/70"
                : "bg-glade/30 border-thicket hover:text-canopy hover:border-canopy/40 text-fog"
            }`}
          >
            <svg
              className={`w-3.5 h-3.5 ${isPending ? "animate-spin text-canopy" : ""}`}
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={2.5}
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M16.023 9.348h4.992v-.001M2.985 19.644v-4.992m0 0h4.992m-4.993 0l3.181 3.183a8.25 8.25 0 0013.803-3.7M4.031 9.865a8.25 8.25 0 0113.803-3.7l3.181 3.182m0-4.991v4.99"
              />
            </svg>
            {isPending ? "Updating API..." : "Refresh Data"}
          </button>
        </div>
      </div>

      {/* Tabs Navigation */}
      <nav className="flex flex-wrap gap-2 border-b border-thicket/60 pb-3 select-none">
        {TABS.map((tab) => {
          const isActive = activeTab === tab.slug;
          return (
            <Link
              key={tab.slug}
              href={tab.slug ? `${base}/${tab.slug}` : base}
              prefetch={true}
              className={`px-4 py-2 text-xs font-semibold rounded-lg uppercase tracking-wider border transition-all ${
                isActive
                  ? "bg-canopy/10 border-canopy/40 text-canopy shadow-sm"
                  : "bg-moss/40 border-thicket/60 text-fog hover:text-bone hover:bg-moss/80 hover:border-thicket"
              }`}
            >
              {tab.label}
            </Link>
          );
        })}
      </nav>
    </div>
  );
}

