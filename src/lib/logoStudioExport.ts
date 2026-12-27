import { assetFilename, fetchAssetFile, safeFilename, saveDownload, uniqueAssetPath } from './assetFiles';
import { type Artwork, type Output, placement, validation } from './logoStudio';

export type Prepared = { item: Artwork; blob: Blob; filename: string; enlarged?: boolean };

export const originalOnly = (a: Artwork) => a.groups.includes('Animation') || !['PNG', 'JPG', 'SVG', 'WEBP'].includes(a.format);

async function originalFile(item: Artwork, signal: AbortSignal): Promise<Prepared> {
  const blob = await fetchAssetFile(item.logo.file_url, item.logo.filename, signal);
  return { item, blob, filename: assetFilename(item.logo.filename, blob) };
}

export async function prepareCopy(item: Artwork, s: Output, signal: AbortSignal): Promise<Prepared> {
  const reason = validation(s);
  if (reason) throw new Error(reason);
  const { blob } = await originalFile(item, signal);
  if (originalOnly(item) || !['image/jpeg', 'image/png', 'image/svg+xml', 'image/webp'].includes(blob.type))
    throw new Error('Keep this file in its original format.');
  // Refuse animated PNGs and WebPs instead of exporting an arbitrary frame.
  if (blob.type === 'image/png' || blob.type === 'image/webp') {
    const bytes = new DataView(await blob.arrayBuffer());
    const png = blob.type === 'image/png';
    for (let i = png ? 8 : 12; i + 8 <= bytes.byteLength;) {
      const tag = bytes.getUint32(i + (png ? 4 : 0));
      if (tag === 0x6163544c || tag === 0x414e494d) throw new Error('Download the original to keep the animation.');
      if (png && tag === 0x49444154) break;
      const size = bytes.getUint32(i + (png ? 0 : 4), !png);
      i += size + (png ? 12 : 8 + size % 2);
    }
  }
  const img = new Image();
  const url = URL.createObjectURL(blob);
  const canvas = document.createElement('canvas');
  try {
    img.src = url;
    await img.decode();
    signal.throwIfAborted();
    const box = placement(s, img.naturalWidth, img.naturalHeight);
    canvas.width = s.width;
    canvas.height = s.height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Image export is unavailable in this browser.');
    if (s.fill || s.format === 'JPEG') {
      ctx.fillStyle = s.fill || '#ffffff';
      ctx.fillRect(0, 0, s.width, s.height);
    }
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, box.x, box.y, box.w, box.h);
    const output = await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob(b => b ? resolve(b) : reject(new Error('Try a smaller output size.')), 'image/' + s.format.toLowerCase(), 0.92));
    const stem = item.logo.filename.replace(/\.[^.]+$/, '').slice(0, 123);
    const filename = assetFilename(stem + '-' + s.width + 'x' + s.height, output);
    return { item, blob: output, filename, enlarged: box.scale > 1.001 && blob.type !== 'image/svg+xml' };
  } finally {
    URL.revokeObjectURL(url);
    canvas.width = canvas.height = 0;
  }
}

/** Pack the actual proof files. Leave the original files, filenames and URLs untouched. */
export async function saveFiles(files: Prepared[], signal: AbortSignal, label: string) {
  signal.throwIfAborted();
  if (files.length === 1) {
    saveDownload(files[0].blob, files[0].filename);
    return;
  }
  if (!files.length) throw new Error('Select a logo first.');
  const { default: JSZip } = await import('jszip');
  const zip = new JSZip(), used = new Set<string>();
  for (const f of files) zip.file(uniqueAssetPath(safeFilename(f.item.gym.code) + '/' + f.filename, used), f.blob);
  const blob = await zip.generateAsync({ type: 'blob' });
  signal.throwIfAborted();
  saveDownload(blob, label + '.zip');
}

export async function downloadOriginals(items: Artwork[], signal: AbortSignal, progress: (n: number) => void) {
  const files: Prepared[] = [];
  for (let i = 0; i < items.length; i += 3) {
    signal.throwIfAborted();
    files.push(...await Promise.all(items.slice(i, i + 3).map(item => originalFile(item, signal))));
    progress(files.length);
  }
  await saveFiles(files, signal, 'Original logos');
}
