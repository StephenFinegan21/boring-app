import { chime, lift, NoiseVoice, pop } from "@/lib/audio";
import { CoverageSampler } from "@/lib/coverage";
import { buzz } from "@/lib/haptics";
import { drawStar, Particles } from "@/lib/particles";
import { clamp, mulberry32, pick, randomSeed, range, type Rng } from "@/lib/random";
import { addStat, type GameStatsKey, PX_PER_METER } from "@/lib/stats";
import { type CanvasSize, createLayer, type Layer, resizeLayer } from "@/lib/useCanvas";
import type { Point } from "@/lib/usePointerStroke";
import { CHALK_COLORS, paintChalk, paintLeaves, PAVEMENT_DEBRIS } from "./chalk";
import { paintDroppings, paintWaterSpots, paintWindow, WET_RGB, WINDOW_GRIME, windowGeometry, windowGlass } from "./window";

export type Surface = "brick" | "decking" | "paving" | "car" | "chalk" | "window";
export type Nozzle = "small" | "medium" | "large";
export type Tool = "water" | "soap" | "squeegee";

export const NOZZLES: Nozzle[] = ["small", "medium", "large"];
const NOZZLE_SCALE: Record<Nozzle, number> = { small: 0.6, medium: 1, large: 1.6 };
/** Soap covers a wider patch than the water jet, so suds go on faster than they rinse off. */
const SOAP_RADIUS_SCALE = 1.5;
const SOAP_CELL = 16;

export const GROUND_SURFACES: Surface[] = ["brick", "decking", "paving"];
const RESIDUE_PROGRESS_CAP = 0.99;
/** Below this combined alpha a cell counts as clean; fainter film is effectively invisible. */
const CLEAN_ALPHA = 0.14;
const HINT_FROM = 0.85;
const HINT_AFTER = 2.5;
const FADE_SECONDS = 0.8;
const SPARKLE_SECONDS = 1.6;
const TAU = Math.PI * 2;
/** On squeegee surfaces, getting the dirt off is worth this much; drying the glass is the rest. */
const DIRT_SHARE = 0.85;
const WET_ALPHA = 0.1;
const WET_OPACITY = 0.5;
const BLADE_DEPTH = 10;
const MAX_DRIPS = 60;
/** Sampler cells per side of a block; a pop plays as each block's last ingrained residue lifts. */
const RESIDUE_BLOCK = 8;
/** Longest edge of stored before/after bitmaps — keeps memory light without looking soft. */
const SNAP_MAX_EDGE = 720;

export const SURFACE_LABELS: Record<Surface, string> = {
  brick: "Brick",
  decking: "Decking",
  paving: "Paving",
  car: "Car",
  chalk: "Pavement chalk",
  window: "Window",
};

type Material = "stone" | "wood" | "metal" | "glass";

/** How spray sounds on each material: hiss pitch scale, rumble cutoff, and a resonant "body" band. */
const SPRAY_TONES: Record<Material, { hiss: number; rumble: number; body: number; q: number; level: number }> = {
  stone: { hiss: 1, rumble: 260, body: 700, q: 0.9, level: 0.05 },
  wood: { hiss: 0.85, rumble: 200, body: 420, q: 1.4, level: 0.06 },
  metal: { hiss: 1.2, rumble: 320, body: 3100, q: 5, level: 0.03 },
  glass: { hiss: 1.4, rumble: 380, body: 5200, q: 8, level: 0.022 },
};

/** Material under the spray, on the surface itself and on the background around it. */
const MATERIALS: Record<Surface, { on: Material; off: Material }> = {
  brick: { on: "stone", off: "stone" },
  decking: { on: "wood", off: "wood" },
  paving: { on: "stone", off: "stone" },
  chalk: { on: "stone", off: "stone" },
  car: { on: "metal", off: "stone" },
  window: { on: "glass", off: "stone" },
};

type Options = {
  surfaces: Surface[];
  statsKey: GameStatsKey;
  onProgress: (p: number) => void;
  onComplete: (surface: Surface) => void;
};

type Sparkle = { x: number; y: number; delay: number; size: number; rotation: number };
type Drip = { x: number; y: number; speed: number; life: number; width: number };

export class PowerWasherEngine {
  private size: CanvasSize = { width: 0, height: 0, dpr: 1 };
  private seed = randomSeed();
  private surface: Surface;
  private clean: Layer | null = null;
  private grime: Layer | null = null;
  private stubborn: Layer | null = null;
  /** Residue under the stubborn stains that only soapy water can lift. */
  private ingrained: Layer | null = null;
  private sampler = new CoverageSampler(192, 120);
  private particles = new Particles(700);

  private progress = 0;
  /** Raw coverage before any washing, for surfaces where dirt only covers part of the screen. */
  private baseline = 0;
  private dirty = false;
  private sampleTimer = 0;
  private fadeT = -1;
  private sparkleT = -1;
  private sparkles: Sparkle[] = [];
  private done = false;
  private dirtyCells: number[] = [];
  private residueCells: number[] = [];
  private residueBlocks = new Set<number>();
  private stuckT = 0;
  private hintAlpha = 0;
  /** Dirt progress before any squeegee scaling, so hints kick in at the same point on every surface. */
  private nearlyClean = false;

  private foam: Layer | null = null;
  /** Where dirt can be, for surfaces that don't fill the screen. */
  private mask: Layer | null = null;
  private maskPath: Path2D | null = null;
  private maskFill = 1;
  /** Water left on the glass after rinsing; only the squeegee clears it. */
  private wet: Layer | null = null;
  private wetCells: number[] = [];
  private drips: Drip[] = [];
  /** Direction of travel; the blade sits across it. */
  private bladeAngle = Math.PI / 2;
  private bladeFrom: Point | null = null;
  private soapGrid = new Float32Array(0);
  private soapCols = 0;
  private soapRows = 0;

  /** Scaled dirty frame, taken once the surface is generated. */
  private beforeSnap: HTMLCanvasElement | null = null;
  /** Scaled clean frame, taken after the completion sweep settles. */
  private afterSnap: HTMLCanvasElement | null = null;

  private nozzleSize: Nozzle = "medium";
  private tool: Tool = "water";
  private nozzle: Point | null = null;
  private spraying = false;
  private moved = 0;
  private speed = 0;

  private hiss = new NoiseVoice("bandpass", 2200, 0.6);
  private rumble = new NoiseVoice("lowpass", 260, 0.7);
  private body = new NoiseVoice("bandpass", 700, 0.9);

  constructor(private cb: Options) {
    this.surface = pick(Math.random, cb.surfaces);
  }

  private get radius() {
    return clamp(Math.min(this.size.width, this.size.height) * 0.05, 20, 42) * NOZZLE_SCALE[this.nozzleSize];
  }

  private get soapRadius() {
    return this.radius * SOAP_RADIUS_SCALE;
  }

  /** Radius of the current spray tool, so the lance ring matches what actually lands. */
  private get sprayRadius() {
    return this.tool === "soap" ? this.soapRadius : this.radius;
  }

  private get bladeWidth() {
    return this.radius * 2.6;
  }

  private get needsSqueegee() {
    return this.surface === "window";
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
    if (!this.clean || !this.grime || !this.stubborn || !this.ingrained || !this.foam) {
      this.build();
      return;
    }
    this.clean = this.paintSurface();
    this.paintMask();
    this.grime = resizeLayer(this.grime, size);
    this.stubborn = resizeLayer(this.stubborn, size);
    this.ingrained = resizeLayer(this.ingrained, size);
    this.foam = resizeLayer(this.foam, size);
    if (this.wet) this.wet = resizeLayer(this.wet, size);
    this.clipToMask(this.grime.ctx);
    this.clipToMask(this.stubborn.ctx);
    this.clipToMask(this.ingrained.ctx);
    if (this.wet) this.clipToMask(this.wet.ctx);
    this.resizeSoapGrid();
  }

  private paintMask() {
    const { width: w, height: h } = this.size;
    this.maskPath =
      this.surface === "car" ? carSilhouette(carGeometry(w, h)) : this.surface === "window" ? windowGlass(windowGeometry(w, h)) : null;
    if (!this.maskPath) {
      this.mask = null;
      this.maskFill = 1;
      return;
    }
    this.mask = createLayer(this.size);
    this.mask.ctx.fillStyle = "#000";
    this.mask.ctx.fill(this.maskPath);
    this.maskFill = this.sampler.fill(this.mask.canvas);
  }

  private clipToMask(ctx: CanvasRenderingContext2D) {
    if (!this.mask) return;
    const { width: w, height: h } = this.size;
    ctx.save();
    ctx.globalCompositeOperation = "destination-in";
    ctx.drawImage(this.mask.canvas, 0, 0, w, h);
    ctx.restore();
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
    const others = this.cb.surfaces.filter((s) => s !== this.surface);
    this.surface = pick(Math.random, others.length ? others : this.cb.surfaces);
    this.build();
  }

  private build() {
    this.clean = this.paintSurface();
    this.paintMask();
    this.grime = this.paintGrime();
    this.stubborn = this.paintStains();
    this.ingrained = this.paintIngrained(this.stubborn);
    this.clipToMask(this.grime.ctx);
    this.clipToMask(this.stubborn.ctx);
    this.clipToMask(this.ingrained.ctx);
    this.foam = createLayer(this.size);
    this.wet = this.needsSqueegee ? createLayer(this.size) : null;
    this.wetCells = [];
    this.drips = [];
    this.soapGrid = new Float32Array(0);
    this.resizeSoapGrid();
    this.baseline = Math.min(0.95, this.sampler.measure(this.dirtLayers(), CLEAN_ALPHA, this.mask?.canvas));
    this.progress = 0;
    this.dirtyCells = [];
    this.residueCells = [];
    this.residueBlocks = new Set();
    this.stuckT = 0;
    this.hintAlpha = 0;
    this.nearlyClean = false;
    this.fadeT = -1;
    this.sparkleT = -1;
    this.done = false;
    this.dirty = false;
    this.particles.clear();
    this.afterSnap = null;
    this.beforeSnap = this.snapFrame(true);
    this.cb.onProgress(0);
  }

  /** Scaled before/after bitmaps for the share card, once both exist. */
  getBeforeAfter(): { before: HTMLCanvasElement; after: HTMLCanvasElement; surfaceLabel: string } | null {
    if (!this.beforeSnap || !this.afterSnap) return null;
    return { before: this.beforeSnap, after: this.afterSnap, surfaceLabel: SURFACE_LABELS[this.surface] };
  }

  /**
   * Instantly clear dirt and finish — localhost testing only.
   * Exposed so Playwright can reach a completion card without a full wash.
   */
  forceComplete() {
    if (!this.grime || !this.stubborn || !this.ingrained || !this.foam || this.done || this.fadeT >= 0) return;
    for (const layer of [this.grime, this.stubborn, this.ingrained, this.foam, this.wet]) {
      if (!layer) continue;
      layer.ctx.save();
      layer.ctx.setTransform(1, 0, 0, 1, 0, 0);
      layer.ctx.clearRect(0, 0, layer.canvas.width, layer.canvas.height);
      layer.ctx.restore();
    }
    this.soapGrid.fill(0);
    this.drips = [];
    this.dirtyCells = [];
    this.residueCells = [];
    this.wetCells = [];
    this.residueBlocks = new Set();
    this.finish();
  }

  /** Draw the playfield without lance, hints, particles or sparkles, scaled down for storage. */
  private snapFrame(includeDirt: boolean): HTMLCanvasElement | null {
    if (!this.clean || !this.grime || !this.stubborn || !this.ingrained) return null;
    const { width, height } = this.size;
    if (width < 1 || height < 1) return null;
    const scale = Math.min(1, SNAP_MAX_EDGE / Math.max(width, height));
    const tw = Math.max(1, Math.round(width * scale));
    const th = Math.max(1, Math.round(height * scale));
    const canvas = document.createElement("canvas");
    canvas.width = tw;
    canvas.height = th;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    ctx.drawImage(this.clean.canvas, 0, 0, tw, th);
    if (includeDirt) {
      ctx.drawImage(this.grime.canvas, 0, 0, tw, th);
      ctx.drawImage(this.ingrained.canvas, 0, 0, tw, th);
      ctx.drawImage(this.stubborn.canvas, 0, 0, tw, th);
    }
    return canvas;
  }

  start(p: Point) {
    this.nozzle = p;
    this.bladeFrom = p;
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
    this.body.dispose();
  }

  private spray(p: Point, strength: number) {
    if (!this.active) return;
    if (this.tool === "soap") this.spraySoap(p, strength);
    else if (this.tool === "squeegee") this.squeegee(p);
    else this.sprayWater(p, strength);
  }

  /** Visits soap cells under the nozzle, passing each cell's index, 0..1 falloff from the centre, and centre point. */
  private eachSoapCell(p: Point, r: number, fn: (i: number, falloff: number, cx: number, cy: number) => void) {
    const x0 = Math.max(0, Math.floor((p.x - r) / SOAP_CELL));
    const x1 = Math.min(this.soapCols - 1, Math.floor((p.x + r) / SOAP_CELL));
    const y0 = Math.max(0, Math.floor((p.y - r) / SOAP_CELL));
    const y1 = Math.min(this.soapRows - 1, Math.floor((p.y + r) / SOAP_CELL));
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const cx = (x + 0.5) * SOAP_CELL;
        const cy = (y + 0.5) * SOAP_CELL;
        const d = Math.hypot(cx - p.x, cy - p.y);
        if (d < r) fn(y * this.soapCols + x, 1 - d / r, cx, cy);
      }
    }
  }

  private spraySoap(p: Point, strength: number) {
    if (!this.foam) return;
    const r = this.soapRadius;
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
    if (!this.grime || !this.stubborn || !this.ingrained || !this.foam) return;
    const r = this.radius;
    let soap = 0;
    let cells = 0;
    this.eachSoapCell(p, r, (i) => {
      soap += this.soapGrid[i];
      cells++;
    });
    const s = cells ? soap / cells : 0;
    this.erase(this.grime.ctx, p, r, Math.min(1, 0.4 * strength * (1 + s)));
    const stubbornRate = this.surface === "chalk" ? 0.15 : 0.075;
    this.erase(this.stubborn.ctx, p, r * 0.9, Math.min(1, stubbornRate * strength * (1 + 3 * s)));
    if (s > 0) {
      this.erase(this.ingrained.ctx, p, r * 0.9, Math.min(1, 0.9 * strength * Math.min(1, s * 4)));
      this.eachSoapCell(p, r, (i, f) => {
        this.soapGrid[i] = Math.max(0, this.soapGrid[i] - 0.15 * strength * (0.4 + f));
      });
    }
    this.erase(this.foam.ctx, p, r, Math.min(1, 0.3 * strength));
    if (this.wet) this.wetGlass(this.wet.ctx, p, r, strength);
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
        color: pick(Math.random, this.surface === "chalk" ? PAVEMENT_DEBRIS : ["#4a4232", "#5c523d", "#39352a"]),
        shape: "rect",
        spin: range(Math.random, -12, 12),
      });
    }
  }

  private wetGlass(ctx: CanvasRenderingContext2D, p: Point, r: number, strength: number) {
    ctx.save();
    if (this.maskPath) ctx.clip(this.maskPath);
    const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, r);
    g.addColorStop(0, `rgba(${WET_RGB},${Math.min(1, 0.35 * strength)})`);
    g.addColorStop(0.7, `rgba(${WET_RGB},${Math.min(1, 0.2 * strength)})`);
    g.addColorStop(1, `rgba(${WET_RGB},0)`);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(p.x, p.y, r, 0, TAU);
    ctx.fill();
    ctx.fillStyle = "rgba(255,255,255,0.9)";
    for (let i = 0; i < 2; i++) {
      if (Math.random() > 0.5 * strength) continue;
      const a = Math.random() * TAU;
      const d = Math.random() * r;
      ctx.beginPath();
      ctx.arc(p.x + Math.cos(a) * d, p.y + Math.sin(a) * d, range(Math.random, 1, 3.5), 0, TAU);
      ctx.fill();
    }
    ctx.restore();
    if (this.drips.length < MAX_DRIPS && Math.random() < 0.06 * strength) {
      this.drips.push({
        x: p.x + range(Math.random, -r, r) * 0.8,
        y: p.y + r * 0.5,
        speed: range(Math.random, 50, 120),
        life: range(Math.random, 0.6, 1.6),
        width: range(Math.random, 1.5, 3.5),
      });
    }
  }

  /** Water runs down the glass in streaks until it slows to a bead. */
  private updateDrips(dt: number) {
    if (!this.wet || !this.drips.length) return;
    const ctx = this.wet.ctx;
    ctx.save();
    if (this.maskPath) ctx.clip(this.maskPath);
    ctx.lineCap = "round";
    ctx.strokeStyle = "rgba(255,255,255,0.7)";
    ctx.fillStyle = "rgba(255,255,255,0.9)";
    for (const d of this.drips) {
      const y0 = d.y;
      d.y += d.speed * dt;
      d.speed *= 1 - dt * 0.8;
      d.life -= dt;
      ctx.lineWidth = d.width;
      ctx.beginPath();
      ctx.moveTo(d.x, y0);
      ctx.lineTo(d.x, d.y);
      ctx.stroke();
      if (d.life <= 0) {
        ctx.beginPath();
        ctx.arc(d.x, d.y, d.width * 1.2, 0, TAU);
        ctx.fill();
      }
    }
    ctx.restore();
    this.drips = this.drips.filter((d) => d.life > 0);
    this.dirty = true;
  }

  /** Pulls a rubber blade across the glass, wiping off water and suds, plus any dirt the soap has loosened. */
  private squeegee(p: Point) {
    if (!this.foam || !this.grime || !this.stubborn || !this.ingrained) return;
    const from = this.bladeFrom ?? p;
    const dx = p.x - from.x;
    const dy = p.y - from.y;
    const moved = Math.hypot(dx, dy);
    if (moved > 0.5) {
      const diff = ((((Math.atan2(dy, dx) - this.bladeAngle + Math.PI) % TAU) + TAU) % TAU) - Math.PI;
      this.bladeAngle += diff * Math.min(1, moved / 24);
    }
    this.bladeFrom = p;

    const half = this.bladeWidth / 2;
    const cos = Math.cos(this.bladeAngle);
    const sin = Math.sin(this.bladeAngle);
    let soap = 0;
    let cells = 0;
    this.eachSoapCell(p, half + SOAP_CELL, (i, _f, cx, cy) => {
      const along = (cx - p.x) * cos + (cy - p.y) * sin;
      const across = -(cx - p.x) * sin + (cy - p.y) * cos;
      if (Math.abs(along) >= (BLADE_DEPTH + SOAP_CELL) / 2 || Math.abs(across) >= half) return;
      soap += this.soapGrid[i];
      cells++;
      // Cells just ahead keep their soap so the next stamp can still lift the dirt under them.
      if (along <= 0) this.soapGrid[i] = 0;
    });
    const lift = cells ? Math.min(1, (soap / cells) * 3) : 0;

    const wipe = (ctx: CanvasRenderingContext2D, alpha: number) => {
      ctx.save();
      ctx.globalCompositeOperation = "destination-out";
      ctx.translate(p.x, p.y);
      ctx.rotate(this.bladeAngle);
      ctx.fillStyle = `rgba(0,0,0,${alpha})`;
      ctx.fillRect(-BLADE_DEPTH / 2, -half, BLADE_DEPTH, half * 2);
      ctx.restore();
    };
    if (this.wet) wipe(this.wet.ctx, 1);
    wipe(this.foam.ctx, 1);
    if (lift > 0) {
      for (const layer of [this.grime, this.stubborn, this.ingrained]) wipe(layer.ctx, lift);
    }
    this.drips = this.drips.filter((d) => Math.hypot(d.x - p.x, d.y - p.y) > half);
    this.dirty = true;

    if (moved > 0.5 && Math.random() < 0.2) {
      const end = Math.random() < 0.5 ? -1 : 1;
      this.particles.add({
        x: p.x - sin * half * end,
        y: p.y + cos * half * end,
        vx: cos * range(Math.random, 20, 80),
        vy: sin * range(Math.random, 20, 80),
        gravity: 500,
        drag: 2,
        maxLife: range(Math.random, 0.3, 0.6),
        size: range(Math.random, 1.5, 3),
        color: "rgba(215,235,255,0.85)",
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
    if (!this.clean || !this.grime || !this.stubborn || !this.ingrained || !this.foam) return;

    if (this.spraying && this.nozzle) {
      this.spray(this.nozzle, dt * 8);
      if (this.tool === "soap") this.spawnBubbles(this.nozzle, dt);
      else if (this.tool === "water") this.spawnMist(this.nozzle, dt);
    }
    if (this.active) this.updateDrips(dt);

    ctx.drawImage(this.clean.canvas, 0, 0, w, h);
    if (!this.done) {
      const fade = this.fadeT >= 0 ? Math.max(0, 1 - this.fadeT / FADE_SECONDS) : 1;
      ctx.globalAlpha = fade;
      ctx.drawImage(this.grime.canvas, 0, 0, w, h);
      ctx.drawImage(this.ingrained.canvas, 0, 0, w, h);
      ctx.drawImage(this.stubborn.canvas, 0, 0, w, h);
      if (this.wet) {
        ctx.globalAlpha = fade * WET_OPACITY;
        ctx.drawImage(this.wet.canvas, 0, 0, w, h);
        ctx.globalAlpha = fade;
      }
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

    this.stuckT += dt;
    this.drawHints(ctx, dt);
    this.particles.update(dt);
    this.particles.draw(ctx);
    this.drawSparkle(ctx, dt);
    if (this.nozzle && this.active) {
      if (this.tool === "squeegee") this.drawSqueegee(ctx);
      else this.drawLance(ctx);
    }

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
    const tone = SPRAY_TONES[this.material()];
    if (this.tool === "squeegee") {
      this.hiss.set({ gain: on ? fast * 0.05 : 0, frequency: 2600 + fast * 1800 });
      this.rumble.set({ gain: 0 });
      // A faint rubbery squeak as the blade drags across the glass.
      this.body.set({ gain: on ? fast * 0.025 : 0, frequency: 1500 + fast * 900, q: 9 });
    } else if (this.tool === "soap") {
      this.hiss.set({ gain: on ? 0.05 + fast * 0.03 : 0, frequency: (900 + fast * 600) * tone.hiss });
      this.rumble.set({ gain: on ? 0.04 : 0, frequency: tone.rumble });
      this.body.set({ gain: on ? tone.level * 0.4 : 0, frequency: tone.body * 0.8, q: tone.q });
    } else {
      this.hiss.set({ gain: on ? 0.09 + fast * 0.07 : 0, frequency: (1700 + fast * 1600) * tone.hiss });
      this.rumble.set({ gain: on ? 0.14 : 0, frequency: tone.rumble });
      this.body.set({ gain: on ? tone.level * (1 + fast * 0.5) : 0, frequency: tone.body, q: tone.q });
    }
  }

  private material(): Material {
    const { on, off } = MATERIALS[this.surface];
    if (on === off || !this.nozzle || !this.mask || !this.maskPath) return on;
    const { dpr } = this.size;
    return this.mask.ctx.isPointInPath(this.maskPath, this.nozzle.x * dpr, this.nozzle.y * dpr) ? on : off;
  }

  private measure() {
    const mask = this.mask?.canvas;
    this.residueCells = [];
    this.dirtyCells = [];
    this.sampler.measure([this.ingrained!.canvas], CLEAN_ALPHA, mask, this.residueCells);
    const raw = this.sampler.measure(this.dirtLayers(), CLEAN_ALPHA, mask, this.dirtyCells);
    let p = clamp((raw - this.baseline) / (1 - this.baseline), 0, 1);
    this.popClearedResidue();
    if (this.residueCells.length) p = Math.min(p, RESIDUE_PROGRESS_CAP);
    else if (this.dirtyCells.length) p = Math.min(p, 0.999);
    this.nearlyClean = p >= HINT_FROM;
    this.wetCells = [];
    if (this.wet) {
      const dry = this.sampler.measure([this.wet.canvas], WET_ALPHA, mask, this.wetCells);
      p = this.dirtyCells.length ? p * DIRT_SHARE : DIRT_SHARE + (1 - DIRT_SHARE) * dry;
      if (this.wetCells.length) p = Math.min(p, 0.999);
    }
    if (p > this.progress) {
      this.addArea(p - this.progress);
      this.progress = p;
      this.cb.onProgress(p);
      this.stuckT = 0;
    }
    if (!this.dirtyCells.length && !this.wetCells.length) this.finish();
  }

  private popClearedResidue() {
    const { cols } = this.sampler;
    const blocks = new Set<number>();
    for (const i of this.residueCells) {
      blocks.add(Math.floor(Math.floor(i / cols) / RESIDUE_BLOCK) * cols + Math.floor((i % cols) / RESIDUE_BLOCK));
    }
    let cleared = 0;
    for (const b of this.residueBlocks) if (!blocks.has(b)) cleared++;
    const hadResidue = this.residueBlocks.size > 0;
    this.residueBlocks = blocks;
    if (!cleared) return;
    if (hadResidue && !blocks.size) {
      // The completion chime covers it if this was the last of the dirt.
      if (this.dirtyCells.length) lift();
      buzz(12);
      return;
    }
    for (let k = 0; k < Math.min(cleared, 3); k++) pop({ delay: k * 0.09, pitch: range(Math.random, 0.85, 1.25), level: 0.8 });
    buzz(6);
  }

  private dirtLayers() {
    return [this.grime!.canvas, this.stubborn!.canvas, this.ingrained!.canvas];
  }

  /** Once progress stalls near the end, gently pulse the spots that are still dirty. */
  private drawHints(ctx: CanvasRenderingContext2D, dt: number) {
    const show = this.active && this.nearlyClean && this.stuckT >= HINT_AFTER;
    this.hintAlpha = clamp(this.hintAlpha + (show ? dt : -dt * 3) / 0.6, 0, 1);
    if (this.hintAlpha <= 0) return;
    const { width: w, height: h } = this.size;
    const { cols, rows } = this.sampler;
    const cw = w / cols;
    const ch = h / rows;
    const pulse = this.hintAlpha * (0.55 + 0.45 * Math.sin(this.stuckT * 4));
    const residue = new Set(this.residueCells);
    const groups = [
      { cells: this.dirtyCells.filter((i) => !residue.has(i)), color: "255,236,150" },
      { cells: this.residueCells, color: "143,208,255" },
      { cells: this.dirtyCells.length ? [] : this.wetCells, color: "255,255,255" },
    ];
    for (const { cells, color } of groups) {
      if (!cells.length) continue;
      const path = new Path2D();
      const r = Math.max(cw, ch) * 1.4;
      for (const i of cells) {
        const x = ((i % cols) + 0.5) * cw;
        const y = (Math.floor(i / cols) + 0.5) * ch;
        path.moveTo(x + r, y);
        path.arc(x, y, r, 0, TAU);
      }
      ctx.fillStyle = `rgba(${color},${0.35 * pulse})`;
      ctx.fill(path);
    }
  }

  private addArea(fraction: number) {
    const { width, height } = this.size;
    const covered = this.maskFill * (1 - this.baseline);
    addStat(this.cb.statsKey, "areaCleaned", (fraction * covered * width * height) / PX_PER_METER ** 2);
  }

  private finish() {
    this.addArea(1 - this.progress);
    this.progress = 1;
    this.cb.onProgress(1);
    this.fadeT = 0;
    this.spraying = false;
    if (this.cb.statsKey === "carwash") addStat("carwash", "cars", 1);
    else if (this.cb.statsKey === "chalk") addStat("chalk", "pavements", 1);
    else if (this.cb.statsKey === "windows") addStat("windows", "windows", 1);
    else addStat("washer", "surfaces", 1);
    chime();
    buzz([15, 60, 25]);
  }

  private startSparkle() {
    const { width: w, height: h } = this.size;
    this.sparkleT = 0;
    const area = this.surface === "car" ? carGeometry(w, h) : this.surface === "window" ? windowGeometry(w, h) : { x: 0, y: 0, w, h };
    this.sparkles = Array.from({ length: Math.round(clamp((area.w * area.h) / 30000, 14, 40)) }, () => ({
      x: area.x + Math.random() * area.w,
      y: area.y + Math.random() * area.h * 0.8,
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
      // Capture the spotless surface after the sweep, before the completion card appears.
      this.afterSnap = this.snapFrame(false);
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
    const r = this.soapRadius;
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
    const r = this.sprayRadius;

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

  /** Blade across the direction of travel, handle trailing behind it. */
  private drawSqueegee(ctx: CanvasRenderingContext2D) {
    const p = this.nozzle!;
    const half = this.bladeWidth / 2;
    const handle = clamp(half * 1.1, 34, 70);
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(this.bladeAngle);

    ctx.fillStyle = "rgba(0,0,0,0.25)";
    ctx.fillRect(-BLADE_DEPTH / 2 + 3, -half + 3, BLADE_DEPTH, half * 2);

    ctx.lineCap = "round";
    ctx.strokeStyle = "#e0a126";
    ctx.lineWidth = 9;
    ctx.beginPath();
    ctx.moveTo(-8, 0);
    ctx.lineTo(-8 - handle, 0);
    ctx.stroke();
    ctx.strokeStyle = "#2b2b2b";
    ctx.lineWidth = 11;
    ctx.beginPath();
    ctx.moveTo(-8 - handle * 0.55, 0);
    ctx.lineTo(-8 - handle, 0);
    ctx.stroke();

    ctx.fillStyle = "#b9bec4";
    ctx.beginPath();
    ctx.roundRect(-BLADE_DEPTH / 2 - 7, -half, 9, half * 2, 2);
    ctx.fill();
    ctx.fillStyle = "rgba(255,255,255,0.45)";
    ctx.fillRect(-BLADE_DEPTH / 2 - 6, -half + 2, 2, half * 2 - 4);
    ctx.fillStyle = "#1e1e1e";
    ctx.beginPath();
    ctx.roundRect(-BLADE_DEPTH / 2 + 1, -half, BLADE_DEPTH - 2, half * 2, 2);
    ctx.fill();
    ctx.restore();
  }

  private paintSurface(): Layer {
    const layer = createLayer(this.size);
    const rng = mulberry32(this.seed);
    const { ctx } = layer;
    const { width: w, height: h } = this.size;
    if (this.surface === "brick") paintBrick(ctx, w, h, rng);
    else if (this.surface === "decking") paintDecking(ctx, w, h, rng);
    else if (this.surface === "car") paintCar(ctx, w, h, rng);
    else if (this.surface === "chalk") paintPaving(ctx, w, h, rng, CHALK_PAVING);
    else if (this.surface === "window") paintWindow(ctx, w, h, rng, () => paintBrick(ctx, w, h, rng));
    else paintPaving(ctx, w, h, rng);
    if (this.surface === "window") return layer;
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
    if (this.surface === "chalk") {
      paintChalk(ctx, w, h, rng);
      return layer;
    }
    const palette = GRIME[this.surface];

    ctx.fillStyle = palette[0];
    ctx.globalAlpha = this.surface === "window" ? 0.62 : this.surface === "car" ? 0.78 : 0.9;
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

    if (this.surface === "brick" || this.surface === "window") {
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
    if (this.surface === "window") paintWaterSpots(ctx, w, h, rng);
    return layer;
  }

  /** A darker ghost of the stains, left behind when they're rinsed without soap. */
  private paintIngrained(stains: Layer): Layer {
    const layer = createLayer(this.size);
    if (this.surface === "chalk") return layer;
    const { ctx } = layer;
    const { width: w, height: h } = this.size;
    ctx.globalAlpha = 0.6;
    ctx.drawImage(stains.canvas, 0, 0, w, h);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = "source-atop";
    ctx.fillStyle = "rgba(22,18,10,0.45)";
    ctx.fillRect(0, 0, w, h);
    ctx.globalCompositeOperation = "source-over";
    return layer;
  }

  private paintStains(): Layer {
    const layer = createLayer(this.size);
    const rng = mulberry32(this.seed + 13);
    if (this.surface === "chalk") {
      paintLeaves(layer.ctx, this.size.width, this.size.height, rng);
      return layer;
    }
    if (this.surface === "window") {
      paintDroppings(layer.ctx, this.size.width, this.size.height, rng);
      return layer;
    }
    const { ctx } = layer;
    const { width: w, height: h } = this.size;
    const car = this.surface === "car" ? carGeometry(w, h) : null;
    const clusters = Math.round(range(rng, 3, 7));
    const colors = STAIN_COLORS[this.surface] ?? ["#26231a", "#332e22", "#3d4a24"];
    for (let c = 0; c < clusters; c++) {
      const cx = car ? car.x + rng() * car.w : rng() * w;
      const cy = car ? car.y + range(rng, 0.45, 1) * car.h : rng() * h;
      const spread = car ? range(rng, 25, 80) : range(rng, 40, 140);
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
  car: ["#6b5d48", "#7a6a52", "#5c5040", "#857560"],
  chalk: CHALK_COLORS,
  window: WINDOW_GRIME,
};

const STAIN_COLORS: Partial<Record<Surface, string[]>> = {
  paving: ["#2f3a1c", "#3d4a24", "#26261c"],
  car: ["#3b2f22", "#4a3a28", "#2e251b"],
};

type CarGeometry = { x: number; y: number; w: number; h: number };

/** Side-on car bounding box, centred and sat on the driveway. */
function carGeometry(width: number, height: number): CarGeometry {
  const w = Math.min(width * 0.84, height * 0.78 * 2.6);
  const h = w / 2.6;
  return { x: (width - w) / 2, y: height * 0.52 - h * 0.45, w, h };
}

const wheelCentres = ({ x, y, w, h }: CarGeometry) => [
  { x: x + w * 0.2, y: y + h * 0.82 },
  { x: x + w * 0.8, y: y + h * 0.82 },
];

/** Everything that can get dirty: body, cabin and wheels. */
function carSilhouette(g: CarGeometry): Path2D {
  const { x, y, w, h } = g;
  const path = new Path2D();
  path.roundRect(x, y + h * 0.4, w, h * 0.42, [h * 0.14, h * 0.2, h * 0.08, h * 0.08]);
  path.moveTo(x + w * 0.15, y + h * 0.44);
  path.quadraticCurveTo(x + w * 0.27, y + h * 0.04, x + w * 0.38, y + h * 0.02);
  path.lineTo(x + w * 0.64, y + h * 0.02);
  path.quadraticCurveTo(x + w * 0.73, y + h * 0.04, x + w * 0.84, y + h * 0.42);
  path.closePath();
  path.rect(x + w * 0.004, y + h * 0.44, w * 0.03, h * 0.1);
  path.rect(x + w * 0.955, y + h * 0.46, w * 0.04, h * 0.08);
  path.rect(x + w * 0.01, y + h * 0.74, w * 0.98, h * 0.08);
  for (const c of wheelCentres(g)) {
    path.moveTo(c.x + h * 0.2, c.y);
    path.arc(c.x, c.y, h * 0.2, 0, TAU);
  }
  return path;
}

function paintCar(ctx: CanvasRenderingContext2D, w: number, h: number, rng: Rng) {
  const g = carGeometry(w, h);
  const paint = pick(rng, [
    ["#c23b32", "#e0675d", "#8e2620"],
    ["#2f5d9e", "#5a88c9", "#1f3f6e"],
    ["#e9e9e6", "#ffffff", "#b9bab6"],
    ["#a7adb3", "#d3d8dc", "#7b8187"],
    ["#2f6b4a", "#4f9470", "#1f4a33"],
    ["#e0a92c", "#f2cb6b", "#a97a16"],
  ]);
  const [base, light, dark] = paint;

  const ground = ctx.createLinearGradient(0, 0, 0, h);
  ground.addColorStop(0, "#8d8a84");
  ground.addColorStop(1, "#6f6c66");
  ctx.fillStyle = ground;
  ctx.fillRect(0, 0, w, h);
  for (let i = 0; i < (w * h) / 60; i++) {
    ctx.fillStyle = rng() < 0.5 ? "rgba(0,0,0,0.12)" : "rgba(255,255,255,0.1)";
    const d = range(rng, 1, 2.5);
    ctx.fillRect(rng() * w, rng() * h, d, d);
  }

  const groundY = g.y + g.h * 1.02;
  const shadow = ctx.createRadialGradient(w / 2, groundY, 0, w / 2, groundY, g.w * 0.6);
  shadow.addColorStop(0, "rgba(0,0,0,0.45)");
  shadow.addColorStop(1, "rgba(0,0,0,0)");
  ctx.save();
  ctx.translate(w / 2, groundY);
  ctx.scale(1, 0.12);
  ctx.translate(-w / 2, -groundY);
  ctx.fillStyle = shadow;
  ctx.beginPath();
  ctx.arc(w / 2, groundY, g.w * 0.6, 0, TAU);
  ctx.fill();
  ctx.restore();

  const { x, y, w: cw, h: ch } = g;
  const body = ctx.createLinearGradient(0, y, 0, y + ch * 0.82);
  body.addColorStop(0, light);
  body.addColorStop(0.45, base);
  body.addColorStop(1, dark);
  ctx.fillStyle = body;
  ctx.fill(carSilhouette(g));

  ctx.fillStyle = "#1d2228";
  ctx.beginPath();
  ctx.moveTo(x + cw * 0.2, y + ch * 0.4);
  ctx.quadraticCurveTo(x + cw * 0.29, y + ch * 0.1, x + cw * 0.39, y + ch * 0.08);
  ctx.lineTo(x + cw * 0.5, y + ch * 0.08);
  ctx.lineTo(x + cw * 0.5, y + ch * 0.4);
  ctx.closePath();
  ctx.moveTo(x + cw * 0.53, y + ch * 0.08);
  ctx.lineTo(x + cw * 0.63, y + ch * 0.08);
  ctx.quadraticCurveTo(x + cw * 0.7, y + ch * 0.1, x + cw * 0.78, y + ch * 0.4);
  ctx.lineTo(x + cw * 0.53, y + ch * 0.4);
  ctx.closePath();
  ctx.fill();

  const glare = ctx.createLinearGradient(x + cw * 0.3, y, x + cw * 0.6, y + ch * 0.4);
  glare.addColorStop(0, "rgba(255,255,255,0.28)");
  glare.addColorStop(0.5, "rgba(255,255,255,0.05)");
  glare.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = glare;
  ctx.fill();

  ctx.strokeStyle = "rgba(0,0,0,0.25)";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  for (const dx of [0.515, 0.8]) {
    ctx.moveTo(x + cw * dx, y + ch * (dx > 0.7 ? 0.44 : 0.1));
    ctx.lineTo(x + cw * dx, y + ch * 0.78);
  }
  ctx.moveTo(x + cw * 0.22, y + ch * 0.44);
  ctx.lineTo(x + cw * 0.22, y + ch * 0.78);
  ctx.moveTo(x + cw * 0.02, y + ch * 0.6);
  ctx.lineTo(x + cw * 0.98, y + ch * 0.6);
  ctx.stroke();

  ctx.fillStyle = "rgba(0,0,0,0.35)";
  for (const dx of [0.42, 0.7]) ctx.fillRect(x + cw * dx, y + ch * 0.5, cw * 0.05, ch * 0.03);

  ctx.fillStyle = "#fff4c8";
  ctx.beginPath();
  ctx.roundRect(x + cw * 0.955, y + ch * 0.46, cw * 0.04, ch * 0.08, 3);
  ctx.fill();
  ctx.fillStyle = "#d83a2e";
  ctx.beginPath();
  ctx.roundRect(x + cw * 0.004, y + ch * 0.44, cw * 0.03, ch * 0.1, 3);
  ctx.fill();

  ctx.fillStyle = "#2a2a2a";
  ctx.fillRect(x + cw * 0.01, y + ch * 0.74, cw * 0.98, ch * 0.08);

  for (const c of wheelCentres(g)) {
    ctx.fillStyle = "#151515";
    ctx.beginPath();
    ctx.arc(c.x, c.y, ch * 0.2, 0, TAU);
    ctx.fill();
    const rim = ctx.createRadialGradient(c.x - ch * 0.03, c.y - ch * 0.03, 0, c.x, c.y, ch * 0.12);
    rim.addColorStop(0, "#f2f2f2");
    rim.addColorStop(1, "#8d9196");
    ctx.fillStyle = rim;
    ctx.beginPath();
    ctx.arc(c.x, c.y, ch * 0.12, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = "#5d6166";
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * TAU;
      ctx.moveTo(c.x + Math.cos(a) * ch * 0.03, c.y + Math.sin(a) * ch * 0.03);
      ctx.lineTo(c.x + Math.cos(a) * ch * 0.11, c.y + Math.sin(a) * ch * 0.11);
    }
    ctx.stroke();
  }
}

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

const PAVING = [
  ["#b9b4ab", "#aca69c", "#c4bfb6", "#a39d93"],
  ["#c7b9a1", "#bcae95", "#d1c4ac", "#b2a38a"],
  ["#9fa3a6", "#959a9e", "#aaaeb1", "#8c9195"],
];

/** Darker slabs so pale chalk reads clearly. */
const CHALK_PAVING = [
  ["#6f7275", "#676a6d", "#77797c", "#606366"],
  ["#7a746b", "#726c63", "#827c73", "#6a645c"],
];

function paintPaving(ctx: CanvasRenderingContext2D, w: number, h: number, rng: Rng, palettes = PAVING) {
  const s = clamp(Math.min(w, h) / 5, 90, 160);
  const gap = 6;
  const palette = pick(rng, palettes);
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
