"use server";

import { updateTag } from "next/cache";
import { clearProfilesCache } from "@/lib/hypixel/client";

export async function refreshProfile() {
  clearProfilesCache();
  updateTag("hypixel-profiles");
}
