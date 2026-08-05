import { removeSampledColor, type SampledColor } from './colorRemoval';
import { EraserMask, type MaskMode, type MaskPoint, type MaskStroke } from './eraserMask';
import { History } from './history';
import {
  DEFAULT_TRANSFORM,
  fillScale,
  fitScale,
  normalizeRotation,
  safeMarginRect,
  type Transform,
} from './transforms';

export type PreviewBackground = 'checkerboard' | 'white' | 'dark' | 'chat';
export interface Effects {
  outlineEnabled: boolean;
  outlineWidth: number;
  outlineColor: string;
  shadowEnabled: boolean;
  shadowOpacity: number;
  shadowBlur: number;
  shadowOffset: number;
}
interface EditorSnapshot {
  transform: Transform;
  strokes: MaskStroke[];
  sampledColor?: SampledColor;
  tolerance: number;
  softness: number;
  effects: Effects;
}
const cloneSnapshot = (value: EditorSnapshot): EditorSnapshot => structuredClone(value);

export class CanvasEditor {
  private readonly context: CanvasRenderingContext2D;
  private source?: CanvasImageSource & { width: number; height: number; close?: () => void };
  private outputWidth = 512;
  private outputHeight = 512;
  private mask = new EraserMask(512, 512);
  private history = new History<EditorSnapshot>(this.defaultSnapshot(), cloneSnapshot);
  private frame = { x: 20, y: 20, width: 680, height: 680 };
  private showSafeMargin = true;
  private showThirds = false;
  private safeMargin = 0;
  private previewBackground: PreviewBackground = 'checkerboard';
  private activeStroke?: MaskStroke;
  private listeners = new Set<() => void>();

  constructor(readonly canvas: HTMLCanvasElement) {
    const context = canvas.getContext('2d', { willReadFrequently: true });
    if (!context) throw new Error('Canvas 2D is unavailable.');
    this.context = context;
    this.resizePreview();
    addEventListener('resize', () => this.resizePreview());
    this.draw();
  }

  private defaultSnapshot(): EditorSnapshot {
    return {
      transform: { ...DEFAULT_TRANSFORM },
      strokes: [],
      tolerance: 32,
      softness: 24,
      effects: {
        outlineEnabled: false,
        outlineWidth: 8,
        outlineColor: '#ffffff',
        shadowEnabled: false,
        shadowOpacity: 0.24,
        shadowBlur: 10,
        shadowOffset: 6,
      },
    };
  }
  get snapshot(): EditorSnapshot {
    return this.history.value;
  }
  get loaded(): boolean {
    return Boolean(this.source);
  }
  get canUndo(): boolean {
    return this.history.canUndo;
  }
  get canRedo(): boolean {
    return this.history.canRedo;
  }
  onChange(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }
  private changed(): void {
    this.draw();
    this.listeners.forEach((listener) => listener());
  }

  async load(
    source: CanvasImageSource & { width: number; height: number; close?: () => void },
    outputWidth: number,
    outputHeight: number,
  ): Promise<void> {
    this.source?.close?.();
    this.source = source;
    this.outputWidth = outputWidth;
    this.outputHeight = outputHeight;
    this.mask.resize(outputWidth, outputHeight);
    const initial = this.defaultSnapshot();
    initial.transform.scale = fitScale(source.width, source.height, outputWidth, outputHeight);
    this.history.reset(initial);
    this.changed();
  }
  clear(): void {
    this.source?.close?.();
    this.source = undefined;
    this.mask.clear();
    this.history.reset(this.defaultSnapshot());
    this.draw();
  }
  setOutput(width: number, height: number, safeMargin = 0): void {
    this.outputWidth = width;
    this.outputHeight = height;
    this.safeMargin = safeMargin;
    this.mask.resize(width, height);
    if (this.source) this.fit();
    else this.draw();
  }
  updateTransform(patch: Partial<Transform>, commit = true): void {
    const next = this.history.value;
    next.transform = { ...next.transform, ...patch };
    next.transform.rotation = normalizeRotation(next.transform.rotation);
    if (commit) this.history.push(next);
    else this.history.replace(next);
    this.changed();
  }
  updateEffects(patch: Partial<Effects>): void {
    const next = this.history.value;
    next.effects = { ...next.effects, ...patch };
    this.history.push(next);
    this.changed();
  }
  setColorRemoval(
    sampledColor: SampledColor | undefined,
    tolerance?: number,
    softness?: number,
    commit = true,
  ): void {
    const next = this.history.value;
    next.sampledColor = sampledColor;
    if (tolerance !== undefined) next.tolerance = tolerance;
    if (softness !== undefined) next.softness = softness;
    if (commit) this.history.push(next);
    else this.history.replace(next);
    this.changed();
  }
  fit(): void {
    if (!this.source) return;
    const scale = fitScale(
      this.source.width,
      this.source.height,
      this.outputWidth,
      this.outputHeight,
      this.history.value.transform.padding,
    );
    this.updateTransform({ scale, x: 0, y: 0 });
  }
  fill(): void {
    if (!this.source) return;
    const scale = fillScale(
      this.source.width,
      this.source.height,
      this.outputWidth,
      this.outputHeight,
      this.history.value.transform.padding,
    );
    this.updateTransform({ scale, x: 0, y: 0 });
  }
  center(): void {
    this.updateTransform({ x: 0, y: 0 });
  }
  reset(): void {
    if (!this.source) return;
    const initial = this.defaultSnapshot();
    initial.transform.scale = fitScale(
      this.source.width,
      this.source.height,
      this.outputWidth,
      this.outputHeight,
    );
    this.mask.clear();
    this.history.reset(initial);
    this.changed();
  }
  undo(): void {
    const snapshot = this.history.undo();
    this.mask.rebuild(snapshot.strokes);
    this.changed();
  }
  redo(): void {
    const snapshot = this.history.redo();
    this.mask.rebuild(snapshot.strokes);
    this.changed();
  }
  clearMask(): void {
    const next = this.history.value;
    next.strokes = [];
    this.history.push(next);
    this.mask.clear();
    this.changed();
  }
  setGuides(safeMargin: boolean, thirds: boolean): void {
    this.showSafeMargin = safeMargin;
    this.showThirds = thirds;
    this.draw();
  }
  setPreviewBackground(value: PreviewBackground): void {
    this.previewBackground = value;
    this.draw();
  }

  pointFromClient(clientX: number, clientY: number): MaskPoint | undefined {
    const rect = this.canvas.getBoundingClientRect();
    const x = ((clientX - rect.left) / rect.width) * (this.canvas.width / devicePixelRatio);
    const y = ((clientY - rect.top) / rect.height) * (this.canvas.height / devicePixelRatio);
    if (
      x < this.frame.x ||
      y < this.frame.y ||
      x > this.frame.x + this.frame.width ||
      y > this.frame.y + this.frame.height
    )
      return undefined;
    return {
      x: ((x - this.frame.x) / this.frame.width) * this.outputWidth,
      y: ((y - this.frame.y) / this.frame.height) * this.outputHeight,
    };
  }
  sampleAt(clientX: number, clientY: number): SampledColor | undefined {
    const point = this.pointFromClient(clientX, clientY);
    if (!point || !this.source) return undefined;
    const canvas = this.renderAsset(false);
    const pixel = canvas
      .getContext('2d')
      ?.getImageData(
        Math.min(canvas.width - 1, Math.max(0, Math.floor(point.x))),
        Math.min(canvas.height - 1, Math.max(0, Math.floor(point.y))),
        1,
        1,
      ).data;
    return pixel ? { r: pixel[0], g: pixel[1], b: pixel[2] } : undefined;
  }
  beginStroke(mode: MaskMode, size: number, hardness: number, point: MaskPoint): void {
    this.activeStroke = { mode, size, hardness, points: [point] };
  }
  continueStroke(point: MaskPoint): void {
    if (!this.activeStroke) return;
    this.activeStroke.points.push(point);
    const preview = new EraserMask(this.outputWidth, this.outputHeight);
    preview.rebuild([...this.history.value.strokes, this.activeStroke]);
    this.mask = preview;
    this.draw();
  }
  cancelStroke(): void {
    this.activeStroke = undefined;
    this.mask.rebuild(this.history.value.strokes);
    this.draw();
  }
  endStroke(): void {
    if (!this.activeStroke) return;
    const stroke = this.activeStroke;
    this.activeStroke = undefined;
    const next = this.history.value;
    next.strokes.push(stroke);
    this.history.push(next);
    this.mask.rebuild(next.strokes);
    this.changed();
  }

  renderAsset(applyColorRemoval = true): HTMLCanvasElement {
    const output = document.createElement('canvas');
    output.width = this.outputWidth;
    output.height = this.outputHeight;
    const ctx = output.getContext('2d', { willReadFrequently: true });
    if (!ctx || !this.source) return output;
    const snapshot = this.history.value;
    const content = document.createElement('canvas');
    content.width = this.outputWidth;
    content.height = this.outputHeight;
    const contentContext = content.getContext('2d', { willReadFrequently: true });
    if (!contentContext) return output;
    contentContext.save();
    contentContext.translate(
      this.outputWidth / 2 + snapshot.transform.x,
      this.outputHeight / 2 + snapshot.transform.y,
    );
    contentContext.rotate((snapshot.transform.rotation * Math.PI) / 180);
    contentContext.scale(
      snapshot.transform.flipX ? -snapshot.transform.scale : snapshot.transform.scale,
      snapshot.transform.flipY ? -snapshot.transform.scale : snapshot.transform.scale,
    );
    contentContext.drawImage(this.source, -this.source.width / 2, -this.source.height / 2);
    contentContext.restore();
    if (applyColorRemoval && snapshot.sampledColor) {
      const pixels = contentContext.getImageData(0, 0, content.width, content.height);
      contentContext.putImageData(
        removeSampledColor(pixels, snapshot.sampledColor, snapshot.tolerance, snapshot.softness),
        0,
        0,
      );
    }
    contentContext.save();
    contentContext.globalCompositeOperation = 'destination-out';
    contentContext.drawImage(this.mask.canvas, 0, 0);
    contentContext.restore();
    if (snapshot.effects.shadowEnabled) {
      ctx.save();
      ctx.shadowColor = `rgba(0,0,0,${snapshot.effects.shadowOpacity})`;
      ctx.shadowBlur = snapshot.effects.shadowBlur;
      ctx.shadowOffsetX = snapshot.effects.shadowOffset;
      ctx.shadowOffsetY = snapshot.effects.shadowOffset;
      ctx.drawImage(content, 0, 0);
      ctx.restore();
    }
    if (snapshot.effects.outlineEnabled) {
      const silhouette = document.createElement('canvas');
      silhouette.width = content.width;
      silhouette.height = content.height;
      const silhouetteContext = silhouette.getContext('2d')!;
      silhouetteContext.drawImage(content, 0, 0);
      silhouetteContext.globalCompositeOperation = 'source-in';
      silhouetteContext.fillStyle = snapshot.effects.outlineColor;
      silhouetteContext.fillRect(0, 0, silhouette.width, silhouette.height);
      const radius = snapshot.effects.outlineWidth;
      for (let angle = 0; angle < Math.PI * 2; angle += Math.PI / 12)
        ctx.drawImage(silhouette, Math.cos(angle) * radius, Math.sin(angle) * radius);
    }
    ctx.drawImage(content, 0, 0);
    return output;
  }
  hasTransparency(): boolean {
    const canvas = this.renderAsset();
    const data = canvas.getContext('2d')?.getImageData(0, 0, canvas.width, canvas.height).data;
    if (!data) return false;
    for (let i = 3; i < data.length; i += 4) if (data[i] < 255) return true;
    return false;
  }

  private resizePreview(): void {
    const logical = Math.min(720, Math.max(320, this.canvas.parentElement?.clientWidth ?? 720));
    const dpr = Math.min(devicePixelRatio || 1, 2);
    this.canvas.width = Math.round(logical * dpr);
    this.canvas.height = Math.round(logical * dpr);
    this.canvas.style.aspectRatio = '1';
    this.draw();
  }
  draw(): void {
    const dpr = Math.min(devicePixelRatio || 1, 2);
    const width = this.canvas.width / dpr;
    const height = this.canvas.height / dpr;
    const ctx = this.context;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);
    const edge = Math.min(width, height) - 36;
    const scale = Math.min(edge / this.outputWidth, edge / this.outputHeight);
    this.frame = {
      x: (width - this.outputWidth * scale) / 2,
      y: (height - this.outputHeight * scale) / 2,
      width: this.outputWidth * scale,
      height: this.outputHeight * scale,
    };
    this.drawBackground(ctx);
    ctx.save();
    ctx.beginPath();
    ctx.rect(this.frame.x, this.frame.y, this.frame.width, this.frame.height);
    ctx.clip();
    if (this.source)
      ctx.drawImage(
        this.renderAsset(),
        this.frame.x,
        this.frame.y,
        this.frame.width,
        this.frame.height,
      );
    ctx.restore();
    ctx.strokeStyle = '#ffffffcc';
    ctx.lineWidth = 2;
    ctx.strokeRect(this.frame.x, this.frame.y, this.frame.width, this.frame.height);
    if (this.source) this.drawGuides(ctx);
    ctx.fillStyle = '#ffffff';
    ctx.font = '600 12px system-ui';
    ctx.fillText(
      `${this.outputWidth} × ${this.outputHeight} · ${Math.round(this.history.value.transform.scale * 100)}%`,
      this.frame.x + 8,
      Math.max(14, this.frame.y - 7),
    );
  }
  private drawBackground(ctx: CanvasRenderingContext2D): void {
    const { x, y, width, height } = this.frame;
    if (this.previewBackground === 'checkerboard') {
      const size = 16;
      for (let row = 0; row < Math.ceil(height / size); row++)
        for (let column = 0; column < Math.ceil(width / size); column++) {
          ctx.fillStyle = (row + column) % 2 ? '#d8d6df' : '#f3f2f6';
          ctx.fillRect(x + column * size, y + row * size, size, size);
        }
    } else {
      ctx.fillStyle =
        this.previewBackground === 'white'
          ? '#ffffff'
          : this.previewBackground === 'dark'
            ? '#181820'
            : '#dcebe2';
      ctx.fillRect(x, y, width, height);
      if (this.previewBackground === 'chat') {
        ctx.fillStyle = '#ffffffaa';
        ctx.beginPath();
        ctx.roundRect(x + width * 0.08, y + height * 0.1, width * 0.84, height * 0.8, 24);
        ctx.fill();
      }
    }
  }
  private drawGuides(ctx: CanvasRenderingContext2D): void {
    const { x, y, width, height } = this.frame;
    ctx.save();
    ctx.strokeStyle = '#7c59efcc';
    ctx.lineWidth = 1;
    ctx.setLineDash([5, 5]);
    ctx.beginPath();
    ctx.moveTo(x + width / 2, y);
    ctx.lineTo(x + width / 2, y + height);
    ctx.moveTo(x, y + height / 2);
    ctx.lineTo(x + width, y + height / 2);
    ctx.stroke();
    if (this.showThirds) {
      ctx.beginPath();
      [1 / 3, 2 / 3].forEach((ratio) => {
        ctx.moveTo(x + width * ratio, y);
        ctx.lineTo(x + width * ratio, y + height);
        ctx.moveTo(x, y + height * ratio);
        ctx.lineTo(x + width, y + height * ratio);
      });
      ctx.stroke();
    }
    if (this.showSafeMargin && this.safeMargin) {
      const safe = safeMarginRect(this.outputWidth, this.outputHeight, this.safeMargin);
      ctx.strokeStyle = '#13a26e';
      ctx.lineWidth = 2;
      ctx.strokeRect(
        x + safe.x * (width / this.outputWidth),
        y + safe.y * (height / this.outputHeight),
        safe.width * (width / this.outputWidth),
        safe.height * (height / this.outputHeight),
      );
    }
    if (this.source) {
      const transform = this.history.value.transform;
      const outputScale = width / this.outputWidth;
      ctx.save();
      ctx.translate(
        x + width / 2 + transform.x * outputScale,
        y + height / 2 + transform.y * outputScale,
      );
      ctx.rotate((transform.rotation * Math.PI) / 180);
      ctx.strokeStyle = '#f06b5dcc';
      ctx.setLineDash([3, 4]);
      ctx.strokeRect(
        (-this.source.width * transform.scale * outputScale) / 2,
        (-this.source.height * transform.scale * outputScale) / 2,
        this.source.width * transform.scale * outputScale,
        this.source.height * transform.scale * outputScale,
      );
      ctx.restore();
    }
    ctx.restore();
  }
}
