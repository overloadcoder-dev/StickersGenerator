import type { PlatformProfile } from '../../config/platformProfiles';

export type ComplianceStatus = 'pass' | 'warning' | 'fail' | 'unverified';
export interface ComplianceCheck {
  label: string;
  detail: string;
  status: ComplianceStatus;
}
export interface OutputFacts {
  mime: string;
  width: number;
  height: number;
  bytes: number;
  transparent?: boolean;
  duration?: number;
  fps?: number;
  peakFps?: number;
  zeroDelayFrames?: number;
  frames?: number;
  audioRemoved?: boolean;
  alphaVideo?: boolean;
  transparencyScope?: 'first-frame' | 'all-frames';
  transparentFrames?: number;
}

export function compareBytes(
  actual: number,
  maximum: number,
  comparison: '<' | '<=' = '<=',
): boolean {
  return comparison === '<' ? actual < maximum : actual <= maximum;
}

export function createComplianceReport(
  profile: PlatformProfile,
  facts: OutputFacts,
): ComplianceCheck[] {
  const checks: ComplianceCheck[] = [];
  checks.push({
    label: 'Format',
    detail: facts.mime,
    status: profile.allowedFormats.includes(facts.mime) ? 'pass' : 'fail',
  });
  const exactDimensions =
    facts.width === profile.outputWidth && facts.height === profile.outputHeight;
  const oneSide =
    (facts.width === profile.outputWidth && facts.height <= profile.outputHeight) ||
    (facts.height === profile.outputHeight && facts.width <= profile.outputWidth);
  const dimensionPass =
    profile.dimensionRule === 'one-side-exact'
      ? oneSide
      : (profile.dimensionRule === 'square-recommended' || profile.dimensionRule === 'maximum')
        ? (profile.dimensionRule === 'square-recommended' ? facts.width === facts.height : facts.width <= profile.outputWidth && facts.height <= profile.outputHeight)
        : exactDimensions;
  checks.push({
    label: 'Dimensions',
    detail: `${facts.width} × ${facts.height} px`,
    status: profile.dimensionRule === 'square-recommended' ? (dimensionPass ? 'pass' : 'warning') : dimensionPass ? 'pass' : 'fail',
  });
  if (profile.maxBytes) {
    const ceiling = profile.maxBytes - (profile.byteComparison === '<' ? 1 : 0);
    const headroom = ceiling - facts.bytes;
    checks.push({
      label: 'File size',
      detail: `${facts.bytes.toLocaleString()} bytes (${profile.byteComparison ?? '<='} ${profile.maxBytes.toLocaleString()}). ${Math.abs(headroom).toLocaleString()} bytes ${headroom < 0 ? 'over target' : 'remaining'}.`,
      status: compareBytes(facts.bytes, profile.maxBytes, profile.byteComparison)
        ? 'pass'
        : profile.requirementStrength === 'recommended'
          ? 'warning'
          : 'fail',
    });
  }
  if (profile.requiresTransparency || profile.recommendsTransparency)
    checks.push({
      label: 'Transparency',
      detail:
        facts.transparencyScope === 'all-frames' && facts.transparentFrames !== undefined
          ? `Transparent pixels in ${facts.transparentFrames} of ${facts.frames} decoded frames`
          : facts.transparent === undefined
          ? 'Transparent pixels could not be confirmed in the sampled frame'
          : facts.transparent
            ? `Transparent pixels detected${facts.transparencyScope === 'first-frame' ? ' in the first frame' : ''}`
            : `No transparent pixels detected${facts.transparencyScope === 'first-frame' ? ' in the first frame' : ''}`,
      status: facts.transparent === undefined ? 'unverified' : facts.transparent ? 'pass' : profile.requiresTransparency ? 'fail' : 'warning',
    });
  if (profile.maxDurationSeconds)
    checks.push({
      label: 'Duration',
      detail:
        facts.duration === undefined
          ? 'Could not verify duration'
          : `${facts.duration.toFixed(3)} seconds encoded. Limit ${profile.maxDurationSeconds} s.`,
      status:
        facts.duration === undefined
          ? 'unverified'
          : facts.duration <= profile.maxDurationSeconds + 1e-9
            ? 'pass'
            : 'fail',
    });
  if (profile.maxFps)
    checks.push({
      label: 'Frame rate',
      detail: facts.peakFps !== undefined
        ? `${facts.peakFps.toFixed(2)} FPS peak from encoded frame delays. Limit ${profile.maxFps} FPS.`
        : facts.zeroDelayFrames
          ? `${facts.zeroDelayFrames} frames have no encoded delay, so playback rate depends on the decoder.`
          : 'Could not verify the peak frame rate',
      status:
        facts.peakFps === undefined ? 'unverified' : facts.peakFps <= profile.maxFps + 1e-9 ? 'pass' : 'fail',
    });
  if (profile.maxFrames)
    checks.push({
      label: 'Frame count',
      detail:
        facts.frames === undefined ? 'Could not verify frame count' : `${facts.frames} frames. Limit ${profile.maxFrames}.`,
      status:
        facts.frames === undefined
          ? 'unverified'
          : facts.frames <= profile.maxFrames ? 'pass' : 'fail',
    });
  if (profile.removeAudio)
    checks.push({
      label: 'Audio',
      detail:
        facts.audioRemoved === undefined
          ? 'Could not verify the output audio streams'
          : facts.audioRemoved
            ? 'No audio stream present'
            : 'An audio stream remains',
      status:
        facts.audioRemoved === undefined ? 'unverified' : facts.audioRemoved ? 'pass' : 'fail',
    });
  if (profile.requiresAlphaVideo)
    checks.push({
      label: 'Video alpha',
      detail:
        facts.alphaVideo === undefined
          ? 'Could not verify video alpha'
          : facts.alphaVideo
            ? 'Alpha-capable output stream detected'
            : 'Alpha was not detected',
      status: facts.alphaVideo === undefined ? 'unverified' : facts.alphaVideo ? 'pass' : 'fail',
    });
  if (profile.requirementStrength === 'unverified' && profile.id !== 'custom') checks.push({
    label: 'Platform acceptance',
    detail: 'Compatibility settings applied. Try the exported file in the destination app.',
    status: 'unverified',
  });
  return checks;
}
