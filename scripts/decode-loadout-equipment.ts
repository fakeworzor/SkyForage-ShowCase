/**
 * Decode the full tooltip for David's Cloak from a stored loadout.
 * Point DUMP at one of your own dumps: DUMP=dumps/<file>.json npx tsx ...
 */
import * as fs from "fs";
import * as zlib from "zlib";
import { read } from "nbtify";

const raw = JSON.parse(
  fs.readFileSync(process.env.DUMP ?? "dumps/profile.json", "utf-8")
);

const cloakData = raw.loadout.equipment["8"].EQUIPMENT_SLOT_2;

async function main() {
  const buf = Buffer.from(cloakData.data, "base64");
  const decompressed = zlib.gunzipSync(buf);
  const nbt = await read(new Uint8Array(decompressed));
  const data = nbt.data as any;
  const slot = data?.i ? data.i[0] : data;
  const display = slot?.tag?.display;
  const extra = slot?.tag?.ExtraAttributes;

  const name = (display?.Name || "").replace(/§[0-9a-fk-or]/g, "");
  const lore: string[] = (display?.Lore || []).map((l: string) =>
    l.replace(/§[0-9a-fk-or]/g, "")
  );

  console.log("━".repeat(50));
  console.log(name);
  console.log("━".repeat(50));
  for (const line of lore) {
    console.log(line);
  }
  console.log("━".repeat(50));
  console.log(`\nItem ID: ${extra?.id}`);
  console.log(`Reforge: ${extra?.modifier}`);
  console.log(`attributeMenuValue: ${extra?.attributeMenuValue}`);
  
  // Also dump all ExtraAttributes keys
  console.log(`\nExtraAttributes keys: ${Object.keys(extra || {}).join(", ")}`);
}

main().catch(console.error);
