export type MaskMode = 'erase' | 'restore';
export interface MaskPoint {
  x: number;
  y: number;
}
export interface MaskStroke {
  mode: MaskMode;
  size: number;
  hardness: number;
  points: MaskPoint[];
}

export class EraserMask {
  readonly canvas = document.createElement('canvas');
  private context: CanvasRenderingContext2D;
  strokes: MaskStroke[] = [];
  constructor(width: number, height: number) {
    this.canvas.width = width;
    this.canvas.height = height;
    const context = this.canvas.getContext('2d');
    if (!context) throw new Error('Canvas 2D is unavailable.');
    this.context = context;
  }
  resize(width: number, height: number): void {
    this.canvas.width = width;
    this.canvas.height = height;
    this.strokes = [];
  }
  add(stroke: MaskStroke): void {
    if (stroke.points.length) {
      this.strokes.push(structuredClone(stroke));
      this.drawStroke(stroke);
    }
  }
  clear(): void {
    this.strokes = [];
    this.context.clearRect(0, 0, this.canvas.width, this.canvas.height);
  }
  rebuild(strokes: MaskStroke[]): void {
    this.clear();
    strokes.forEach((stroke) => this.add(stroke));
  }
  private drawStroke(stroke: MaskStroke): void {
    const ctx = this.context;
    const points = stroke.points;
    ctx.save();
    ctx.globalCompositeOperation = stroke.mode === 'erase' ? 'source-over' : 'destination-out';
    ctx.strokeStyle = `rgba(0,0,0,${Math.max(0.08, stroke.hardness)})`;
    ctx.fillStyle = ctx.strokeStyle;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.lineWidth = stroke.size;
    if (points.length === 1) {
      ctx.beginPath();
      ctx.arc(points[0].x, points[0].y, stroke.size / 2, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.beginPath();
      ctx.moveTo(points[0].x, points[0].y);
      points.slice(1).forEach((point) => ctx.lineTo(point.x, point.y));
      ctx.stroke();
    }
    ctx.restore();
  }
}
