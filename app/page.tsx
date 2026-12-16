import { GameCard } from "@/components/GameCard";
import { LifetimeStats } from "@/components/LifetimeStats";
import { games } from "@/lib/games";

export default function Home() {
  return (
    <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col px-5 py-12 sm:px-8 sm:py-20">
      <header className="mb-10 sm:mb-14">
        <p className="mb-3 font-mono text-xs uppercase tracking-[0.2em] text-muted">Nothing to win · nothing to lose</p>
        <h1 className="text-4xl font-semibold tracking-tight sm:text-6xl">The Boring App</h1>
        <p className="mt-4 max-w-md text-base leading-relaxed text-muted sm:text-lg">
          A few quietly satisfying things to do with your hands. No scores, no timers, no point.
        </p>
        <div className="mt-4 min-h-5">
          <LifetimeStats />
        </div>
      </header>

      <section className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {games.map((game) => (
          <GameCard key={game.slug} game={game} />
        ))}
      </section>

      <footer className="mt-auto pt-16 text-center text-xs text-muted/70">Best with sound on. Works with a finger or a mouse.</footer>
    </main>
  );
}
