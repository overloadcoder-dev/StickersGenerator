import type { PlatformProfile } from '../../config/platformProfiles';

export interface QuickVariantPreset {
  id: 'quality' | 'balanced' | 'small';
  label: string;
  description: string;
  fps: number;
  quality: number;
  colors: number;
  recommended: boolean;
}

const presets: readonly QuickVariantPreset[] = [
  {
    id: 'quality',
    label: 'Higher detail',
    description: 'More motion detail and smoother playback.',
    fps: 24,
    quality: 82,
    colors: 160,
    recommended: false,
  },
  {
    id: 'balanced',
    label: 'Balanced',
    description: 'The best first choice for quality and file size.',
    fps: 18,
    quality: 68,
    colors: 112,
    recommended: true,
  },
  {
    id: 'small',
    label: 'Lower frame rate',
    description: 'Fewer frames and colors for difficult size limits.',
    fps: 12,
    quality: 46,
    colors: 64,
    recommended: false,
  },
] as const;

export function getQuickVariantPresets(profile: PlatformProfile): QuickVariantPreset[] {
  return presets.map((preset) => ({
    ...preset,
    fps: Math.min(preset.fps, profile.maxFps ?? preset.fps),
  }));
}

export function quickClipDuration(profile: PlatformProfile): number {
  return Math.min(profile.maxDurationSeconds ?? 4, 6);
}

export function variantFilename(filename: string, variantId: QuickVariantPreset['id']): string {
  return filename.replace(/(\.[^.]+)$/, `-${variantId}$1`);
}
