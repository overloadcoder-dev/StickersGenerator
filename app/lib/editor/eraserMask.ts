export type MaskMode = 'erase' | 'restore';
export interface MaskPoint {
  x: number;
  y: number;
}
export interface MaskStroke {
  mode: MaskMode;
  size: number;
  hardness: number;
  opacity?: number;
  points: MaskPoint[];
}

export class EraserMask {
  readonly canvas = document.createElement('canvas');
  private readonly prefix = document.createElement('canvas');
  private readonly brush = document.createElement('canvas');
  private previous: readonly MaskStroke[] = [];
  private lastPointCount = 0;

  constructor(width: number, height: number) {
    this.resize(width, height);
  }

  resize(width: number, height: number): void {
    for (const canvas of [this.canvas, this.prefix]) {
      canvas.width = width;
      canvas.height = height;
    }
    this.brush.width = this.brush.height = 1;
    this.previous = [];
    this.lastPointCount = 0;
  }

  update(strokes: readonly MaskStroke[]): void {
    const { width, height } = this.canvas;
    const final = this.canvas.getContext('2d')!;
    const prefix = this.prefix.getContext('2d')!;
    const last = strokes.at(-1);
    if (strokes.length === this.previous.length && last?.points.length === this.lastPointCount &&
      strokes.every((stroke, index) => stroke === this.previous[index])) return;

    const nextPrefix = Math.max(0, strokes.length - 1);
    let shared = Math.max(0, this.previous.length - 1);
    if (shared > nextPrefix || !strokes.slice(0, shared).every((stroke, index) => stroke === this.previous[index])) {
      prefix.clearRect(0, 0, width, height);
      shared = 0;
    }
    for (; shared < nextPrefix; shared++) this.drawStroke(prefix, strokes[shared]!);

    final.clearRect(0, 0, width, height);
    if (nextPrefix) final.drawImage(this.prefix, 0, 0);
    if (last) this.drawStroke(final, last);
    this.previous = strokes;
    this.lastPointCount = last?.points.length ?? 0;
  }

  private drawStroke(ctx: CanvasRenderingContext2D, stroke: MaskStroke): void {
    if (!stroke.points.length) return;
    const { width, height } = this.canvas;
    const size = stroke.size * Math.min(width, height);
    const points = stroke.points.map(point => ({ x: point.x * width, y: point.y * height }));
    const opacity = stroke.opacity ?? stroke.hardness;
    const hardness = stroke.opacity === undefined ? 1 : stroke.hardness;
    ctx.save();
    ctx.globalCompositeOperation = stroke.mode === 'erase' ? 'source-over' : 'destination-out';
    ctx.globalAlpha = opacity;
    if (hardness >= 1) this.drawPath(ctx, points, size);
    else {
      // Combine nested widths on a scratch layer, then apply stroke opacity once.
      // This keeps opacity independent from path length and pointer event density.
      if (this.brush.width !== width) this.brush.width = width;
      if (this.brush.height !== height) this.brush.height = height;
      const brush = this.brush.getContext('2d')!;
      brush.clearRect(0, 0, width, height);
      const ringCount = 10;
      for (let ring = 1; ring <= ringCount; ring++) {
        const progress = ring / ringCount;
        brush.globalAlpha = 1 / (ringCount - ring + 1);
        this.drawPath(brush, points, size * (1 - (1 - hardness) * (progress - .5 / ringCount)));
      }
      ctx.drawImage(this.brush, 0, 0);
    }
    ctx.restore();
  }

  private drawPath(ctx: CanvasRenderingContext2D, points: MaskPoint[], size: number): void {
    ctx.strokeStyle = '#000';
    ctx.fillStyle = '#000';
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.lineWidth = size;
    if (points.length === 1) {
      ctx.beginPath();
      ctx.arc(points[0]!.x, points[0]!.y, size / 2, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.beginPath();
      ctx.moveTo(points[0]!.x, points[0]!.y);
      points.slice(1).forEach((point) => ctx.lineTo(point.x, point.y));
      ctx.stroke();
    }
  }
}
