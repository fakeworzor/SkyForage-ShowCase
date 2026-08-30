"use client";
import { useEffect, useRef, useState } from "react";
import McText from "./McText";
import ItemIcon from "@/components/ui/ItemIcon";
import { stripMcCodes } from "@/lib/mc";
import type { ItemPanel, BarStat } from "@/lib/engine/itemUpgrades";
import { fmt, fmtAbbrev, fmtDecimal } from "@/lib/format";
import { STAT_META, STAT_GROUPS } from "./statMeta";



/** The (i) badge, styled to sit inline next to a bar label. */
function InfoBadge() {
  return (
    <span className="text-[10px] text-whisper border border-whisper/50 rounded-full w-3.5 h-3.5 inline-flex items-center justify-center shrink-0 align-middle">
      i
    </span>
  );
}

/** Bar label with a click-to-open disclosure of what feeds the stat. Uses a
 *  native <details> so it works on click/tap everywhere, renders in normal
 *  flow (no overlap/clipping like an absolute popover), and needs no JS. */
function BarLabel({
  label,
  note,
  contributors,
}: {
  label: string;
  note?: string;
  contributors?: string[];
}) {
  const hasTip = !!note || !!(contributors && contributors.length);
  if (!hasTip) {
    return <p className="text-sm text-bone mb-1.5">{label}</p>;
  }
  return (
    <details className="mb-1.5">
      <summary className="text-sm text-bone flex items-center gap-1.5 cursor-pointer list-none select-none [&::-webkit-details-marker]:hidden">
        {label}
        <InfoBadge />
      </summary>
      <div className="mt-1.5 rounded-md border border-thicket bg-bark px-2.5 py-2 text-xs text-bone">
        {contributors && contributors.length > 0 && (
          <>
            <p className="font-semibold text-fog mb-1">Contributing</p>
            {contributors.map((c, i) => (
              <p key={i} className="leading-snug">
                {c}
              </p>
            ))}
          </>
        )}
        {note && (
          <p
            className={`text-fog leading-snug ${
              contributors && contributors.length > 0
                ? "mt-1 pt-1 border-t border-thicket/60"
                : ""
            }`}
          >
            {note}
          </p>
        )}
      </div>
    </details>
  );
}

function Bar({
  label,
  info,
  contributors,
  stat,
  current,
  max,
}: {
  label: string;
  info?: string;
  contributors?: string[];
  stat: BarStat;
  current: number;
  max: number;
}) {
  const complete = current >= max;
  const pct = Math.min(100, Math.round((current / max) * 100));
  const { symbol } = STAT_META[stat];

  const colors: Record<BarStat, string> = {
    fortune: "bg-coin",
    sweep: "bg-canopy",
    timber: "bg-timber",
    wisdom: "bg-whisper",
    count: "bg-sap",
  };
  const fillClass = colors[stat] ?? "bg-canopy";

  return (
    <div>
      <BarLabel label={label} note={info} contributors={contributors} />
      <div className="h-8 rounded-md bg-black border border-thicket overflow-hidden relative">
        <div
          className={`h-full transition-all ${fillClass} ${complete ? "opacity-80" : "opacity-40"}`}
          style={{ width: `${pct}%` }}
        />
        <span className="absolute inset-0 flex items-center justify-center text-sm font-bold text-bone">
          {fmtDecimal(current, 1)} / {fmtDecimal(max, 1)}
          {symbol && <span className="ml-1.5 mc-symbols">{symbol}</span>}
        </span>
      </div>
    </div>
  );
}

/**
 * The expanded half of an item card, rendered in the browser and only once the
 * card is actually opened.
 *
 * Server-rendering it cost roughly 19KB of document per card across ~78 cards
 * — a 1.5MB page — for content nobody sees until they click. The panel data is
 * ~3.7KB of JSON, so shipping the DATA and rendering on demand is about an 18x
 * saving on the card body.
 *
 * A `<details>` cannot take an event handler from a server component, so this
 * mounts a marker, walks up to the enclosing `<details>` and listens for
 * `toggle`. Rendering stays off until the first open and stays on afterwards,
 * so re-opening is instant.
 */
export default function ItemPanelBody(props: PanelContentProps) {
  const marker = useRef<HTMLDivElement>(null);
  const [opened, setOpened] = useState(false);

  useEffect(() => {
    if (opened) return;
    const host = marker.current?.closest("details");
    if (!host) return;
    if (host.open) {
      setOpened(true);
      return;
    }
    const onToggle = () => {
      if (host.open) setOpened(true);
    };
    host.addEventListener("toggle", onToggle);
    return () => host.removeEventListener("toggle", onToggle);
  }, [opened]);

  if (!opened) return <div ref={marker} hidden />;
  return <ItemPanelContent {...props} />;
}

interface PanelContentProps {
  panel: ItemPanel | null;
  itemId: string;
  itemName: string;
  lore: string[];
  isUnowned: boolean;
  isEstimated: boolean;
  maxedTotalCost: number | null;
  itemPrice: number | null;
  priceSource: string;
  previousItemName?: string;
}

function ItemPanelContent({
  panel,
  itemId,
  itemName,
  lore,
  isUnowned,
  isEstimated,
  maxedTotalCost,
  itemPrice,
  priceSource,
  previousItemName,
}: PanelContentProps) {
  const item = { itemId, name: itemName, lore };
  return (
          <div className="border-t border-thicket/40">
            {panel ? (
              <div className="p-4 space-y-6">
                {/* Header: framed icon, name, completion cost */}
                <div className="flex items-start gap-4">
                  <div className="bg-bark border border-thicket rounded-xl p-3 shrink-0">
                    <ItemIcon itemId={item.itemId} size={72} alt="" />
                  </div>
                  <div className="flex-1 min-w-0 pt-1">
                    <p className="text-lg font-bold truncate">
                      <McText text={item.name} />
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="text-xs text-fog">
                      {isUnowned ? "Cost to Buy Maxed" : "Completion Cost"}
                    </p>
                    <p className="font-pixel text-2xl text-coin">
                      {isUnowned ? (
                        maxedTotalCost !== null ? fmt(maxedTotalCost) : "—"
                      ) : (
                        panel.completionCost > 0 ? fmt(panel.completionCost) : "—"
                      )}
                    </p>
                    {panel.hasUnpriced && (
                      <p className="text-[10px] text-fog">+ unpriced steps</p>
                    )}
                  </div>
                </div>

                {/* Estimated-stats warning (David's Cloak stored in a loadout) */}
                {isEstimated && (
                  <div className="rounded-lg border border-red-500/50 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-300 leading-snug">
                    <span className="font-semibold text-red-400">Estimated stats.</span>{" "}
                    This cloak isn&apos;t currently equipped, so the API only reports
                    its base stats. Sweep and Foraging Wisdom are reconstructed from
                    your milestone progress, but Foraging Fortune and Hunter Fortune
                    can&apos;t be recovered from a stored copy.{" "}
                    <span className="font-semibold">Equip the cloak in-game</span> and
                    refresh to see the exact values.
                  </div>
                )}

                {/* Category bars, grouped by stat (Fortune → Sweep → Wisdom) */}
                <div className="space-y-5">
                  {STAT_GROUPS.map((group) => {
                    const groupBars = panel.categories.filter(
                      (b) => b.stat === group.stat,
                    );
                    if (groupBars.length === 0) return null;
                    const meta = STAT_META[group.stat];
                    return (
                      <div key={group.stat}>
                        <h4 className="text-xs font-semibold uppercase tracking-wide text-fog mb-2 flex items-center gap-1.5">
                          {group.title}
                          {meta.symbol && (
                            <span className={`mc-symbols ${meta.text}`}>
                              {meta.symbol}
                            </span>
                          )}
                        </h4>
                        <div className="grid sm:grid-cols-2 gap-x-6 gap-y-4">
                          {groupBars.map((bar) => (
                            <Bar
                              key={bar.id}
                              {...bar}
                              current={isUnowned ? bar.max : bar.current}
                            />
                          ))}
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Available upgrades */}
                <div>
                  <h3 className="text-sm font-bold text-fog mb-2.5">
                    Available Upgrades
                  </h3>
                  {isUnowned && panel.upgrades.length === 0 && itemPrice === null ? (
                    <p className="text-sm text-sap">
                      No upgrades found.
                    </p>
                  ) : (
                    <ul className="space-y-2">
                      {/* Base Item Upgrade (Unowned cards only) */}
                      {isUnowned && (
                        <li className="bg-moss border border-thicket rounded-lg px-3.5 py-2.5 flex items-center gap-3">
                          <ItemIcon itemId={item.itemId} size={26} alt="" />
                          <span className="text-sm text-bone flex-1 min-w-0">
                            <span className="font-semibold text-bone">
                              {previousItemName
                                ? `Upgrade from ${previousItemName} to ${stripMcCodes(item.name)}`
                                : `Buy Base ${stripMcCodes(item.name)}`}
                            </span>
                            <p className="text-xs text-fog mt-0.5">
                              {previousItemName
                                ? `Purchase or craft ${stripMcCodes(item.name)} to upgrade your ${previousItemName}.`
                                : `Purchase the base item from the ${priceSource === "bazaar" ? "Bazaar" : "Auction House"}.`}
                            </p>
                          </span>
                          <span className="shrink-0 text-sm font-bold text-coin w-24 text-right">
                            {itemPrice !== null ? (
                              `${fmtAbbrev(itemPrice)} coins`
                            ) : (
                              <span className="text-fog font-normal">unpriced</span>
                            )}
                          </span>
                        </li>
                      )}

                      {/* Rest of the upgrades */}
                      {panel.upgrades.map((u) => (
                        <li
                          key={u.id}
                          className="bg-moss border border-thicket rounded-lg px-3.5 py-2.5 flex items-center gap-3"
                          title={u.info}
                        >
                          <ItemIcon itemId={u.iconItemId} size={26} alt="" />
                          <span className="text-sm text-bone flex-1 min-w-0 truncate">
                            {u.title}
                            <span className="text-whisper text-[10px] ml-1.5 align-super cursor-help">
                              ⓘ
                            </span>
                          </span>
                          {u.delta <= 0 && !(u.secondDelta && u.secondDelta > 0) && u.benefit && (
                            <span className="shrink-0 bg-whisper/10 border border-whisper/30 text-whisper text-xs font-semibold rounded-md px-2 py-1">
                              {u.benefit}
                            </span>
                          )}
                          {(u.delta > 0 || (u.secondDelta && u.secondDelta > 0)) && (
                            <span className="shrink-0 bg-canopy/20 border border-canopy/40 text-sap text-xs font-bold rounded-md px-2 py-1 flex items-center gap-1.5">
                              {u.delta > 0 && (
                                <span className="flex items-center gap-0.5">
                                  <span className={`mc-symbols text-[10px] ${STAT_META[u.stat].text}`}>
                                    {STAT_META[u.stat].symbol}
                                  </span>
                                  {fmtDecimal(u.delta, 1)}
                                </span>
                              )}
                              {u.secondStat && u.secondDelta && u.secondDelta > 0 && (
                                <>
                                  <span className="opacity-45 text-[10px]">|</span>
                                  <span className="flex items-center gap-0.5">
                                    <span className={`mc-symbols text-[10px] ${STAT_META[u.secondStat].text}`}>
                                      {STAT_META[u.secondStat].symbol}
                                    </span>
                                    {fmtDecimal(u.secondDelta, 1)}
                                  </span>
                                </>
                              )}
                            </span>
                          )}
                          <span className="shrink-0 text-xs text-fog w-28 text-right">
                            {u.perPoint !== null ? (
                              <>
                                <span className="text-coin font-semibold">
                                  {fmtAbbrev(u.perPoint)}
                                </span>{" "}
                                coins per
                              </>
                            ) : (
                              "—"
                            )}
                          </span>
                          <span className="shrink-0 text-sm font-bold text-coin w-24 text-right">
                            {u.costCoins !== null ? (
                              `${fmtAbbrev(u.costCoins)} coins`
                            ) : (
                              <span className="text-fog font-normal">unpriced</span>
                            )}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                {/* In-game tooltip, tucked away */}
                <details className="group/lore">
                  <summary className="cursor-pointer list-none text-xs text-fog hover:text-bone transition-colors">
                    ▸ Show in-game tooltip
                  </summary>
                  <div className="mc-tooltip mt-2 p-3 text-sm rounded max-w-md">
                    <p className="mb-1">
                      <McText text={item.name} />
                    </p>
                    {item.lore.map((line, i) => (
                      <p key={i} className="min-h-4">
                        <McText text={line} />
                      </p>
                    ))}
                  </div>
                </details>
              </div>
            ) : (
              /* Unrecognized item — just show the real lore */
              <div className="mc-tooltip m-3 p-3 text-sm rounded">
                <p className="mb-1">
                  <McText text={item.name} />
                </p>
                {item.lore.map((line, i) => (
                  <p key={i} className="min-h-4">
                    <McText text={line} />
                  </p>
                ))}
              </div>
            )}
          </div>
  );
}
