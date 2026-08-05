import { afterEach, describe, expect, it, vi } from 'vitest';
import { PROCESSING_LIMITS } from '../../src/config/processingLimits';
import { encodeStatic } from '../../src/processing/static/encoder';
import { AppStore } from '../../src/state/store';
import { normalizeFilename } from '../../src/utilities/filename';
import { ObjectUrlRegistry } from '../../src/utilities/objectUrls';

afterEach(() => vi.restoreAllMocks());

describe('processing utilities', () => {
  it('normalizes private source names into a safe export name', () => {
    expect(normalizeFilename('../Mý Summer Photo!!.PNG', 'Telegram', 'sticker', 'image/webp')).toBe(
      'my-summer-photo-telegram-sticker.webp',
    );
  });
  it('terminates WebP optimization within the configured attempt limit', async () => {
    let calls = 0;
    const canvas = {
      toBlob(callback: BlobCallback, type?: string) {
        calls += 1;
        callback(new Blob([new Uint8Array(2_000 - calls * 100)], { type }));
      },
    } as HTMLCanvasElement;
    const result = await encodeStatic(canvas, 'image/webp', 50, '<');
    expect(result.metTarget).toBe(false);
    expect(calls).toBeLessThanOrEqual(PROCESSING_LIMITS.maxOptimizationAttempts);
    expect(result.attempts).toBe(calls);
  });
  it('tracks cancellation and rejects invalid state transitions', () => {
    const store = new AppStore();
    expect(() => store.transition('success')).toThrow('Invalid application transition');
    store.transition('validating');
    store.transition('loading-source');
    store.transition('ready');
    store.transition('processing');
    store.transition('cancelled');
    expect(store.status).toBe('cancelled');
  });
  it('revokes replaced object URLs', () => {
    const create = vi
      .spyOn(URL, 'createObjectURL')
      .mockReturnValueOnce('blob:first')
      .mockReturnValueOnce('blob:second');
    const revoke = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined);
    const registry = new ObjectUrlRegistry();
    const first = registry.create(new Blob());
    registry.create(new Blob());
    registry.revoke(first);
    registry.revokeAll();
    expect(create).toHaveBeenCalledTimes(2);
    expect(revoke).toHaveBeenCalledWith('blob:first');
    expect(revoke).toHaveBeenCalledWith('blob:second');
  });
});
