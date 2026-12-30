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

/** Compose a calm shareable PNG of the dirty surface beside the finished one. */
export function composeBeforeAfter({ before, after, surfaceLabel }: BeforeAfterPair): HTMLCanvasElement {
  const stacked = shouldStack();
  const srcW = before.width;
  const srcH = before.height;
  const pad = stacked ? 28 : 36;
  const gap = stacked ? 20 : 24;
  const headerH = stacked ? 72 : 80;
  const footerH = stacked ? 56 : 52;
  const labelH = 28;

  const panelW = stacked ? Math.min(srcW, 560) : Math.min(srcW, 520);
  const panelH = Math.round((panelW / srcW) * srcH);

  const contentW = stacked ? panelW : panelW * 2 + gap;
  const contentH = stacked ? panelH * 2 + gap + labelH * 2 : panelH + labelH;

  const width = contentW + pad * 2;
  const height = contentH + headerH + footerH + pad;

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d")!;

  ctx.fillStyle = BG;
  ctx.fillRect(0, 0, width, height);

  // Soft top wash so it feels like the home page, not a flat card dump.
  const wash = ctx.createLinearGradient(0, 0, 0, headerH + pad);
  wash.addColorStop(0, "rgba(255,253,248,0.9)");
  wash.addColorStop(1, "rgba(246,241,231,0)");
  ctx.fillStyle = wash;
  ctx.fillRect(0, 0, width, headerH + pad);

  ctx.fillStyle = INK;
  ctx.font = `600 ${stacked ? 22 : 26}px system-ui, -apple-system, sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  ctx.fillText(surfaceLabel, width / 2, pad + (stacked ? 28 : 32));

  ctx.fillStyle = MUTED;
  ctx.font = `500 ${stacked ? 12 : 13}px system-ui, -apple-system, sans-serif`;
  ctx.fillText("Before & after", width / 2, pad + (stacked ? 50 : 56));

  const drawPanel = (img: HTMLCanvasElement, label: string, x: number, y: number) => {
    ctx.fillStyle = MUTED;
    ctx.font = `600 12px system-ui, -apple-system, sans-serif`;
    ctx.textAlign = "left";
    ctx.textBaseline = "alphabetic";
    ctx.fillText(label, x, y + 14);

    const iy = y + labelH;
    ctx.fillStyle = PANEL;
    ctx.strokeStyle = RULE;
    ctx.lineWidth = 1;
    roundRect(ctx, x, iy, panelW, panelH, 12);
    ctx.fill();
    ctx.stroke();

    ctx.save();
    roundRect(ctx, x, iy, panelW, panelH, 12);
    ctx.clip();
    ctx.drawImage(img, x, iy, panelW, panelH);
    ctx.restore();
  };

  const top = headerH;
  if (stacked) {
    drawPanel(before, "Before", pad, top);
    drawPanel(after, "After", pad, top + labelH + panelH + gap);
  } else {
    drawPanel(before, "Before", pad, top);
    drawPanel(after, "After", pad + panelW + gap, top);
  }

  const footY = height - footerH / 2 - 2;
  ctx.fillStyle = INK;
  ctx.font = `600 13px system-ui, -apple-system, sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(BRAND, width / 2, footY - 8);

  ctx.fillStyle = MUTED;
  ctx.font = `400 11px system-ui, -apple-system, sans-serif`;
  ctx.fillText(SITE_URL.replace(/^https:\/\//, ""), width / 2, footY + 12);

  return canvas;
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

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.rel = "noopener";
  document.body.appendChild(a);
  a.click();
  a.remove();
  // Revoke after the browser has a chance to start the download.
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
      // User dismissed the sheet — quiet exit, no error toast.
      if (err instanceof DOMException && err.name === "AbortError") return "shared";
      if (err instanceof Error && err.name === "AbortError") return "shared";
      // Unsupported or failed mid-share: fall through to download.
    }
  }

  downloadBlob(blob, filename);
  return "downloaded";
}
