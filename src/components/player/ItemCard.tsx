import type { McItem } from "@/lib/hypixel/nbt";
import McText from "./McText";
import ItemIcon from "@/components/ui/ItemIcon";
import { stripMcCodes } from "@/lib/mc";
import { getItemStats } from "@/lib/calc/itemStats";
import { buildItemPanel } from "@/lib/engine/itemUpgrades";
import { fmtDecimal } from "@/lib/format";
import { getPrices } from "@/lib/prices/priceService";
import ItemPanelBody from "./ItemPanelBody";
import { STAT_META } from "./statMeta";

/** Item card: mini stat bars in the row; expands into an elitebot-style
 *  detail panel — completion cost, per-category bars, priced upgrades. */
export default async function ItemCard({
  item,
  badge,
  highlight = false,
  previousItemName,
}: {
  item: McItem;
  /** Where the item was found (Equipped, Wardrobe, Ender Chest, …). */
  badge?: string;
  /** Best-in-slot item the player owns — pinned to the top and accented. */
  highlight?: boolean;
  /** Inferior item owned by the player that upgrades into this item. */
  previousItemName?: string;
}) {
  const { rawCurrent, rawMax, internals } = getItemStats(item);
  const isEstimated = internals?.estimatedFromMenuValue ?? false;
  const panel = await buildItemPanel(item);
  const summary = panel?.summary ?? {
    current: { ...rawCurrent, timber: 0 },
    max: { ...rawMax, timber: 0 },
  };
  // The denominator is this item's own ceiling — what the upgrades listed on
  // this card can actually reach — never the slot's best item's ceiling.
  const itemMax = summary.max;
  const hasStats =
    itemMax.sweep > 0 ||
    itemMax.foraging_fortune > 0 ||
    itemMax.foraging_wisdom > 0 ||
    itemMax.timber > 0;

  const isUnowned = badge === "Unowned";

  const miniBars = [
    {
      stat: "fortune" as const,
      cur: isUnowned ? itemMax.foraging_fortune : summary.current.foraging_fortune,
      max: itemMax.foraging_fortune,
    },
    {
      stat: "sweep" as const,
      cur: isUnowned ? itemMax.sweep : summary.current.sweep,
      max: itemMax.sweep,
    },
    {
      stat: "timber" as const,
      cur: isUnowned ? itemMax.timber : summary.current.timber,
      max: itemMax.timber,
    },
    {
      stat: "wisdom" as const,
      cur: isUnowned ? itemMax.foraging_wisdom : summary.current.foraging_wisdom,
      max: itemMax.foraging_wisdom,
    },
  ].filter((b) => b.max > 0);

  let itemPrice: number | null = null;
  let priceSource: string = "";
  if (isUnowned) {
    try {
      const priceLookup = await getPrices([item.itemId]);
      const res = priceLookup[item.itemId];
      if (res && res.coins !== null) {
        itemPrice = res.coins;
        priceSource = res.source;
      }
    } catch {
      // fallback
    }
  }

  const maxedTotalCost = itemPrice !== null ? itemPrice + (panel?.completionCost ?? 0) : null;

  return (
    <details className={`bg-glade border rounded-lg overflow-hidden ${
      isUnowned
        ? "border-thicket opacity-50 grayscale hover:grayscale-0 hover:opacity-100 transition-all duration-300"
        : isEstimated
          ? "border-red-500"
          : highlight
            ? "border-canopy"
            : "border-thicket"
    }`}>
      <summary className="px-4 py-2.5 cursor-pointer list-none text-sm hover:bg-moss transition-colors flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0 sm:flex-1 sm:basis-64">
          <ItemIcon itemId={item.itemId} size={24} alt={stripMcCodes(item.name)} />
          <span className="truncate font-medium" title={stripMcCodes(item.name)}>
            <McText text={item.name} />
          </span>
          {item.count > 1 && (
            <span className="text-fog text-xs font-semibold shrink-0">
              ×{item.count}
            </span>
          )}
          {isUnowned && (
            <span className="shrink-0 text-[10px] font-semibold uppercase tracking-wider rounded px-1.5 py-0.5 border text-canopy border-canopy/40 bg-canopy/10 select-none font-mono">
              {previousItemName ? `Upgrade from ${previousItemName}` : "unowned"}
            </span>
          )}
          {highlight && !isUnowned && (
            <span
              className="shrink-0 text-canopy text-sm leading-none select-none"
              title="Best in slot"
            >
              ★
            </span>
          )}
          {isEstimated && (
            <span
              className="shrink-0 text-[10px] font-semibold uppercase tracking-wider rounded px-1.5 py-0.5 border text-red-400 border-red-500/50 bg-red-500/10 select-none font-mono"
              title="Stats estimated — equip the cloak in-game for exact values"
            >
              estimated
            </span>
          )}
        </div>
        {hasStats && (
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-fog select-none shrink-0 sm:ml-auto">
            {miniBars.map((b) => {
              const done = b.cur >= b.max;
              return (
                <div key={b.stat} className="flex items-center gap-1">
                  <span className={`mc-symbols text-xs ${STAT_META[b.stat].text}`}>
                    {STAT_META[b.stat].symbol}
                  </span>
                  <span className="tabular-nums font-mono whitespace-nowrap">
                    <span className={done ? STAT_META[b.stat].text : "text-bone"}>
                      {fmtDecimal(b.cur, 1)}
                    </span>
                    <span className="text-fog/60">/{fmtDecimal(b.max, 1)}</span>
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </summary>

      <ItemPanelBody
        panel={panel}
        itemId={item.itemId}
        itemName={item.name}
        lore={item.lore}
        isUnowned={isUnowned}
        isEstimated={isEstimated}
        maxedTotalCost={maxedTotalCost}
        itemPrice={itemPrice}
        priceSource={priceSource}
        previousItemName={previousItemName}
      />
    </details>
  );
}
