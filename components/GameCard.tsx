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
    case "car-wash":
      return <CarWashThumb />;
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

function CarWashThumb() {
  const body = "M40 150 Q40 132 62 130 L112 128 Q140 78 180 74 L250 74 Q282 78 304 128 L344 132 Q362 136 362 156 L362 196 L40 196 Z";
  return (
    <svg viewBox="0 0 400 300" className="h-full w-full" preserveAspectRatio="xMidYMid slice">
      <defs>
        <linearGradient id="carwash-paint" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#5a88c9" />
          <stop offset="1" stopColor="#1f3f6e" />
        </linearGradient>
        <clipPath id="carwash-dirty">
          <rect x="0" y="0" width="215" height="300" />
        </clipPath>
      </defs>
      <rect width="400" height="300" fill="#8d8a84" />
      <ellipse cx="200" cy="232" rx="180" ry="14" fill="#000" opacity={0.3} />
      <path d={body} fill="url(#carwash-paint)" />
      <path d="M124 128 Q148 88 182 86 L206 86 L206 128 Z M216 128 L216 86 L248 86 Q272 90 290 128 Z" fill="#1d2228" />
      <path d="M150 104 L230 86" stroke="#fff" strokeOpacity={0.25} strokeWidth={8} strokeLinecap="round" />
      <rect x="40" y="186" width="322" height="10" fill="#2a2a2a" />
      {[110, 296].map((cx) => (
        <g key={cx}>
          <circle cx={cx} cy={198} r={32} fill="#151515" />
          <circle cx={cx} cy={198} r={18} fill="#c9cdd1" />
        </g>
      ))}
      <g clipPath="url(#carwash-dirty)">
        <path d={body} fill="#6b5d48" opacity={0.85} />
        <circle cx="110" cy="198" r="32" fill="#4a3a28" opacity={0.7} />
        <circle cx="90" cy="178" r="26" fill="#3b2f22" opacity={0.6} />
      </g>
      <circle cx="248" cy="120" r="16" fill="#fff" opacity={0.9} />
      <circle cx="266" cy="138" r="11" fill="#fff" opacity={0.85} />
      <circle cx="236" cy="146" r="9" fill="#fff" opacity={0.8} />
    </svg>
  );
}
