/**
 * API field-discovery tool: dumps one raw profile member to dumps/ (gitignored).
 * Usage:  HYPIXEL_API_KEY=... npx tsx scripts/dump-profile.ts <username>
 * (Also reads .env.local automatically.)
 *
 * Use the output to pin down the real field names for HOTF perks, Forest
 * Whispers/Tokens and the Hunting Box, then update
 * src/lib/hypixel/parse/profile.ts (HOTF_KEYS / ATTRIBUTE_KEYS).
 */
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

async function loadEnvLocal() {
  if (process.env.HYPIXEL_API_KEY) return;
  try {
    const env = await readFile(path.join(process.cwd(), ".env.local"), "utf8");
    const match = env.match(/^HYPIXEL_API_KEY=(.+)$/m);
    if (match) process.env.HYPIXEL_API_KEY = match[1].trim().replace(/^["']|["']$/g, "");
  } catch {
    // no .env.local
  }
}

async function main() {
  await loadEnvLocal();
  const username = process.argv[2];
  if (!username) {
    console.error("usage: npx tsx scripts/dump-profile.ts <username>");
    process.exit(1);
  }
  const key = process.env.HYPIXEL_API_KEY;
  if (!key) {
    console.error("HYPIXEL_API_KEY missing (set it in .env.local)");
    process.exit(1);
  }

  const mojangRes = await fetch(
    `https://api.mojang.com/users/profiles/minecraft/${username}`,
  );
  if (!mojangRes.ok) {
    console.error(`Mojang lookup failed (HTTP ${mojangRes.status})`);
    process.exit(1);
  }
  const { id: uuid, name } = await mojangRes.json();

  const res = await fetch(
    `https://api.hypixel.net/v2/skyblock/profiles?uuid=${uuid}`,
    { headers: { "API-Key": key } },
  );
  const json = await res.json();
  if (!res.ok || !json.success) {
    console.error(`Hypixel API failed (HTTP ${res.status})`, json.cause ?? "");
    process.exit(1);
  }

  const dir = path.join(process.cwd(), "dumps");
  await mkdir(dir, { recursive: true });

  for (const profile of json.profiles ?? []) {
    const member = profile.members[uuid];
    if (!member) continue;
    const file = path.join(dir, `${name}-${profile.cute_name}.json`);
    await writeFile(file, JSON.stringify(member, null, 2));
    console.log(`wrote ${file}`);
    console.log(`  top-level member keys: ${Object.keys(member).sort().join(", ")}`);
    const interesting = Object.keys(member).filter((k) =>
      /forest|forag|hunt|hotf|galatea|shard|attribute|whisper/i.test(k),
    );
    if (interesting.length > 0) {
      console.log(`  ⭐ foraging-update-looking keys: ${interesting.join(", ")}`);
    }
  }
  console.log(
    "\nNext: update HOTF_KEYS / ATTRIBUTE_KEYS in src/lib/hypixel/parse/profile.ts if the real names differ.",
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
