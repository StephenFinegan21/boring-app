/**
 * Coarse "how much is revealed" tracking. Layers are downsampled onto a tiny
 * canvas so the alpha readback stays cheap regardless of screen size.
 */
export class CoverageSampler {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;

  constructor(
    readonly cols = 96,
    readonly rows = 60,
  ) {
    this.canvas = document.createElement("canvas");
    this.canvas.width = cols;
    this.canvas.height = rows;
    this.ctx = this.canvas.getContext("2d", { willReadFrequently: true })!;
  }

  /**
   * Fraction (0..1) of cells whose combined alpha is below `threshold`.
   * With a `mask`, only cells the mask mostly covers are counted.
   * Indices (row * cols + col) of cells still above the threshold are pushed onto `dirty`.
   */
  measure(layers: CanvasImageSource[], threshold = 0.08, mask?: CanvasImageSource, dirty?: number[]): number {
    const inMask = mask ? this.alpha([mask]) : null;
    const data = this.alpha(layers);
    const limit = threshold * 255;
    let clear = 0;
    let total = 0;
    for (let i = 3; i < data.length; i += 4) {
      if (inMask && inMask[i] < 128) continue;
      total++;
      if (data[i] < limit) clear++;
      else dirty?.push(i >> 2);
    }
    return total ? clear / total : 1;
  }

  /** Fraction (0..1) of the area that `mask` mostly covers. */
  fill(mask: CanvasImageSource): number {
    const data = this.alpha([mask]);
    let covered = 0;
    for (let i = 3; i < data.length; i += 4) if (data[i] >= 128) covered++;
    return covered / (this.cols * this.rows);
  }

  private alpha(layers: CanvasImageSource[]) {
    const { ctx, cols, rows } = this;
    ctx.clearRect(0, 0, cols, rows);
    for (const layer of layers) ctx.drawImage(layer, 0, 0, cols, rows);
    return ctx.getImageData(0, 0, cols, rows).data;
  }
}
