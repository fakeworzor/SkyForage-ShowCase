"use client";

import { useState, useEffect, type ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import SearchBar, { loadRecent, RECENT_EVENT } from "@/components/search/SearchBar";
import { BrandMark } from "@/components/ui/icons";

interface SidebarLayoutProps {
  children: ReactNode;
}

export default function SidebarLayout({ children }: SidebarLayoutProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [recent, setRecent] = useState<string[]>([]);
  const pathname = usePathname();

  useEffect(() => {
    const handleUpdate = () => {
      setRecent(loadRecent());
    };
    handleUpdate();
    window.addEventListener(RECENT_EVENT, handleUpdate);
    return () => window.removeEventListener(RECENT_EVENT, handleUpdate);
  }, []);

  const navItems = [
    {
      label: "Dashboard",
      href: "/",
      icon: (
        <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6" />
        </svg>
      ),
    },
    {
      label: "Guides",
      href: "/guides",
      icon: (
        <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253" />
        </svg>
      ),
    },
  ];

  const sidebarContent = (
    <div className="flex flex-col h-full bg-moss border-r border-thicket text-bone">
      {/* Branding */}
      <div className="flex items-center gap-3 px-6 h-16 border-b border-thicket shrink-0">
        <BrandMark className="w-7 h-7 shrink-0" />
        <Link
          href="/" 
          onClick={() => setIsOpen(false)}
          className="font-pixel text-2xl tracking-wider text-canopy hover:opacity-90 transition-opacity"
        >
          SKYFORAGE
        </Link>
      </div>

      {/* Search Input Area */}
      <div className="p-4 border-b border-thicket shrink-0">
        <SearchBar compact onSearch={() => setIsOpen(false)} />
      </div>

      {/* Navigation Links */}
      <div className="flex-1 overflow-y-auto px-4 py-6 space-y-7">
        {/* Core Nav */}
        <div className="space-y-1">
          {navItems.map((item) => {
            const isActive = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setIsOpen(false)}
                className={`flex items-center gap-3 px-3 py-2 text-sm rounded-lg font-medium transition-all ${
                  isActive
                    ? "bg-canopy/10 text-canopy border-l-2 border-canopy pl-2.5"
                    : "text-fog hover:text-bone hover:bg-glade"
                }`}
              >
                {item.icon}
                <span>{item.label}</span>
              </Link>
            );
          })}
        </div>

        {/* Recent Searches Group */}
        <div>
          <p className="px-3 mb-2 text-xs font-semibold uppercase tracking-wider text-fog/60">
            Recent Searches
          </p>
          {recent.length === 0 ? (
            <p className="px-3 py-1 text-xs text-fog/50 italic">No recent searches</p>
          ) : (
            <div className="space-y-1">
              {recent.map((name) => {
                const playerHref = `/player/${encodeURIComponent(name)}`;
                const isActive = pathname.startsWith(`/player/${encodeURIComponent(name)}`);
                return (
                  <Link
                    key={name}
                    href={playerHref}
                    onClick={() => setIsOpen(false)}
                    className={`flex items-center gap-2.5 px-3 py-2 text-sm rounded-lg transition-all ${
                      isActive
                        ? "bg-canopy/10 text-canopy border-l-2 border-canopy pl-2.5"
                        : "text-fog hover:text-bone hover:bg-glade"
                    }`}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={`https://mc-heads.net/avatar/${encodeURIComponent(name)}/24`}
                      alt={name}
                      width={20}
                      height={20}
                      className="w-5 h-5 rounded border border-thicket shrink-0 bg-glade object-contain"
                      onError={(e) => {
                        e.currentTarget.style.display = "none";
                      }}
                    />
                    <span className="font-medium truncate">{name}</span>
                  </Link>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Footer Info */}
      <div className="p-4 border-t border-thicket bg-bark/40 text-[10px] text-fog/60 leading-normal space-y-1.5 shrink-0">
        <p>SkyForage is not affiliated with Hypixel Inc. or Mojang.</p>
        <p className="italic">Disclaimer: This website is unofficial. I can make mistakes.</p>
        <p className="pt-0.5">
          <Link href="/privacy-policy" className="text-canopy hover:underline">
            Privacy Policy
          </Link>
        </p>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex flex-col md:flex-row bg-bark text-bone">
      {/* Desktop Sidebar (hidden on mobile) */}
      <aside className="hidden md:block w-64 xl:w-72 h-screen sticky top-0 shrink-0 select-none">
        {sidebarContent}
      </aside>

      {/* Mobile Top Header */}
      <header className="md:hidden flex items-center justify-between px-4 h-16 border-b border-thicket bg-moss/90 backdrop-blur sticky top-0 z-40 select-none">
        <div className="flex items-center gap-2">
          <button
            onClick={() => setIsOpen(!isOpen)}
            className="p-1.5 rounded-lg border border-thicket text-fog hover:text-bone hover:bg-glade transition-colors focus:outline-none"
            aria-label="Toggle navigation drawer"
          >
            <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M4 6h16M4 12h16M4 18h16" />
            </svg>
          </button>
          <BrandMark className="w-6 h-6 shrink-0" />
          <Link href="/" onClick={() => setIsOpen(false)} className="font-pixel text-xl tracking-wider text-canopy">
            SKYFORAGE
          </Link>
        </div>
        <div className="w-36">
          <SearchBar compact onSearch={() => setIsOpen(false)} />
        </div>
      </header>

      {/* Mobile Sidebar Overlay Drawer */}
      {isOpen && (
        <div className="md:hidden fixed inset-0 z-50 flex">
          {/* Backdrop overlay */}
          <div
            onClick={() => setIsOpen(false)}
            className="fixed inset-0 bg-black/60 backdrop-blur-xs transition-opacity"
            aria-hidden="true"
          />
          {/* Drawer Container */}
          <div className="relative w-64 max-w-xs h-full flex flex-col transform shadow-2xl transition-transform duration-300">
            {/* Close Button Inside Drawer */}
            <button
              onClick={() => setIsOpen(false)}
              className="absolute top-4 right-4 p-1.5 rounded-lg border border-thicket text-fog hover:text-bone hover:bg-glade transition-colors focus:outline-none z-10"
              aria-label="Close navigation drawer"
            >
              <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
            <div className="h-full flex-1">
              {sidebarContent}
            </div>
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <main className="flex-1 min-h-[calc(100vh-4rem)] md:min-h-screen flex flex-col">
        <div className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
          {children}
        </div>
      </main>
    </div>
  );
}
