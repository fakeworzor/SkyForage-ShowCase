"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";

export const RECENT_KEY = "skyforage:recent-searches";
export const RECENT_EVENT = "skyforage:recent-updated";
const MAX_RECENT = 6;

export function loadRecent(): string[] {
  try {
    const raw = JSON.parse(localStorage.getItem(RECENT_KEY) ?? "[]");
    if (!Array.isArray(raw)) return [];
    return raw.filter((name): name is string => typeof name === "string" && /^[A-Za-z0-9_]{1,16}$/.test(name));
  } catch {
    return [];
  }
}

export function saveRecent(name: string) {
  const clean = name.trim();
  if (!/^[A-Za-z0-9_]{1,16}$/.test(clean)) return;
  try {
    const next = [clean, ...loadRecent().filter((n) => n.toLowerCase() !== clean.toLowerCase())].slice(0, MAX_RECENT);
    localStorage.setItem(RECENT_KEY, JSON.stringify(next));
    window.dispatchEvent(new Event(RECENT_EVENT));
  } catch {
    // localStorage unavailable — ignore
  }
}

export default function SearchBar({
  compact = false,
  onSearch,
}: {
  compact?: boolean;
  onSearch?: () => void;
}) {
  const router = useRouter();
  const [value, setValue] = useState("");
  const [recent, setRecent] = useState<string[]>([]);
  const [focused, setFocused] = useState(false);
  const blurTimer = useRef<number>(undefined);

  function go(name: string) {
    const clean = name.trim();
    if (!/^[A-Za-z0-9_]{1,16}$/.test(clean)) return;
    saveRecent(clean);
    setValue("");
    router.push(`/player/${encodeURIComponent(clean)}`);
    if (onSearch) onSearch();
  }

  const showRecent = focused && recent.length > 0;

  return (
    <div className="relative w-full">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          go(value);
        }}
        className="relative"
      >
        <input
          type="text"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          onFocus={() => {
            window.clearTimeout(blurTimer.current);
            setRecent(loadRecent());
            setFocused(true);
          }}
          onBlur={() => {
            blurTimer.current = window.setTimeout(() => setFocused(false), 150);
          }}
          placeholder={compact ? "Search player…" : "Enter a Minecraft username…"}
          maxLength={16}
          spellCheck={false}
          className={`w-full bg-glade/60 border border-thicket rounded-xl text-bone placeholder-fog/60 focus:outline-none focus:border-canopy focus:bg-glade/90 focus:ring-2 focus:ring-canopy/30 transition-all cursor-text ${
            compact ? "py-1.5 pl-9 pr-3 text-xs" : "py-4 pl-12 pr-28 text-base sm:text-lg rounded-2xl"
          }`}
        />
        <div
          className={`absolute top-1/2 -translate-y-1/2 text-fog/60 pointer-events-none ${
            compact ? "left-3 w-4 h-4" : "left-4 w-5 h-5 sm:w-6 sm:h-6"
          }`}
        >
          <svg fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
          </svg>
        </div>
        {!compact && (
          <button
            type="submit"
            className="absolute right-2.5 top-1/2 -translate-y-1/2 px-4 py-2 bg-canopy hover:bg-sap text-bark font-bold text-xs sm:text-sm rounded-xl transition-all cursor-pointer shadow-md flex items-center gap-1.5"
          >
            <span>Search</span>
            <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={3}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M14 5l7 7m0 0l-7 7m7-7H3" />
            </svg>
          </button>
        )}
      </form>
      {showRecent && (
        <div className="absolute top-full left-0 right-0 mt-2 w-full bg-glade border border-thicket rounded-lg overflow-hidden shadow-2xl z-50 animate-in fade-in slide-in-from-top-1 duration-150">
          <p className="px-3 pt-2.5 pb-1.5 text-[9px] font-bold uppercase tracking-wider text-fog/50">
            Recent Searches
          </p>
          <div className="py-1">
            {recent.map((name) => (
              <button
                key={name}
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => go(name)}
                className="flex items-center gap-2.5 w-full text-left px-3 py-2 text-xs text-bone hover:bg-canopy/10 hover:text-canopy transition-all cursor-pointer"
              >
                <svg className="w-3.5 h-3.5 opacity-60" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
                <span className="font-medium">{name}</span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
