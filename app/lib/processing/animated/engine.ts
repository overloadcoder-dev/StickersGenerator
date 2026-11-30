import type { PlatformProfile } from '../../config/platformProfiles';
import { PROCESSING_LIMITS } from '../../config/processingLimits';
import { normalizeFilename } from '../../utilities/filename';

export interface AnimationCapabilities {
  gif: boolean;
  apng: boolean;
  animatedWebP: boolean;
  vp9: boolean;
  vp9RuntimeVerified: boolean;
  vp9AlphaVerified: boolean;
  filters: { fps: boolean; scale: boolean; palettegen: boolean; paletteuse: boolean };
  evidence: string[];
}
export interface AnimationOptions {
  trimStart: number;
  duration: number;
  fps: number;
  quality?: number;
  colors?: number;
  onStage: (stage: string, progress?: number) => void;
}
export interface AnimationResult {
  blob: Blob;
  mime: string;
  filename: string;
  width: number;
  height: number;
  duration?: number;
  fps?: number;
  frames?: number;
  transparent?: boolean;
  transparentFrames?: number;
  alphaVideo?: boolean;
  audioRemoved: boolean;
  capabilities: AnimationCapabilities;
}

interface MediaProbe {
  width: number;
  height: number;
  duration?: number;
  fps?: number;
  frames?: number;
  hasAudio: boolean;
  pixelFormat?: string;
  alphaMode?: string;
}

export function hasAudioStream(output: string): boolean {
  return /^\s*Stream #\d+:\d+[^:\n]*:\s*Audio:/im.test(output);
}

function frameHashes(text: string): string[] {
  return text.split('\n').flatMap(line => {
    const hash = line.split(',').at(-1)?.trim() ?? '';
    return !line.startsWith('#') && /^[a-f0-9]{32}$/i.test(hash) ? [hash] : [];
  });
}

export class AnimatedEngine {
  constructor(private readonly base: string) {}
  private cancelled = false;
  private ffmpeg?: import('@ffmpeg/ffmpeg').FFmpeg;
  private abortController?: AbortController;
  private capabilities?: AnimationCapabilities;
  private logs: string[] = [];

  get loaded(): boolean {
    return Boolean(this.ffmpeg?.loaded);
  }
  async load(onStage: (stage: string) => void): Promise<AnimationCapabilities> {
    if (this.ffmpeg?.loaded && this.capabilities) return this.capabilities;
    onStage('Preparing animation tools');
    const { FFmpeg } = await import('@ffmpeg/ffmpeg');
    if (this.cancelled) throw new DOMException('Processing cancelled.', 'AbortError');
    const ffmpeg = new FFmpeg();
    this.ffmpeg = ffmpeg;
    this.logs = [];
    ffmpeg.on('log', ({ message }) => {
      this.logs.push(message);
      if (this.logs.length > 500) this.logs.shift();
    });
    onStage('Loading local processing engine');
    const base = new URL(this.base, location.origin).href;
    await ffmpeg.load({
      coreURL: `${base}ffmpeg/ffmpeg-core.js`,
      wasmURL: `${base}ffmpeg/ffmpeg-core.wasm`,
    });
    this.capabilities = await this.inspect();
    return this.capabilities;
  }
  private async inspect(): Promise<AnimationCapabilities> {
    const ffmpeg = this.requireEngine();
    this.logs = [];
    await ffmpeg.exec(['-hide_banner', '-encoders']);
    const encoders = this.logs.join('\n');
    this.logs = [];
    await ffmpeg.exec(['-hide_banner', '-filters']);
    const filters = this.logs.join('\n');
    const capabilities: AnimationCapabilities = {
      gif: /\bgif\b/i.test(encoders),
      apng: /\bapng\b/i.test(encoders),
      animatedWebP: /libwebp(?:_anim)?|\bwebp\b/i.test(encoders),
      vp9: /libvpx-vp9|\bvp9\b/i.test(encoders),
      vp9RuntimeVerified: false,
      vp9AlphaVerified: false,
      filters: {
        fps: /\bfps\b/i.test(filters),
        scale: /\bscale\b/i.test(filters),
        palettegen: /palettegen/i.test(filters),
        paletteuse: /paletteuse/i.test(filters),
      },
      evidence: [],
    };
    capabilities.evidence.push(
      `GIF encoder: ${capabilities.gif ? 'found' : 'missing'}`,
      `APNG encoder: ${capabilities.apng ? 'found' : 'missing'}`,
      `Animated WebP encoder: ${capabilities.animatedWebP ? 'found' : 'missing'}`,
      `VP9 encoder: ${capabilities.vp9 ? 'found' : 'missing'}`,
      `Required filters: ${Object.values(capabilities.filters).every(Boolean) ? 'found' : 'incomplete'}`,
    );
    if (capabilities.vp9)
      capabilities.evidence.push(
        'VP9 encoder found, but runtime export remains disabled after the bundled core failed its browser smoke check.',
      );
    return capabilities;
  }
  supportsProfile(profile: PlatformProfile): { supported: boolean; reason: string } {
    if (!this.capabilities)
      return {
        supported: false,
        reason: 'Prepare the local animation tools to check this browser and bundled codec build.',
      };
    const mime = profile.preferredFormat;
    if (mime === 'image/gif')
      return {
        supported:
          this.capabilities.gif &&
          this.capabilities.filters.palettegen &&
          this.capabilities.filters.paletteuse,
        reason: 'GIF encoder and palette filters are required.',
      };
    if (mime === 'image/apng')
      return {
        supported: this.capabilities.apng,
        reason: 'The bundled core must expose its APNG encoder.',
      };
    if (mime === 'image/webp')
      return {
        supported: this.capabilities.animatedWebP,
        reason: 'The bundled core must expose its animated WebP encoder.',
      };
    if (mime === 'video/webm')
      return {
        supported:
          this.capabilities.vp9RuntimeVerified &&
          (!profile.requiresAlphaVideo || this.capabilities.vp9AlphaVerified),
        reason: profile.requiresAlphaVideo
          ? 'VP9 alpha and runtime encoding have not been verified reliably in this bundled core, so Telegram video stickers stay disabled.'
          : 'The VP9 encoder is present, but runtime encoding did not pass the bundled-core browser smoke check.',
      };
    return { supported: false, reason: `No animated encoder is configured for ${mime}.` };
  }
  async transcode(
    file: File,
    profile: PlatformProfile,
    options: AnimationOptions,
  ): Promise<AnimationResult> {
    const ffmpeg = this.requireEngine();
    const support = this.supportsProfile(profile);
    if (!support.supported) throw new Error(support.reason);
    this.abortController = new AbortController();
    const signal = this.abortController.signal;
    const { fetchFile } = await import('@ffmpeg/util');
    const inputExtension =
      file.name
        .split('.')
        .pop()
        ?.replace(/[^a-z0-9]/gi, '')
        .toLowerCase() || 'media';
    const input = `input.${inputExtension}`;
    const mime = profile.preferredFormat;
    const output =
      mime === 'video/webm'
        ? 'output.webm'
        : mime === 'image/gif'
          ? 'output.gif'
          : mime === 'image/webp'
            ? 'output.webp'
            : 'output.png';
    const fps = Math.min(options.fps, profile.maxFps ?? options.fps);
    const duration = Math.min(options.duration, profile.maxDurationSeconds ?? options.duration);
    try {
      options.onStage('Reading input');
      await ffmpeg.writeFile(input, await fetchFile(file), { signal });
      options.onStage('Inspecting media');
      const sourceProbe = await this.probe(input, signal, false);
      if (
        sourceProbe.width > PROCESSING_LIMITS.maxImportedDimension ||
        sourceProbe.height > PROCESSING_LIMITS.maxImportedDimension
      )
        throw new Error(
          `Animated source dimensions exceed the ${PROCESSING_LIMITS.maxImportedDimension} × ${PROCESSING_LIMITS.maxImportedDimension} safety limit.`,
        );
      if (
        sourceProbe.duration !== undefined &&
        sourceProbe.duration > PROCESSING_LIMITS.maxDecodedDurationSeconds
      )
        throw new Error(
          `Animated sources longer than ${PROCESSING_LIMITS.maxDecodedDurationSeconds} seconds must be shortened before processing.`,
        );
      const scalePad = `fps=${fps},format=rgba,scale=${profile.outputWidth}:${profile.outputHeight}:force_original_aspect_ratio=decrease,pad=${profile.outputWidth}:${profile.outputHeight}:(ow-iw)/2:(oh-ih)/2:color=0x00000000`;
      const args = [
        '-ss',
        String(Math.max(0, options.trimStart)),
        '-t',
        String(duration),
        '-i',
        input,
        '-an',
      ];
      options.onStage('Rendering frames');
      if (mime === 'image/gif')
        args.push(
          '-filter_complex',
          `${scalePad},split[s0][s1];[s0]palettegen=max_colors=${Math.max(32, Math.min(256, options.colors ?? 128))}:reserve_transparent=1[p];[s1][p]paletteuse=dither=sierra2_4a`,
          '-frames:v',
          String(Math.min(profile.maxFrames ?? Infinity, Math.ceil(duration * fps))),
          '-loop',
          '0',
        );
      else args.push('-vf', scalePad);
      if (mime === 'image/apng') args.push('-c:v', 'apng', '-plays', '0', '-f', 'apng');
      if (mime === 'image/webp')
        args.push(
          '-c:v',
          'libwebp_anim',
          '-lossless',
          '0',
          '-quality',
          String(Math.max(1, Math.min(100, options.quality ?? 75))),
          '-compression_level',
          '6',
          '-loop',
          '0',
        );
      if (mime === 'video/webm')
        args.push(
          '-c:v',
          'libvpx-vp9',
          '-pix_fmt',
          profile.requiresAlphaVideo ? 'yuva420p' : 'yuv420p',
          '-auto-alt-ref',
          '0',
          '-crf',
          '36',
          '-b:v',
          '0',
        );
      args.push(output);
      options.onStage('Encoding output');
      const result = await ffmpeg.exec(args, 180_000, { signal });
      if (result !== 0) throw new Error(`The local encoder stopped with code ${result}.`);
      options.onStage('Checking file size');
      const data = await ffmpeg.readFile(output, 'binary', { signal });
      if (!(data instanceof Uint8Array) || data.byteLength === 0)
        throw new Error('The encoder did not produce output bytes.');
      const outputProbe = await this.probe(output, signal);
      const transparentFrames = (profile.requiresTransparency || profile.recommendsTransparency) &&
        (mime === 'image/gif' || mime === 'image/apng') && outputProbe.frames
        ? await this.scanTransparency(output, outputProbe.frames, signal, options.onStage)
        : undefined;
      const browserBytes = Uint8Array.from(data);
      return {
        blob: new Blob([browserBytes.buffer], { type: mime }),
        mime,
        filename: normalizeFilename(file.name, profile.platform, profile.assetKind, mime),
        width: outputProbe.width,
        height: outputProbe.height,
        duration: outputProbe.duration,
        fps: outputProbe.fps,
        frames: outputProbe.frames,
        transparentFrames,
        transparent:
          mime === 'image/apng' || mime === 'image/webp'
            ? Boolean(outputProbe.pixelFormat?.includes('a'))
            : undefined,
        alphaVideo:
          mime === 'video/webm'
            ? Boolean(outputProbe.pixelFormat?.includes('a') || outputProbe.alphaMode === '1')
            : undefined,
        audioRemoved: !outputProbe.hasAudio,
        capabilities: this.capabilities!,
      };
    } finally {
      if (this.ffmpeg === ffmpeg && ffmpeg.loaded) {
        await ffmpeg.deleteFile(input).catch(() => undefined);
        await ffmpeg.deleteFile(output).catch(() => undefined);
      }
      this.abortController = undefined;
    }
  }
  cancel(): void {
    this.cancelled = true;
    this.abortController?.abort();
    this.ffmpeg?.terminate();
    this.ffmpeg = undefined;
    this.capabilities = undefined;
  }
  private async scanTransparency(path: string, frames: number, signal: AbortSignal, onStage: AnimationOptions['onStage']): Promise<number | undefined> {
    const ffmpeg = this.requireEngine();
    const alphaFile = 'alpha.md5';
    const opaqueFile = 'opaque.md5';
    try {
      onStage('Checking transparency in every frame');
      const code = await ffmpeg.exec([
        '-hide_banner', '-i', path,
        '-filter_complex', 'format=rgba,alphaextract,split[alpha][reference];[reference]lut=y=255[opaque]',
        '-map', '[alpha]', '-fps_mode', 'passthrough', '-f', 'framemd5', alphaFile,
        '-map', '[opaque]', '-frames:v', '1', '-f', 'framemd5', opaqueFile,
      ], 60_000, { signal });
      if (code !== 0) return;
      const alpha = await ffmpeg.readFile(alphaFile, 'utf8', { signal });
      const opaque = await ffmpeg.readFile(opaqueFile, 'utf8', { signal });
      if (typeof alpha !== 'string' || typeof opaque !== 'string') return;
      const reference = frameHashes(opaque);
      const hashes = frameHashes(alpha);
      if (reference.length === 1 && hashes.length === frames)
        return hashes.filter(hash => hash !== reference[0]).length;
    } catch (error) {
      if (signal.aborted) throw error;
    } finally {
      if (this.ffmpeg === ffmpeg && ffmpeg.loaded) {
        await ffmpeg.deleteFile(alphaFile).catch(() => undefined);
        await ffmpeg.deleteFile(opaqueFile).catch(() => undefined);
      }
    }
  }
  private async probe(path: string, signal: AbortSignal, decode = true): Promise<MediaProbe> {
    const ffmpeg = this.requireEngine();
    this.logs = [];
    const code = await ffmpeg.exec(['-hide_banner', '-i', path, ...(decode ? ['-f', 'null', '-'] : [])], 60_000, {
      signal,
    });
    const output = this.logs.join('\n');
    if (decode && code !== 0) throw new Error(`The local media inspector stopped with code ${code}.`);
    const durationMatch = output.match(/Duration:\s*(\d+):(\d+):([\d.]+)/i);
    const stream = output.split('\n').find(line => /^\s*Stream #.*Video:/.test(line)) ?? '';
    const dimensions = stream.match(/\b(\d{1,5})x(\d{1,5})(?=[,\s])/);
    const fpsMatch = output.match(/([\d.]+)\s+fps\b/i);
    const frameMatch = [...output.matchAll(/frame=\s*(\d+)/gi)].at(-1);
    const pixelMatch = output.match(/Video:\s*[^,]+,\s*([^,\s]+)/i);
    if (!dimensions) throw new Error('The local media inspector found no usable video stream.');
    const duration = durationMatch
      ? Number(durationMatch[1]) * 3600 + Number(durationMatch[2]) * 60 + Number(durationMatch[3])
      : undefined;
    return {
      width: Number(dimensions[1]),
      height: Number(dimensions[2]),
      duration,
      fps: fpsMatch ? Number(fpsMatch[1]) : undefined,
      frames: frameMatch ? Number(frameMatch[1]) : undefined,
      hasAudio: hasAudioStream(output),
      pixelFormat: pixelMatch?.[1],
    };
  }
  private requireEngine(): import('@ffmpeg/ffmpeg').FFmpeg {
    if (!this.ffmpeg?.loaded) throw new Error('The local animation engine is not loaded.');
    return this.ffmpeg;
  }
}
