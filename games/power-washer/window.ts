import { clamp, pick, range, type Rng } from "@/lib/random";

export const WINDOW_GRIME = ["#8a8270", "#9a917c", "#766f5f", "#a39a86"];
/** Wet film colour; squeegee strokes clear it back to the glass. */
export const WET_RGB = "205,225,242";

const TAU = Math.PI * 2;
/** Keeps the frame out from under the floating header. */
const TOP = 72;

type Ctx = CanvasRenderingContext2D;
type Rect = { x: number; y: number; w: number; h: number };
export type WindowGeometry = Rect & { frame: number; panes: Rect[] };

/** A casement window with a row of top lights over the main panes, sized to the screen. */
export function windowGeometry(width: number, height: number): WindowGeometry {
  const frame = clamp(Math.min(width, height) * 0.035, 12, 26);
  const y = Math.max(TOP, height * 0.1);
  const h = height * 0.86 - y;
  const w = width * 0.86;
  const x = (width - w) / 2;
  const ratio = w / h;
  const cols = ratio > 1.6 ? 3 : ratio > 0.8 ? 2 : 1;
  const m = frame * 0.7;
  const inner = { x: x + frame, y: y + frame, w: w - frame * 2, h: h - frame * 2 };
  const pw = (inner.w - (cols - 1) * m) / cols;
  const top = (inner.h - m) * 0.3;
  const panes: Rect[] = [];
  for (let c = 0; c < cols; c++) {
    const px = inner.x + c * (pw + m);
    panes.push({ x: px, y: inner.y, w: pw, h: top });
    panes.push({ x: px, y: inner.y + top + m, w: pw, h: inner.h - top - m });
  }
  return { x, y, w, h, frame, panes };
}

export function windowGlass(g: WindowGeometry): Path2D {
  const path = new Path2D();
  for (const p of g.panes) path.rect(p.x, p.y, p.w, p.h);
  return path;
}

export function paintWindow(ctx: Ctx, width: number, height: number, rng: Rng, wall: () => void) {
  const g = windowGeometry(width, height);
  const { x, y, w, h, frame } = g;
  wall();

  const [face, edge] = pick(rng, [
    ["#f3f2ee", "#cfccc4"],
    ["#3c4044", "#25282b"],
    ["#8a5a3a", "#5e3c25"],
  ]);

  ctx.fillStyle = "rgba(0,0,0,0.3)";
  ctx.fillRect(x - 4, y - 2, w + 8, h + 10);

  const sill = { x: x - frame * 0.8, y: y + h - frame * 0.2, w: w + frame * 1.6, h: frame * 1.2 };
  ctx.fillStyle = "rgba(0,0,0,0.25)";
  ctx.fillRect(sill.x + 2, sill.y + sill.h, sill.w - 4, frame * 0.6);
  ctx.fillStyle = "#d8d3c8";
  ctx.fillRect(sill.x, sill.y, sill.w, sill.h);
  ctx.fillStyle = "rgba(255,255,255,0.35)";
  ctx.fillRect(sill.x, sill.y, sill.w, 2);

  ctx.fillStyle = face;
  ctx.fillRect(x, y, w, h - frame * 0.2);
  ctx.strokeStyle = edge;
  ctx.lineWidth = 2;
  ctx.strokeRect(x + 1, y + 1, w - 2, h - frame * 0.2 - 2);

  const glass = windowGlass(g);
  ctx.save();
  ctx.clip(glass);

  const room = ctx.createLinearGradient(0, y, 0, y + h);
  room.addColorStop(0, "#26313b");
  room.addColorStop(1, "#141a20");
  ctx.fillStyle = room;
  ctx.fillRect(x, y, w, h);

  const lamp = { x: x + w * range(rng, 0.3, 0.7), y: y + h * range(rng, 0.45, 0.65) };
  const glow = ctx.createRadialGradient(lamp.x, lamp.y, 0, lamp.x, lamp.y, h * 0.5);
  glow.addColorStop(0, "rgba(255,200,120,0.35)");
  glow.addColorStop(1, "rgba(255,200,120,0)");
  ctx.fillStyle = glow;
  ctx.fillRect(x, y, w, h);

  const curtain = pick(rng, ["#8c3b3b", "#3f6b5c", "#c2a061", "#5a5f8c"]);
  for (const side of [0, 1]) {
    const cw = w * 0.12;
    const cx = side ? x + w - frame - cw : x + frame;
    ctx.fillStyle = curtain;
    ctx.fillRect(cx, y, cw, h);
    ctx.fillStyle = "rgba(0,0,0,0.22)";
    for (let i = 0; i < 4; i++) ctx.fillRect(cx + (i + 0.5) * (cw / 4), y, cw / 12, h);
  }

  const sky = ctx.createLinearGradient(0, y, 0, y + h);
  sky.addColorStop(0, "rgba(180,212,240,0.5)");
  sky.addColorStop(0.6, "rgba(180,212,240,0.18)");
  sky.addColorStop(1, "rgba(180,212,240,0.08)");
  ctx.fillStyle = sky;
  ctx.fillRect(x, y, w, h);

  for (let i = 0; i < 5; i++) {
    const cx = x + rng() * w;
    const cy = y + rng() * h * 0.35;
    const r = range(rng, 30, 80);
    const cloud = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
    cloud.addColorStop(0, "rgba(255,255,255,0.18)");
    cloud.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = cloud;
    ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
  }

  ctx.globalCompositeOperation = "lighter";
  for (const [offset, width, alpha] of [
    [0.15, 0.12, 0.08],
    [0.32, 0.04, 0.06],
    [0.62, 0.08, 0.05],
  ]) {
    const sx = x + w * offset;
    ctx.fillStyle = `rgba(255,255,255,${alpha})`;
    ctx.beginPath();
    ctx.moveTo(sx, y + h);
    ctx.lineTo(sx + w * width, y + h);
    ctx.lineTo(sx + w * width + h * 0.6, y);
    ctx.lineTo(sx + h * 0.6, y);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  ctx.strokeStyle = "rgba(0,0,0,0.3)";
  ctx.lineWidth = 3;
  for (const p of g.panes) ctx.strokeRect(p.x + 1.5, p.y + 1.5, p.w - 3, p.h - 3);
  ctx.strokeStyle = "rgba(255,255,255,0.18)";
  ctx.lineWidth = 1.5;
  for (const p of g.panes) {
    ctx.beginPath();
    ctx.moveTo(p.x - 2, p.y + p.h + 1.5);
    ctx.lineTo(p.x + p.w + 1.5, p.y + p.h + 1.5);
    ctx.lineTo(p.x + p.w + 1.5, p.y - 2);
    ctx.stroke();
  }
}

/** Bird mess: the stubborn stuff that needs soap. */
export function paintDroppings(ctx: Ctx, width: number, height: number, rng: Rng) {
  const g = windowGeometry(width, height);
  const splats = Math.round(range(rng, 4, 8));
  for (let s = 0; s < splats; s++) {
    const pane = pick(rng, g.panes);
    const cx = pane.x + range(rng, 0.1, 0.9) * pane.w;
    const cy = pane.y + range(rng, 0.1, 0.8) * pane.h;
    const size = range(rng, 10, 26);

    ctx.fillStyle = "rgba(236,233,222,0.95)";
    ctx.beginPath();
    for (let i = 0; i < 7; i++) {
      const a = rng() * TAU;
      const d = rng() * size * 0.6;
      const r = range(rng, size * 0.35, size * 0.7);
      ctx.moveTo(cx + Math.cos(a) * d + r, cy + Math.sin(a) * d);
      ctx.arc(cx + Math.cos(a) * d, cy + Math.sin(a) * d, r, 0, TAU);
    }
    ctx.fill();

    ctx.lineCap = "round";
    ctx.strokeStyle = "rgba(230,226,214,0.85)";
    for (let i = 0; i < 2; i++) {
      const dx = cx + range(rng, -size * 0.5, size * 0.5);
      ctx.lineWidth = range(rng, 3, 6);
      ctx.beginPath();
      ctx.moveTo(dx, cy);
      ctx.lineTo(dx + range(rng, -2, 2), cy + range(rng, size, size * 2.6));
      ctx.stroke();
    }

    ctx.fillStyle = "rgba(225,222,210,0.9)";
    for (let i = 0; i < 10; i++) {
      const a = rng() * TAU;
      const d = range(rng, size, size * 2);
      ctx.beginPath();
      ctx.arc(cx + Math.cos(a) * d, cy + Math.sin(a) * d, range(rng, 1, 3), 0, TAU);
      ctx.fill();
    }

    ctx.fillStyle = pick(rng, ["rgba(70,72,52,0.6)", "rgba(60,52,40,0.6)", "rgba(88,90,70,0.55)"]);
    ctx.beginPath();
    for (let i = 0; i < 4; i++) {
      const fx = cx + range(rng, -size * 0.5, size * 0.5);
      const fy = cy + range(rng, -size * 0.4, size * 0.4);
      const r = size * range(rng, 0.06, 0.16);
      ctx.moveTo(fx + r, fy);
      ctx.arc(fx, fy, r, 0, TAU);
    }
    ctx.fill();
  }
}

/** Dried rain spots, part of the everyday grime. */
export function paintWaterSpots(ctx: Ctx, width: number, height: number, rng: Rng) {
  const g = windowGeometry(width, height);
  for (let i = 0; i < (g.w * g.h) / 2500; i++) {
    const pane = pick(rng, g.panes);
    const x = pane.x + rng() * pane.w;
    const y = pane.y + range(rng, 0.4, 1) * pane.h;
    const r = range(rng, 1.5, 4);
    ctx.strokeStyle = "rgba(225,228,220,0.55)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, TAU);
    ctx.stroke();
  }
}
