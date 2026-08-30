import type { CSSProperties, ReactNode } from "react";
import { replacePuaGlyphs, stripMcCodes } from "@/lib/mc";

export { stripMcCodes };

const COLORS: Record<string, string> = {
  "0": "#000000",
  "1": "#0000AA",
  "2": "#00AA00",
  "3": "#00AAAA",
  "4": "#AA0000",
  "5": "#AA00AA",
  "6": "#FFAA00",
  "7": "#AAAAAA",
  "8": "#555555",
  "9": "#5555FF",
  a: "#55FF55",
  b: "#55FFFF",
  c: "#FF5555",
  d: "#FF55FF",
  e: "#FFFF55",
  f: "#FFFFFF",
};

/** Renders a Minecraft §-coded string with its colors and styles. */
export default function McText({ text: rawText }: { text: string }) {
  // Swap Hypixel's resource-pack glyphs for the official public symbols
  // (browsers can't render the private-use characters).
  const text = replacePuaGlyphs(rawText);
  const parts: ReactNode[] = [];
  let style: CSSProperties = {};
  let buffer = "";
  let key = 0;

  const flush = () => {
    if (buffer) {
      parts.push(
        <span key={key++} style={{ ...style }}>
          {buffer}
        </span>,
      );
      buffer = "";
    }
  };

  for (let i = 0; i < text.length; i++) {
    if (text[i] === "§" && i + 1 < text.length) {
      flush();
      const code = text[i + 1].toLowerCase();
      i++;
      if (COLORS[code]) style = { color: COLORS[code] };
      else if (code === "l") style = { ...style, fontWeight: "bold" };
      else if (code === "o") style = { ...style, fontStyle: "italic" };
      else if (code === "n") style = { ...style, textDecoration: "underline" };
      else if (code === "m")
        style = { ...style, textDecoration: "line-through" };
      else if (code === "r") style = {};
    } else {
      buffer += text[i];
    }
  }
  flush();
  return <span className="mc-symbols">{parts}</span>;
}
