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
