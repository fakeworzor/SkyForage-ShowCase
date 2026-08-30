import { describe, expect, it } from "vitest";
import { replacePuaGlyphs, stripMcCodes } from "./mc";

const cp = (n: number) => String.fromCodePoint(n);

// Shapes mirror real lore lines captured from the live auction API (2026-07-18).
describe("replacePuaGlyphs", () => {
  it("maps the Foraging Fortune glyph (U+E054) to ☘", () => {
    expect(
      replacePuaGlyphs(`§7Grants §6+10${cp(0xe054)} Foraging Fortune§7.`),
    ).toBe("§7Grants §6+10☘ Foraging Fortune§7.");
  });

  it("fills gemstone slot brackets with the gem symbol", () => {
    expect(replacePuaGlyphs(`§7Gemstones: §8[§8${cp(0xe054)}§8]`)).toBe(
      "§7Gemstones: §8[§8☘§8]",
    );
  });

  it("maps Sweep (U+E023) and Respiration (U+E01D)", () => {
    expect(replacePuaGlyphs(`${cp(0xe023)} Sweep`)).toBe("⸙ Sweep");
    expect(replacePuaGlyphs(`+45${cp(0xe01d)} Respiration`)).toBe(
      "+45⚶ Respiration",
    );
  });

  it("drops unknown private-use glyphs instead of showing tofu", () => {
    expect(replacePuaGlyphs(`§7Boosters: ${cp(0xe0ff)}${cp(0xf0100)}none`)).toBe(
      "§7Boosters: none",
    );
  });

  it("leaves official public symbols untouched", () => {
    expect(replacePuaGlyphs("§7Boosters: §2⸙§8/§2ꕮ§8/§2⎋")).toBe(
      "§7Boosters: §2⸙§8/§2ꕮ§8/§2⎋",
    );
  });
});

describe("stripMcCodes", () => {
  it("removes color codes and resolves glyphs", () => {
    expect(stripMcCodes(`§6+10${cp(0xe054)} Foraging Fortune`)).toBe(
      "+10☘ Foraging Fortune",
    );
  });
});
