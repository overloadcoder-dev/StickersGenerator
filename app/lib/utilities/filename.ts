const extensionForMime: Record<string, string> = {
  'image/png': 'png',
  'image/webp': 'webp',
  'image/jpeg': 'jpg',
  'image/gif': 'gif',
  'image/apng': 'png',
  'video/webm': 'webm',
};

export function normalizeFilename(
  original: string,
  platform: string,
  assetKind: string,
  mime: string,
): string {
  const base =
    original
      .replace(/\.[^.]+$/, '')
      .normalize('NFKD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 70) || 'custom';
  const platformSlug = platform.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  return `${base}-${platformSlug}-${assetKind}.${extensionForMime[mime] ?? 'bin'}`;
}

export function extensionFromName(name: string): string {
  return name.split('.').pop()?.toLowerCase() ?? '';
}
