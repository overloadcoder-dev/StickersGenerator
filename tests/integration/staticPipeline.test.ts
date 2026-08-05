import { describe, expect, it } from 'vitest';
import { getProfile } from '../../src/config/platformProfiles';
import { createComplianceReport } from '../../src/processing/compliance/report';
import { validateFile } from '../../src/processing/fileValidation';
import { encodeStatic } from '../../src/processing/static/encoder';

describe('static processing pipeline boundaries', () => {
  it('validates a PNG, creates real Blob bytes, and reports WhatsApp dimensions', async () => {
    const bytes = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    const file = new File([bytes], 'source.png', { type: 'image/png' });
    await expect(validateFile(file)).resolves.toMatchObject({ animated: false, kind: 'image' });
    const canvas = {
      toBlob(callback: BlobCallback, type?: string) {
        callback(new Blob([new Uint8Array(500)], { type }));
      },
    } as HTMLCanvasElement;
    const encoded = await encodeStatic(canvas, 'image/webp', 100 * 1024, '<');
    expect(encoded.blob.size).toBe(500);
    expect(encoded.blob.type).toBe('image/webp');
    const report = createComplianceReport(getProfile('whatsapp-static-sticker')!, {
      mime: encoded.blob.type,
      width: 512,
      height: 512,
      bytes: encoded.blob.size,
      transparent: true,
    });
    expect(report.every((check) => check.status !== 'fail')).toBe(true);
  });
  it('rejects SVG before decoding', async () => {
    const file = new File(['<svg/>'], 'unsafe.svg', { type: 'image/svg+xml' });
    await expect(validateFile(file)).rejects.toThrow('SVG input is not accepted');
  });
});
