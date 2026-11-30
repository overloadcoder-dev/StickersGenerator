import { PROCESSING_LIMITS } from '../../config/processingLimits';

export interface EncodeResult {
  blob: Blob;
  attempts: number;
  quality?: number;
  actions: string[];
  metTarget: boolean;
}

export function canvasToBlob(
  canvas: HTMLCanvasElement,
  type: string,
  quality?: number,
): Promise<Blob> {
  return new Promise((resolve, reject) =>
    canvas.toBlob(
      (blob) =>
        blob ? resolve(blob) : reject(new Error('The browser did not create an output Blob.')),
      type,
      quality,
    ),
  );
}

export async function encodeStatic(
  canvas: HTMLCanvasElement,
  mime: string,
  maxBytes?: number,
  comparison: '<' | '<=' = '<=',
  signal?: AbortSignal,
  reducePng = true,
): Promise<EncodeResult> {
  const valid = (bytes: number) =>
    !maxBytes || (comparison === '<' ? bytes < maxBytes : bytes <= maxBytes);
  if (mime === 'image/png') {
    let blob = await canvasToBlob(canvas, mime);
    let attempts = 1;
    const actions = ['Re-rendered source to remove metadata'];
    if (blob.type !== mime) throw new Error('The browser did not return a PNG Blob.');
    if (!valid(blob.size) && reducePng) {
      const context = canvas.getContext('2d', { willReadFrequently: true });
      if (context) {
        const { encode: encodePng } = await import('@jsquash/png');
        const original = context.getImageData(0, 0, canvas.width, canvas.height);
        for (const levels of [64, 32, 16]) {
          if (signal?.aborted) throw new DOMException('Processing cancelled.', 'AbortError');
          const pixels = new Uint8ClampedArray(original.data);
          const step = 255 / (levels - 1);
          for (let index = 0; index < pixels.length; index += 4)
            for (let channel = 0; channel < 3; channel += 1)
              pixels[index + channel] = Math.round(pixels[index + channel]! / step) * step;
          const buffer = await encodePng(new ImageData(pixels, original.width, original.height));
          const candidate = new Blob([buffer], { type: mime });
          attempts += 1;
          if (candidate.size < blob.size) blob = candidate;
          if (valid(candidate.size)) {
            actions.push(
              `Reduced the PNG color precision to ${levels} channel levels with the local WASM encoder`,
            );
            return { blob: candidate, attempts, actions, metTarget: true };
          }
        }
        if (!valid(blob.size)) actions.push('Tried PNG color reduction. The smallest candidate is shown and may have reduced color precision.');
      }
    }
    return { blob, attempts, actions, metTarget: valid(blob.size) };
  }
  if (mime === 'image/jpeg') {
    const blob = await canvasToBlob(canvas, mime, 0.9);
    return {
      blob,
      attempts: 1,
      quality: 0.9,
      actions: ['Encoded JPEG at 90% quality'],
      metTarget: valid(blob.size),
    };
  }
  if (mime !== 'image/webp')
    throw new Error(`Static ${mime} encoding is not supported by this browser workflow.`);
  let attempts = 0;
  let best = await canvasToBlob(canvas, mime, PROCESSING_LIMITS.webpInitialQuality);
  attempts++;
  if (best.type !== mime)
    throw new Error('This browser cannot encode WebP; it returned a different file type.');
  let bestQuality: number = PROCESSING_LIMITS.webpInitialQuality;
  if (valid(best.size))
    return {
      blob: best,
      attempts,
      quality: bestQuality,
      actions: ['Encoded WebP at 92% quality'],
      metTarget: true,
    };
  let low: number = PROCESSING_LIMITS.webpMinimumQuality;
  let high: number = PROCESSING_LIMITS.webpInitialQuality;
  while (attempts < PROCESSING_LIMITS.maxOptimizationAttempts && high - low > 0.01) {
    if (signal?.aborted) throw new DOMException('Processing cancelled.', 'AbortError');
    const quality = (low + high) / 2;
    const candidate = await canvasToBlob(canvas, mime, quality);
    attempts++;
    if (valid(candidate.size)) {
      best = candidate;
      bestQuality = quality;
      low = quality;
    } else {
      if (candidate.size < best.size) {
        best = candidate;
        bestQuality = quality;
      }
      high = quality;
    }
  }
  if (!valid(best.size) && attempts < PROCESSING_LIMITS.maxOptimizationAttempts) {
    signal?.throwIfAborted()
    const candidate = await canvasToBlob(canvas, mime, PROCESSING_LIMITS.webpMinimumQuality);
    attempts++;
    if (candidate.size < best.size) { best = candidate; bestQuality = PROCESSING_LIMITS.webpMinimumQuality; }
  }
  return {
    blob: best,
    attempts,
    quality: bestQuality,
    actions: [`Searched WebP quality in ${attempts} bounded attempts`],
    metTarget: valid(best.size),
  };
}

export async function supportsWebP(): Promise<boolean> {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 1;
  const blob = await canvasToBlob(canvas, 'image/webp', 0.8);
  return blob.type === 'image/webp';
}
