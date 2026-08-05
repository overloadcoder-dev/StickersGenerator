import { describe, expect, it } from 'vitest';
import { hasAudioStream } from '../../src/processing/animated/engine';

describe('animated media probe', () => {
  it('does not mistake the FFmpeg byte summary for an audio stream', () => {
    expect(
      hasAudioStream(
        'Stream #0:0: Video: gif, bgra, 240x240\nvideo:1kB audio:0kB subtitle:0kB other streams:0kB',
      ),
    ).toBe(false);
  });

  it('detects an actual audio stream declaration', () => {
    expect(
      hasAudioStream(
        'Stream #0:0: Video: h264, yuv420p, 512x512\nStream #0:1(eng): Audio: aac, 44100 Hz',
      ),
    ).toBe(true);
  });
});
