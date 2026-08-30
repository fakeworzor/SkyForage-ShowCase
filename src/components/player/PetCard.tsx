import type { ParsedPet } from "@/lib/hypixel/parse/profile";
import { foragingPets } from "@/data/pets";
import { isUnhatchedEgg, normalizeTier, petLevel, type PetStatsProfile } from "@/lib/calc/pets";
import { renderPetLore } from "@/lib/calc/petLore";
import { fmt, fmtAbbrev, fmtDecimal } from "@/lib/format";
import ItemIcon from "@/components/ui/ItemIcon";
import McText from "./McText";

/** Minecraft color code for each pet rarity, as used in-game. */
const RARITY_CODE: Record<string, string> = {
  common: "§f",
  uncommon: "§a",
  rare: "§9",
  epic: "§5",
  legendary: "§6",
  mythic: "§d",
};

const STAT_META = {
  fortune: { symbol: "☘", text: "text-coin" },
  sweep: { symbol: "∮", text: "text-canopy" },
  wisdom: { symbol: "☯", text: "text-whisper" },
};

const prettify = (id: string) =>
  id
    .replace(/^PET_ITEM_/, "")
    .replaceAll("_", " ")
    .toLowerCase()
    .replace(/\b\w/g, (c) => c.toUpperCase());

function Bar({
  label,
  stat,
  current,
  max,
}: {
  label: string;
  stat: "fortune" | "sweep" | "wisdom";
  current: number;
  max: number;
}) {
  const complete = current >= max;
  const pct = Math.min(100, Math.round((current / max) * 100));
  const { symbol } = STAT_META[stat];

  const colors = {
    fortune: "bg-coin",
    sweep: "bg-canopy",
    wisdom: "bg-whisper",
  };
  const fillClass = colors[stat] ?? "bg-canopy";

  return (
    <div>
      <div className="flex justify-between items-center text-xs mb-1.5">
        <span className="font-semibold text-bone">{label}</span>
        <span className="text-fog font-medium">
          {fmtDecimal(current, 1)} / {fmtDecimal(max, 1)} <span className="mc-symbols">{symbol}</span>
        </span>
      </div>
      <div className="h-8 rounded-md bg-black border border-thicket overflow-hidden relative">
        <div
          className={`h-full transition-all ${fillClass} ${complete ? "opacity-80" : "opacity-40"}`}
          style={{ width: `${pct}%` }}
        />
        <span className="absolute inset-0 flex items-center justify-center text-sm font-bold text-bone">
          {pct}%
        </span>
      </div>
    </div>
  );
}

/** Pet in the same collapsible style as axe/armor ItemCards. The tooltip is
 *  the exact in-game lore (NEU template, level-interpolated numbers); the
 *  item-only "Right-click to add" line is swapped for live XP progress. */
export default function PetCard({
  pet,
  rawCurrent,
  rawMax,
  maxedPrice,
  allPets,
  petPrices,
  mangroveCollection = 0,
  unowned = false,
}: {
  pet: ParsedPet;
  rawCurrent: PetStatsProfile;
  rawMax: PetStatsProfile;
  maxedPrice?: number | null;
  allPets?: ParsedPet[];
  petPrices?: Record<string, number | null>;
  mangroveCollection?: number;
  unowned?: boolean;
}) {
  const rarity = normalizeTier(pet.tier);
  const rc = RARITY_CODE[rarity] ?? "§f";
  const { level, maxLevel, xpIntoLevel, xpToNext } = petLevel(
    pet.type,
    pet.tier,
    pet.exp,
  );
  const data = foragingPets.find((p) => p.petType === pet.type);
  const baseName = data?.name ?? prettify(pet.type);
  const egg = isUnhatchedEgg(pet.type, level);
  const iconId = egg ? `${pet.type}_EGG` : `PET_${pet.type}`;

  const isForagingSymbiosisPet = ["MONKEY", "OCELOT", "FROG", "SLOTH", "GIRAFFE", "LION", "JADE_DRAGON"].includes(pet.type.toUpperCase());
  const targetRarity = pet.type.toUpperCase() === "FROG" ? "MYTHIC" : "LEGENDARY";
  const isMaxRarity = pet.tier.toUpperCase() === targetRarity;
  const maxTargetLevel = pet.type.toUpperCase() === "JADE_DRAGON" ? 200 : 100;
  const isMaxLevel = level >= maxTargetLevel;
  const isMaxedForSymbiosis = !isForagingSymbiosisPet || (isMaxRarity && isMaxLevel);

  const progressLines: string[] = [];
  if (egg) progressLines.push(`§eHatches into a ${baseName} at Level 100!`);
  if (xpToNext === null) {
    progressLines.push(`§bMAX LEVEL${maxLevel > 100 ? ` (${maxLevel})` : ""}`);
  } else {
    const span = xpIntoLevel + xpToNext;
    const pct = Math.floor((xpIntoLevel / span) * 100);
    progressLines.push(
      `§7Progress to Level ${level + 1}: §e${pct}%`,
      `§e${fmtAbbrev(xpIntoLevel)}§6/§e${fmtAbbrev(span)} XP`,
    );
  }

  const rendered = renderPetLore(pet.type, pet.tier, level);
  let title: string;
  let lore: string[];
  if (rendered) {
    // Egg form keeps the real lore but shows the egg name.
    title = egg
      ? rendered.title.replace(baseName, `${baseName} Egg`)
      : rendered.title;
    lore = rendered.lore.flatMap((line) =>
      line.startsWith("§eRight-click") ? progressLines : [line],
    );
    if (!rendered.lore.some((l) => l.startsWith("§eRight-click"))) {
      lore = [...lore, "", ...progressLines];
    }
  } else {
    // No template synced for this pet/rarity — honest fallback summary.
    title = `§7[Lvl ${level}] ${rc}${egg ? `${baseName} Egg` : baseName}`;
    lore = [
      "§8Foraging Pet",
      "",
      ...(data ? [`§7${data.effectText}`, ""] : []),
      ...progressLines,
    ];
  }

  // Only show stat progress bars for Jade Dragon
  const isJadeDragon = pet.type.toUpperCase() === "JADE_DRAGON";

  const miniBars = (isJadeDragon && !unowned)
    ? [
        {
          stat: "fortune" as const,
          cur: rawCurrent.foraging_fortune,
          max: rawMax.foraging_fortune,
          fill: "bg-coin",
        },
        {
          stat: "sweep" as const,
          cur: rawCurrent.sweep,
          max: rawMax.sweep,
          fill: "bg-canopy",
        },
        {
          stat: "wisdom" as const,
          cur: rawCurrent.foraging_wisdom,
          max: rawMax.foraging_wisdom,
          fill: "bg-whisper",
        },
      ].filter((b) => b.cur > 0 || b.max > 0)
    : [];

  const hasStats = miniBars.length > 0;

  // Build symbiosis upgrades checklist for Jade Dragon
  interface SymbiosisUpgrade {
    type: string;
    title: string;
    description: string;
    price: number | null;
  }

  const symbiosisUpgrades: SymbiosisUpgrade[] = [];
  if (isJadeDragon && allPets && !unowned) {
    const symbiosisSpec: Record<string, { name: string; maxRarity: string; maxLevel: number }> = {
      MONKEY: { name: "Monkey", maxRarity: "LEGENDARY", maxLevel: 100 },
      OCELOT: { name: "Ocelot", maxRarity: "LEGENDARY", maxLevel: 100 },
      FROG: { name: "Frog", maxRarity: "MYTHIC", maxLevel: 100 },
      SLOTH: { name: "Sloth", maxRarity: "LEGENDARY", maxLevel: 100 },
      GIRAFFE: { name: "Giraffe", maxRarity: "LEGENDARY", maxLevel: 100 },
      LION: { name: "Lion", maxRarity: "LEGENDARY", maxLevel: 100 },
    };

    for (const [type, spec] of Object.entries(symbiosisSpec)) {
      const owned = allPets.filter((p) => p.type.toUpperCase() === type);
      let isMaxed = false;
      let currentInfo = "";

      if (owned.length > 0) {
        const best = owned.reduce((bestPet, currentPet) => {
          const bestLvl = petLevel(bestPet.type, bestPet.tier, bestPet.exp).level;
          const curLvl = petLevel(currentPet.type, currentPet.tier, currentPet.exp).level;
          const rarities = ["common", "uncommon", "rare", "epic", "legendary", "mythic"];
          const bestRarIdx = rarities.indexOf(bestPet.tier.toLowerCase());
          const curRarIdx = rarities.indexOf(currentPet.tier.toLowerCase());
          
          if (curRarIdx !== bestRarIdx) {
            return curRarIdx > bestRarIdx ? currentPet : bestPet;
          }
          return curLvl > bestLvl ? currentPet : bestPet;
        });

        const lvlInfo = petLevel(best.type, best.tier, best.exp);
        isMaxed = lvlInfo.level >= spec.maxLevel && best.tier.toUpperCase() === spec.maxRarity;
        currentInfo = `Your best: Lvl ${lvlInfo.level} ${best.tier.charAt(0) + best.tier.slice(1).toLowerCase()}`;
      } else {
        currentInfo = "Not owned";
      }

      if (!isMaxed) {
        const price = petPrices ? (petPrices[type] ?? null) : null;
        symbiosisUpgrades.push({
          type,
          title: owned.length > 0 ? `Max out ${spec.name} Pet` : `Obtain maxed ${spec.name} Pet`,
          description: `${currentInfo}. Maxed contributes +4 Foraging Fortune to Symbiosis.`,
          price,
        });
      }
    }
  }

  const hasUpgrades = isJadeDragon && (level < 200 || mangroveCollection < 10000000 || symbiosisUpgrades.length > 0);

  return (
    <details
      className={`bg-glade border rounded-lg overflow-hidden ${
        pet.active ? "border-canopy" : "border-thicket"
      } ${unowned ? "opacity-50 grayscale hover:grayscale-0 hover:opacity-100 transition-all duration-300" : ""}`}
    >
      <summary className="px-4 py-2.5 cursor-pointer list-none text-sm hover:bg-moss transition-colors flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <ItemIcon itemId={iconId} size={24} alt="" />
          <span className="truncate font-medium">
            <McText text={title} />
          </span>
          {isJadeDragon && !unowned && (
            <span
              className="shrink-0 text-canopy text-sm leading-none select-none"
              title="Best in slot foraging pet"
            >
              ★
            </span>
          )}
          {pet.active && (
            <span className="shrink-0 text-[10px] font-semibold uppercase tracking-wider rounded px-1.5 py-0.5 border text-canopy border-canopy/40 bg-canopy/10 select-none">
              active
            </span>
          )}
          {unowned && (
            <span className="shrink-0 text-[10px] font-semibold uppercase tracking-wider rounded px-1.5 py-0.5 border text-fog border-fog/40 bg-fog/10 select-none">
              unowned
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-3 select-none shrink-0 sm:ml-auto">
          {hasStats && (
            <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1.5 text-[11px] text-fog mr-2">
              {miniBars.map((b) => (
                <div key={b.stat} className="flex items-center gap-1.5">
                  <span className={`mc-symbols text-xs ${STAT_META[b.stat].text}`}>
                    {STAT_META[b.stat].symbol}
                  </span>
                  <span className="tabular-nums font-mono">
                    {fmtDecimal(b.cur, 1)}/{fmtDecimal(b.max, 1)}
                  </span>
                  <div className="w-8 sm:w-10 h-1.5 rounded-full bg-black border border-thicket overflow-hidden">
                    <div
                      className={`h-full ${b.fill} rounded-full`}
                      style={{
                        width: `${Math.min(100, Math.round((b.cur / b.max) * 100))}%`,
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
          {!isMaxedForSymbiosis && isForagingSymbiosisPet && !unowned && (
            <span className="shrink-0 text-[10px] font-semibold text-coin border border-coin/40 bg-coin/10 rounded px-1.5 py-0.5">
              ⚠️ Unmaxed
            </span>
          )}
        </div>
      </summary>

      <div className="border-t border-thicket/40 bg-glade p-4 space-y-6">
        {/* Header: framed icon, name, completion/upgrade cost */}
        <div className="flex items-start gap-4">
          <div className="bg-bark border border-thicket rounded-xl p-3 shrink-0">
            <ItemIcon itemId={iconId} size={72} alt="" />
          </div>
          <div className="flex-1 min-w-0 pt-1">
            <p className="text-lg font-bold truncate">
              <McText text={title} />
            </p>
            {pet.heldItem && (
              <p className="min-h-4 mt-1.5 flex items-center gap-1.5 text-xs">
                <span className="text-fog">Held Item:</span>
                <ItemIcon itemId={pet.heldItem} size={16} alt="" />
                <McText text={`§7${prettify(pet.heldItem)}`} />
              </p>
            )}
          </div>
          <div className="text-right shrink-0">
            {unowned ? (
              <>
                <p className="text-xs text-fog">Cost to Buy Maxed</p>
                <p className="font-pixel text-2xl text-coin">
                  {maxedPrice !== null && maxedPrice !== undefined ? fmt(maxedPrice) : "—"}
                </p>
                {maxedPrice === null && (
                  <p className="text-[10px] text-fog">unpriced on AH</p>
                )}
              </>
            ) : isForagingSymbiosisPet ? (
              !isMaxedForSymbiosis ? (
                <>
                  <p className="text-xs text-fog">Cost to Buy Maxed</p>
                  <p className="font-pixel text-2xl text-coin">
                    {maxedPrice !== null && maxedPrice !== undefined ? fmt(maxedPrice) : "—"}
                  </p>
                  {maxedPrice === null && (
                    <p className="text-[10px] text-fog">unpriced on AH</p>
                  )}
                </>
              ) : (
                <div className="bg-canopy/10 border border-canopy/30 text-canopy rounded px-2.5 py-1 text-xs font-semibold select-none">
                  ✓ MAXED FOR SYMBIOSIS
                </div>
              )
            ) : (
              <div className="text-xs text-fog/60 italic font-mono select-none">
                Non-Symbiosis Pet
              </div>
            )}
          </div>
        </div>

        {/* Pet Stats Section (Jade Dragon only) */}
        {hasStats && (
          <div>
            <h3 className="text-sm font-bold text-fog mb-1">
              Pet Stats
            </h3>
            <p className="text-[11px] text-fog/60 italic leading-relaxed mb-3 font-medium">
              Symbiosis Perk: Grants +4 Foraging Fortune for every other unique maxed-out Foraging pet you own (max 5 other pets, up to +20 Foraging Fortune). To count as maxed, the pet must be Level 100 and at its maximum rarity (Mythic for Frog, Legendary for others).
            </p>
            <div className="grid sm:grid-cols-2 gap-x-6 gap-y-4">
              {rawCurrent.foraging_fortune > 0 || rawMax.foraging_fortune > 0 ? (
                <Bar
                  label="Foraging Fortune"
                  stat="fortune"
                  current={rawCurrent.foraging_fortune}
                  max={rawMax.foraging_fortune}
                />
              ) : null}
              {rawCurrent.sweep > 0 || rawMax.sweep > 0 ? (
                <Bar
                  label="Sweep"
                  stat="sweep"
                  current={rawCurrent.sweep}
                  max={rawMax.sweep}
                />
              ) : null}
              {rawCurrent.foraging_wisdom > 0 || rawMax.foraging_wisdom > 0 ? (
                <Bar
                  label="Foraging Wisdom"
                  stat="wisdom"
                  current={rawCurrent.foraging_wisdom}
                  max={rawMax.foraging_wisdom}
                />
              ) : null}
            </div>
          </div>
        )}

        {/* Available Upgrades section (Jade Dragon only) */}
        {hasUpgrades && !unowned && (
          <div>
            <h3 className="text-sm font-bold text-fog mb-2.5">
              Available Upgrades to Max Perks
            </h3>
            <ul className="space-y-2">
              {/* Leveling Upgrade */}
              {level < 200 && (
                <li className="bg-moss border border-thicket rounded-lg px-3.5 py-2.5 flex items-center gap-3">
                  <ItemIcon itemId={iconId} size={26} alt="" />
                  <span className="text-sm text-bone flex-1 min-w-0">
                    <span className="font-semibold text-bone">Level up Jade Dragon to Lvl 200</span>
                    <p className="text-xs text-fog mt-0.5">Currently Level {level}. Levels increase base Foraging Fortune.</p>
                  </span>
                  <span className="shrink-0 text-xs text-fog italic select-none">
                    Forage to level up
                  </span>
                </li>
              )}

              {/* Mangrove Collection Upgrade */}
              {mangroveCollection < 10000000 && (
                <li className="bg-moss border border-thicket rounded-lg px-3.5 py-2.5 flex items-center gap-3">
                  <ItemIcon itemId="MANGROVE_LOG" size={26} alt="" />
                  <span className="text-sm text-bone flex-1 min-w-0">
                    <span className="font-semibold text-bone">Reach 10,000,000 Mangrove Collection</span>
                    <p className="text-xs text-fog mt-0.5">Currently at {fmt(mangroveCollection)}. Grants maximum +120 Fortune and +32 Sweep.</p>
                  </span>
                  <span className="shrink-0 text-xs text-fog italic select-none">
                    Forage logs
                  </span>
                </li>
              )}

              {/* Symbiosis Upgrades */}
              {symbiosisUpgrades.map((upg, i) => (
                <li key={i} className="bg-moss border border-thicket rounded-lg px-3.5 py-2.5 flex items-center gap-3">
                  <ItemIcon itemId={`PET_${upg.type}`} size={26} alt="" />
                  <span className="text-sm text-bone flex-1 min-w-0">
                    <span className="font-semibold text-bone">{upg.title}</span>
                    <p className="text-xs text-fog mt-0.5">{upg.description}</p>
                  </span>
                  <span className="shrink-0 text-sm font-bold text-coin w-32 text-right">
                    {upg.price !== null && upg.price !== undefined ? (
                      `${fmtAbbrev(upg.price)} coins`
                    ) : (
                      <span className="text-fog font-normal">unpriced</span>
                    )}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}

        {/* Symbiosis Pet Upgrades checklist (For non-Jade Dragon Symbiosis pets) */}
        {!isJadeDragon && isForagingSymbiosisPet && !isMaxedForSymbiosis && !unowned && (
          <div>
            <h3 className="text-sm font-bold text-fog mb-2.5">
              Available Upgrades
            </h3>
            <ul className="space-y-2">
              <li
                className="bg-moss border border-thicket rounded-lg px-3.5 py-2.5 flex items-center gap-3"
                title={`Requires Lvl 100 & ${targetRarity.charAt(0) + targetRarity.slice(1).toLowerCase()} rarity`}
              >
                <ItemIcon itemId={iconId} size={26} alt="" />
                <span className="text-sm text-bone flex-1 min-w-0 truncate">
                  Upgrade to Lvl 100 {targetRarity.charAt(0) + targetRarity.slice(1).toLowerCase()}
                  <span className="text-whisper text-[10px] ml-1.5 align-super cursor-help">
                    ⓘ
                  </span>
                </span>
                <span className="shrink-0 text-sm font-bold text-coin w-32 text-right">
                  {maxedPrice !== null && maxedPrice !== undefined ? (
                    `${fmtAbbrev(maxedPrice)} coins`
                  ) : (
                    <span className="text-fog font-normal">unpriced</span>
                  )}
                </span>
              </li>
            </ul>
          </div>
        )}

        {/* Available Upgrades section (Unowned Pet) */}
        {unowned && (
          <div>
            <h3 className="text-sm font-bold text-fog mb-2.5">
              Available Upgrades
            </h3>
            <ul className="space-y-2">
              <li className="bg-moss border border-thicket rounded-lg px-3.5 py-2.5 flex items-center gap-3">
                <ItemIcon itemId={iconId} size={26} alt="" />
                <span className="text-sm text-bone flex-1 min-w-0">
                  <span className="font-semibold text-bone">Buy maxed {baseName} Pet</span>
                  <p className="text-xs text-fog mt-0.5">Buy a Level {maxLevel} {rarity.charAt(0) + rarity.slice(1).toLowerCase()} version from the Auction House.</p>
                </span>
                <span className="shrink-0 text-sm font-bold text-coin w-32 text-right">
                  {maxedPrice !== null && maxedPrice !== undefined ? (
                    `${fmtAbbrev(maxedPrice)} coins`
                  ) : (
                    <span className="text-fog font-normal">unpriced</span>
                  )}
                </span>
              </li>
            </ul>
          </div>
        )}

        {/* In-game tooltip, tucked away */}
        <details className="group/lore">
          <summary className="cursor-pointer list-none text-xs text-fog hover:text-bone transition-colors">
            ▸ Show in-game tooltip
          </summary>
          <div className="mc-tooltip mt-2 p-3 text-sm rounded max-w-md">
            <p className="mb-1 flex items-center gap-2">
              <ItemIcon itemId={iconId} size={20} />
              <McText text={title} />
            </p>
            {lore.map((line, i) => (
              <p key={i} className="min-h-4">
                <McText text={line} />
              </p>
            ))}
          </div>
        </details>
      </div>
    </details>
  );
}
