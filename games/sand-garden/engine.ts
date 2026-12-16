import { NoiseVoice, tick } from "@/lib/audio";
import { buzz } from "@/lib/haptics";
import { clamp, mulberry32, pick, randomSeed, range } from "@/lib/random";
import { addStat, PX_PER_METER } from "@/lib/stats";
import { type CanvasSize, createLayer, type Layer, resizeLayer } from "@/lib/useCanvas";
import type { Point } from "@/lib/usePointerStroke";

const TINES = 5;
const MAX_STONES = 8;
const SMOOTH_SECONDS = 1.1;
const TAU = Math.PI * 2;
const SAND = "#e9dbbd";
const STONE_TONES = ["#7d7b76", "#6b6a66", "#8d8a83", "#5e5d5a", "#9a958b"];

type Stone = { nx: number; ny: number; size: number; aspect: number; rotation: number; tone: string };
type Stroke = { centers: Point[]; tines: Point[][]; dir: Point | null };

type Callbacks = {
  onStonesChange: (count: number) => void;
};

export class SandGardenEngine {
  private size: CanvasSize = { width: 0, height: 0, dpr: 1 };
  private seed = randomSeed();
  private base: Layer | null = null;
  private sand: Layer | null = null;
  private stones: Stone[] = [];
  private stroke: Stroke | null = null;
  private drag: { index: number; dx: number; dy: number; startX: number; startY: number } | null = null;
  private smoothY = -1;

  private moved = 0;
  private speed = 0;
  private distance = 0;

  private scrape = new NoiseVoice("bandpass", 1100, 0.9);
  private whoosh = new NoiseVoice("bandpass", 500, 0.6);

  constructor(private cb: Callbacks) {}

  private get spacing() {
    return clamp(Math.min(this.size.width, this.size.height) * 0.016, 7, 12);
  }

  private get bandRadius() {
    return (this.spacing * (TINES + 0.6)) / 2;
  }

  resize(size: CanvasSize) {
    this.size = size;
    this.base = this.paintBase();
    if (!this.sand) {
      this.sand = createLayer(size);
      this.sand.ctx.drawImage(this.base.canvas, 0, 0, size.width, size.height);
      this.prerake();
    } else {
      this.sand = resizeLayer(this.sand, size);
    }
  }

  get stoneCount() {
    return this.stones.length;
  }

  addStone() {
    if (this.stones.length >= MAX_STONES || !this.sand) return;
    const { width: w, height: h } = this.size;
    const m = Math.min(w, h);
    const size = range(Math.random, 0.04, 0.075);
    let best = { nx: 0.5, ny: 0.5, score: -1 };
    for (let i = 0; i < 20; i++) {
      const nx = range(Math.random, 0.15, 0.85);
      const ny = range(Math.random, 0.2, 0.85);
      const nearest = Math.min(Infinity, ...this.stones.map((s) => Math.hypot((s.nx - nx) * w, (s.ny - ny) * h)));
      if (nearest > best.score) best = { nx, ny, score: nearest };
      if (nearest > m * 0.3) break;
    }
    const stone: Stone = {
      nx: best.nx,
      ny: best.ny,
      size,
      aspect: range(Math.random, 0.7, 0.95),
      rotation: Math.random() * TAU,
      tone: pick(Math.random, STONE_TONES),
    };
    this.stones.push(stone);
    this.rakeRings(stone);
    tick(140, 0.18, 0.25);
    buzz(12);
    this.cb.onStonesChange(this.stones.length);
  }

  smooth() {
    if (this.smoothY >= 0) return;
    this.smoothY = 0;
    addStat("sand", "smooths", 1);
  }

  start(p: Point) {
    const hit = this.hitStone(p);
    if (hit >= 0) {
      const s = this.stones[hit];
      const { width: w, height: h } = this.size;
      this.drag = { index: hit, dx: s.nx * w - p.x, dy: s.ny * h - p.y, startX: p.x, startY: p.y };
      tick(180, 0.06, 0.12);
      return;
    }
    this.stroke = { centers: [p], tines: [], dir: null };
  }

  move(points: Point[], current: Point) {
    if (this.drag) {
      const { width: w, height: h } = this.size;
      const s = this.stones[this.drag.index];
      s.nx = (current.x + this.drag.dx) / w;
      s.ny = (current.y + this.drag.dy) / h;
      return;
    }
    if (!this.stroke) return;
    for (const p of points) this.extend(p);
  }

  end() {
    if (this.drag) {
      const s = this.stones[this.drag.index];
      const { width: w, height: h } = this.size;
      const x = s.nx * w;
      const y = s.ny * h;
      const off = x < -10 || y < -10 || x > w + 10 || y > h + 10;
      if (off) {
        this.stones.splice(this.drag.index, 1);
        this.cb.onStonesChange(this.stones.length);
      } else if (Math.hypot(x - this.drag.dx - this.drag.startX, y - this.drag.dy - this.drag.startY) > 12) {
        this.rakeRings(s);
        tick(140, 0.18, 0.2);
        buzz(10);
      }
      this.drag = null;
      return;
    }
    if (this.stroke && this.sand) {
      this.renderStroke(this.sand.ctx, this.stroke);
      this.stroke = null;
    }
    if (this.distance > 0) {
      addStat("sand", "distanceRaked", this.distance / PX_PER_METER);
      this.distance = 0;
    }
  }

  dispose() {
    this.scrape.dispose();
    this.whoosh.dispose();
  }

  private extend(p: Point) {
    const stroke = this.stroke!;
    const last = stroke.centers[stroke.centers.length - 1];
    const dx = p.x - last.x;
    const dy = p.y - last.y;
    const len = Math.hypot(dx, dy);
    if (len < 0.01) return;
    const nd = { x: dx / len, y: dy / len };
    let dir = nd;
    if (stroke.dir) {
      const mx = stroke.dir.x * 0.7 + nd.x * 0.3;
      const my = stroke.dir.y * 0.7 + nd.y * 0.3;
      const ml = Math.hypot(mx, my);
      dir = ml > 0.05 ? { x: mx / ml, y: my / ml } : nd;
    }
    const first = !stroke.dir;
    stroke.dir = dir;
    if (first) this.pushTines(stroke, last, dir);
    this.pushTines(stroke, p, dir);
    stroke.centers.push(p);
    this.distance += len;
    this.moved += len;
  }

  private pushTines(stroke: Stroke, p: Point, dir: Point) {
    const nx = -dir.y;
    const ny = dir.x;
    const s = this.spacing;
    for (let k = 0; k < TINES; k++) {
      const o = (k - (TINES - 1) / 2) * s;
      (stroke.tines[k] ??= []).push({ x: p.x + nx * o, y: p.y + ny * o });
    }
  }

  private hitStone(p: Point) {
    const { width: w, height: h } = this.size;
    const m = Math.min(w, h);
    for (let i = this.stones.length - 1; i >= 0; i--) {
      const s = this.stones[i];
      if (Math.hypot(s.nx * w - p.x, s.ny * h - p.y) < s.size * m * 1.15) return i;
    }
    return -1;
  }

  frame(ctx: CanvasRenderingContext2D, dt: number) {
    const { width: w, height: h } = this.size;
    if (!this.sand || !this.base) return;

    if (this.smoothY >= 0) this.stepSmooth(dt);

    ctx.drawImage(this.sand.canvas, 0, 0, w, h);
    if (this.stroke) {
      this.renderStroke(ctx, this.stroke);
      this.drawRake(ctx, this.stroke);
    }
    if (this.smoothY >= 0) this.drawBoard(ctx);
    for (const s of this.stones) this.drawStone(ctx, s);

    const k = 1 - Math.exp(-dt * 10);
    this.speed += (this.moved / Math.max(dt, 0.001) - this.speed) * k;
    this.moved = 0;
    const fast = Math.min(this.speed / 900, 1);
    this.scrape.set({ gain: this.stroke ? fast * 0.16 : 0, frequency: 800 + fast * 1000 }, 0.05);
    this.whoosh.set({ gain: this.smoothY >= 0 ? 0.14 : 0, frequency: 400 + (this.smoothY / h) * 500 }, 0.08);
  }

  private stepSmooth(dt: number) {
    const { width: w, height: h, dpr } = this.size;
    const prev = this.smoothY;
    const next = Math.min(h, prev + (h / SMOOTH_SECONDS) * dt);
    const dy = next - prev;
    if (dy > 0) {
      this.sand!.ctx.drawImage(this.base!.canvas, 0, prev * dpr, w * dpr, dy * dpr, 0, prev, w, dy);
    }
    this.smoothY = next >= h ? -1 : next;
  }

  private drawBoard(ctx: CanvasRenderingContext2D) {
    const { width: w } = this.size;
    const y = this.smoothY;
    ctx.fillStyle = "rgba(60,40,20,0.18)";
    ctx.fillRect(0, y + 2, w, 10);
    ctx.fillStyle = "#a57d50";
    ctx.fillRect(0, y - 8, w, 10);
    ctx.fillStyle = "rgba(255,255,255,0.2)";
    ctx.fillRect(0, y - 8, w, 2);
  }

  private renderStroke(ctx: CanvasRenderingContext2D, stroke: Stroke) {
    const { width: w, height: h } = this.size;
    const r = this.bandRadius;
    ctx.save();
    ctx.beginPath();
    for (const c of stroke.centers) {
      ctx.moveTo(c.x + r, c.y);
      ctx.arc(c.x, c.y, r, 0, TAU);
    }
    ctx.clip();
    ctx.drawImage(this.base!.canvas, 0, 0, w, h);
    ctx.restore();
    if (stroke.tines.length) this.grooves(ctx, stroke.tines, false);
  }

  private grooves(ctx: CanvasRenderingContext2D, lines: Point[][], closed: boolean) {
    const tw = this.spacing * 0.42;
    const passes = [
      { o: 1.1, color: "rgba(255,250,236,0.85)", width: tw },
      { o: -0.7, color: "rgba(150,122,82,0.5)", width: tw * 0.9 },
      { o: 0, color: "rgba(176,148,104,0.55)", width: tw * 0.45 },
    ];
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    for (const pass of passes) {
      ctx.strokeStyle = pass.color;
      ctx.lineWidth = pass.width;
      ctx.beginPath();
      for (const line of lines) {
        if (line.length === 0) continue;
        ctx.moveTo(line[0].x + pass.o, line[0].y + pass.o);
        for (let i = 1; i < line.length; i++) ctx.lineTo(line[i].x + pass.o, line[i].y + pass.o);
        if (closed) ctx.closePath();
      }
      ctx.stroke();
    }
  }

  private prerake() {
    const { width: w, height: h } = this.size;
    const s = this.spacing;
    const lines: Point[][] = [];
    for (let y = s / 2; y < h; y += s) {
      const line: Point[] = [];
      for (let x = -10; x <= w + 10; x += 20) line.push({ x, y });
      lines.push(line);
    }
    this.grooves(this.sand!.ctx, lines, false);
  }

  private rakeRings(stone: Stone) {
    if (!this.sand || !this.base) return;
    const { width: w, height: h } = this.size;
    const ctx = this.sand.ctx;
    const cx = stone.nx * w;
    const cy = stone.ny * h;
    const R = stone.size * Math.min(w, h);
    const s = this.spacing;
    const rings = 4;
    const outer = R + s * (rings + 0.8);

    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, outer, 0, TAU);
    ctx.clip();
    ctx.drawImage(this.base.canvas, 0, 0, w, h);
    ctx.restore();

    const lines: Point[][] = [];
    for (let i = 0; i < rings; i++) {
      const rr = R + s * (i + 1);
      const line: Point[] = [];
      const steps = Math.max(24, Math.round(rr / 3));
      for (let j = 0; j < steps; j++) {
        const a = (j / steps) * TAU;
        line.push({ x: cx + Math.cos(a) * rr, y: cy + Math.sin(a) * rr * (0.85 + stone.aspect * 0.15) });
      }
      lines.push(line);
    }
    this.grooves(ctx, lines, true);
  }

  private drawRake(ctx: CanvasRenderingContext2D, stroke: Stroke) {
    if (!stroke.dir) return;
    const c = stroke.centers[stroke.centers.length - 1];
    const d = stroke.dir;
    const nx = -d.y;
    const ny = d.x;
    const half = (this.spacing * (TINES + 1)) / 2;

    ctx.lineCap = "round";
    ctx.strokeStyle = "rgba(60,40,20,0.2)";
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(c.x + nx * half + 3, c.y + ny * half + 4);
    ctx.lineTo(c.x - nx * half + 3, c.y - ny * half + 4);
    ctx.moveTo(c.x - d.x * 4 + 3, c.y - d.y * 4 + 4);
    ctx.lineTo(c.x - d.x * 90 + 3, c.y - d.y * 90 + 4);
    ctx.stroke();

    ctx.strokeStyle = "#9b7146";
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(c.x - d.x * 4, c.y - d.y * 4);
    ctx.lineTo(c.x - d.x * 90, c.y - d.y * 90);
    ctx.stroke();

    ctx.strokeStyle = "#7d5631";
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(c.x + nx * half - d.x * 4, c.y + ny * half - d.y * 4);
    ctx.lineTo(c.x - nx * half - d.x * 4, c.y - ny * half - d.y * 4);
    ctx.stroke();

    ctx.fillStyle = "#5e4024";
    for (const tine of stroke.tines) {
      const t = tine[tine.length - 1];
      ctx.beginPath();
      ctx.arc(t.x, t.y, 1.8, 0, TAU);
      ctx.fill();
    }
  }

  private drawStone(ctx: CanvasRenderingContext2D, s: Stone) {
    const { width: w, height: h } = this.size;
    const R = s.size * Math.min(w, h);
    const x = s.nx * w;
    const y = s.ny * h;
    const lifted = this.drag && this.stones[this.drag.index] === s;
    const lift = lifted ? 6 : 0;

    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(s.rotation);
    ctx.fillStyle = `rgba(50,35,15,${lifted ? 0.16 : 0.24})`;
    ctx.beginPath();
    ctx.ellipse(R * 0.18 + lift, R * 0.22 + lift, R * 1.05, R * s.aspect * 1.05, 0, 0, TAU);
    ctx.fill();
    ctx.restore();

    ctx.save();
    ctx.translate(x - lift * 0.3, y - lift * 0.5);
    ctx.rotate(s.rotation);
    const g = ctx.createRadialGradient(-R * 0.35, -R * 0.35 * s.aspect, R * 0.1, 0, 0, R * 1.1);
    g.addColorStop(0, lighten(s.tone, 0.35));
    g.addColorStop(0.6, s.tone);
    g.addColorStop(1, lighten(s.tone, -0.35));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(0, 0, R, R * s.aspect, 0, 0, TAU);
    ctx.fill();
    ctx.fillStyle = "rgba(255,255,255,0.18)";
    ctx.beginPath();
    ctx.ellipse(-R * 0.3, -R * 0.35 * s.aspect, R * 0.35, R * 0.18, -0.3, 0, TAU);
    ctx.fill();
    ctx.restore();
  }

  private paintBase(): Layer {
    const layer = createLayer(this.size);
    const { ctx } = layer;
    const { width: w, height: h, dpr } = this.size;
    const rng = mulberry32(this.seed);

    ctx.fillStyle = SAND;
    ctx.fillRect(0, 0, w, h);

    for (let i = 0; i < 40; i++) {
      const x = rng() * w;
      const y = rng() * h;
      const r = range(rng, 80, 260);
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      const light = rng() < 0.5;
      g.addColorStop(0, light ? "rgba(255,250,235,0.18)" : "rgba(190,165,120,0.12)");
      g.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = g;
      ctx.fillRect(x - r, y - r, r * 2, r * 2);
    }

    const tile = document.createElement("canvas");
    tile.width = tile.height = 160;
    const tctx = tile.getContext("2d")!;
    const img = tctx.createImageData(160, 160);
    for (let i = 0; i < img.data.length; i += 4) {
      const v = rng();
      const dark = v < 0.5;
      img.data[i] = dark ? 120 : 255;
      img.data[i + 1] = dark ? 95 : 250;
      img.data[i + 2] = dark ? 60 : 235;
      img.data[i + 3] = rng() < 0.35 ? Math.floor(rng() * 70) : 0;
    }
    tctx.putImageData(img, 0, 0);
    const pattern = ctx.createPattern(tile, "repeat");
    if (pattern) {
      pattern.setTransform(new DOMMatrix().scale(1 / dpr));
      ctx.fillStyle = pattern;
      ctx.fillRect(0, 0, w, h);
    }
    return layer;
  }
}

function lighten(hex: string, amount: number) {
  const n = parseInt(hex.slice(1), 16);
  const f = (c: number) => Math.round(amount >= 0 ? c + (255 - c) * amount : c * (1 + amount));
  return `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`;
}
