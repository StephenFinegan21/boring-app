import { chime, NoiseVoice } from "@/lib/audio";
import { CoverageSampler } from "@/lib/coverage";
import { buzz } from "@/lib/haptics";
import { drawStar, Particles } from "@/lib/particles";
import { clamp, mulberry32, pick, randomSeed, range, type Rng } from "@/lib/random";
import { addStat, PX_PER_METER } from "@/lib/stats";
import { type CanvasSize, createLayer, type Layer, resizeLayer } from "@/lib/useCanvas";
import type { Point } from "@/lib/usePointerStroke";

export type Surface = "brick" | "decking" | "paving";
export type Nozzle = "small" | "medium" | "large";
export type Tool = "water" | "soap";

export const NOZZLES: Nozzle[] = ["small", "medium", "large"];
const NOZZLE_SCALE: Record<Nozzle, number> = { small: 0.6, medium: 1, large: 1.6 };
const SOAP_CELL = 16;

const SURFACES: Surface[] = ["brick", "decking", "paving"];
const COMPLETE_AT = 0.97;
const FADE_SECONDS = 0.8;
const SPARKLE_SECONDS = 1.6;
const TAU = Math.PI * 2;

type Callbacks = {
  onProgress: (p: number) => void;
  onComplete: (surface: Surface) => void;
};

type Sparkle = { x: number; y: number; delay: number; size: number; rotation: number };

export class PowerWasherEngine {
  private size: CanvasSize = { width: 0, height: 0, dpr: 1 };
  private seed = randomSeed();
  private surface: Surface = pick(Math.random, SURFACES);
  private clean: Layer | null = null;
  private grime: Layer | null = null;
  private stubborn: Layer | null = null;
  private sampler = new CoverageSampler();
  private particles = new Particles(700);

  private progress = 0;
  private dirty = false;
  private sampleTimer = 0;
  private fadeT = -1;
  private sparkleT = -1;
  private sparkles: Sparkle[] = [];
  private done = false;

  private foam: Layer | null = null;
  private soapGrid = new Float32Array(0);
  private soapCols = 0;
  private soapRows = 0;

  private nozzleSize: Nozzle = "medium";
  private tool: Tool = "water";
  private nozzle: Point | null = null;
  private spraying = false;
  private moved = 0;
  private speed = 0;

  private hiss = new NoiseVoice("bandpass", 2200, 0.6);
  private rumble = new NoiseVoice("lowpass", 260, 0.7);

  constructor(private cb: Callbacks) {}

  private get radius() {
    return clamp(Math.min(this.size.width, this.size.height) * 0.05, 20, 42) * NOZZLE_SCALE[this.nozzleSize];
  }

  setNozzle(nozzle: Nozzle) {
    this.nozzleSize = nozzle;
  }

  setTool(tool: Tool) {
    this.tool = tool;
  }

  private get active() {
    return !this.done && this.fadeT < 0;
  }

  resize(size: CanvasSize) {
    this.size = size;
    if (!this.clean || !this.grime || !this.stubborn || !this.foam) {
      this.build();
      return;
    }
    this.clean = this.paintSurface();
    this.grime = resizeLayer(this.grime, size);
    this.stubborn = resizeLayer(this.stubborn, size);
    this.foam = resizeLayer(this.foam, size);
    this.resizeSoapGrid();
  }

  private resizeSoapGrid() {
    const cols = Math.max(1, Math.ceil(this.size.width / SOAP_CELL));
    const rows = Math.max(1, Math.ceil(this.size.height / SOAP_CELL));
    const next = new Float32Array(cols * rows);
    if (this.soapGrid.length) {
      for (let y = 0; y < rows; y++) {
        const oy = Math.min(this.soapRows - 1, Math.floor((y / rows) * this.soapRows));
        for (let x = 0; x < cols; x++) {
          const ox = Math.min(this.soapCols - 1, Math.floor((x / cols) * this.soapCols));
          next[y * cols + x] = this.soapGrid[oy * this.soapCols + ox];
        }
      }
    }
    this.soapGrid = next;
    this.soapCols = cols;
    this.soapRows = rows;
  }

  newLevel() {
    this.seed = randomSeed();
    const others = SURFACES.filter((s) => s !== this.surface);
    this.surface = pick(Math.random, others);
    this.build();
  }

  private build() {
    this.clean = this.paintSurface();
    this.grime = this.paintGrime();
    this.stubborn = this.paintStains();
    this.foam = createLayer(this.size);
    this.soapGrid = new Float32Array(0);
    this.resizeSoapGrid();
    this.progress = 0;
    this.fadeT = -1;
    this.sparkleT = -1;
    this.done = false;
    this.dirty = false;
    this.particles.clear();
    this.cb.onProgress(0);
  }

  start(p: Point) {
    this.nozzle = p;
    this.spraying = true;
    this.spray(p, 1);
  }

  move(points: Point[], current: Point) {
    if (this.nozzle) this.moved += Math.hypot(current.x - this.nozzle.x, current.y - this.nozzle.y);
    this.nozzle = current;
    for (const p of points) this.spray(p, 1);
  }

  hover(p: Point) {
    this.nozzle = p;
  }

  leave() {
    this.nozzle = null;
  }

  end() {
    this.spraying = false;
  }

  dispose() {
    this.hiss.dispose();
    this.rumble.dispose();
  }

  private spray(p: Point, strength: number) {
    if (!this.active) return;
    if (this.tool === "soap") this.spraySoap(p, strength);
    else this.sprayWater(p, strength);
  }

  /** Visits soap cells under the nozzle, passing each cell's index and 0..1 falloff from the centre. */
  private eachSoapCell(p: Point, r: number, fn: (i: number, falloff: number) => void) {
    const x0 = Math.max(0, Math.floor((p.x - r) / SOAP_CELL));
    const x1 = Math.min(this.soapCols - 1, Math.floor((p.x + r) / SOAP_CELL));
    const y0 = Math.max(0, Math.floor((p.y - r) / SOAP_CELL));
    const y1 = Math.min(this.soapRows - 1, Math.floor((p.y + r) / SOAP_CELL));
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const d = Math.hypot((x + 0.5) * SOAP_CELL - p.x, (y + 0.5) * SOAP_CELL - p.y);
        if (d < r) fn(y * this.soapCols + x, 1 - d / r);
      }
    }
  }

  private spraySoap(p: Point, strength: number) {
    if (!this.foam) return;
    const r = this.radius;
    this.eachSoapCell(p, r, (i, f) => {
      this.soapGrid[i] = Math.min(1, this.soapGrid[i] + 0.12 * strength * (0.4 + f));
    });
    const ctx = this.foam.ctx;
    for (let i = 0; i < 2; i++) {
      const a = Math.random() * TAU;
      const d = Math.random() * r * 0.6;
      const x = p.x + Math.cos(a) * d;
      const y = p.y + Math.sin(a) * d;
      const br = r * range(Math.random, 0.35, 0.7);
      const g = ctx.createRadialGradient(x, y, 0, x, y, br);
      g.addColorStop(0, `rgba(255,255,255,${0.14 * strength})`);
      g.addColorStop(0.6, `rgba(240,248,255,${0.08 * strength})`);
      g.addColorStop(1, "rgba(240,248,255,0)");
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x, y, br, 0, TAU);
      ctx.fill();
    }
  }

  private sprayWater(p: Point, strength: number) {
    if (!this.grime || !this.stubborn || !this.foam) return;
    const r = this.radius;
    let soap = 0;
    let cells = 0;
    this.eachSoapCell(p, r, (i) => {
      soap += this.soapGrid[i];
      cells++;
    });
    const s = cells ? soap / cells : 0;
    this.erase(this.grime.ctx, p, r, Math.min(1, 0.4 * strength * (1 + s)));
    this.erase(this.stubborn.ctx, p, r * 0.9, Math.min(1, 0.075 * strength * (1 + 3 * s)));
    if (s > 0) {
      this.eachSoapCell(p, r, (i, f) => {
        this.soapGrid[i] = Math.max(0, this.soapGrid[i] - 0.15 * strength * (0.4 + f));
      });
    }
    this.erase(this.foam.ctx, p, r, Math.min(1, 0.3 * strength));
    this.dirty = true;
    if (Math.random() < 0.25 * strength) {
      const a = Math.random() * TAU;
      this.particles.add({
        x: p.x + Math.cos(a) * r * 0.7,
        y: p.y + Math.sin(a) * r * 0.7,
        vx: Math.cos(a) * range(Math.random, 60, 180),
        vy: Math.sin(a) * range(Math.random, 60, 180) - 40,
        gravity: 600,
        drag: 2,
        maxLife: range(Math.random, 0.3, 0.7),
        size: range(Math.random, 2, 4),
        color: pick(Math.random, ["#4a4232", "#5c523d", "#39352a"]),
        shape: "rect",
        spin: range(Math.random, -12, 12),
      });
    }
  }

  private erase(ctx: CanvasRenderingContext2D, p: Point, r: number, alpha: number) {
    const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, r);
    g.addColorStop(0, `rgba(0,0,0,${alpha})`);
    g.addColorStop(0.55, `rgba(0,0,0,${alpha * 0.75})`);
    g.addColorStop(1, "rgba(0,0,0,0)");
    ctx.save();
    ctx.globalCompositeOperation = "destination-out";
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(p.x, p.y, r, 0, TAU);
    ctx.fill();
    ctx.restore();
  }

  frame(ctx: CanvasRenderingContext2D, dt: number) {
    const { width: w, height: h } = this.size;
    if (!this.clean || !this.grime || !this.stubborn || !this.foam) return;

    if (this.spraying && this.nozzle) {
      this.spray(this.nozzle, dt * 8);
      if (this.tool === "soap") this.spawnBubbles(this.nozzle, dt);
      else this.spawnMist(this.nozzle, dt);
    }

    ctx.drawImage(this.clean.canvas, 0, 0, w, h);
    if (!this.done) {
      ctx.globalAlpha = this.fadeT >= 0 ? Math.max(0, 1 - this.fadeT / FADE_SECONDS) : 1;
      ctx.drawImage(this.grime.canvas, 0, 0, w, h);
      ctx.drawImage(this.stubborn.canvas, 0, 0, w, h);
      ctx.drawImage(this.foam.canvas, 0, 0, w, h);
      ctx.globalAlpha = 1;
    }

    if (this.fadeT >= 0) {
      this.fadeT += dt;
      if (this.fadeT >= FADE_SECONDS) {
        this.fadeT = -1;
        this.done = true;
        this.startSparkle();
      }
    }

    this.particles.update(dt);
    this.particles.draw(ctx);
    this.drawSparkle(ctx, dt);
    if (this.nozzle && this.active) this.drawLance(ctx);

    this.sampleTimer += dt;
    if (this.sampleTimer > 0.25 && this.dirty && this.active) {
      this.sampleTimer = 0;
      this.dirty = false;
      this.measure();
    }

    const k = 1 - Math.exp(-dt * 10);
    this.speed += (this.moved / Math.max(dt, 0.001) - this.speed) * k;
    this.moved = 0;
    const on = this.spraying && this.active;
    const fast = Math.min(this.speed / 1500, 1);
    if (this.tool === "soap") {
      this.hiss.set({ gain: on ? 0.05 + fast * 0.03 : 0, frequency: 900 + fast * 600 });
      this.rumble.set({ gain: on ? 0.04 : 0 });
    } else {
      this.hiss.set({ gain: on ? 0.09 + fast * 0.07 : 0, frequency: 1700 + fast * 1600 });
      this.rumble.set({ gain: on ? 0.14 : 0 });
    }
  }

  private measure() {
    const p = this.sampler.measure([this.grime!.canvas, this.stubborn!.canvas]);
    if (p > this.progress) {
      this.addArea(p - this.progress);
      this.progress = p;
      this.cb.onProgress(p);
    }
    if (p >= COMPLETE_AT) this.finish();
  }

  private addArea(fraction: number) {
    const { width, height } = this.size;
    addStat("washer", "areaCleaned", (fraction * width * height) / PX_PER_METER ** 2);
  }

  private finish() {
    this.addArea(1 - this.progress);
    this.progress = 1;
    this.cb.onProgress(1);
    this.fadeT = 0;
    this.spraying = false;
    addStat("washer", "surfaces", 1);
    chime();
    buzz([15, 60, 25]);
  }

  private startSparkle() {
    const { width: w, height: h } = this.size;
    this.sparkleT = 0;
    this.sparkles = Array.from({ length: Math.round(clamp((w * h) / 30000, 14, 40)) }, () => ({
      x: Math.random() * w,
      y: Math.random() * h,
      delay: Math.random() * 1.1,
      size: range(Math.random, 6, 16),
      rotation: Math.random() * TAU,
    }));
  }

  private drawSparkle(ctx: CanvasRenderingContext2D, dt: number) {
    if (this.sparkleT < 0) return;
    const { width: w, height: h } = this.size;
    this.sparkleT += dt;
    const t = this.sparkleT;

    const sweep = t / 1.1;
    if (sweep < 1) {
      const x = -w * 0.4 + sweep * w * 1.8;
      const g = ctx.createLinearGradient(x - 160, 0, x + 160, h * 0.4);
      g.addColorStop(0, "rgba(255,255,255,0)");
      g.addColorStop(0.5, "rgba(255,255,255,0.28)");
      g.addColorStop(1, "rgba(255,255,255,0)");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
    }

    ctx.fillStyle = "#fff";
    for (const s of this.sparkles) {
      const local = (t - s.delay) / 0.6;
      if (local <= 0 || local >= 1) continue;
      const scale = Math.sin(local * Math.PI);
      ctx.globalAlpha = scale;
      drawStar(ctx, s.x, s.y, s.size * scale, s.rotation + local);
    }
    ctx.globalAlpha = 1;

    if (t >= SPARKLE_SECONDS) {
      this.sparkleT = -1;
      this.cb.onComplete(this.surface);
    }
  }

  private spawnMist(p: Point, dt: number) {
    const r = this.radius;
    const n = Math.ceil(dt * 160);
    for (let i = 0; i < n; i++) {
      const a = Math.random() * TAU;
      const d = Math.random() * r * 0.8;
      const speed = range(Math.random, 30, 170);
      this.particles.add({
        x: p.x + Math.cos(a) * d,
        y: p.y + Math.sin(a) * d,
        vx: Math.cos(a) * speed,
        vy: Math.sin(a) * speed - 60,
        gravity: 420,
        drag: 3,
        maxLife: range(Math.random, 0.2, 0.55),
        size: range(Math.random, 0.8, 2.2),
        color: Math.random() < 0.7 ? "rgba(235,245,255,0.9)" : "rgba(190,220,255,0.8)",
      });
    }
  }

  private spawnBubbles(p: Point, dt: number) {
    const r = this.radius;
    const n = Math.ceil(dt * 40);
    for (let i = 0; i < n; i++) {
      const a = Math.random() * TAU;
      const d = Math.random() * r * 0.8;
      const speed = range(Math.random, 10, 60);
      this.particles.add({
        x: p.x + Math.cos(a) * d,
        y: p.y + Math.sin(a) * d,
        vx: Math.cos(a) * speed,
        vy: Math.sin(a) * speed - 20,
        gravity: 30,
        drag: 2,
        maxLife: range(Math.random, 0.5, 1.1),
        size: range(Math.random, 2, 5),
        color: Math.random() < 0.6 ? "rgba(255,255,255,0.75)" : "rgba(215,235,255,0.7)",
      });
    }
  }

  private drawLance(ctx: CanvasRenderingContext2D) {
    const { width: w, height: h } = this.size;
    const p = this.nozzle!;
    const r = this.radius;

    const glow = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, r * 1.2);
    glow.addColorStop(0, `rgba(255,255,255,${this.spraying ? 0.35 : 0.1})`);
    glow.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(p.x, p.y, r * 1.2, 0, TAU);
    ctx.fill();

    ctx.strokeStyle = "rgba(255,255,255,0.55)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(p.x, p.y, r, 0, TAU);
    ctx.stroke();

    const base = { x: w * 0.8 + (p.x - w / 2) * 0.2, y: h + 40 };
    const dx = base.x - p.x;
    const dy = base.y - p.y;
    const len = Math.hypot(dx, dy) || 1;
    const ux = dx / len;
    const uy = dy / len;
    const tip = { x: p.x + ux * r * 2.2, y: p.y + uy * r * 2.2 };

    if (this.spraying) {
      ctx.fillStyle = "rgba(240,248,255,0.22)";
      ctx.beginPath();
      ctx.moveTo(tip.x, tip.y);
      ctx.lineTo(p.x - uy * r * 0.6, p.y + ux * r * 0.6);
      ctx.lineTo(p.x + uy * r * 0.6, p.y - ux * r * 0.6);
      ctx.closePath();
      ctx.fill();
    }

    ctx.lineCap = "round";
    ctx.strokeStyle = "#262626";
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.moveTo(base.x, base.y);
    ctx.lineTo(tip.x, tip.y);
    ctx.stroke();
    ctx.strokeStyle = "rgba(255,255,255,0.25)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(base.x - uy * 2, base.y + ux * 2);
    ctx.lineTo(tip.x - uy * 2, tip.y + ux * 2);
    ctx.stroke();
    ctx.fillStyle = this.tool === "soap" ? "#8fd0ff" : "#f0b929";
    ctx.beginPath();
    ctx.arc(tip.x, tip.y, 5.5, 0, TAU);
    ctx.fill();
  }

  private paintSurface(): Layer {
    const layer = createLayer(this.size);
    const rng = mulberry32(this.seed);
    const { ctx } = layer;
    const { width: w, height: h } = this.size;
    if (this.surface === "brick") paintBrick(ctx, w, h, rng);
    else if (this.surface === "decking") paintDecking(ctx, w, h, rng);
    else paintPaving(ctx, w, h, rng);
    for (let i = 0; i < (w * h) / 50; i++) {
      ctx.fillStyle = rng() < 0.5 ? "rgba(0,0,0,0.07)" : "rgba(255,255,255,0.07)";
      ctx.fillRect(rng() * w, rng() * h, 1.5, 1.5);
    }
    return layer;
  }

  private paintGrime(): Layer {
    const layer = createLayer(this.size);
    const rng = mulberry32(this.seed + 7);
    const { ctx } = layer;
    const { width: w, height: h } = this.size;
    const palette = GRIME[this.surface];

    ctx.fillStyle = palette[0];
    ctx.globalAlpha = 0.9;
    ctx.fillRect(0, 0, w, h);
    ctx.globalAlpha = 1;

    for (let i = 0; i < (w * h) / 2500; i++) {
      const x = rng() * w;
      const y = rng() * h;
      const r = range(rng, 20, 120);
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      const color = pick(rng, palette);
      g.addColorStop(0, hexA(color, range(rng, 0.15, 0.4)));
      g.addColorStop(1, hexA(color, 0));
      ctx.fillStyle = g;
      ctx.fillRect(x - r, y - r, r * 2, r * 2);
    }

    if (this.surface === "brick") {
      ctx.lineCap = "round";
      for (let i = 0; i < w / 70; i++) {
        const x = rng() * w;
        const y = rng() * h * 0.6;
        const len = range(rng, 60, 260);
        const g = ctx.createLinearGradient(x, y, x, y + len);
        g.addColorStop(0, "rgba(30,28,20,0)");
        g.addColorStop(0.15, "rgba(30,28,20,0.16)");
        g.addColorStop(1, "rgba(30,28,20,0)");
        ctx.strokeStyle = g;
        ctx.lineWidth = range(rng, 8, 22);
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + range(rng, -6, 6), y + len);
        ctx.stroke();
      }
    }

    for (let i = 0; i < (w * h) / 40; i++) {
      ctx.fillStyle = rng() < 0.5 ? "rgba(0,0,0,0.12)" : "rgba(120,110,80,0.12)";
      ctx.fillRect(rng() * w, rng() * h, 2, 2);
    }
    return layer;
  }

  private paintStains(): Layer {
    const layer = createLayer(this.size);
    const rng = mulberry32(this.seed + 13);
    const { ctx } = layer;
    const { width: w, height: h } = this.size;
    const clusters = Math.round(range(rng, 3, 7));
    const colors = this.surface === "paving" ? ["#2f3a1c", "#3d4a24", "#26261c"] : ["#26231a", "#332e22", "#3d4a24"];
    for (let c = 0; c < clusters; c++) {
      const cx = rng() * w;
      const cy = rng() * h;
      const spread = range(rng, 40, 140);
      for (let i = 0; i < 24; i++) {
        const a = rng() * TAU;
        const d = rng() * spread;
        const x = cx + Math.cos(a) * d;
        const y = cy + Math.sin(a) * d;
        const r = range(rng, 10, spread * 0.5);
        const g = ctx.createRadialGradient(x, y, 0, x, y, r);
        const color = pick(rng, colors);
        g.addColorStop(0, hexA(color, range(rng, 0.45, 0.8)));
        g.addColorStop(1, hexA(color, 0));
        ctx.fillStyle = g;
        ctx.fillRect(x - r, y - r, r * 2, r * 2);
      }
    }
    return layer;
  }
}

const GRIME: Record<Surface, string[]> = {
  brick: ["#4b4535", "#5a5240", "#3e3a2c", "#47452f"],
  decking: ["#4d5038", "#5c5a44", "#40432f", "#555038"],
  paving: ["#3f4433", "#4e5340", "#575343", "#363b2c"],
};

function hexA(hex: string, alpha: number) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${alpha})`;
}

function paintBrick(ctx: CanvasRenderingContext2D, w: number, h: number, rng: Rng) {
  const bh = clamp(h / 16, 26, 44);
  const bw = bh * 2.4;
  const m = Math.max(3, bh * 0.14);
  const palette = pick(rng, [
    ["#b4563a", "#a64d35", "#bf6347", "#9c4632", "#b85d3f"],
    ["#c98f63", "#bb8257", "#d29b6f", "#b0774f", "#c48a5d"],
    ["#8e3b2c", "#9d4433", "#843528", "#a34c39", "#7b3226"],
  ]);
  ctx.fillStyle = "#cdc4b5";
  ctx.fillRect(0, 0, w, h);
  for (let row = 0, y = 0; y < h; row++, y += bh) {
    for (let x = row % 2 ? -bw / 2 : 0; x < w; x += bw) {
      ctx.fillStyle = pick(rng, palette);
      ctx.beginPath();
      ctx.roundRect(x + m / 2, y + m / 2, bw - m, bh - m, 2);
      ctx.fill();
      ctx.fillStyle = "rgba(255,255,255,0.1)";
      ctx.fillRect(x + m / 2, y + m / 2, bw - m, 2);
      ctx.fillStyle = "rgba(0,0,0,0.12)";
      ctx.fillRect(x + m / 2, y + bh - m / 2 - 2, bw - m, 2);
      for (let i = 0; i < 6; i++) {
        ctx.fillStyle = rng() < 0.5 ? "rgba(0,0,0,0.12)" : "rgba(255,230,200,0.12)";
        ctx.fillRect(x + m + rng() * (bw - 2 * m), y + m + rng() * (bh - 2 * m), 2.5, 2.5);
      }
    }
  }
}

function paintDecking(ctx: CanvasRenderingContext2D, w: number, h: number, rng: Rng) {
  const ph = clamp(h / 10, 38, 66);
  const gap = 3;
  const palette = pick(rng, [
    ["#a8754a", "#9b6a42", "#b98457", "#8e5f3b"],
    ["#c49a6c", "#b88d5f", "#cfa778", "#ad8457"],
    ["#7d5136", "#8a5b3d", "#70482f", "#946446"],
  ]);
  ctx.fillStyle = "#2e2117";
  ctx.fillRect(0, 0, w, h);
  for (let y = 0; y < h; y += ph) {
    let x = -rng() * ph * 6;
    while (x < w) {
      const len = range(rng, ph * 5, ph * 10);
      const base = pick(rng, palette);
      ctx.fillStyle = base;
      ctx.fillRect(x + gap / 2, y + gap / 2, len - gap, ph - gap);
      for (let g = 0; g < 7; g++) {
        const gy = y + gap + rng() * (ph - gap * 2);
        const amp = range(rng, 0.5, 3);
        const freq = range(rng, 0.005, 0.02);
        const phase = rng() * TAU;
        ctx.strokeStyle = rng() < 0.7 ? "rgba(60,35,15,0.2)" : "rgba(255,230,190,0.12)";
        ctx.lineWidth = range(rng, 0.6, 1.6);
        ctx.beginPath();
        for (let gx = x + gap; gx <= x + len - gap; gx += 12) {
          const yy = gy + Math.sin(gx * freq + phase) * amp;
          if (gx === x + gap) ctx.moveTo(gx, yy);
          else ctx.lineTo(gx, yy);
        }
        ctx.stroke();
      }
      ctx.fillStyle = "rgba(0,0,0,0.18)";
      ctx.fillRect(x + gap / 2, y + ph - gap / 2 - 3, len - gap, 3);
      ctx.fillStyle = "#3b3b3b";
      for (const nx of [x + 10, x + len - 12]) {
        ctx.beginPath();
        ctx.arc(nx, y + ph * 0.3, 1.8, 0, TAU);
        ctx.arc(nx, y + ph * 0.7, 1.8, 0, TAU);
        ctx.fill();
      }
      x += len;
    }
  }
}

function paintPaving(ctx: CanvasRenderingContext2D, w: number, h: number, rng: Rng) {
  const s = clamp(Math.min(w, h) / 5, 90, 160);
  const gap = 6;
  const palette = pick(rng, [
    ["#b9b4ab", "#aca69c", "#c4bfb6", "#a39d93"],
    ["#c7b9a1", "#bcae95", "#d1c4ac", "#b2a38a"],
    ["#9fa3a6", "#959a9e", "#aaaeb1", "#8c9195"],
  ]);
  ctx.fillStyle = "#4e4a44";
  ctx.fillRect(0, 0, w, h);
  for (let row = 0, y = 0; y < h; row++, y += s) {
    for (let x = row % 2 ? -s / 2 : 0; x < w; x += s) {
      ctx.fillStyle = pick(rng, palette);
      ctx.beginPath();
      ctx.roundRect(x + gap / 2, y + gap / 2, s - gap, s - gap, 4);
      ctx.fill();
      for (let i = 0; i < 40; i++) {
        ctx.fillStyle = rng() < 0.5 ? "rgba(0,0,0,0.1)" : "rgba(255,255,255,0.14)";
        const d = range(rng, 1, 3);
        ctx.fillRect(x + gap + rng() * (s - gap * 2), y + gap + rng() * (s - gap * 2), d, d);
      }
      ctx.fillStyle = "rgba(255,255,255,0.12)";
      ctx.fillRect(x + gap / 2 + 3, y + gap / 2 + 2, s - gap - 6, 2);
    }
  }
}
