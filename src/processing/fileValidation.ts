import { PROCESSING_LIMITS } from '../config/processingLimits';
import { extensionFromName } from '../utilities/filename';

export interface ValidatedFile {
  file: File;
  animated: boolean;
  kind: 'image' | 'video';
}
const staticTypes = new Set(['image/png', 'image/jpeg', 'image/webp', 'image/avif']);
const animatedTypes = new Set(['image/gif', 'video/webm', 'video/mp4', 'image/apng']);

export async function validateFile(file: File, likelyMobile = false): Promise<ValidatedFile> {
  if (file.size === 0) throw new Error('The selected file is empty.');
  if (file.type === 'image/svg+xml' || extensionFromName(file.name) === 'svg')
    throw new Error(
      'SVG input is not accepted because it can contain executable content. Convert it to PNG first.',
    );
  const animated =
    animatedTypes.has(file.type) ||
    ['gif', 'webm', 'mp4', 'apng'].includes(extensionFromName(file.name));
  if (!staticTypes.has(file.type) && !animatedTypes.has(file.type))
    throw new Error(
      'This file type is not supported. Use PNG, JPEG, WebP, GIF, AVIF, APNG, MP4 or WebM.',
    );
  const maximum = animated
    ? likelyMobile
      ? PROCESSING_LIMITS.animatedMobileMaxBytes
      : PROCESSING_LIMITS.animatedDesktopMaxBytes
    : PROCESSING_LIMITS.staticMaxBytes;
  if (file.size > maximum)
    throw new Error(
      `This ${animated ? 'animated' : 'image'} file exceeds the local safety limit of ${Math.round(maximum / 1024 / 1024)} MB.`,
    );
  const header = new Uint8Array(await file.slice(0, 16).arrayBuffer());
  if (
    file.type === 'image/png' &&
    !(header[0] === 0x89 && header[1] === 0x50 && header[2] === 0x4e && header[3] === 0x47)
  )
    throw new Error('The file extension and PNG signature do not match.');
  if (file.type === 'image/jpeg' && !(header[0] === 0xff && header[1] === 0xd8))
    throw new Error('The file extension and JPEG signature do not match.');
  if (file.type === 'image/gif' && String.fromCharCode(...header.slice(0, 3)) !== 'GIF')
    throw new Error('The file extension and GIF signature do not match.');
  return { file, animated, kind: file.type.startsWith('video/') ? 'video' : 'image' };
}
