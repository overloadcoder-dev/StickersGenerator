import { describe, expect, it } from 'vitest';
import { removeSampledColor } from '../../src/editor/colorRemoval';
import { History } from '../../src/editor/history';
import {
  fillScale,
  fitScale,
  normalizeRotation,
  safeMarginRect,
} from '../../src/editor/transforms';

describe('editor foundations', () => {
  it('calculates fit, fill, margin and normalized rotation', () => {
    expect(fitScale(1000, 500, 512, 512)).toBeCloseTo(0.512);
    expect(fillScale(1000, 500, 512, 512)).toBeCloseTo(1.024);
    expect(safeMarginRect(512, 512, 16)).toEqual({ x: 16, y: 16, width: 480, height: 480 });
    expect(normalizeRotation(270)).toBe(-90);
  });
  it('supports undo, redo, replacement and history limits', () => {
    const history = new History({ value: 0 }, (value) => ({ ...value }), 2);
    history.push({ value: 1 });
    history.push({ value: 2 });
    history.push({ value: 3 });
    expect(history.undo()).toEqual({ value: 2 });
    expect(history.undo()).toEqual({ value: 1 });
    expect(history.redo()).toEqual({ value: 2 });
    history.replace({ value: 9 });
    expect(history.value.value).toBe(9);
  });
  it('removes sampled colors while preserving distant pixels', () => {
    const image = {
      data: new Uint8ClampedArray([250, 250, 250, 255, 10, 20, 30, 255]),
      width: 2,
      height: 1,
      colorSpace: 'srgb',
    } as ImageData;
    const output = removeSampledColor(image, { r: 255, g: 255, b: 255 }, 20, 20);
    expect(output.data[3]).toBe(0);
    expect(output.data[7]).toBe(255);
  });
});
