export interface Transform {
  x: number;
  y: number;
  scale: number;
  rotation: number;
  flipX: boolean;
  flipY: boolean;
  padding: number;
}

export const DEFAULT_TRANSFORM: Transform = {
  x: 0,
  y: 0,
  scale: 1,
  rotation: 0,
  flipX: false,
  flipY: false,
  padding: 0,
};

export function fitScale(
  sourceWidth: number,
  sourceHeight: number,
  targetWidth: number,
  targetHeight: number,
  padding = 0,
): number {
  const inset = Math.max(0.01, 1 - padding * 2);
  return Math.min((targetWidth * inset) / sourceWidth, (targetHeight * inset) / sourceHeight);
}

export function fillScale(
  sourceWidth: number,
  sourceHeight: number,
  targetWidth: number,
  targetHeight: number,
  padding = 0,
): number {
  const inset = Math.max(0.01, 1 - padding * 2);
  return Math.max((targetWidth * inset) / sourceWidth, (targetHeight * inset) / sourceHeight);
}

export function safeMarginRect(width: number, height: number, pixels: number) {
  return {
    x: pixels,
    y: pixels,
    width: Math.max(0, width - pixels * 2),
    height: Math.max(0, height - pixels * 2),
  };
}

export function normalizeRotation(value: number): number {
  const normalized = value % 360;
  return normalized > 180 ? normalized - 360 : normalized < -180 ? normalized + 360 : normalized;
}
