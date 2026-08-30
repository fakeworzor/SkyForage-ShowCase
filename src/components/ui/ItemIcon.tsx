"use client";
/* eslint-disable @next/next/no-img-element */
import { itemIconUrl, MISSING_TEXTURE_URL } from "@/lib/itemIcon";

/** Official item texture, pixel-crisp at any size. If the source fails to load,
 *  it swaps to Minecraft's magenta/black "missing texture" rather than a broken
 *  image (the /api/item-icon proxy also returns that placeholder server-side, so
 *  this mainly covers static/bundled icons and network hiccups). */
export default function ItemIcon({
  itemId,
  size = 24,
  alt = "",
  className = "",
}: {
  itemId: string;
  size?: number;
  alt?: string;
  className?: string;
}) {
  return (
    <img
      src={itemIconUrl(itemId)}
      alt={alt}
      width={size}
      height={size}
      loading="lazy"
      onError={(e) => {
        const img = e.currentTarget;
        if (img.src.endsWith(MISSING_TEXTURE_URL)) return; // avoid a loop
        img.src = MISSING_TEXTURE_URL;
      }}
      className={`pixelated inline-block shrink-0 align-middle ${className}`}
    />
  );
}
