/** Client-side before/after snapshot compose + share/download. */

export type BeforeAfterPair = {
  before: HTMLCanvasElement;
  after: HTMLCanvasElement;
  surfaceLabel: string;
};

const SITE_URL = "https://boring-app-omega.vercel.app";
const BRAND = "The Boring App";
const BG = "#f6f1e7";
const INK = "#2b2a26";
const MUTED = "#7b766b";
const PANEL = "#fffdf8";
const RULE = "rgba(43,42,38,0.08)";

/** Preferred stacked share size: ~4:5 at a social-friendly width. */
const STACK_W = 1080;
const STACK_H = 1350;
/** Absolute ceiling so a stacked share never goes taller than 9:16. */
const STACK_MAX_H = Math.round(STACK_W * (16 / 9));

function shouldStack(): boolean {
  if (typeof window === "undefined") return false;
  return window.matchMedia("(max-width: 640px) and (orientation: portrait)").matches;
}

function slugify(label: string) {
  return label
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

/**
 * Cover-draw `img` into a rect, cropping so the subject fills the panel.
 * `zoom` > 1 pulls in tighter than a plain cover (helps cars/windows on tall phone frames).
 */
function drawCover(
  ctx: CanvasRenderingContext2D,
  img: HTMLCanvasElement,
  x: number,
  y: number,
  w: number,
  h: number,
  zoom = 1,
) {
  const scale = Math.max(w / img.width, h / img.height) * Math.max(1, zoom);
  const sw = Math.min(img.width, w / scale);
  const sh = Math.min(img.height, h / scale);
  // Bias slightly toward the vertical centre-lower band — cars and windows sit there.
  const sox = (img.width - sw) / 2;
  const soy = Math.min(img.height - sh, Math.max(0, (img.height - sh) * 0.55));
  ctx.drawImage(img, sox, soy, sw, sh, x, y, w, h);
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

/** Soft pill label drawn inside a panel so it never fights the page header. */
function drawInPanelLabel(ctx: CanvasRenderingContext2D, label: string, x: number, y: number) {
  ctx.font = `600 13px system-ui, -apple-system, sans-serif`;
  const tw = ctx.measureText(label).width;
  const pw = tw + 18;
  const ph = 26;
  const px = x + 12;
  const py = y + 12;
  ctx.fillStyle = "rgba(246,241,231,0.92)";
  roundRect(ctx, px, py, pw, ph, 8);
  ctx.fill();
  ctx.fillStyle = MUTED;
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillText(label, px + 9, py + ph / 2 + 0.5);
}

function drawPanel(
  ctx: CanvasRenderingContext2D,
  img: HTMLCanvasElement,
  label: string,
  x: number,
  y: number,
  w: number,
  h: number,
  radius: number,
  zoom: number,
) {
  ctx.fillStyle = PANEL;
  ctx.strokeStyle = RULE;
  ctx.lineWidth = 1;
  roundRect(ctx, x, y, w, h, radius);
  ctx.fill();
  ctx.stroke();

  ctx.save();
  roundRect(ctx, x, y, w, h, radius);
  ctx.clip();
  drawCover(ctx, img, x, y, w, h, zoom);
  ctx.restore();

  drawInPanelLabel(ctx, label, x, y);
}

/** Compose a calm shareable PNG of the dirty surface beside the finished one. */
export function composeBeforeAfter({ before, after, surfaceLabel }: BeforeAfterPair): HTMLCanvasElement {
  // Portrait phones get a fixed 4:5 social card; desktop keeps a wide true-aspect pair.
  if (shouldStack()) return composePortraitShare(before, after, surfaceLabel);
  return composeWideShare(before, after, surfaceLabel);
}

function composeWideShare(before: HTMLCanvasElement, after: HTMLCanvasElement, surfaceLabel: string): HTMLCanvasElement {
  const pad = 40;
  const gap = 28;
  const headerH = 96;
  const footerH = 64;
  // Keep each panel's aspect close to the source so desktop still feels true-to-canvas,
  // but cap width so the share image stays a reasonable file size.
  const maxPanelW = 560;
  const scale = Math.min(1, maxPanelW / before.width);
  const panelW = Math.max(1, Math.round(before.width * scale));
  const panelH = Math.max(1, Math.round(before.height * scale));

  const width = pad * 2 + panelW * 2 + gap;
  const height = headerH + panelH + footerH + pad;

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d")!;

  paintChrome(ctx, width, height, headerH, surfaceLabel, false);

  const panelsTop = headerH;
  drawPanel(ctx, before, "Before", pad, panelsTop, panelW, panelH, 14, 1.02);
  drawPanel(ctx, after, "After", pad + panelW + gap, panelsTop, panelW, panelH, 14, 1.02);
  paintFooter(ctx, width, height, footerH);

  return canvas;
}

/**
 * Portrait-phone share card: fixed 4:5 at 1080×1350 with two landscape panels
 * stacked. A cover crop + zoom pulls the subject into each frame so the card
 * stays social-sized instead of two full phone screens tall.
 */
function composePortraitShare(before: HTMLCanvasElement, after: HTMLCanvasElement, surfaceLabel: string): HTMLCanvasElement {
  const width = STACK_W;
  const height = Math.min(STACK_H, STACK_MAX_H);
  const pad = 40;
  const gap = 20;
  const headerH = 96;
  const footerH = 68;
  const radius = 18;

  const panelW = width - pad * 2;
  const panelH = Math.floor((height - headerH - footerH - gap) / 2);
  // Zoom past a plain cover so cars/windows aren't tiny in a wide band of asphalt/brick.
  const zoom = 1.55;

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d")!;

  paintChrome(ctx, width, height, headerH, surfaceLabel, true);

  const panelsTop = headerH;
  drawPanel(ctx, before, "Before", pad, panelsTop, panelW, panelH, radius, zoom);
  drawPanel(ctx, after, "After", pad, panelsTop + panelH + gap, panelW, panelH, radius, zoom);
  paintFooter(ctx, width, height, footerH);

  return canvas;
}

function paintChrome(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  headerH: number,
  surfaceLabel: string,
  stacked: boolean,
) {
  ctx.fillStyle = BG;
  ctx.fillRect(0, 0, width, height);

  const wash = ctx.createLinearGradient(0, 0, 0, headerH);
  wash.addColorStop(0, "rgba(255,253,248,0.95)");
  wash.addColorStop(1, "rgba(246,241,231,0)");
  ctx.fillStyle = wash;
  ctx.fillRect(0, 0, width, headerH);

  // Title + subtitle live entirely inside the header band; panel labels are in-panel.
  ctx.fillStyle = INK;
  ctx.font = `600 ${stacked ? 34 : 28}px system-ui, -apple-system, sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  ctx.fillText(surfaceLabel, width / 2, stacked ? 48 : 42);

  ctx.fillStyle = MUTED;
  ctx.font = `500 ${stacked ? 16 : 14}px system-ui, -apple-system, sans-serif`;
  ctx.fillText("Before & after", width / 2, stacked ? 76 : 68);
}

function paintFooter(ctx: CanvasRenderingContext2D, width: number, height: number, footerH: number) {
  const footY = height - footerH / 2;
  ctx.fillStyle = INK;
  ctx.font = `600 15px system-ui, -apple-system, sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(BRAND, width / 2, footY - 10);

  ctx.fillStyle = MUTED;
  ctx.font = `400 12px system-ui, -apple-system, sans-serif`;
  ctx.fillText(SITE_URL.replace(/^https:\/\//, ""), width / 2, footY + 14);
}

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.rel = "noopener";
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

function canvasToBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error("Could not encode image"));
    }, "image/png");
  });
}

/** Share a PNG via the Web Share API when files are supported; otherwise download it. */
export async function shareOrDownloadBeforeAfter(pair: BeforeAfterPair): Promise<"shared" | "downloaded"> {
  const canvas = composeBeforeAfter(pair);
  const blob = await canvasToBlob(canvas);
  const filename = `boring-app-${slugify(pair.surfaceLabel)}-before-after.png`;
  const file = new File([blob], filename, { type: "image/png" });

  const canShareFiles =
    typeof navigator !== "undefined" &&
    typeof navigator.canShare === "function" &&
    typeof navigator.share === "function" &&
    navigator.canShare({ files: [file] });

  if (canShareFiles) {
    try {
      await navigator.share({
        files: [file],
        title: `${pair.surfaceLabel} — before & after`,
        text: `Cleaned on ${BRAND}`,
      });
      return "shared";
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") return "shared";
      if (err instanceof Error && err.name === "AbortError") return "shared";
    }
  }

  downloadBlob(blob, filename);
  return "downloaded";
}
