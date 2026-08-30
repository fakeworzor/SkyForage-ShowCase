import { redirect } from "next/navigation";
import { getPlayerBundle } from "@/lib/player";
import PlayerError from "@/components/player/PlayerError";

export default async function PlayerResolvePage({
  params,
}: {
  params: Promise<{ name: string }>;
}) {
  const { name } = await params;
  const bundle = await getPlayerBundle(decodeURIComponent(name));
  if (!bundle.ok) return <PlayerError bundle={bundle} />;
  redirect(
    `/player/${encodeURIComponent(bundle.username)}/${bundle.profile.profileName.toLowerCase()}`,
  );
}
