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
    case "pavement-chalk":
      return <ChalkThumb />;
    case "window-wash":
      return <WindowThumb />;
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

function ChalkThumb() {
  const slabs: { x: number; y: number }[] = [];
  for (let r = 0; r < 4; r++) {
    for (let c = -1; c < 5; c++) slabs.push({ x: c * 100 + (r % 2 ? 50 : 0), y: r * 100 - 20 });
  }
  const hop = [[1], [2], [3], [4, 5], [6]];
  const chalk = { fill: "none", strokeWidth: 6, strokeLinecap: "round", strokeLinejoin: "round", opacity: 0.85 } as const;
  return (
    <svg viewBox="0 0 400 300" className="h-full w-full" preserveAspectRatio="xMidYMid slice">
      <defs>
        <clipPath id="chalk-left">
          <path d="M0 0 H400 V300 H0 Z M400 0 C330 60 300 130 250 170 C200 210 170 260 150 300 H400 Z" clipRule="evenodd" />
        </clipPath>
      </defs>
      <rect width="400" height="300" fill="#4e4a44" />
      {slabs.map((s, i) => (
        <rect key={i} x={s.x + 3} y={s.y + 3} width={94} height={94} rx={4} fill={["#6f7275", "#676a6d", "#77797c", "#606366"][i % 4]} />
      ))}
      <rect width="400" height="300" fill="#9fc6e0" opacity={0.08} />
      <g clipPath="url(#chalk-left)">
        {hop.flatMap((row, r) =>
          row.map((n, i) => (
            <rect key={n} x={90 - (row.length * 44) / 2 + i * 44} y={258 - (r + 1) * 44} width={44} height={44} stroke="#fbfaf2" {...chalk} />
          )),
        )}
        <circle cx="270" cy="80" r="30" stroke="#ffe680" {...chalk} />
        {Array.from({ length: 10 }, (_, i) => {
          const a = (i / 10) * Math.PI * 2;
          return (
            <path
              key={i}
              d={`M${270 + Math.cos(a) * 42} ${80 + Math.sin(a) * 42} L${270 + Math.cos(a) * 60} ${80 + Math.sin(a) * 60}`}
              stroke="#ffe680"
              {...chalk}
            />
          );
        })}
        <path d="M300 240 C250 190 270 150 300 180 C330 150 350 190 300 240 Z" stroke="#ffc9d9" {...chalk} />
        <path d="M150 190 A50 50 0 0 1 250 190" stroke="#9fdcff" {...chalk} />
        <path d="M162 190 A38 38 0 0 1 238 190" stroke="#ffc9d9" {...chalk} />
      </g>
      <path d="M400 0 C330 60 300 130 250 170 C200 210 170 260 150 300" fill="none" stroke="#fff" strokeOpacity={0.3} strokeWidth={10} strokeLinecap="round" />
    </svg>
  );
}

function WindowThumb() {
  const panes = [
    { x: 70, y: 46, width: 124, height: 56 },
    { x: 206, y: 46, width: 124, height: 56 },
    { x: 70, y: 114, width: 124, height: 130 },
    { x: 206, y: 114, width: 124, height: 130 },
  ];
  const bricks: { x: number; y: number }[] = [];
  for (let r = 0; r < 9; r++) {
    for (let c = -1; c < 6; c++) bricks.push({ x: c * 70 + (r % 2 ? 35 : 0), y: r * 34 });
  }
  return (
    <svg viewBox="0 0 400 300" className="h-full w-full" preserveAspectRatio="xMidYMid slice">
      <defs>
        <linearGradient id="window-glass" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#6f8fa8" />
          <stop offset="1" stopColor="#1c242c" />
        </linearGradient>
        <clipPath id="window-panes">
          {panes.map((p, i) => (
            <rect key={i} {...p} />
          ))}
        </clipPath>
        <clipPath id="window-dirty">
          <path d="M0 0 H400 V300 H0 Z M400 0 L230 0 L230 300 L400 300 Z" clipRule="evenodd" />
        </clipPath>
      </defs>
      <rect width="400" height="300" fill="#cdc4b5" />
      {bricks.map((b, i) => (
        <rect key={i} x={b.x + 3} y={b.y + 3} width={64} height={28} rx={2} fill={["#b65a3c", "#a9503a", "#c0664a", "#9f4a35"][i % 4]} />
      ))}
      <rect x="56" y="32" width="288" height="226" fill="#f3f2ee" />
      <rect x="48" y="254" width="304" height="14" fill="#d8d3c8" />
      <g clipPath="url(#window-panes)">
        <rect x="56" y="32" width="288" height="226" fill="url(#window-glass)" />
        <path d="M90 244 L130 244 L230 46 L190 46 Z" fill="#fff" opacity={0.12} />
        <g clipPath="url(#window-dirty)">
          <rect x="56" y="32" width="288" height="226" fill="#8a8270" opacity={0.75} />
          <circle cx="120" cy="170" r="12" fill="#ece9df" />
          <circle cx="160" cy="80" r="8" fill="#ece9df" />
        </g>
        <rect x="230" y="32" width="114" height="226" fill="rgb(205,225,242)" opacity={0.35} />
        <rect x="230" y="32" width="114" height="120" fill="url(#window-glass)" />
        <path d="M250 152 L330 152 L270 46 L250 46 Z" fill="#fff" opacity={0.08} />
      </g>
      <g transform="translate(287 152)">
        <rect x="-50" y="-3" width="100" height="9" rx="2" fill="#b9bec4" />
        <rect x="-50" y="5" width="100" height="6" rx="2" fill="#1e1e1e" />
        <path d="M0 -3 V-60" stroke="#e0a126" strokeWidth="9" strokeLinecap="round" />
        <path d="M0 -36 V-60" stroke="#2b2b2b" strokeWidth="11" strokeLinecap="round" />
      </g>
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
