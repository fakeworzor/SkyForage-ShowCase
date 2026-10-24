# 🌲 SkyForage

**Foraging profile inspector, Heart of the Forest planner and upgrade recommender for Hypixel SkyBlock.**

**Live at [skyforage.pages.dev](https://skyforage.pages.dev)** · Next.js 16 · TypeScript · Cloudflare Pages

Type in a Minecraft username and SkyForage reads that player's SkyBlock profile, works out where every point of their Foraging stats comes from, and tells them which upgrade buys the most stats for the fewest coins at today's market prices.

Not affiliated with, endorsed by, or connected to Hypixel Inc. or Mojang.

---

## Never played SkyBlock? Take the 5-minute tour

Hypixel SkyBlock is a large online Minecraft game with its own economy. **Foraging** is one of its skills: players chop trees, earn logs and an in-game currency, and spend them on gear and perks that make them chop faster. Players use sites like this one the way runners use a training app: to see where they stand and what to improve next.

The example player is **worzor** (the author's own account), a late-game forager with plenty to look at.

**A 30-second glossary**

| Term | Plain meaning |
| --- | --- |
| Foraging Fortune | Extra drops per tree. The main stat players try to raise |
| Sweep | How much of a tree breaks per swing; trees have a Toughness the player has to beat |
| Heart of the Forest (HOTF) | A perk tree the player unlocks and levels up |
| Forest / Desert Whispers | Two separate currencies earned from different trees, used to buy HOTF perks |
| Bazaar / Auction House | The in-game markets, where SkyForage gets its live coin prices |

**The tour.** The numbers below are a snapshot from 24 Oct 2026. The site reads live data, so they will have moved.

1. **[Overview](https://skyforage.pages.dev/player/worzor/peach)**. The **Foraging Progression Weight** sums seven parts (skill XP, both whisper currencies, perk tokens, Fortune, Sweep, attributes) into one score: 973.5 out of 1,260, or 77.3%. Open *View Formula & Breakdown* to see how each part is scored. Below that, Foraging Fortune is split into every source that adds to it: the skill level, the axe, each armour piece, each accessory. Values the game doesn't confirm are labelled, for example "reforge value assumes highest rarity".
2. **[Foraging](https://skyforage.pages.dev/player/worzor/peach/gear)** (the gear tab). Every relevant item the player owns, pulled from inventory, ender chest, backpacks and vault. Click an item to see what it would take to max it. The Jade Dragon pet, for example, shows Fortune at 248.7 of a possible 345.4, the steps still missing, and what each one costs.
3. **[HOTF](https://skyforage.pages.dev/player/worzor/peach/hotf)**. The player's real perk tree. The two currencies are tracked apart: Forest Whispers are past their target, while Desert Whispers still need about 33.4m more. The planner is a sandbox. Click perks to plan levels, then *My tree* puts it back. Three perks are left out of the target because Hypixel hasn't published their costs, and the page says so instead of making up a number.
4. **[Upgrades](https://skyforage.pages.dev/player/worzor/peach/upgrades)**. This is the core of the project. Pick a stat and every possible upgrade is ranked by **coins per point**. For worzor, the top Fortune upgrade is +100 for 1.03m coins (10.3k per point), about seven times better value than the next one at 76k per point. Some rows compare two ways to reach the same result: turning the Fig Striders into Helix Boots keeps three upgrades the player already paid for, so it costs 27.93m instead of 40.52m for a new pair.
5. **[Collections](https://skyforage.pages.dev/player/worzor/peach/collections)**. Progress in each log type, and what the next tier unlocks.

To try another player, search any username from the home page. The calculators and guides work without searching anyone.

## Features

### 1. Profile inspector
Live lookups against the Hypixel API. Foraging Fortune, Sweep, Timber and Foraging Wisdom are each broken down by source (gear, enchants, reforges, pets, perks), so you can see exactly where every point comes from. Bonuses that only apply in some situations are marked and kept apart from your base stat. Each profile also gets a **Foraging Progression Weight** score.

### 2. Gear, axes and pets (the Foraging tab)
Every Foraging item you own, found across inventory, ender chest, backpacks, vault and wardrobe. Items render with Minecraft-style tooltips, and each one has a panel showing the gap between what it is now and what it could be: missing enchants, reforge, gemstones and stars.

### 3. Heart of the Forest planner
Your real HOTF tree (tiers 1 to 8) on an in-game style grid. Plan perk levels, reset back to your actual tree, max everything or clear it, and see the cost in both whisper currencies. Since update 0.27, tiers 1 to 3 cost Forest Whispers and tiers 4 to 8 cost Desert Whispers, and the planner keeps them separate.

### 4. Upgrade recommender
Your cheapest next upgrades for the stat you pick, ranked by **coins per stat point**. Prices come live from the Bazaar, with Auction House lowest-BIN as a fallback. HOTF perks are ranked alongside, priced in whispers.

### 5. Calculators
- **Sweep breakpoints** against tree Toughness
- **XP to level**, using the official XP table synced from the API
- **Profit per hour** at live Bazaar prices

### 6. Guides
Getting started, Galatea progression, Torrhus Canyon, tree types, gear upgrades and HOTF perk priorities.

## How to use it

1. Go to [skyforage.pages.dev](https://skyforage.pages.dev) and search a username.
2. Pick a profile.
3. Move between the **Overview, Foraging, HOTF, Collections** and **Upgrades** tabs.

The calculators and guides work without searching anyone.

## FAQ

**Is it safe? Do I need to give it my API key?**
No. SkyForage uses its own key, which only ever lives on the server and never reaches your browser. It reads public profile data and cannot change anything on your account.

**Why are my in-game stats higher than SkyForage's?**
Some bonuses only apply in certain places or conditions. SkyForage counts those separately and marks them, so the base number can be lower than what the game shows in that moment. If the game's tooltip and SkyForage disagree in another way, the tooltip wins, and the leftover difference is shown as "unattributed" instead of being hidden.

**Some of my data says "not exposed by the API yet".**
Either your API settings hide that part of your profile (SkyBlock Menu → Settings → API Settings), or Hypixel has not published that field yet. SkyForage says so instead of guessing.

**How fresh is the data?**
Profiles are cached for 60 seconds. Use the **Refresh Data** button on the profile page to fetch again.

---

## Engineering notes

The Foraging update is new and mostly undocumented, so most of the work went into getting the numbers right.

**Reading an undocumented API.** Hypixel returns each player's items as gzipped, base64-encoded Minecraft NBT inside a JSON response whose newer fields have no public schema. SkyForage decodes the NBT with `nbtify` and `pako`, then normalises the raw item data into typed models (reforges, enchantments, gemstones, stars, boosters). Where a field's name is not known yet, the parser checks several likely keys and the UI reports the gap honestly.

**Ranking upgrades across two currencies.** The recommender in [`src/lib/engine/recommender.ts`](src/lib/engine/recommender.ts) collects every possible next upgrade (enchant, gear, equipment, HOTF perk), prices each one, and ranks them by cost per point of the chosen stat. Forest and Desert Whispers come from different trees and cannot be swapped, so the model tracks which currency each perk needs instead of adding them together.

**Making a multi-megabyte response cacheable.** One profile response contains the full inventory of every co-op member and can pass 3 MB. That is over the 2 MB per-entry limit of Next's data cache, so the cache silently missed on every request. The client now keeps only the requested player's data before caching (kilobytes, not megabytes) and holds it in memory for 60 seconds. The reasoning is in the comments of [`src/lib/hypixel/client.ts`](src/lib/hypixel/client.ts).

**"Works locally, fails in production."** Requests worked from a home connection but failed once deployed. The cause was the Cloudflare firewall in front of the Hypixel API: a request from a datacenter that claims to be desktop Chrome looks like a bot. Sending an honest User-Agent fixed it.

**Not trusting a single source.** Every hand-entered game value in `src/data/` records where it came from (`sourceUrl`) and when it was checked (`verifiedAt`). `npm run validate-data` checks all of it against zod schemas and fails when a source is missing. Sources are ranked by trust: the official resources API first, then in-game tooltips reported by players, then the fan wiki, because the wiki has contradicted itself.

### Known unknowns

Left visible on purpose:

- The Sweep vs Toughness formula is a community-fitted approximation. The 2026-08-24 patch changed it without publishing the new one, and the site flags this.
- Displayed item stats carry a profile-wide **×1.02 multiplier** that reproduces across unrelated profiles and has not been explained yet. It is not the Recombobulator; that was tested and ruled out.
- The Hunting tab from the first version was removed until it is rebuilt for the 0.27 Hunting changes. The parser and data behind it are still there.

### Tech stack

| Area | Choice |
| --- | --- |
| Framework | Next.js 16 (App Router), React 19 |
| Language | TypeScript, strict mode |
| Styling | Tailwind CSS v4 |
| Content | MDX guides |
| Validation | zod |
| Testing | Vitest, 16 test files covering calculator math, the profile parser, gear data and the recommender |
| Hosting | Cloudflare Pages via `next-on-pages` |
| Data | Hypixel API, Mojang API, Bazaar and Coflnet prices. No database: everything is fetched live and cached in memory |

### Code map

```
src/lib/hypixel/    API client, Mojang lookup, NBT decoding, profile parser
src/lib/engine/     stat-source model, per-item panels, upgrade recommender, progression weight
src/lib/calc/       pure calculator math (item stats, Sweep, XP, profit)
src/lib/prices/     Bazaar and lowest-BIN price service
src/data/           hand-maintained game data, each value with a source and a check date
src/data/generated/ written by scripts/sync-resources.ts from the official API; never hand-edited
src/content/guides/ MDX guides
```

<details>
<summary><b>Running it locally</b></summary>

Requires Node 20+ and a [Hypixel API key](https://developer.hypixel.net/).

```bash
npm install
cp .env.example .env.local   # paste your key into HYPIXEL_API_KEY
npm run dev
```

Without a key, everything except player lookup still works. The key is read only on the server, inside `src/lib/hypixel/`, and never reaches the browser.

Checks: `npm run typecheck && npm run lint && npm test && npm run validate-data`

Some tests compare against real profile snapshots. Those contain a player's whole inventory, so they are gitignored and the tests skip by default. To run them, dump one of your own profiles and point the matching variable at it:

```bash
npx tsx scripts/dump-profile.ts <your-name>
SKYFORAGE_FIXTURE_MAXED=dumps/<file>.json npm test
```

The fixture roles and what each expects are documented in `src/test/fixtures.ts`.

</details>

## Feedback

Bug reports and ideas are welcome in [Issues](https://github.com/fakeworzor/SkyForage-ShowCase/issues). The most useful report is a screenshot of an in-game tooltip that disagrees with the site; several fixes started exactly that way.

## License

[MIT](LICENSE)
