import type { ReactNode } from "react";
import { ImageResponse } from "next/og";

export const ogAlt =
  "The Boring App: quietly satisfying cleaning games. Power washer, car wash, pavement chalk, and window wash. No scores, no timers.";

export const ogSize = { width: 1200, height: 630 };

export const ogContentType = "image/png";

const cardWidth = 252;
const artHeight = 168;

export function renderOgImage() {
  return new ImageResponse(<OgCard />, { ...ogSize });
}

function OgCard() {
  return (
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        background: "#f6f1e7",
        color: "#2b2a26",
        padding: "56px 64px 48px",
        fontFamily: "geist",
      }}
    >
      <div style={{ display: "flex", flexDirection: "column" }}>
        <div style={{ display: "flex", fontSize: 18, letterSpacing: 3.4, color: "#7b766b" }}>
          NOTHING TO WIN · NOTHING TO LOSE
        </div>
        <div style={{ display: "flex", marginTop: 18, fontSize: 84, letterSpacing: -2.4, lineHeight: 1 }}>
          The Boring App
        </div>
        <div style={{ display: "flex", marginTop: 20, fontSize: 30, lineHeight: 1.35, color: "#7b766b" }}>
          Quietly satisfying things to clean. No scores, no timers.
        </div>
      </div>

      <div style={{ display: "flex", gap: 20 }}>
        <GameCard label="Power Washer">
          <WasherArt />
        </GameCard>
        <GameCard label="Car Wash">
          <CarArt />
        </GameCard>
        <GameCard label="Pavement Chalk">
          <ChalkArt />
        </GameCard>
        <GameCard label="Window Wash">
          <WindowArt />
        </GameCard>
      </div>
    </div>
  );
}

function GameCard({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div
      style={{
        width: cardWidth,
        display: "flex",
        flexDirection: "column",
        background: "#fffdf8",
        borderRadius: 24,
        overflow: "hidden",
        border: "1px solid rgba(43, 42, 38, 0.08)",
        boxShadow: "0px 10px 28px rgba(60, 40, 10, 0.12)",
      }}
    >
      <div style={{ display: "flex", width: cardWidth, height: artHeight, overflow: "hidden" }}>{children}</div>
      <div
        style={{
          display: "flex",
          alignItems: "center",
          height: 52,
          padding: "0 16px",
          fontSize: 20,
          letterSpacing: -0.3,
        }}
      >
        {label}
      </div>
    </div>
  );
}

function WasherArt() {
  const bricks = [];
  const colors = ["#b65a3c", "#a9503a", "#c0664a", "#9f4a35"];
  let i = 0;
  for (let row = 0; row < 8; row++) {
    for (let col = -1; col < 7; col++) {
      bricks.push(
        <rect
          key={i}
          x={col * 42 + (row % 2 ? 21 : 0) + 2}
          y={row * 22 + 2}
          width={38}
          height={18}
          rx={1.5}
          fill={colors[i % colors.length]}
        />,
      );
      i++;
    }
  }

  return (
    <svg width={cardWidth} height={artHeight} viewBox={`0 0 ${cardWidth} ${artHeight}`} style={{ display: "flex" }}>
      <rect width={cardWidth} height={artHeight} fill="#d8cfc2" />
      {bricks}
      <path d="M0 0 H158 C132 36 168 62 128 104 C96 138 118 168 78 168 H0 Z" fill="#5d5440" opacity={0.82} />
      <path
        d="M158 0 C132 36 168 62 128 104 C96 138 118 168 78 168"
        fill="none"
        stroke="#ffffff"
        strokeWidth={8}
        strokeLinecap="round"
        opacity={0.55}
      />
    </svg>
  );
}

function CarArt() {
  const body =
    "M34 104 Q34 90 52 88 L82 86 Q104 52 136 50 L168 50 Q192 52 210 86 L222 88 Q230 90 230 104 L230 124 L34 124 Z";
  return (
    <svg width={cardWidth} height={artHeight} viewBox={`0 0 ${cardWidth} ${artHeight}`} style={{ display: "flex" }}>
      <rect width={cardWidth} height={artHeight} fill="#8d8a84" />
      <ellipse cx={132} cy={140} rx={96} ry={8} fill="#000000" opacity={0.28} />
      <path d={body} fill="#4f86c8" />
      <path d="M90 86 Q106 62 134 60 L146 60 L146 86 Z" fill="#1d2228" />
      <path d="M156 86 L156 60 L168 60 Q184 64 200 86 Z" fill="#1d2228" />
      <path d="M112 72 L188 60" stroke="#ffffff" strokeWidth={6} strokeLinecap="round" opacity={0.3} />
      <rect x={34} y={118} width={196} height={7} rx={2} fill="#2a2a2a" />
      <circle cx={78} cy={126} r={18} fill="#151515" />
      <circle cx={78} cy={126} r={9} fill="#c9cdd1" />
      <circle cx={188} cy={126} r={18} fill="#151515" />
      <circle cx={188} cy={126} r={9} fill="#c9cdd1" />
      <circle cx={62} cy={108} r={20} fill="#6b5d48" opacity={0.9} />
      <circle cx={86} cy={96} r={14} fill="#4a3a28" opacity={0.72} />
      <circle cx={70} cy={126} r={16} fill="#4a3a28" opacity={0.8} />
      <circle cx={176} cy={74} r={9} fill="#ffffff" opacity={0.94} />
      <circle cx={198} cy={90} r={6} fill="#ffffff" opacity={0.9} />
      <circle cx={208} cy={70} r={5} fill="#ffffff" opacity={0.86} />
    </svg>
  );
}

function ChalkArt() {
  const slabs = [];
  for (let row = 0; row < 3; row++) {
    for (let col = -1; col < 4; col++) {
      slabs.push(
        <rect
          key={`${row}-${col}`}
          x={col * 72 + (row % 2 ? 36 : 0) + 2}
          y={row * 60 + 2}
          width={68}
          height={56}
          rx={3}
          fill={["#6f7275", "#676a6d", "#77797c", "#606366"][(row + col) & 3]}
        />,
      );
    }
  }

  return (
    <svg width={cardWidth} height={artHeight} viewBox={`0 0 ${cardWidth} ${artHeight}`} style={{ display: "flex" }}>
      <rect width={cardWidth} height={artHeight} fill="#4e4a44" />
      {slabs}
      <rect x={36} y={112} width={34} height={34} fill="none" stroke="#fbfaf2" strokeWidth={4} opacity={0.9} />
      <rect x={70} y={112} width={34} height={34} fill="none" stroke="#fbfaf2" strokeWidth={4} opacity={0.9} />
      <rect x={53} y={78} width={34} height={34} fill="none" stroke="#fbfaf2" strokeWidth={4} opacity={0.9} />
      <rect x={53} y={44} width={34} height={34} fill="none" stroke="#fbfaf2" strokeWidth={4} opacity={0.9} />
      <circle cx={176} cy={52} r={14} fill="none" stroke="#ffe680" strokeWidth={4} />
      <path
        d="M176 28 V36 M176 68 V76 M152 52 H160 M192 52 H200 M159 35 L165 41 M193 35 L187 41 M159 69 L165 63 M193 69 L187 63"
        stroke="#ffe680"
        strokeWidth={4}
        strokeLinecap="round"
      />
      <path d="M188 168 C206 120 198 78 230 36" fill="none" stroke="#ffffff" strokeWidth={8} strokeLinecap="round" opacity={0.4} />
      <path d="M210 0 H252 V168 H196 C214 120 208 60 226 0 Z" fill="#d5dde2" opacity={0.3} />
    </svg>
  );
}

function WindowArt() {
  const bricks = [];
  const colors = ["#b65a3c", "#a9503a", "#c0664a", "#9f4a35"];
  let i = 0;
  for (let row = 0; row < 8; row++) {
    for (let col = -1; col < 7; col++) {
      bricks.push(
        <rect
          key={i}
          x={col * 42 + (row % 2 ? 21 : 0) + 2}
          y={row * 22 + 2}
          width={38}
          height={18}
          rx={1.5}
          fill={colors[i % colors.length]}
        />,
      );
      i++;
    }
  }

  return (
    <svg width={cardWidth} height={artHeight} viewBox={`0 0 ${cardWidth} ${artHeight}`} style={{ display: "flex" }}>
      <rect width={cardWidth} height={artHeight} fill="#cdc4b5" />
      {bricks}
      <rect x={36} y={22} width={180} height={128} rx={2} fill="#f3f2ee" />
      <rect x={46} y={32} width={76} height={48} fill="#8a8270" />
      <rect x={130} y={32} width={76} height={48} fill="#6f8fa8" />
      <rect x={46} y={88} width={76} height={50} fill="#6d6556" />
      <circle cx={70} cy={112} r={6} fill="#ece9df" />
      <rect x={130} y={88} width={76} height={50} fill="#cfe3f2" />
      <path d="M142 138 L176 138 L158 96 L142 96 Z" fill="#ffffff" opacity={0.18} />
      <rect x={122} y={22} width={8} height={128} fill="#f3f2ee" />
      <rect x={36} y={80} width={180} height={8} fill="#f3f2ee" />
      <rect x={118} y={78} width={78} height={8} rx={2} fill="#b9bec4" />
      <rect x={118} y={85} width={78} height={5} rx={1} fill="#1e1e1e" />
      <path d="M156 78 V48" stroke="#e0a126" strokeWidth={7} strokeLinecap="round" />
      <path d="M156 58 V46" stroke="#2b2b2b" strokeWidth={8} strokeLinecap="round" />
    </svg>
  );
}
