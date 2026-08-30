# 🌲 SkyForage — Hypixel SkyBlock Foraging Stats & Tools

A foraging-focused stats site in the spirit of [elitebot / Elite SkyBlock](https://eliteskyblock.com) (which does this for Farming): player profile lookup, cost-effective upgrade recommendations, calculators, and guides — built for the post-Foraging-Update game (Galatea, Sweep/Toughness, Heart of the Forest).

Not affiliated with, endorsed by, or connected to Hypixel Inc. or Mojang.

## Features

- **Player lookup** — Foraging skill, stat breakdowns for Foraging Fortune / Sweep / Timber / Foraging Wisdom by source, gear & pets (NBT-decoded with Minecraft-style tooltips), Heart of the Forest, and foraging collections.
- **Gear** — every Foraging item found across inventory, ender chest, backpacks, vault and wardrobe, each with a per-item panel showing the gap between what it is and what it could be.
- **Upgrades tab** — cheapest next upgrades per stat point, priced live from the Bazaar (with Coflnet lowest-BIN fallback), plus a Forest-Whispers section for HOTF perks.
- **Calculators** — Sweep breakpoints vs tree Toughness, XP-to-level (official XP table, synced from the API), profit per hour (live prices), and a shareable Heart of the Forest planner.
- **Guides** — MDX guides for Galatea progression, tree chop order, and HOTF priorities.

## Setup

Requires Node 20+ and a [Hypixel API key](https://developer.hypixel.net/) (in-game: `/api new`).

```bash
npm install
cp .env.example .env.local   # then paste your key into HYPIXEL_API_KEY
npm run dev
```

Without an API key everything except player lookup works (calculators, guides and prices are keyless).

The key is read **only** inside `src/lib/hypixel/` and never reaches the browser. Do not rename it with a `NEXT_PUBLIC_` prefix.

## Commands

| Command | What it does |
| --- | --- |
| `npm run dev` / `build` | develop / production build |
| `npm test` | unit tests (calc math, parsers, recommender) |
| `npm run lint` / `typecheck` | ESLint / `tsc --noEmit` |
| `npm run validate-data` | zod-validate the hand-maintained game data (incl. wiki cost-formula spot checks) |
| `npm run sync-resources` | refresh `src/data/generated/` from the official resources API |
| `npx tsx scripts/dump-profile.ts <name>` | dump a raw profile member for API field discovery |
| `npm run pages:build` | compile Edge Function bundle for Cloudflare Pages (`next-on-pages`) |
| `npm run pages:deploy` | deploy built static / edge worker assets to Cloudflare via `wrangler` |

## How it's built

Next.js 16 (App Router) · TypeScript strict · Tailwind v4 · MDX · Vitest. Deployed on Cloudflare Pages.

```
src/lib/hypixel/    API client, Mojang lookup, NBT decoding, profile parsers
src/lib/calc/       pure calculator math (item stats, sweep, XP, profit)
src/lib/engine/     stat-source model, per-item panels, upgrade recommender
src/lib/prices/     Bazaar + Coflnet lowest-BIN price service
src/data/           hand-maintained game data (trees, perks, gear, enchants…)
src/data/generated/ machine-written by sync-resources — never hand-edit
src/content/guides/ MDX guides
```

There is no database. Everything is fetched live and cached in memory.

## About the game data

Foraging is a young update and much of it is undocumented, so this project is deliberately fussy about where numbers come from.

- Every entry in `src/data/` carries a `sourceUrl` and a `verifiedAt` date, and `npm run validate-data` fails if one is missing.
- Sources are ranked by trust: the official resources API first, fan wiki below that, and human-reported in-game tooltips *above* the wiki, because the wiki has contradicted itself.
- That file also keeps a **correction changelog**: every value that turned out to be wrong, what the evidence was, and what replaced it. If you are changing a number, read it first — several of those mistakes have been made twice.

Item tooltips are treated as authoritative. Where the model and the tooltip disagree, the tooltip wins and the difference is shown as an unattributed remainder rather than hidden.

## Known unknowns (deliberate)

- Some new-update member fields are **undocumented**. The parser probes candidate keys and the UI shows an honest "not exposed by the API yet" state instead of guessing. Run the dump script against your own account and update `HOTF_KEYS` / `ATTRIBUTE_KEYS` in [src/lib/hypixel/parse/profile.ts](src/lib/hypixel/parse/profile.ts) once real names are known.
- The Sweep-vs-Toughness formula is a community-fitted approximation, and the 2026-08-24 patch changed it without publishing the replacement (flagged in the UI).
- A profile-wide **×1.02 multiplier** on displayed item stats is real and reproducible across unrelated profiles, and still unattributed. It is not the Recombobulator — that was tested and ruled out.
- The **Hunting tab was removed** pending a rebuild against the 0.27 Hunting changes; the parser and data behind it are intact.

## Contributing

Issues and PRs welcome, particularly:

- **Corrections with evidence.** A screenshot of an in-game tooltip that disagrees with the site is genuinely useful — several fixes started exactly that way.
- **Undocumented mechanics.** The known unknowns above are the open questions; evidence for any of them is welcome.

Before opening a PR: `npm run typecheck && npm run lint && npm test && npm run validate-data`.

Some tests assert against a real SkyBlock profile. Those snapshots contain a
player's whole inventory, so they are gitignored and never published — the
tests **skip** by default. To run them, dump one of your own profiles and point
the matching variable at it:

```bash
npx tsx scripts/dump-profile.ts <your-name>
SKYFORAGE_FIXTURE_MAXED=dumps/<file>.json npm test
```

The roles (`MAXED`, `LATE`, `MID`, `NO_SKILLS`, `NO_HUNTING`, `HIDDEN`) and what
each expects are documented in `src/test/fixtures.ts`.

Data changes must update `sourceUrl` / `verifiedAt` and cite where the number came from.

## License

[MIT](LICENSE).
