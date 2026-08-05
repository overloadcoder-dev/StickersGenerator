import { describe, expect, it } from 'vitest';
import { PLATFORM_PROFILES, findProfiles, getProfile } from '../../src/config/platformProfiles';

describe('platform profiles', () => {
  it('provides every required launch preset with the reviewed date', () => {
    expect(PLATFORM_PROFILES).toHaveLength(17);
    expect(PLATFORM_PROFILES.every((profile) => /^2026-08-0[45]$/.test(profile.lastReviewed))).toBe(
      true,
    );
    expect(getProfile('whatsapp-static-sticker')).toMatchObject({
      outputWidth: 512,
      outputHeight: 512,
      preferredFormat: 'image/webp',
      byteComparison: '<',
    });
    expect(getProfile('whatsapp-animated-sticker')).toMatchObject({
      outputWidth: 512,
      outputHeight: 512,
      preferredFormat: 'image/webp',
      maxBytes: 500 * 1024,
      maxDurationSeconds: 10,
    });
  });
  it('selects only profiles matching kind and motion', () => {
    const profiles = findProfiles('emoji', 'animated');
    expect(profiles.length).toBeGreaterThan(0);
    expect(
      profiles.every((profile) => profile.assetKind === 'emoji' && profile.motion === 'animated'),
    ).toBe(true);
  });
  it('keeps Google Chat unverified and avoids a hard byte limit', () => {
    const google = getProfile('google-chat-static-emoji');
    expect(google?.requirementStrength).toBe('unverified');
    expect(google?.maxBytes).toBeUndefined();
    expect(google?.userNotice).toContain('cannot guarantee acceptance');
  });
  it('labels WeChat as a compatibility preset rather than guaranteed acceptance', () => {
    const wechat = getProfile('wechat-animated-emoji');
    expect(wechat).toMatchObject({
      outputWidth: 240,
      outputHeight: 240,
      preferredFormat: 'image/gif',
      maxBytes: 500 * 1024,
      requirementStrength: 'unverified',
    });
    expect(wechat?.userNotice).toContain('test the downloaded file');
  });
});
