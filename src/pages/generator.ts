import {
  findProfiles,
  getProfile,
  type AssetKind,
  type Motion,
  type PlatformProfile,
} from '../config/platformProfiles';
import { PROCESSING_LIMITS } from '../config/processingLimits';
import { CanvasEditor, type PreviewBackground } from '../editor/canvasEditor';
import type { MaskMode } from '../editor/eraserMask';
import { AnimatedEngine, type AnimationCapabilities } from '../processing/animated/engine';
import {
  getQuickVariantPresets,
  quickClipDuration,
  variantFilename,
} from '../processing/animated/quickVariants';
import {
  compareBytes,
  createComplianceReport,
  type ComplianceCheck,
} from '../processing/compliance/report';
import { validateFile } from '../processing/fileValidation';
import { encodeStatic, supportsWebP } from '../processing/static/encoder';
import { AppStore } from '../state/store';
import { normalizeFilename } from '../utilities/filename';
import { ObjectUrlRegistry } from '../utilities/objectUrls';

const byId = <T extends HTMLElement>(id: string): T => {
  const node = document.getElementById(id);
  if (!node) throw new Error(`Missing required interface element: ${id}`);
  return node as T;
};
const canvas = byId<HTMLCanvasElement>('editor-canvas');
const editor = new CanvasEditor(canvas);
const store = new AppStore();
const urls = new ObjectUrlRegistry();
const animationEngine = new AnimatedEngine();

let assetKind: AssetKind = (localStorage.getItem('sticker-last-kind') as AssetKind) || 'sticker';
let motion: Motion = 'static';
let profile: PlatformProfile;
let sourceFile: File | undefined;
let outputUrl: string | undefined;
let processingController: AbortController | undefined;
let eraserMode: MaskMode | 'off' = 'off';
let samplingColor = false;
let pointerDragging = false;
let lastPointer = { x: 0, y: 0 };
let capabilities: AnimationCapabilities | undefined;
let quickOutputUrls: string[] = [];
let quickCancelled = false;
const activePointers = new Map<number, { x: number; y: number }>();
let pinchStart: { distance: number; scale: number } | undefined;

const profileSelect = byId<HTMLSelectElement>('platform-profile');
const formatSelect = byId<HTMLSelectElement>('output-format');
const fileInput = byId<HTMLInputElement>('file-input');
const dropZone = byId<HTMLElement>('drop-zone');
const staticControls = byId<HTMLElement>('static-controls');
const animatedControls = byId<HTMLElement>('animated-controls');
const results = byId<HTMLElement>('results');
const exportButton = byId<HTMLButtonElement>('export-button');
const statusLine = byId<HTMLElement>('processing-status');
const progress = byId<HTMLElement>('processing-progress');
const quickPlatformSelect = byId<HTMLSelectElement>('quick-platform');
const quickFileInput = byId<HTMLInputElement>('quick-file');
const quickGenerateButton = byId<HTMLButtonElement>('quick-generate');
const quickStatus = byId<HTMLElement>('quick-status');
const quickProgress = byId<HTMLElement>('quick-progress');
const quickResults = byId<HTMLElement>('quick-results');
const quickVariantGrid = byId<HTMLElement>('quick-variant-grid');

function setPressed(containerId: string, value: string): void {
  byId(containerId)
    .querySelectorAll<HTMLButtonElement>('button[data-value]')
    .forEach((button) =>
      button.setAttribute('aria-pressed', String(button.dataset.value === value)),
    );
}

function customProfile(): PlatformProfile {
  const width = Math.min(
    2048,
    Math.max(16, byId<HTMLInputElement>('custom-width').valueAsNumber || 512),
  );
  const height = Math.min(
    2048,
    Math.max(16, byId<HTMLInputElement>('custom-height').valueAsNumber || 512),
  );
  const format = motion === 'animated' ? 'image/gif' : formatSelect.value || 'image/png';
  const byteLimitKb = byId<HTMLInputElement>('custom-byte-limit').valueAsNumber;
  const safeMargin = Math.max(0, byId<HTMLInputElement>('custom-safe-margin').valueAsNumber || 0);
  return {
    id: 'custom',
    platform: 'Custom',
    assetKind,
    motion,
    outputWidth: width,
    outputHeight: height,
    dimensionRule: 'custom',
    allowedFormats:
      motion === 'animated' ? ['image/gif'] : ['image/png', 'image/webp', 'image/jpeg'],
    preferredFormat: format,
    maxBytes:
      Number.isFinite(byteLimitKb) && byteLimitKb > 0 ? Math.round(byteLimitKb * 1024) : undefined,
    byteComparison: '<=',
    safeMarginPixels: safeMargin,
    requirementStrength: 'unverified',
    sourceName: 'User-defined settings',
    lastReviewed: '2026-08-04',
    userNotice:
      'Custom output is checked against your dimensions only; no platform acceptance claim is made.',
  };
}

function refreshProfiles(preferredId?: string): void {
  const profiles = findProfiles(assetKind, motion);
  profileSelect.replaceChildren();
  profiles.forEach((item) => {
    const option = document.createElement('option');
    option.value = item.id;
    option.textContent = `${item.platform} — ${item.outputWidth} × ${item.outputHeight}`;
    profileSelect.append(option);
  });
  const custom = document.createElement('option');
  custom.value = 'custom';
  custom.textContent = 'Custom dimensions';
  profileSelect.append(custom);
  const saved = preferredId || localStorage.getItem('sticker-last-profile');
  profileSelect.value = profiles.some((item) => item.id === saved)
    ? saved!
    : (profiles[0]?.id ?? 'custom');
  applyProfile();
}

function applyProfile(): void {
  profile = getProfile(profileSelect.value) ?? customProfile();
  localStorage.setItem('sticker-last-profile', profile.id);
  byId('custom-fields').hidden = profile.id !== 'custom';
  const notice = byId('profile-notice');
  notice.hidden = !profile.userNotice;
  notice.textContent = profile.userNotice ?? '';
  formatSelect.replaceChildren();
  profile.allowedFormats.forEach((mime) => {
    const option = document.createElement('option');
    option.value = mime;
    option.textContent = mime.replace('image/', '').replace('video/', '').toUpperCase();
    formatSelect.append(option);
  });
  formatSelect.value = profile.preferredFormat;
  editor.setOutput(profile.outputWidth, profile.outputHeight, profile.safeMarginPixels ?? 0);
  const maxDuration = profile.maxDurationSeconds ?? PROCESSING_LIMITS.maxDecodedDurationSeconds;
  byId<HTMLInputElement>('trim-duration').max = String(maxDuration);
  byId<HTMLInputElement>('trim-duration').value = String(Math.min(3, maxDuration));
  updateAnimationSupport();
  updateCanvasDescription();
}

function setMode(nextKind: AssetKind, nextMotion: Motion, preferredId?: string): void {
  assetKind = nextKind;
  motion = nextMotion;
  localStorage.setItem('sticker-last-kind', assetKind);
  localStorage.setItem('sticker-last-motion', motion);
  setPressed('kind-switch', assetKind);
  setPressed('motion-switch', motion);
  staticControls.hidden = motion === 'animated';
  animatedControls.hidden = motion !== 'animated';
  refreshProfiles(preferredId);
  if (sourceFile) exportButton.disabled = motion === 'static' ? !editor.loaded : false;
}

function updateCanvasDescription(): void {
  const snapshot = editor.snapshot;
  canvas.setAttribute(
    'aria-label',
    editor.loaded
      ? `Sticker canvas, ${profile.outputWidth} by ${profile.outputHeight} pixels. Content zoom ${Math.round(snapshot.transform.scale * 100)} percent, rotation ${Math.round(snapshot.transform.rotation)} degrees, position ${Math.round(snapshot.transform.x)}, ${Math.round(snapshot.transform.y)}.`
      : 'Sticker canvas. Load an image to begin editing.',
  );
  byId<HTMLOutputElement>('zoom-output').textContent =
    `${Math.round(snapshot.transform.scale * 100)}%`;
  byId<HTMLOutputElement>('rotation-output').textContent =
    `${Math.round(snapshot.transform.rotation)}°`;
  byId<HTMLButtonElement>('undo').disabled = !editor.canUndo;
  byId<HTMLButtonElement>('redo').disabled = !editor.canRedo;
}

async function decodeImage(
  file: File,
): Promise<CanvasImageSource & { width: number; height: number; close?: () => void }> {
  if ('createImageBitmap' in window) return createImageBitmap(file);
  const url = urls.create(file);
  const image = new Image();
  image.decoding = 'async';
  image.src = url;
  await image.decode().finally(() => urls.revoke(url));
  return image;
}

async function acceptFile(file: File): Promise<void> {
  hideError();
  resetOutput();
  store.force('validating');
  statusLine.textContent = 'Validating file…';
  try {
    const validated = await validateFile(file, matchMedia('(pointer: coarse)').matches);
    sourceFile = validated.file;
    if (validated.animated) {
      const suggestion = findProfiles(assetKind, 'animated').find(
        (item) => item.platform === profile?.platform,
      )?.id;
      setMode(assetKind, 'animated', suggestion);
      store.force('ready');
    } else {
      if (motion === 'animated') setMode(assetKind, 'static');
      store.force('loading-source');
      const decoded = await decodeImage(file);
      if (!decoded.width || !decoded.height) throw new Error('The image has zero width or height.');
      if (
        decoded.width > PROCESSING_LIMITS.maxImportedDimension ||
        decoded.height > PROCESSING_LIMITS.maxImportedDimension
      )
        throw new Error(
          `Image dimensions exceed ${PROCESSING_LIMITS.maxImportedDimension} × ${PROCESSING_LIMITS.maxImportedDimension}.`,
        );
      await editor.load(decoded, profile.outputWidth, profile.outputHeight);
      store.force('ready');
    }
    byId('canvas-empty').hidden = true;
    byId('source-meta').hidden = false;
    byId('source-meta').textContent =
      `${validated.animated ? 'Animated source' : 'Static image'} · ${(file.size / 1024).toFixed(file.size < 1024 * 1024 ? 1 : 0)} KB${validated.animated ? ' · memory use can be much larger after decoding' : ''}`;
    byId('remove-source').hidden = false;
    staticControls.classList.toggle('editor-disabled', motion === 'animated');
    staticControls.setAttribute('aria-disabled', String(motion === 'animated'));
    ['fit', 'fill', 'center', 'reset'].forEach((id) => {
      byId<HTMLButtonElement>(id).disabled = motion === 'animated';
    });
    exportButton.disabled = false;
    statusLine.textContent = 'Ready to edit.';
    updateCanvasDescription();
  } catch (error) {
    store.force('error');
    sourceFile = undefined;
    showError('Could not use that file.', error);
    statusLine.textContent = '';
  }
}

function showError(title: string, error: unknown): void {
  const box = byId('global-error');
  box.hidden = false;
  byId('error-title').textContent = title;
  const message =
    error instanceof Error ? error.message : 'An unexpected local processing error occurred.';
  byId('error-message').textContent = message;
  byId('error-details').textContent =
    `${error instanceof DOMException ? error.name : 'ProcessingError'}: ${message.replace(/[\\/][^\s]+/g, '[path removed]')}`;
  box.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}
function hideError(): void {
  byId('global-error').hidden = true;
}

function updateQuickPlatformNote(): void {
  const quickProfile = getProfile(quickPlatformSelect.value);
  const note = byId('quick-platform-note');
  note.textContent = quickProfile
    ? `${quickProfile.userNotice ?? ''} Quick mode uses the first ${quickClipDuration(quickProfile)} seconds at most.`.trim()
    : '';
  note.hidden = !quickProfile?.userNotice;
}

function clearQuickResults(clearFile = false): void {
  quickOutputUrls.forEach((url) => urls.revoke(url));
  quickOutputUrls = [];
  quickVariantGrid.replaceChildren();
  quickResults.hidden = true;
  if (clearFile) {
    quickFileInput.value = '';
    quickGenerateButton.disabled = true;
    quickStatus.textContent = '';
  }
}

function renderQuickVariant(
  quickProfile: PlatformProfile,
  preset: ReturnType<typeof getQuickVariantPresets>[number],
  animation: Awaited<ReturnType<AnimatedEngine['transcode']>>,
): void {
  const checks = createComplianceReport(quickProfile, {
    mime: animation.mime,
    width: animation.width,
    height: animation.height,
    bytes: animation.blob.size,
    duration: animation.duration,
    fps: animation.fps,
    frames: animation.frames,
    transparent: animation.transparent,
    audioRemoved: animation.audioRemoved,
  });
  const sizeFits =
    !quickProfile.maxBytes ||
    compareBytes(animation.blob.size, quickProfile.maxBytes, quickProfile.byteComparison ?? '<=');
  const hasFailure = checks.some((check) => check.status === 'fail');
  const failedLabels = checks
    .filter((check) => check.status === 'fail')
    .map((check) => check.label.toLowerCase());
  const url = urls.create(animation.blob);
  quickOutputUrls.push(url);

  const card = document.createElement('article');
  card.className = 'quick-variant';
  card.dataset.variant = preset.id;
  card.dataset.recommended = String(preset.recommended);

  const preview = document.createElement('img');
  preview.className = 'quick-variant-preview';
  preview.src = url;
  preview.alt = `${preset.label} animated preview for ${quickProfile.platform}`;

  const title = document.createElement('div');
  title.className = 'quick-variant-title';
  const heading = document.createElement('h4');
  heading.textContent = preset.label;
  title.append(heading);
  if (preset.recommended) {
    const badge = document.createElement('span');
    badge.className = 'quick-badge';
    badge.textContent = 'Try first';
    title.append(badge);
  }

  const description = document.createElement('p');
  description.textContent = preset.description;
  const facts = document.createElement('p');
  facts.textContent = `${(animation.blob.size / 1024).toFixed(1)} KB · ${animation.width} × ${animation.height} · ${animation.fps === undefined ? `${preset.fps} FPS requested` : `${animation.fps.toFixed(1)} FPS`}`;
  const fit = document.createElement('p');
  fit.className = 'quick-fit';
  fit.dataset.fit = String(sizeFits && !hasFailure);
  fit.textContent = !sizeFits
    ? 'Over the file-size limit'
    : hasFailure
      ? `Review: ${failedLabels.join(', ')}`
      : quickProfile.requirementStrength === 'unverified'
        ? 'Within compatibility target · verify in app'
        : 'Within measured platform limits';

  const link = document.createElement('a');
  link.className = preset.recommended ? 'btn btn-primary' : 'btn';
  link.href = url;
  link.download = variantFilename(animation.filename, preset.id);
  link.textContent = `Download ${preset.label.toLowerCase()}`;

  card.append(preview, title, description, facts, fit, link);
  quickVariantGrid.append(card);
}

async function generateQuickVersions(): Promise<void> {
  const file = quickFileInput.files?.[0];
  const quickProfile = getProfile(quickPlatformSelect.value);
  if (!file || !quickProfile) return;
  hideError();
  quickCancelled = false;
  clearQuickResults();
  quickGenerateButton.disabled = true;
  byId('quick-cancel').hidden = false;
  quickProgress.hidden = false;
  exportButton.disabled = true;
  try {
    const validated = await validateFile(file, matchMedia('(pointer: coarse)').matches);
    if (!validated.animated)
      throw new Error('Quick motion needs a video, GIF or APNG rather than a still image.');
    quickStatus.textContent = 'Loading local animation tools…';
    capabilities ??= await animationEngine.load((stage) => {
      quickStatus.textContent = stage;
    });
    const support = animationEngine.supportsProfile(quickProfile);
    if (!support.supported) throw new Error(support.reason);
    const presets = getQuickVariantPresets(quickProfile);
    for (const [index, preset] of presets.entries()) {
      const animation = await animationEngine.transcode(file, quickProfile, {
        trimStart: 0,
        duration: quickClipDuration(quickProfile),
        fps: preset.fps,
        quality: preset.quality,
        colors: preset.colors,
        onStage: (stage) => {
          quickStatus.textContent = `${index + 1} of ${presets.length}: ${preset.label} · ${stage}`;
        },
      });
      renderQuickVariant(quickProfile, preset, animation);
      quickResults.hidden = false;
    }
    quickStatus.textContent = 'Three versions are ready. Compare the previews and sizes.';
    quickResults.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  } catch (error) {
    if (quickCancelled || (error instanceof DOMException && error.name === 'AbortError')) {
      quickStatus.textContent = 'Quick generation cancelled.';
    } else {
      showError('Quick versions could not be created.', error);
      quickStatus.textContent = 'Quick generation failed.';
    }
  } finally {
    quickProgress.hidden = true;
    byId('quick-cancel').hidden = true;
    quickGenerateButton.disabled = !quickFileInput.files?.length;
    exportButton.disabled = !sourceFile;
  }
}

function resetOutput(): void {
  urls.revoke(outputUrl);
  outputUrl = undefined;
  results.hidden = true;
  byId<HTMLAnchorElement>('download-link').removeAttribute('href');
}
function resetAll(): void {
  processingController?.abort();
  animationEngine.cancel();
  capabilities = undefined;
  urls.revokeAll();
  sourceFile = undefined;
  fileInput.value = '';
  editor.clear();
  store.force('idle');
  resetOutput();
  byId('canvas-empty').hidden = false;
  byId('source-meta').hidden = true;
  byId('remove-source').hidden = true;
  staticControls.classList.add('editor-disabled');
  staticControls.setAttribute('aria-disabled', 'true');
  exportButton.disabled = true;
  statusLine.textContent = '';
  hideError();
}

function updateAnimationSupport(): void {
  if (motion !== 'animated') return;
  const support = animationEngine.supportsProfile(profile);
  const node = byId('engine-capabilities');
  node.hidden = !capabilities;
  node.textContent = capabilities
    ? `${capabilities.evidence.join(' · ')} Current preset: ${support.supported ? 'encoder available' : support.reason}`
    : '';
  if (capabilities && sourceFile) exportButton.disabled = !support.supported;
}

async function prepareEngine(): Promise<void> {
  try {
    store.force('loading-engine');
    progress.hidden = false;
    capabilities = await animationEngine.load((stage) => {
      statusLine.textContent = stage;
    });
    store.force('ready');
    statusLine.textContent = 'Animation tools checked.';
    updateAnimationSupport();
  } catch (error) {
    store.force('error');
    showError('Animation tools could not load.', error);
    statusLine.textContent = 'Animation engine unavailable.';
  } finally {
    progress.hidden = true;
  }
}

function showResult(
  blob: Blob,
  checks: ComplianceCheck[],
  filename: string,
  details: string,
  compliant: boolean,
): void {
  urls.revoke(outputUrl);
  outputUrl = urls.create(blob);
  const link = byId<HTMLAnchorElement>('download-link');
  link.href = outputUrl;
  link.download = filename;
  link.textContent = compliant ? 'Download asset' : 'Download anyway — review warnings';
  link.classList.toggle('btn-primary', compliant);
  const resultSummary = byId('result-summary');
  resultSummary.replaceChildren();
  const summary = document.createElement('div');
  summary.className = compliant ? 'success-box' : 'notice';
  summary.textContent = details;
  resultSummary.append(summary);
  const list = byId<HTMLUListElement>('compliance-list');
  list.replaceChildren();
  checks.forEach((check) => {
    const item = document.createElement('li');
    item.className =
      check.status === 'pass'
        ? 'check-pass'
        : check.status === 'fail'
          ? 'check-fail'
          : 'check-warn';
    item.textContent = `${check.label}: ${check.detail}`;
    list.append(item);
  });
  results.hidden = false;
  results.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}

async function exportAsset(): Promise<void> {
  if (!sourceFile) return;
  hideError();
  resetOutput();
  exportButton.disabled = true;
  byId('cancel-processing').hidden = false;
  progress.hidden = false;
  processingController = new AbortController();
  try {
    store.force('processing');
    statusLine.textContent =
      motion === 'static' ? 'Rendering exact output dimensions' : 'Preparing animation tools';
    if (motion === 'static') {
      const outputCanvas = editor.renderAsset();
      store.force('optimizing');
      statusLine.textContent = 'Optimizing and measuring real output bytes';
      const mime = formatSelect.value;
      const encoded = await encodeStatic(
        outputCanvas,
        mime,
        profile.maxBytes,
        profile.byteComparison,
        processingController.signal,
      );
      const transparent = mime === 'image/jpeg' ? false : editor.hasTransparency();
      const checks = createComplianceReport(profile, {
        mime: encoded.blob.type,
        width: outputCanvas.width,
        height: outputCanvas.height,
        bytes: encoded.blob.size,
        transparent,
      });
      const mandatoryFailure = checks.some((check) => check.status === 'fail');
      const unverified = checks.some((check) => check.status === 'unverified');
      store.force(mandatoryFailure || unverified || !encoded.metTarget ? 'warning' : 'success');
      const quality =
        encoded.quality === undefined ? '' : ` · quality ${Math.round(encoded.quality * 100)}%`;
      showResult(
        encoded.blob,
        checks,
        normalizeFilename(sourceFile.name, profile.platform, profile.assetKind, encoded.blob.type),
        `${unverified ? 'Compatibility preset generated · ' : ''}${encoded.blob.size.toLocaleString()} bytes · ${outputCanvas.width} × ${outputCanvas.height} · ${encoded.blob.type}${quality} · ${encoded.actions.join('; ')}`,
        !mandatoryFailure && !unverified && encoded.metTarget,
      );
    } else {
      capabilities ??= await animationEngine.load((stage) => {
        statusLine.textContent = stage;
      });
      updateAnimationSupport();
      const support = animationEngine.supportsProfile(profile);
      if (!support.supported) throw new Error(support.reason);
      const animation = await animationEngine.transcode(sourceFile, profile, {
        trimStart: byId<HTMLInputElement>('trim-start').valueAsNumber || 0,
        duration: byId<HTMLInputElement>('trim-duration').valueAsNumber || 3,
        fps: Number(byId<HTMLSelectElement>('animation-fps').value) || 30,
        onStage: (stage) => {
          statusLine.textContent = stage;
        },
      });
      const checks = createComplianceReport(profile, {
        mime: animation.mime,
        width: animation.width,
        height: animation.height,
        bytes: animation.blob.size,
        duration: animation.duration,
        fps: animation.fps,
        frames: animation.frames,
        transparent: animation.transparent,
        alphaVideo: animation.alphaVideo,
        audioRemoved: animation.audioRemoved,
      });
      const mandatoryFailure = checks.some(
        (check) => check.status === 'fail' || check.status === 'unverified',
      );
      store.force(mandatoryFailure ? 'warning' : 'success');
      showResult(
        animation.blob,
        checks,
        animation.filename,
        `${animation.blob.size.toLocaleString()} bytes · ${animation.width} × ${animation.height} · ${animation.mime} · ${animation.duration === undefined ? 'duration unverified' : `${animation.duration.toFixed(2)}s`} at ${animation.fps === undefined ? 'frame rate unverified' : `${animation.fps.toFixed(2)} FPS`} · audio ${animation.audioRemoved ? 'removed' : 'present'}`,
        !mandatoryFailure,
      );
    }
    statusLine.textContent =
      store.status === 'success' ? 'Export complete.' : 'Export created with warnings.';
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') {
      store.force('cancelled');
      statusLine.textContent = 'Processing cancelled. You can edit or try again.';
    } else {
      store.force('error');
      showError('Export could not be completed.', error);
      statusLine.textContent = 'Export failed.';
    }
  } finally {
    processingController = undefined;
    progress.hidden = true;
    byId('cancel-processing').hidden = true;
    exportButton.disabled = !sourceFile;
  }
}

document
  .querySelectorAll<HTMLButtonElement>('#kind-switch button')
  .forEach((button) =>
    button.addEventListener('click', () => setMode(button.dataset.value as AssetKind, motion)),
  );
document
  .querySelectorAll<HTMLButtonElement>('#motion-switch button')
  .forEach((button) =>
    button.addEventListener('click', () => setMode(assetKind, button.dataset.value as Motion)),
  );
quickPlatformSelect.addEventListener('change', () => {
  clearQuickResults();
  updateQuickPlatformNote();
});
quickFileInput.addEventListener('change', () => {
  clearQuickResults();
  quickGenerateButton.disabled = !quickFileInput.files?.length;
  quickStatus.textContent = quickFileInput.files?.[0]
    ? `${quickFileInput.files[0].name} is ready for automatic versions.`
    : '';
});
quickGenerateButton.addEventListener('click', () => void generateQuickVersions());
byId('quick-cancel').addEventListener('click', () => {
  quickCancelled = true;
  animationEngine.cancel();
  capabilities = undefined;
  quickStatus.textContent = 'Cancelling quick generation…';
});
byId('quick-clear').addEventListener('click', () => clearQuickResults(true));
profileSelect.addEventListener('change', applyProfile);
formatSelect.addEventListener('change', () => {
  if (profile.id === 'custom') profile = customProfile();
});
['custom-width', 'custom-height', 'custom-byte-limit', 'custom-safe-margin'].forEach((id) =>
  byId<HTMLInputElement>(id).addEventListener('change', () => {
    if (
      byId<HTMLInputElement>('lock-aspect').checked &&
      (id === 'custom-width' || id === 'custom-height')
    ) {
      const paired = id === 'custom-width' ? 'custom-height' : 'custom-width';
      byId<HTMLInputElement>(paired).value = byId<HTMLInputElement>(id).value;
    }
    applyProfile();
  }),
);
byId('choose-file').addEventListener('click', () => fileInput.click());
fileInput.addEventListener('change', () => {
  const file = fileInput.files?.[0];
  if (file) void acceptFile(file);
});
dropZone.addEventListener('dragover', (event) => {
  event.preventDefault();
  dropZone.dataset.dragging = 'true';
});
dropZone.addEventListener('dragleave', () => {
  dropZone.dataset.dragging = 'false';
});
dropZone.addEventListener('drop', (event) => {
  event.preventDefault();
  dropZone.dataset.dragging = 'false';
  const file = event.dataTransfer?.files[0];
  if (file) void acceptFile(file);
});
byId('remove-source').addEventListener('click', resetAll);
byId('start-over').addEventListener('click', resetAll);
byId('dismiss-error').addEventListener('click', hideError);
byId('edit-again').addEventListener('click', () => {
  results.hidden = true;
  canvas.focus();
});

byId('fit').addEventListener('click', () => editor.fit());
byId('fill').addEventListener('click', () => editor.fill());
byId('center').addEventListener('click', () => editor.center());
byId('reset').addEventListener('click', () => editor.reset());
byId('undo').addEventListener('click', () => editor.undo());
byId('redo').addEventListener('click', () => editor.redo());
const rangeOutput = (inputId: string, outputId: string, suffix = '') =>
  byId<HTMLInputElement>(inputId).addEventListener('input', (event) => {
    byId(outputId).textContent = `${(event.currentTarget as HTMLInputElement).value}${suffix}`;
  });
rangeOutput('brush-size', 'brush-output', ' px');
rangeOutput('brush-hardness', 'hardness-output', '%');
rangeOutput('padding', 'padding-output', '%');
rangeOutput('tolerance', 'tolerance-output');
rangeOutput('softness', 'softness-output');
byId<HTMLInputElement>('zoom').addEventListener('input', (event) =>
  editor.updateTransform({ scale: (event.currentTarget as HTMLInputElement).valueAsNumber / 100 }),
);
byId<HTMLInputElement>('rotation').addEventListener('input', (event) =>
  editor.updateTransform({ rotation: (event.currentTarget as HTMLInputElement).valueAsNumber }),
);
byId<HTMLInputElement>('padding').addEventListener('input', (event) => {
  const padding = (event.currentTarget as HTMLInputElement).valueAsNumber / 100;
  editor.updateTransform({ padding });
  editor.fit();
});
byId('rotate-left').addEventListener('click', () =>
  editor.updateTransform({ rotation: editor.snapshot.transform.rotation - 90 }),
);
byId('rotate-right').addEventListener('click', () =>
  editor.updateTransform({ rotation: editor.snapshot.transform.rotation + 90 }),
);
byId('flip-x').addEventListener('click', () =>
  editor.updateTransform({ flipX: !editor.snapshot.transform.flipX }),
);
byId('flip-y').addEventListener('click', () =>
  editor.updateTransform({ flipY: !editor.snapshot.transform.flipY }),
);
const refreshGuides = () =>
  editor.setGuides(
    byId<HTMLInputElement>('safe-margin').checked,
    byId<HTMLInputElement>('thirds').checked,
  );
byId<HTMLInputElement>('safe-margin').addEventListener('change', refreshGuides);
byId<HTMLInputElement>('thirds').addEventListener('change', refreshGuides);
document.querySelectorAll<HTMLButtonElement>('#eraser-mode button').forEach((button) =>
  button.addEventListener('click', () => {
    eraserMode = button.dataset.value as MaskMode | 'off';
    setPressed('eraser-mode', eraserMode);
  }),
);
byId('clear-mask').addEventListener('click', () => editor.clearMask());
byId('sample-color').addEventListener('click', () => {
  samplingColor = !samplingColor;
  byId<HTMLButtonElement>('sample-color').setAttribute('aria-pressed', String(samplingColor));
  byId('color-controls').hidden = !samplingColor;
  canvas.style.cursor = samplingColor ? 'crosshair' : '';
});
byId('apply-color').addEventListener('click', () => {
  editor.setColorRemoval(
    editor.snapshot.sampledColor,
    byId<HTMLInputElement>('tolerance').valueAsNumber,
    byId<HTMLInputElement>('softness').valueAsNumber,
  );
  samplingColor = false;
  byId('color-controls').hidden = true;
});
byId('cancel-color').addEventListener('click', () => {
  editor.setColorRemoval(undefined);
  samplingColor = false;
  byId('color-controls').hidden = true;
});
const effectBindings: Array<
  [string, string, (input: HTMLInputElement) => boolean | number | string]
> = [
  ['outline-enabled', 'outlineEnabled', (input) => input.checked],
  ['outline-width', 'outlineWidth', (input) => input.valueAsNumber],
  ['outline-color', 'outlineColor', (input) => input.value],
  ['shadow-enabled', 'shadowEnabled', (input) => input.checked],
  ['shadow-opacity', 'shadowOpacity', (input) => input.valueAsNumber / 100],
  ['shadow-blur', 'shadowBlur', (input) => input.valueAsNumber],
  ['shadow-offset', 'shadowOffset', (input) => input.valueAsNumber],
];
effectBindings.forEach(([id, key, get]) =>
  byId<HTMLInputElement>(id).addEventListener('input', (event) =>
    editor.updateEffects({ [key]: get(event.currentTarget as HTMLInputElement) }),
  ),
);
document
  .querySelectorAll<HTMLButtonElement>('#preview-backgrounds button')
  .forEach((button) =>
    button.addEventListener('click', () =>
      editor.setPreviewBackground(button.dataset.value as PreviewBackground),
    ),
  );

canvas.addEventListener('pointerdown', (event) => {
  if (!editor.loaded || motion === 'animated') return;
  activePointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
  if (activePointers.size === 2) {
    const [a, b] = [...activePointers.values()];
    pinchStart = {
      distance: Math.hypot(a.x - b.x, a.y - b.y),
      scale: editor.snapshot.transform.scale,
    };
    pointerDragging = false;
    canvas.setPointerCapture(event.pointerId);
    return;
  }
  const point = editor.pointFromClient(event.clientX, event.clientY);
  if (!point) return;
  canvas.setPointerCapture(event.pointerId);
  if (samplingColor) {
    const sample = editor.sampleAt(event.clientX, event.clientY);
    if (sample)
      editor.setColorRemoval(
        sample,
        byId<HTMLInputElement>('tolerance').valueAsNumber,
        byId<HTMLInputElement>('softness').valueAsNumber,
        false,
      );
    return;
  }
  if (eraserMode !== 'off')
    editor.beginStroke(
      eraserMode,
      byId<HTMLInputElement>('brush-size').valueAsNumber,
      byId<HTMLInputElement>('brush-hardness').valueAsNumber / 100,
      point,
    );
  else {
    pointerDragging = true;
    lastPointer = { x: event.clientX, y: event.clientY };
  }
});
canvas.addEventListener('pointermove', (event) => {
  if (!editor.loaded) return;
  if (activePointers.has(event.pointerId))
    activePointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
  if (activePointers.size === 2 && pinchStart) {
    const [a, b] = [...activePointers.values()];
    const distance = Math.hypot(a.x - b.x, a.y - b.y);
    editor.updateTransform({
      scale: Math.max(
        0.05,
        Math.min(8, pinchStart.scale * (distance / Math.max(1, pinchStart.distance))),
      ),
    });
    event.preventDefault();
    return;
  }
  if (eraserMode !== 'off' && canvas.hasPointerCapture(event.pointerId)) {
    const point = editor.pointFromClient(event.clientX, event.clientY);
    if (point) editor.continueStroke(point);
  } else if (pointerDragging) {
    const rect = canvas.getBoundingClientRect();
    editor.updateTransform({
      x:
        editor.snapshot.transform.x +
        (event.clientX - lastPointer.x) * (profile.outputWidth / rect.width),
      y:
        editor.snapshot.transform.y +
        (event.clientY - lastPointer.y) * (profile.outputHeight / rect.height),
    });
    lastPointer = { x: event.clientX, y: event.clientY };
    event.preventDefault();
  }
});
canvas.addEventListener('pointerup', (event) => {
  activePointers.delete(event.pointerId);
  if (activePointers.size < 2) pinchStart = undefined;
  pointerDragging = false;
  editor.endStroke();
});
canvas.addEventListener('pointercancel', (event) => {
  activePointers.delete(event.pointerId);
  pinchStart = undefined;
  pointerDragging = false;
  editor.cancelStroke();
});
canvas.addEventListener(
  'wheel',
  (event) => {
    if (!editor.loaded) return;
    event.preventDefault();
    editor.updateTransform({
      scale: Math.max(
        0.05,
        Math.min(8, editor.snapshot.transform.scale * (event.deltaY > 0 ? 0.94 : 1.06)),
      ),
    });
  },
  { passive: false },
);
canvas.addEventListener('keydown', (event) => {
  if (!editor.loaded) return;
  const amount = event.shiftKey ? 10 : 1;
  const transform = editor.snapshot.transform;
  if (event.key === 'ArrowLeft') editor.updateTransform({ x: transform.x - amount });
  else if (event.key === 'ArrowRight') editor.updateTransform({ x: transform.x + amount });
  else if (event.key === 'ArrowUp') editor.updateTransform({ y: transform.y - amount });
  else if (event.key === 'ArrowDown') editor.updateTransform({ y: transform.y + amount });
  else if (event.key === '+' || event.key === '=')
    editor.updateTransform({ scale: transform.scale * 1.05 });
  else if (event.key === '-') editor.updateTransform({ scale: transform.scale * 0.95 });
  else if (event.key === 'Escape') {
    editor.cancelStroke();
    samplingColor = false;
  } else return;
  event.preventDefault();
});
editor.onChange(updateCanvasDescription);

byId('prepare-engine').addEventListener('click', () => void prepareEngine());
exportButton.addEventListener('click', () => void exportAsset());
byId('cancel-processing').addEventListener('click', () => {
  processingController?.abort();
  animationEngine.cancel();
  store.force('cancelled');
  statusLine.textContent = 'Processing cancelled. You can try again.';
});
addEventListener('pagehide', () => {
  urls.revokeAll();
  animationEngine.cancel();
});
void supportsWebP()
  .then((supported) => {
    if (!supported)
      document
        .querySelectorAll<HTMLOptionElement>('option[value="image/webp"]')
        .forEach((option) => {
          option.disabled = true;
        });
  })
  .catch(() => undefined);
setMode(assetKind, (localStorage.getItem('sticker-last-motion') as Motion) || 'static');
updateQuickPlatformNote();
