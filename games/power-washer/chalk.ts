import { clamp, pick, range, type Rng } from "@/lib/random";

export const CHALK_COLORS = ["#fbfaf2", "#ffc9d9", "#ffe680", "#9fdcff", "#b5f0a8", "#ffb48a", "#d5b8ff"];
const MUD = ["#4a3625", "#5a4430", "#3e2d1f"];
const LEAF_COLORS = ["#c8642a", "#d9902f", "#a84a24", "#8a6a2a", "#b8a03a", "#9c3b1f"];
/** What flies off under the spray. */
export const PAVEMENT_DEBRIS = [...CHALK_COLORS, ...MUD, ...LEAF_COLORS];

const TAU = Math.PI * 2;
const FONT = '"Chalkboard SE", "Comic Sans MS", "Marker Felt", "Segoe Print", cursive';
const NAMES = ["MIA", "LEO", "AVA", "SAM", "ZOE", "FREYA", "ALFIE", "HI MUM", "RUBY", "OLLY", "NOAH", "ELSIE"];
/** Keeps drawings out from under the floating header. */
const TOP = 72;

type Ctx = CanvasRenderingContext2D;
type Doodle = (ctx: Ctx, rng: Rng, x: number, y: number, s: number) => void;

/** Strokes `draw` a few times with jitter so lines look rubbed on rather than ruled. */
function chalk(ctx: Ctx, rng: Rng, color: string, width: number, draw: (ctx: Ctx) => void) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  for (let i = 0; i < 3; i++) {
    ctx.save();
    ctx.globalAlpha = 0.5;
    ctx.lineWidth = width * range(rng, 0.75, 1.1);
    ctx.translate(range(rng, -1.5, 1.5), range(rng, -1.5, 1.5));
    ctx.beginPath();
    draw(ctx);
    ctx.stroke();
    ctx.restore();
  }
  ctx.restore();
}

const lineWidth = (s: number) => clamp(s * 0.08, 5, 11);

function text(ctx: Ctx, rng: Rng, color: string, label: string, x: number, y: number, size: number, maxWidth = Infinity) {
  ctx.font = `700 ${size}px ${FONT}`;
  const fit = Math.min(1, maxWidth / ctx.measureText(label).width);
  ctx.font = `700 ${size * fit}px ${FONT}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  chalk(ctx, rng, color, clamp(size * fit * 0.08, 3, 7), (c) => c.strokeText(label, x, y));
}

const sun: Doodle = (ctx, rng, x, y, s) => {
  const color = pick(rng, ["#ffe680", "#ffb48a"]);
  const r = s * 0.4;
  chalk(ctx, rng, color, lineWidth(s), (c) => {
    c.arc(x, y, r, 0, TAU);
    const rays = Math.round(range(rng, 8, 12));
    const offset = rng() * TAU;
    for (let i = 0; i < rays; i++) {
      const a = offset + (i / rays) * TAU;
      c.moveTo(x + Math.cos(a) * r * 1.3, y + Math.sin(a) * r * 1.3);
      c.lineTo(x + Math.cos(a) * s * 0.95, y + Math.sin(a) * s * 0.95);
    }
  });
  if (rng() < 0.7) face(ctx, rng, color, x, y, r);
};

function face(ctx: Ctx, rng: Rng, color: string, x: number, y: number, r: number) {
  chalk(ctx, rng, color, clamp(r * 0.1, 3, 7), (c) => {
    c.moveTo(x - r * 0.35, y - r * 0.25);
    c.arc(x - r * 0.35, y - r * 0.25, 1, 0, TAU);
    c.moveTo(x + r * 0.35, y - r * 0.25);
    c.arc(x + r * 0.35, y - r * 0.25, 1, 0, TAU);
    c.moveTo(x - r * 0.45, y + r * 0.15);
    c.quadraticCurveTo(x, y + r * 0.6, x + r * 0.45, y + r * 0.15);
  });
}

const smiley: Doodle = (ctx, rng, x, y, s) => {
  const color = pick(rng, CHALK_COLORS);
  chalk(ctx, rng, color, lineWidth(s), (c) => c.arc(x, y, s * 0.8, 0, TAU));
  face(ctx, rng, color, x, y, s * 0.8);
};

const flower: Doodle = (ctx, rng, x, y, s) => {
  const head = { x, y: y - s * 0.35 };
  chalk(ctx, rng, "#b5f0a8", lineWidth(s), (c) => {
    c.moveTo(x, y + s * 0.95);
    c.quadraticCurveTo(x - s * 0.1, y + s * 0.3, head.x, head.y);
    c.moveTo(x - s * 0.02, y + s * 0.5);
    c.quadraticCurveTo(x - s * 0.4, y + s * 0.3, x - s * 0.45, y + s * 0.55);
  });
  const petals = Math.round(range(rng, 5, 7));
  chalk(ctx, rng, pick(rng, ["#ffc9d9", "#d5b8ff", "#9fdcff", "#ffb48a"]), lineWidth(s), (c) => {
    for (let i = 0; i < petals; i++) {
      const a = (i / petals) * TAU;
      const px = head.x + Math.cos(a) * s * 0.36;
      const py = head.y + Math.sin(a) * s * 0.36;
      c.moveTo(px + s * 0.2, py);
      c.arc(px, py, s * 0.2, 0, TAU);
    }
  });
  chalk(ctx, rng, "#ffe680", lineWidth(s), (c) => c.arc(head.x, head.y, s * 0.12, 0, TAU));
};

const heart: Doodle = (ctx, rng, x, y, s) => {
  chalk(ctx, rng, pick(rng, ["#ffc9d9", "#ff9db5", "#d5b8ff"]), lineWidth(s), (c) => {
    c.moveTo(x, y + s * 0.8);
    c.bezierCurveTo(x - s * 1.1, y + s * 0.1, x - s * 0.7, y - s * 0.9, x, y - s * 0.35);
    c.bezierCurveTo(x + s * 0.7, y - s * 0.9, x + s * 1.1, y + s * 0.1, x, y + s * 0.8);
  });
};

const house: Doodle = (ctx, rng, x, y, s) => {
  const w = s * 1.3;
  const top = y - s * 0.1;
  const base = y + s * 0.85;
  chalk(ctx, rng, pick(rng, CHALK_COLORS), lineWidth(s), (c) => {
    c.rect(x - w / 2, top, w, base - top);
    c.moveTo(x + s * 0.12, base);
    c.lineTo(x + s * 0.12, base - s * 0.45);
    c.lineTo(x + s * 0.38, base - s * 0.45);
    c.lineTo(x + s * 0.38, base);
    c.rect(x - s * 0.45, top + s * 0.2, s * 0.3, s * 0.25);
  });
  chalk(ctx, rng, pick(rng, ["#ffb48a", "#ffc9d9", "#d5b8ff"]), lineWidth(s), (c) => {
    c.moveTo(x - w / 2 - s * 0.12, top);
    c.lineTo(x, y - s * 0.9);
    c.lineTo(x + w / 2 + s * 0.12, top);
  });
};

const person: Doodle = (ctx, rng, x, y, s) => {
  chalk(ctx, rng, pick(rng, CHALK_COLORS), lineWidth(s), (c) => {
    c.arc(x, y - s * 0.6, s * 0.25, 0, TAU);
    c.moveTo(x, y - s * 0.35);
    c.lineTo(x, y + s * 0.35);
    c.lineTo(x - s * 0.35, y + s * 0.9);
    c.moveTo(x, y + s * 0.35);
    c.lineTo(x + s * 0.35, y + s * 0.9);
    c.moveTo(x - s * 0.5, y - s * 0.3);
    c.lineTo(x, y - s * 0.05);
    c.lineTo(x + s * 0.5, y - s * 0.4);
  });
};

const star: Doodle = (ctx, rng, x, y, s) => {
  const turn = rng() * 0.4 - 0.2;
  chalk(ctx, rng, pick(rng, ["#ffe680", "#fbfaf2", "#9fdcff"]), lineWidth(s), (c) => {
    for (let i = 0; i <= 10; i++) {
      const r = i % 2 ? s * 0.4 : s * 0.9;
      const a = turn - Math.PI / 2 + (i / 10) * TAU;
      if (i === 0) c.moveTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
      else c.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
    }
  });
};

const rainbow: Doodle = (ctx, rng, x, y, s) => {
  const bands = ["#ffc9d9", "#ffb48a", "#ffe680", "#b5f0a8", "#9fdcff", "#d5b8ff"];
  const width = lineWidth(s) * 1.4;
  bands.forEach((color, i) => {
    chalk(ctx, rng, color, width, (c) => c.arc(x, y + s * 0.6, s * 1.05 - i * width, Math.PI, TAU));
  });
};

const spiral: Doodle = (ctx, rng, x, y, s) => {
  const turns = range(rng, 3, 4.5);
  chalk(ctx, rng, pick(rng, CHALK_COLORS), lineWidth(s), (c) => {
    for (let t = 0; t <= 1; t += 0.01) {
      const a = t * turns * TAU;
      const r = t * s * 0.9;
      if (t === 0) c.moveTo(x, y);
      else c.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
    }
  });
};

const name: Doodle = (ctx, rng, x, y, s) => {
  text(ctx, rng, pick(rng, CHALK_COLORS), pick(rng, NAMES), x, y, s * 0.8, s * 2.2);
};

const DOODLES: Doodle[] = [sun, smiley, flower, heart, house, person, star, rainbow, spiral, name];

function hopscotch(ctx: Ctx, rng: Rng, cx: number, bottom: number, cell: number) {
  const rows = [[1], [2], [3], [4, 5], [6], [7, 8], [9], [10]];
  const color = pick(rng, ["#fbfaf2", "#fbfaf2", "#ffe680", "#9fdcff"]);
  const boxes = rows.flatMap((row, r) =>
    row.map((n, i) => ({ n, x: cx - (row.length * cell) / 2 + i * cell, y: bottom - (r + 1) * cell })),
  );
  chalk(ctx, rng, color, lineWidth(cell * 1.1), (c) => {
    for (const b of boxes) c.rect(b.x, b.y, cell, cell);
  });
  for (const b of boxes) text(ctx, rng, color, String(b.n), b.x + cell / 2, b.y + cell / 2, cell * 0.55);
}

type Print = (ctx: Ctx, rng: Rng, size: number, side: number) => void;

/** Boot sole pointing along +x, centred on the origin. */
const bootPrint: Print = (ctx, rng, L) => {
  const sole = new Path2D();
  sole.ellipse(L * 0.16, 0, L * 0.34, L * 0.19, 0, 0, TAU);
  sole.moveTo(-L * 0.12, 0);
  sole.ellipse(-L * 0.3, 0, L * 0.19, L * 0.15, 0, 0, TAU);
  ctx.fillStyle = pick(rng, MUD);
  ctx.fill(sole);
  ctx.save();
  ctx.clip(sole);
  ctx.strokeStyle = "rgba(25,16,8,0.55)";
  ctx.lineWidth = L * 0.05;
  ctx.beginPath();
  for (let x = -L * 0.5; x < L * 0.5; x += L * 0.12) {
    ctx.moveTo(x, -L * 0.25);
    ctx.lineTo(x + L * 0.04, L * 0.25);
  }
  ctx.stroke();
  ctx.restore();
};

const pawPrint: Print = (ctx, rng, s) => {
  ctx.fillStyle = pick(rng, MUD);
  ctx.beginPath();
  ctx.ellipse(-s * 0.15, 0, s * 0.3, s * 0.36, 0, 0, TAU);
  ctx.fill();
  for (const a of [-0.95, -0.32, 0.32, 0.95]) {
    ctx.beginPath();
    ctx.arc(s * 0.45 * Math.cos(a * 0.8) + s * 0.1, s * 0.5 * Math.sin(a), s * 0.14, 0, TAU);
    ctx.fill();
  }
};

/** Prints walking edge to edge along a gentle curve, the mud wearing off as they go. */
function trail(ctx: Ctx, rng: Rng, w: number, h: number, size: number, stride: number, print: Print) {
  const horizontal = rng() < 0.6;
  const p0 = horizontal ? { x: -size, y: range(rng, 0.25, 0.9) * h } : { x: range(rng, 0.15, 0.85) * w, y: h + size };
  const p1 = horizontal ? { x: w + size, y: range(rng, 0.25, 0.9) * h } : { x: range(rng, 0.15, 0.85) * w, y: TOP };
  const [a, b] = rng() < 0.5 ? [p0, p1] : [p1, p0];
  const mid = { x: (a.x + b.x) / 2 + range(rng, -0.2, 0.2) * w, y: (a.y + b.y) / 2 + range(rng, -0.2, 0.2) * h };
  const at = (t: number) => ({
    x: (1 - t) ** 2 * a.x + 2 * (1 - t) * t * mid.x + t ** 2 * b.x,
    y: (1 - t) ** 2 * a.y + 2 * (1 - t) * t * mid.y + t ** 2 * b.y,
  });

  let prev = at(0);
  let walked = 0;
  let side = 1;
  let steps = 0;
  for (let t = 0.002; t <= 1; t += 0.002) {
    const p = at(t);
    walked += Math.hypot(p.x - prev.x, p.y - prev.y);
    const angle = Math.atan2(p.y - prev.y, p.x - prev.x);
    prev = p;
    if (walked < stride) continue;
    walked = 0;
    side = -side;
    steps++;
    ctx.save();
    ctx.translate(p.x - Math.sin(angle) * side * size * 0.3, p.y + Math.cos(angle) * side * size * 0.3);
    ctx.rotate(angle + range(rng, -0.12, 0.12));
    ctx.globalAlpha = clamp(0.92 - steps * 0.025, 0.45, 0.92);
    print(ctx, rng, size, side);
    ctx.restore();
  }
}

function leaf(ctx: Ctx, rng: Rng, x: number, y: number, s: number) {
  const width = range(rng, 0.38, 0.7);
  const color = pick(rng, LEAF_COLORS);
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rng() * TAU);
  const blade = new Path2D();
  blade.moveTo(-s, 0);
  blade.quadraticCurveTo(-s * 0.1, -s * width * 1.3, s, 0);
  blade.quadraticCurveTo(-s * 0.1, s * width * 1.3, -s, 0);
  ctx.fillStyle = color;
  ctx.fill(blade);

  ctx.save();
  ctx.clip(blade);
  for (let i = 0; i < 5; i++) {
    const r = s * range(rng, 0.2, 0.5);
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, r);
    g.addColorStop(0, "rgba(60,25,5,0.3)");
    g.addColorStop(1, "rgba(60,25,5,0)");
    ctx.save();
    ctx.translate(range(rng, -0.7, 0.7) * s, range(rng, -0.3, 0.3) * s * width);
    ctx.fillStyle = g;
    ctx.fillRect(-r, -r, r * 2, r * 2);
    ctx.restore();
  }
  ctx.restore();

  ctx.strokeStyle = "rgba(70,35,10,0.55)";
  ctx.lineCap = "round";
  ctx.lineWidth = Math.max(1.2, s * 0.05);
  ctx.beginPath();
  ctx.moveTo(-s * 1.3, 0);
  ctx.lineTo(s * 0.9, 0);
  for (let i = 1; i <= 3; i++) {
    const vx = -s * 0.75 + i * s * 0.4;
    for (const dir of [-1, 1]) {
      ctx.moveTo(vx - s * 0.2, 0);
      ctx.lineTo(vx + s * 0.05, dir * s * width * 0.55);
    }
  }
  ctx.lineWidth = Math.max(1, s * 0.03);
  ctx.stroke();
  ctx.restore();
}

/** Wet leaves plastered flat: a few strays, the rest blown into a drift. */
export function paintLeaves(ctx: Ctx, w: number, h: number, rng: Rng) {
  const s = clamp(Math.min(w, h) * 0.05, 22, 46);
  const strays = Math.round(range(rng, 4, 8));
  for (let i = 0; i < strays; i++) leaf(ctx, rng, rng() * w, range(rng, TOP, h), s * range(rng, 0.8, 1.2));
  const drift = { x: pick(rng, [0.08, 0.92]) * w, y: range(rng, 0.6, 0.92) * h };
  const count = Math.round(range(rng, 8, 14));
  for (let i = 0; i < count; i++) {
    const a = rng() * TAU;
    const d = Math.sqrt(rng()) * s * 4;
    leaf(ctx, rng, drift.x + Math.cos(a) * d * 1.4, drift.y + Math.sin(a) * d, s * range(rng, 0.8, 1.25));
  }
}

/** A week's worth of kids' chalk drawings, on a transparent layer. */
export function paintChalk(ctx: Ctx, w: number, h: number, rng: Rng) {
  const margin = Math.max(20, Math.min(w, h) * 0.05);
  const cell = clamp(Math.min((h - TOP - margin) / 8.4, w * 0.11), 30, 72);
  const hopLeft = rng() < 0.5;
  const hopX = hopLeft ? margin + cell * 1.2 : w - margin - cell * 1.2;
  const hopBottom = TOP + (h - TOP - cell * 8) / 2 + cell * 8;
  hopscotch(ctx, rng, hopX, hopBottom, cell);

  const left = hopLeft ? hopX + cell * 1.2 + margin : margin;
  const right = hopLeft ? w - margin : hopX - cell * 1.2 - margin;
  const regionW = right - left;
  const regionH = h - TOP - margin;
  const cols = Math.max(1, Math.round(regionW / 300));
  const rows = Math.max(2, Math.round(regionH / 260));
  const cw = regionW / cols;
  const ch = regionH / rows;
  const named = Math.floor(rng() * cols * rows);
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const i = r * cols + c;
      if (i !== named && rng() < 0.35) continue;
      const doodle = i === named ? name : pick(rng, DOODLES);
      const s = Math.min(cw, ch) * range(rng, 0.3, 0.4);
      const x = left + (c + 0.5) * cw + range(rng, -0.2, 0.2) * cw;
      const y = TOP + (r + 0.5) * ch + range(rng, -0.18, 0.18) * ch;
      doodle(ctx, rng, x, y, s);
    }
  }

  const unit = clamp(Math.min(w, h) * 0.085, 44, 80);
  const boots = rng() < 0.5 ? 1 : 2;
  for (let i = 0; i < boots; i++) trail(ctx, rng, w, h, unit, unit * 1.5, bootPrint);
  if (rng() < 0.6) trail(ctx, rng, w, h, unit * 0.4, unit * 0.55, pawPrint);

  ctx.save();
  ctx.globalCompositeOperation = "destination-out";
  for (let i = 0; i < (w * h) / 25; i++) {
    ctx.fillStyle = `rgba(0,0,0,${range(rng, 0.2, 0.6)})`;
    ctx.fillRect(rng() * w, rng() * h, 1.5, 1.5);
  }
  ctx.restore();
}
