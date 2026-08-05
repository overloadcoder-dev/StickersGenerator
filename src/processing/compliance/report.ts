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
  frames?: number;
  audioRemoved?: boolean;
  alphaVideo?: boolean;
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
      : profile.dimensionRule === 'square-recommended'
        ? facts.width === facts.height
        : exactDimensions;
  checks.push({
    label: 'Dimensions',
    detail: `${facts.width} × ${facts.height} px`,
    status: dimensionPass
      ? profile.dimensionRule === 'square-recommended'
        ? 'warning'
        : 'pass'
      : 'fail',
  });
  if (profile.maxBytes)
    checks.push({
      label: 'File size',
      detail: `${facts.bytes.toLocaleString()} bytes (${profile.byteComparison ?? '<='} ${profile.maxBytes.toLocaleString()})`,
      status: compareBytes(facts.bytes, profile.maxBytes, profile.byteComparison)
        ? profile.requirementStrength === 'recommended'
          ? 'warning'
          : 'pass'
        : profile.requirementStrength === 'recommended'
          ? 'warning'
          : 'fail',
    });
  if (profile.requiresTransparency)
    checks.push({
      label: 'Transparency',
      detail:
        facts.transparent === undefined
          ? 'Could not verify animation alpha in this browser'
          : facts.transparent
            ? 'Alpha channel preserved'
            : 'No transparent pixels detected',
      status: facts.transparent === undefined ? 'unverified' : facts.transparent ? 'pass' : 'fail',
    });
  if (profile.maxDurationSeconds)
    checks.push({
      label: 'Duration',
      detail:
        facts.duration === undefined
          ? 'Could not verify duration'
          : `${facts.duration.toFixed(2)} seconds`,
      status:
        facts.duration === undefined
          ? 'unverified'
          : facts.duration <= profile.maxDurationSeconds
            ? 'pass'
            : 'fail',
    });
  if (profile.maxFps)
    checks.push({
      label: 'Frame rate',
      detail: facts.fps === undefined ? 'Could not verify frame rate' : `${facts.fps} FPS`,
      status:
        facts.fps === undefined ? 'unverified' : facts.fps <= profile.maxFps ? 'pass' : 'fail',
    });
  if (profile.maxFrames)
    checks.push({
      label: 'Frame count',
      detail:
        facts.frames === undefined ? 'Could not verify frame count' : `${facts.frames} frames`,
      status:
        facts.frames === undefined
          ? 'unverified'
          : facts.frames <= profile.maxFrames
            ? 'pass'
            : profile.requirementStrength === 'recommended'
              ? 'warning'
              : 'fail',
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
  checks.push({
    label: 'Profile assurance',
    detail:
      profile.requirementStrength === 'unverified'
        ? 'Compatibility preset generated; acceptance cannot be verified'
        : `${profile.requirementStrength[0].toUpperCase()}${profile.requirementStrength.slice(1)} platform rule`,
    status:
      profile.requirementStrength === 'unverified'
        ? 'unverified'
        : profile.requirementStrength === 'recommended'
          ? 'warning'
          : 'pass',
  });
  return checks;
}
