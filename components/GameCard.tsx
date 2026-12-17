import Link from "next/link";
import type { GameDef } from "@/lib/games";
import { GameStatLine } from "@/components/LifetimeStats";

export function GameCard({ game }: { game: GameDef }) {
  return (
    <Link
      href={`/play/${game.slug}`}
      className="group flex flex-col overflow-hidden rounded-3xl bg-card shadow-[0_1px_2px_rgba(0,0,0,0.04),0_8px_24px_-12px_rgba(60,40,10,0.18)] ring-1 ring-black/5 transition duration-300 hover:-translate-y-1 hover:shadow-[0_2px_4px_rgba(0,0,0,0.05),0_18px_40px_-16px_rgba(60,40,10,0.3)] active:scale-[0.99]"
    >
      <div className="aspect-[4/3] overflow-hidden">
        <div className="h-full w-full transition duration-500 group-hover:scale-[1.04]">
          <Thumbnail slug={game.slug} />
        </div>
      </div>
      <div className="flex flex-1 flex-col gap-1 p-5">
        <h2 className="text-lg font-semibold tracking-tight">{game.title}</h2>
        <p className="text-sm leading-relaxed text-muted">{game.tagline}</p>
        <div className="mt-auto pt-3 font-mono text-xs text-muted/80">
          <GameStatLine statsKey={game.statsKey} />
        </div>
      </div>
    </Link>
  );
}

function Thumbnail({ slug }: { slug: string }) {
  switch (slug) {
    case "power-washer":
      return <WasherThumb />;
    default:
      return <div className="h-full w-full bg-neutral-200" />;
  }
}

function WasherThumb() {
  const rows = 9;
  const bricks: { x: number; y: number }[] = [];
  for (let r = 0; r < rows; r++) {
    for (let c = -1; c < 6; c++) bricks.push({ x: c * 70 + (r % 2 ? 35 : 0), y: r * 34 });
  }
  return (
    <svg viewBox="0 0 400 300" className="h-full w-full" preserveAspectRatio="xMidYMid slice">
      <defs>
        <clipPath id="washer-dirty">
          <path d="M0 0 H400 V300 H0 Z M60 300 C120 200 180 240 230 150 C270 80 330 110 400 40 V300 Z" clipRule="evenodd" />
        </clipPath>
      </defs>
      <rect width="400" height="300" fill="#d8cfc2" />
      {bricks.map((b, i) => (
        <rect key={i} x={b.x + 3} y={b.y + 3} width={64} height={28} rx={2} fill={["#b65a3c", "#a9503a", "#c0664a", "#9f4a35"][i % 4]} />
      ))}
      <g clipPath="url(#washer-dirty)">
        <rect width="400" height="300" fill="#5d5440" opacity={0.82} />
        <circle cx="90" cy="80" r="60" fill="#3f3a2a" opacity={0.5} />
        <circle cx="300" cy="230" r="70" fill="#4a4a2e" opacity={0.4} />
      </g>
      <path d="M60 300 C120 200 180 240 230 150 C270 80 330 110 400 40" fill="none" stroke="#fff" strokeOpacity={0.35} strokeWidth={10} strokeLinecap="round" />
    </svg>
  );
}
