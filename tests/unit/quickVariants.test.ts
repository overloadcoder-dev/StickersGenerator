import { describe, expect, it } from 'vitest';
import { getProfile } from '../../src/config/platformProfiles';
import {
  getQuickVariantPresets,
  quickClipDuration,
  variantFilename,
} from '../../src/processing/animated/quickVariants';

describe('quick motion variants', () => {
  it('returns three increasingly compact choices with a balanced recommendation', () => {
    const profile = getProfile('whatsapp-animated-sticker')!;
    const variants = getQuickVariantPresets(profile);
    expect(variants.map((variant) => variant.id)).toEqual(['quality', 'balanced', 'small']);
    expect(variants.find((variant) => variant.recommended)?.id).toBe('balanced');
    expect(variants[0].fps).toBeGreaterThan(variants[2].fps);
    expect(variants[0].quality).toBeGreaterThan(variants[2].quality);
    expect(quickClipDuration(profile)).toBe(6);
  });

  it('adds the choice to the generated filename', () => {
    expect(variantFilename('clip-whatsapp-sticker.webp', 'balanced')).toBe(
      'clip-whatsapp-sticker-balanced.webp',
    );
  });
});
