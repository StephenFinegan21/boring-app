import { chime, NoiseVoice, tick, ToneVoice } from "@/lib/audio";
import { CoverageGrid, CoverageSampler } from "@/lib/coverage";
import { buzz } from "@/lib/haptics";
import { Particles } from "@/lib/particles";
import { clamp, mulberry32, pick, randomSeed, range } from "@/lib/random";
import { addStat, PX_PER_METER } from "@/lib/stats";
import { type CanvasSize, createLayer, type Layer, resizeLayer } from "@/lib/useCanvas";
import type { Point } from "@/lib/usePointerStroke";

const COMPLETE_AT = 0.97;
const FADE_SECONDS = 0.7;
const CELEBRATE_SECONDS = 1.4;
const TAU = Math.PI * 2;

const LIGHT = "#8cc962";
const DARK = "#5f9f3f";
const UNMOWN_BASE = "#6aa847";
const LONG_BLADES = ["#2f6a22", "#3f8a2c", "#4f9a34", "#5aa83a", "#356f25", "#6db544"];
const CLIPPINGS = ["#5aa83a", "#79bf4f", "#4f9a34", "#9ad46a"];

type Flower = { nx: number; ny: number; color: string; center: string; mowed: boolean };

type Callbacks = {
  onProgress: (p: number) => void;
  onComplete: () => void;
};

export class LawnMowerEngine {
  private size: CanvasSize = { width: 0, height: 0, dpr: 1 };
  private seed = randomSeed();
  private stripes: Layer | null = null;
  private detail: Layer | null = null;
  private long: Layer | null = null;
  private grid: CoverageGrid | null = null;
  private flowers: Flower[] = [];
  private sampler = new CoverageSampler();
  private particles = new Particles(800);

  private progress = 0;
  private dirty = false;
  private sampleTimer = 0;
  private fadeT = -1;
  private celebrateT = -1;
  private done = false;

  private mower: { x: number; y: number; angle: number } | null = null;
  private mowing = false;
  private last: Point | null = null;
  private vx = 0;
  private vy = 1;
  private light = true;
  private moved = 0;
  private speed = 0;
  private time = 0;

  private engineTone = new ToneVoice("sawtooth", 48, 360);
  private engineNoise = new NoiseVoice("lowpass", 650, 0.6);

  constructor(private cb: Callbacks) {}

  private get radius() {
    return clamp(Math.min(this.size.width, this.size.height) * 0.06, 26, 48);
  }

  private get active() {
    return !this.done && this.fadeT < 0;
  }

  resize(size: CanvasSize) {
    this.size = size;
    if (!this.stripes || !this.long) {
      this.build();
      return;
    }
    this.stripes = resizeLayer(this.stripes, size);
    this.long = resizeLayer(this.long, size);
    this.detail = this.paintDetail();
    this.grid = new CoverageGrid(size.width, size.height);
  }

  newLevel() {
    this.seed = randomSeed();
    this.build();
  }

  private build() {
    const { width: w, height: h } = this.size;
    this.stripes = createLayer(this.size);
    this.stripes.ctx.fillStyle = UNMOWN_BASE;
    this.stripes.ctx.fillRect(0, 0, w, h);
    this.detail = this.paintDetail();
    this.long = this.paintLongGrass();
    this.grid = new CoverageGrid(w, h);
    this.progress = 0;
    this.fadeT = -1;
    this.celebrateT = -1;
    this.done = false;
    this.dirty = false;
    this.particles.clear();
    this.mower = { x: w / 2, y: h * 0.82, angle: -Math.PI / 2 };
    this.cb.onProgress(0);
  }

  start(p: Point) {
    if (!this.active) return;
    this.mowing = true;
    this.last = p;
    if (this.mower) {
      this.mower.x = p.x;
      this.mower.y = p.y;
    }
    tick(90, 0.12, 0.2);
    this.cut(p);
  }

  move(points: Point[], current: Point) {
    if (!this.mowing || !this.mower) return;
    this.moved += Math.hypot(current.x - this.mower.x, current.y - this.mower.y);
    for (const p of points) {
      if (this.last) {
        const dx = p.x - this.last.x;
        const dy = p.y - this.last.y;
        this.vx += (dx - this.vx) * 0.15;
        this.vy += (dy - this.vy) * 0.15;
      }
      this.last = p;
      this.cut(p);
    }
    this.mower.x = current.x;
    this.mower.y = current.y;
  }

  end() {
    this.mowing = false;
    this.last = null;
  }

  dispose() {
    this.engineTone.dispose();
    this.engineNoise.dispose();
  }

  private cut(p: Point) {
    if (!this.active || !this.stripes || !this.long || !this.grid) return;
    const r = this.radius;

    const ax = Math.abs(this.vx);
    const ay = Math.abs(this.vy);
    if (ax > ay * 1.3) this.light = this.vx > 0;
    else if (ay > ax * 1.3) this.light = this.vy > 0;

    const s = this.stripes.ctx;
    s.fillStyle = this.light ? LIGHT : DARK;
    s.beginPath();
    s.arc(p.x, p.y, r * 0.92, 0, TAU);
    s.fill();

    const l = this.long.ctx;
    const g = l.createRadialGradient(p.x, p.y, 0, p.x, p.y, r);
    g.addColorStop(0, "rgba(0,0,0,1)");
    g.addColorStop(0.8, "rgba(0,0,0,1)");
    g.addColorStop(1, "rgba(0,0,0,0)");
    l.save();
    l.globalCompositeOperation = "destination-out";
    l.fillStyle = g;
    l.beginPath();
    l.arc(p.x, p.y, r, 0, TAU);
    l.fill();
    l.restore();
    this.dirty = true;

    const fresh = this.grid.markCircle(p.x, p.y, r * 0.8);
    if (fresh > 0) this.spawnClippings(p, Math.min(4, Math.ceil(fresh / 3)));
    this.checkFlowers(p, r);
  }

  private spawnClippings(p: Point, count: number) {
    const heading = Math.atan2(this.vy, this.vx);
    const side = heading + Math.PI / 2;
    const r = this.radius;
    for (let i = 0; i < count; i++) {
      const a = side + range(Math.random, -0.6, 0.6);
      const speed = range(Math.random, 120, 300);
      this.particles.add({
        x: p.x + Math.cos(side) * r * 0.8,
        y: p.y + Math.sin(side) * r * 0.8,
        vx: Math.cos(a) * speed,
        vy: Math.sin(a) * speed,
        drag: 5,
        maxLife: range(Math.random, 0.5, 1.1),
        size: range(Math.random, 3, 7),
        color: pick(Math.random, CLIPPINGS),
        shape: "rect",
        rotation: Math.random() * TAU,
        spin: range(Math.random, -14, 14),
      });
    }
  }

  private checkFlowers(p: Point, r: number) {
    const { width: w, height: h } = this.size;
    for (const f of this.flowers) {
      if (f.mowed) continue;
      const fx = f.nx * w;
      const fy = f.ny * h;
      if ((fx - p.x) ** 2 + (fy - p.y) ** 2 > r * r * 0.6) continue;
      f.mowed = true;
      for (let i = 0; i < 10; i++) {
        const a = Math.random() * TAU;
        const speed = range(Math.random, 60, 200);
        this.particles.add({
          x: fx,
          y: fy,
          vx: Math.cos(a) * speed,
          vy: Math.sin(a) * speed,
          drag: 3,
          maxLife: range(Math.random, 0.6, 1.2),
          size: range(Math.random, 1.8, 3.2),
          color: i < 2 ? f.center : f.color,
        });
      }
      tick(660 + Math.random() * 200, 0.06, 0.06);
    }
  }

  frame(ctx: CanvasRenderingContext2D, dt: number) {
    const { width: w, height: h } = this.size;
    if (!this.stripes || !this.detail || !this.long) return;
    this.time += dt;

    ctx.drawImage(this.stripes.canvas, 0, 0, w, h);
    ctx.drawImage(this.detail.canvas, 0, 0, w, h);
    if (!this.done) {
      ctx.globalAlpha = this.fadeT >= 0 ? Math.max(0, 1 - this.fadeT / FADE_SECONDS) : 1;
      ctx.drawImage(this.long.canvas, 0, 0, w, h);
      ctx.globalAlpha = 1;
    }

    if (this.fadeT >= 0) {
      this.fadeT += dt;
      if (this.fadeT >= FADE_SECONDS) {
        this.fadeT = -1;
        this.done = true;
        this.celebrateT = 0;
      }
    }

    this.particles.update(dt);
    this.particles.draw(ctx);
    this.drawCelebration(ctx, dt);
    if (this.mower && !this.done) this.drawMower(ctx);

    this.sampleTimer += dt;
    if (this.sampleTimer > 0.25 && this.dirty && this.active) {
      this.sampleTimer = 0;
      this.dirty = false;
      this.measure();
    }

    if (this.mower && this.speed > 20) {
      const target = Math.atan2(this.vy, this.vx);
      let diff = target - this.mower.angle;
      diff = Math.atan2(Math.sin(diff), Math.cos(diff));
      this.mower.angle += diff * (1 - Math.exp(-dt * 12));
    }

    const k = 1 - Math.exp(-dt * 8);
    this.speed += (this.moved / Math.max(dt, 0.001) - this.speed) * k;
    this.moved = 0;
    const on = this.mowing && this.active;
    const fast = Math.min(this.speed / 900, 1);
    this.engineTone.set({ gain: on ? 0.06 + fast * 0.04 : 0, frequency: 46 + fast * 24 }, 0.1);
    this.engineNoise.set({ gain: on ? 0.05 + fast * 0.06 : 0, frequency: 500 + fast * 600 }, 0.1);
  }

  private measure() {
    const p = this.sampler.measure([this.long!.canvas]);
    if (p > this.progress) {
      this.addArea(p - this.progress);
      this.progress = p;
      this.cb.onProgress(p);
    }
    if (p >= COMPLETE_AT) this.finish();
  }

  private addArea(fraction: number) {
    const { width, height } = this.size;
    addStat("mower", "areaMowed", (fraction * width * height) / PX_PER_METER ** 2);
  }

  private finish() {
    this.addArea(1 - this.progress);
    this.progress = 1;
    this.cb.onProgress(1);
    this.fadeT = 0;
    this.mowing = false;
    addStat("mower", "lawns", 1);
    chime([392, 493.88, 587.33, 783.99]);
    buzz([15, 60, 25]);
  }

  private drawCelebration(ctx: CanvasRenderingContext2D, dt: number) {
    if (this.celebrateT < 0) return;
    const { width: w, height: h } = this.size;
    this.celebrateT += dt;
    const t = this.celebrateT / 1.1;
    if (t < 1) {
      const y = -h * 0.3 + t * h * 1.6;
      const g = ctx.createLinearGradient(0, y - 140, 0, y + 140);
      g.addColorStop(0, "rgba(255,255,220,0)");
      g.addColorStop(0.5, "rgba(255,255,220,0.25)");
      g.addColorStop(1, "rgba(255,255,220,0)");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
    }
    if (this.celebrateT >= CELEBRATE_SECONDS) {
      this.celebrateT = -1;
      this.cb.onComplete();
    }
  }

  private drawMower(ctx: CanvasRenderingContext2D) {
    const m = this.mower!;
    const r = this.radius;
    const L = r * 1.5;
    const W = r * 2.1;
    const jitter = this.mowing ? 0.7 : 0;

    ctx.save();
    ctx.translate(m.x + (Math.random() - 0.5) * jitter, m.y + (Math.random() - 0.5) * jitter);
    ctx.rotate(m.angle);

    ctx.fillStyle = "rgba(0,0,0,0.22)";
    ctx.beginPath();
    ctx.roundRect(-L / 2 + 4, -W / 2 + 5, L, W, r * 0.35);
    ctx.fill();

    ctx.strokeStyle = "#2a2a2a";
    ctx.lineWidth = 4;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(-L / 2, -W * 0.3);
    ctx.lineTo(-L / 2 - r * 1.7, -W * 0.24);
    ctx.moveTo(-L / 2, W * 0.3);
    ctx.lineTo(-L / 2 - r * 1.7, W * 0.24);
    ctx.stroke();
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(-L / 2 - r * 1.7, -W * 0.28);
    ctx.lineTo(-L / 2 - r * 1.7, W * 0.28);
    ctx.stroke();

    ctx.fillStyle = "#1e1e1e";
    const ww = r * 0.42;
    const wh = r * 0.22;
    for (const [x, y] of [
      [L / 2 - ww * 0.8, -W / 2 - wh * 0.3],
      [L / 2 - ww * 0.8, W / 2 - wh * 0.7],
      [-L / 2 - ww * 0.2, -W / 2 - wh * 0.3],
      [-L / 2 - ww * 0.2, W / 2 - wh * 0.7],
    ]) {
      ctx.beginPath();
      ctx.roundRect(x, y, ww, wh, 3);
      ctx.fill();
    }

    ctx.fillStyle = "#d9472f";
    ctx.beginPath();
    ctx.roundRect(-L / 2, -W / 2, L, W, r * 0.35);
    ctx.fill();
    ctx.fillStyle = "rgba(255,255,255,0.18)";
    ctx.beginPath();
    ctx.roundRect(-L / 2 + 3, -W / 2 + 3, L - 6, W * 0.25, r * 0.25);
    ctx.fill();
    ctx.fillStyle = "rgba(0,0,0,0.15)";
    ctx.fillRect(L / 2 - 6, -W / 2 + 6, 3, W - 12);

    ctx.fillStyle = "#2b2b2b";
    ctx.beginPath();
    ctx.arc(-r * 0.05, 0, r * 0.45, 0, TAU);
    ctx.fill();
    ctx.fillStyle = "#4a4a4a";
    ctx.beginPath();
    ctx.arc(-r * 0.05, 0, r * 0.3, 0, TAU);
    ctx.fill();
    if (this.mowing) {
      ctx.strokeStyle = "rgba(255,255,255,0.25)";
      ctx.lineWidth = 1.5;
      const a = this.time * 40;
      ctx.beginPath();
      ctx.moveTo(-r * 0.05 + Math.cos(a) * r * 0.25, Math.sin(a) * r * 0.25);
      ctx.lineTo(-r * 0.05 - Math.cos(a) * r * 0.25, -Math.sin(a) * r * 0.25);
      ctx.stroke();
    }
    ctx.restore();
  }

  private paintDetail(): Layer {
    const layer = createLayer(this.size);
    const rng = mulberry32(this.seed + 3);
    const { ctx } = layer;
    const { width: w, height: h } = this.size;
    const count = (w * h) / 40;
    ctx.lineCap = "round";
    for (const [color, width] of [
      ["rgba(20,60,10,0.28)", 1.3],
      ["rgba(255,255,230,0.12)", 1],
    ] as const) {
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.beginPath();
      for (let i = 0; i < count / 2; i++) {
        const x = rng() * w;
        const y = rng() * h;
        ctx.moveTo(x, y);
        ctx.lineTo(x + range(rng, -1.5, 1.5), y - range(rng, 2, 5));
      }
      ctx.stroke();
    }
    return layer;
  }

  private paintLongGrass(): Layer {
    const layer = createLayer(this.size);
    const rng = mulberry32(this.seed);
    const { ctx } = layer;
    const { width: w, height: h } = this.size;
    ctx.fillStyle = "#3a7428";
    ctx.fillRect(0, 0, w, h);
    ctx.lineCap = "round";

    const perRound = (w * h) / 160;
    for (let round = 0; round < 4; round++) {
      for (const color of LONG_BLADES) {
        ctx.strokeStyle = color;
        ctx.lineWidth = range(rng, 1.3, 2.2);
        ctx.beginPath();
        for (let i = 0; i < perRound / LONG_BLADES.length; i++) {
          const x = rng() * w;
          const y = rng() * (h + 24);
          const len = range(rng, 10, 24);
          const lean = range(rng, -7, 7);
          ctx.moveTo(x, y);
          ctx.quadraticCurveTo(x + lean * 0.2, y - len * 0.6, x + lean, y - len);
        }
        ctx.stroke();
      }
    }

    this.flowers = [];
    if (rng() < 0.65) {
      const clusters = Math.round(range(rng, 2, 6));
      for (let c = 0; c < clusters; c++) {
        const daisy = rng() < 0.6;
        const cx = rng() * w;
        const cy = rng() * h;
        const n = Math.round(range(rng, 4, 11));
        for (let i = 0; i < n; i++) {
          const x = cx + range(rng, -60, 60);
          const y = cy + range(rng, -45, 45);
          const flower: Flower = {
            nx: x / w,
            ny: y / h,
            color: daisy ? "#fbfbf4" : "#f6cf2e",
            center: daisy ? "#f2c230" : "#d9a41c",
            mowed: false,
          };
          this.flowers.push(flower);
          drawFlower(ctx, x, y, range(rng, 4, 6.5), flower, daisy);
        }
      }
    }
    return layer;
  }
}

function drawFlower(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, f: Flower, daisy: boolean) {
  ctx.fillStyle = f.color;
  if (daisy) {
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU;
      ctx.beginPath();
      ctx.ellipse(x + Math.cos(a) * s * 0.8, y + Math.sin(a) * s * 0.8, s * 0.6, s * 0.35, a, 0, TAU);
      ctx.fill();
    }
    ctx.fillStyle = f.center;
    ctx.beginPath();
    ctx.arc(x, y, s * 0.45, 0, TAU);
    ctx.fill();
  } else {
    ctx.beginPath();
    ctx.arc(x, y, s, 0, TAU);
    ctx.fill();
    ctx.fillStyle = f.center;
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * TAU;
      ctx.beginPath();
      ctx.arc(x + Math.cos(a) * s * 0.5, y + Math.sin(a) * s * 0.5, s * 0.18, 0, TAU);
      ctx.fill();
    }
  }
}
