import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { games, getGame } from "@/lib/games";

export function generateStaticParams() {
  return games.map((g) => ({ game: g.slug }));
}

export async function generateMetadata(props: PageProps<"/play/[game]">): Promise<Metadata> {
  const { game } = await props.params;
  const def = getGame(game);
  return def ? { title: def.title, description: def.tagline } : {};
}

export default async function PlayPage(props: PageProps<"/play/[game]">) {
  const { game } = await props.params;
  const def = getGame(game);
  if (!def) notFound();
  const Game = def.Component;
  return <Game />;
}
