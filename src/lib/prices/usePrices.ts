"use client";

import { useEffect, useState } from "react";

export interface ClientPrice {
  instaBuy: number | null;
  instaSell: number | null;
}

export type PriceMap = Record<string, ClientPrice | null>;

/**
 * Client hook: fetch bazaar prices for a fixed set of items, refreshed every
 * 2 minutes. Returns null map while loading, and `error` when the API is down
 * (callers should fall back to manual inputs).
 */
export function usePrices(itemIds: string[]): {
  prices: PriceMap | null;
  error: boolean;
} {
  const [prices, setPrices] = useState<PriceMap | null>(null);
  const [error, setError] = useState(false);
  const key = itemIds.join(",");

  useEffect(() => {
    if (!key) return;
    let cancelled = false;

    async function load() {
      try {
        const res = await fetch(`/api/prices?items=${encodeURIComponent(key)}`);
        if (!res.ok) throw new Error();
        const json = await res.json();
        if (!cancelled) {
          setPrices(json);
          setError(false);
        }
      } catch {
        if (!cancelled) setError(true);
      }
    }

    load();
    const timer = setInterval(load, 120_000);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [key]);

  return { prices, error };
}
