/**
 * Coarse "how much is revealed" tracking. Layers are downsampled onto a tiny
 * canvas so the alpha readback stays cheap regardless of screen size.
 */
export class CoverageSampler {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;

  constructor(
    private cols = 96,
    private rows = 60,
  ) {
    this.canvas = document.createElement("canvas");
    this.canvas.width = cols;
    this.canvas.height = rows;
    this.ctx = this.canvas.getContext("2d", { willReadFrequently: true })!;
  }

  /** Fraction (0..1) of cells whose combined alpha is below `threshold`. */
  measure(layers: CanvasImageSource[], threshold = 0.08): number {
    const { ctx, cols, rows } = this;
    ctx.clearRect(0, 0, cols, rows);
    for (const layer of layers) ctx.drawImage(layer, 0, 0, cols, rows);
    const data = ctx.getImageData(0, 0, cols, rows).data;
    const limit = threshold * 255;
    let clear = 0;
    for (let i = 3; i < data.length; i += 4) if (data[i] < limit) clear++;
    return clear / (cols * rows);
  }
}

/** Boolean grid in CSS-pixel space for cheap "was this spot fresh?" checks. */
export class CoverageGrid {
  private cells: Uint8Array;
  readonly cols: number;
  readonly rows: number;

  constructor(
    width: number,
    height: number,
    private cellSize = 10,
  ) {
    this.cols = Math.ceil(width / cellSize);
    this.rows = Math.ceil(height / cellSize);
    this.cells = new Uint8Array(this.cols * this.rows);
  }

  /** Marks cells inside the circle and returns how many were newly marked. */
  markCircle(x: number, y: number, r: number): number {
    const s = this.cellSize;
    const c0 = Math.max(0, Math.floor((x - r) / s));
    const c1 = Math.min(this.cols - 1, Math.floor((x + r) / s));
    const r0 = Math.max(0, Math.floor((y - r) / s));
    const r1 = Math.min(this.rows - 1, Math.floor((y + r) / s));
    let fresh = 0;
    for (let row = r0; row <= r1; row++) {
      for (let col = c0; col <= c1; col++) {
        const cx = (col + 0.5) * s - x;
        const cy = (row + 0.5) * s - y;
        if (cx * cx + cy * cy > r * r) continue;
        const i = row * this.cols + col;
        if (!this.cells[i]) {
          this.cells[i] = 1;
          fresh++;
        }
      }
    }
    return fresh;
  }
}
