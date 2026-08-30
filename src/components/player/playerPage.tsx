import type { ReactNode } from "react";
import { getPlayerBundle, type PlayerBundle } from "@/lib/player";
import PlayerError from "./PlayerError";
import PlayerHeader from "./PlayerHeader";

export type OkBundle = Extract<PlayerBundle, { ok: true }>;

export type PlayerParams = Promise<{ name: string; profile: string }>;

/** Shared shell for every player tab page: fetch (request-deduped) → header + tab. */
export async function playerPage(
  params: PlayerParams,
  activeTab: string,
  render: (bundle: OkBundle) => ReactNode | Promise<ReactNode>,
) {
  const { name, profile } = await params;
  const bundle = await getPlayerBundle(
    decodeURIComponent(name),
    decodeURIComponent(profile).toLowerCase(),
  );
  if (!bundle.ok) return <PlayerError bundle={bundle} />;
  const content = await render(bundle);
  return (
    <div>
      <PlayerHeader
        username={bundle.username}
        uuid={bundle.uuid}
        profiles={bundle.profiles}
        currentProfileSlug={bundle.profile.profileName.toLowerCase()}
        currentProfileName={bundle.profile.profileName}
        foragingXp={bundle.profile.member.foragingXp}
        huntingXp={bundle.profile.member.huntingXp}
        foragingLevelCap={bundle.profile.member.foragingLevelCap}
        skillsShared={bundle.profile.member.apiSettings.skills}
        activeTab={activeTab}
      />
      {content}
    </div>
  );
}
