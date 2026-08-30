/**
 * Minecraft/SkyBlock text utilities shared by server code and components.
 *
 * Since the 1.21 update Hypixel embeds resource-pack glyphs (Unicode Private
 * Use Area, mostly U+E0xx) in item lore. Browsers can't render them, so we
 * map each known codepoint to the official public text symbol for that stat
 * (the same ones used in-game before the custom font, and by the wiki).
 *
 * The mapping below was derived empirically on 2026-07-18 by scanning live
 * auction-house `item_lore` and correlating each PUA codepoint with the stat
 * name that follows it (e.g. "+10  Foraging Fortune" → E054 = ☘).
 * Fortune glyphs double as their gemstone-slot icons ("Gemstones: []").
 */
export const PUA_SYMBOLS: Record<number, string> = {
  0xe001: "⚔", // Bonus Attack Speed
  0xe002: "๑", // Ability Damage
  0xe003: "✎", // Intelligence
  0xe006: "❄", // Cold Resistance
  0xe007: "☠", // Crit Damage
  0xe008: "❈", // Defense
  0xe009: "⚓", // Double Hook Chance
  0xe00b: "⫽", // Ferocity
  0xe00c: "☂", // Fishing Speed
  0xe00d: "❁", // Strength
  0xe010: "❤", // Health
  0xe011: "❣", // Health Regen
  0xe013: "♣", // Pet Luck
  0xe015: "⸕", // Mining Speed
  0xe016: "▚", // Mining Spread
  0xe017: "ʬ", // Overflow Mana
  0xe018: "ൠ", // Pest chance-related
  0xe01a: "✯", // Magic Find
  0xe01b: "❍", // Pressure Resistance
  0xe01c: "✧", // Pristine
  0xe01d: "⚶", // Respiration
  0xe020: "ф", // Rift Time
  0xe021: "α", // Sea Creature Chance
  0xe022: "✦", // Speed
  0xe023: "⸙", // Sweep
  0xe024: "Ⓢ", // Swing Range
  0xe027: "❂", // True Defense
  0xe028: "♨", // Vitality
  0xe02c: "☣", // Crit Chance
  0xe051: "☘", // Farming Fortune (+ Peridot gem slot)
  0xe053: "☘", // Mining Fortune (+ mining gem slots)
  0xe054: "☘", // Foraging Fortune (+ Citrine gem slot)
  0xe05b: "☘", // Hunter Fortune
};

function isPrivateUse(cp: number): boolean {
  return (
    (cp >= 0xe000 && cp <= 0xf8ff) ||
    (cp >= 0xf0000 && cp <= 0xffffd) ||
    (cp >= 0x100000 && cp <= 0x10fffd)
  );
}

/** Replace known resource-pack glyphs with official symbols; drop unknown ones. */
export function replacePuaGlyphs(text: string): string {
  let out = "";
  for (const ch of text) {
    const cp = ch.codePointAt(0)!;
    if (isPrivateUse(cp)) {
      out += PUA_SYMBOLS[cp] ?? "";
    } else {
      out += ch;
    }
  }
  return out;
}

/** Plain text: no §-codes, no unrenderable glyphs. */
export function stripMcCodes(text: string): string {
  return replacePuaGlyphs(text).replace(/§./g, "");
}
