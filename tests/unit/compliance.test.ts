import { describe, expect, it } from 'vitest';
import { getProfile } from '../../src/config/platformProfiles';
import { compareBytes, createComplianceReport } from '../../src/processing/compliance/report';

describe('compliance reporting', () => {
  it('distinguishes strict and inclusive byte comparisons', () => {
    expect(compareBytes(100, 100, '<')).toBe(false);
    expect(compareBytes(100, 100, '<=')).toBe(true);
  });
  it('checks exact dimensions and required transparency', () => {
    const profile = getProfile('discord-static-sticker')!;
    const report = createComplianceReport(profile, {
      mime: 'image/png',
      width: 320,
      height: 320,
      bytes: 10_000,
      transparent: true,
    });
    expect(report.filter((check) => check.status === 'fail')).toHaveLength(0);
    expect(report.find((check) => check.label === 'Dimensions')?.status).toBe('pass');
  });
  it('accepts Telegram one-side-exact dimensions and marks unknown alpha unverified', () => {
    const telegram = getProfile('telegram-static-sticker')!;
    const report = createComplianceReport(telegram, {
      mime: 'image/webp',
      width: 512,
      height: 400,
      bytes: 20_000,
    });
    expect(report.find((check) => check.label === 'Dimensions')?.status).toBe('pass');
    expect(report.find((check) => check.label === 'Transparency')?.status).toBe('unverified');
  });
  it('reports inspected animation audio and frame facts', () => {
    const profile = getProfile('telegram-video-emoji')!;
    const report = createComplianceReport(profile, {
      mime: 'video/webm',
      width: 100,
      height: 100,
      bytes: 20_000,
      duration: 2.5,
      fps: 30,
      frames: 75,
      audioRemoved: true,
    });
    expect(report.find((check) => check.label === 'Audio')).toMatchObject({
      status: 'pass',
      detail: 'No audio stream present',
    });
  });
  it('marks required but unparsed animation facts as unverified', () => {
    const profile = getProfile('slack-animated-emoji')!;
    const report = createComplianceReport(profile, {
      mime: 'image/gif',
      width: 128,
      height: 128,
      bytes: 20_000,
      duration: 2.5,
      fps: 30,
      audioRemoved: true,
    });
    expect(report.find((check) => check.label === 'Frame count')).toMatchObject({
      status: 'unverified',
      detail: 'Could not verify frame count',
    });
    const timedProfile = getProfile('signal-animated-sticker')!;
    const unknownReport = createComplianceReport(timedProfile, {
      mime: 'image/apng',
      width: 512,
      height: 512,
      bytes: 20_000,
    });
    expect(unknownReport.find((check) => check.label === 'Duration')?.status).toBe('unverified');
    expect(unknownReport.find((check) => check.label === 'Frame rate')?.status).toBe('unverified');
  });
});
