export interface LogoFileFacts {
  format: string;
  width?: number;
  height?: number;
  bytes?: number;
}

/** Read actual file signatures and dimensions, independently of names or saved categories. */
export function parseLogoHeader(data: Uint8Array): LogoFileFacts {
  const text = new TextDecoder().decode(data.slice(0, 1024));
  const signature = String.fromCharCode(...data.slice(0, 32));
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
  if (data.length >= 24 && signature.startsWith('\x89PNG\r\n\x1a\n')) {
    return { format: 'PNG', width: view.getUint32(16), height: view.getUint32(20) };
  }
  if (data.length >= 10 && /^GIF8[79]a/.test(text)) {
    return { format: 'GIF', width: view.getUint16(6, true), height: view.getUint16(8, true) };
  }
  if (data.length >= 12 && signature.startsWith('RIFF') && signature.slice(8, 12) === 'WEBP') {
    const chunk = signature.slice(12, 16);
    const u24 = (at: number) => data[at] | data[at + 1] << 8 | data[at + 2] << 16;
    if (chunk === 'VP8X' && data.length >= 30) return { format: 'WebP', width: u24(24) + 1, height: u24(27) + 1 };
    if (chunk === 'VP8 ' && data.length >= 30) return { format: 'WebP', width: view.getUint16(26, true) & 0x3fff, height: view.getUint16(28, true) & 0x3fff };
    if (chunk === 'VP8L' && data.length >= 25 && data[20] === 0x2f) {
      const bits = view.getUint32(21, true);
      return { format: 'WebP', width: (bits & 0x3fff) + 1, height: (bits >>> 14 & 0x3fff) + 1 };
    }
    return { format: 'WebP' };
  }
  if (data[0] === 255 && data[1] === 216) {
    let at = 2;
    while (at + 3 < data.length) {
      if (data[at++] !== 255) break;
      while (data[at] === 255) at++;
      const marker = data[at++];
      if (marker === 0xda || marker === 0xd9) break;
      if (marker === 0x01 || marker >= 0xd0 && marker <= 0xd7) continue;
      if (at + 2 > data.length) break;
      const length = view.getUint16(at);
      if (length < 2 || at + length > data.length) break;
      if ([0xc0, 0xc1, 0xc2, 0xc3, 0xc5, 0xc6, 0xc7, 0xc9, 0xca, 0xcb, 0xcd, 0xce, 0xcf].includes(marker) && length >= 7) {
        return { format: 'JPG', width: view.getUint16(at + 5), height: view.getUint16(at + 3) };
      }
      at += length;
    }
    return { format: 'JPG' };
  }
  if (/^\s*(?:<\?xml[^>]*>\s*)?(?:<!--[^]*?-->\s*)?(?:<!DOCTYPE svg[^>]*>\s*)?<svg[\s>]/i.test(text)) return { format: 'SVG' };
  if (signature.slice(4, 8) === 'ftyp') return { format: /avif|avis/.test(signature.slice(8, 32)) ? 'AVIF' : 'MP4' };
  if (data[0] === 26 && data[1] === 69 && data[2] === 223 && data[3] === 163) return { format: 'WebM' };
  if (text.startsWith('%PDF-')) return { format: 'PDF' };
  throw new Error('The original file details could not be read.');
}

async function decodeDimensions(url: string, video: boolean, signal: AbortSignal): Promise<{ width: number; height: number }> {
  return new Promise((resolve, reject) => {
    const media = video ? document.createElement('video') : new Image();
    const finish = (error?: Error) => {
      clearTimeout(timer); signal.removeEventListener('abort', abort);
      media.onload = null; media.onerror = null; media.onloadedmetadata = null;
      const width = media instanceof HTMLVideoElement ? media.videoWidth : media.naturalWidth;
      const height = media instanceof HTMLVideoElement ? media.videoHeight : media.naturalHeight;
      media.removeAttribute('src');
      if (media instanceof HTMLVideoElement) media.load();
      if (error || !width || !height) reject(error || new Error('Dimensions unavailable.'));
      else resolve({ width, height });
    };
    const abort = () => finish(new Error('File check cancelled.'));
    const timer = setTimeout(() => finish(new Error('File check timed out.')), 12000);
    signal.addEventListener('abort', abort, { once: true });
    media.onerror = () => finish(new Error('Dimensions unavailable.'));
    if (video) { (media as HTMLVideoElement).preload = 'metadata'; media.onloadedmetadata = () => finish(); }
    else media.onload = () => finish();
    if (signal.aborted) abort(); else media.src = url;
  });
}

/** Visible cards read a bounded header; a full-resolution image is never generated here. */
export async function readLogoFileFacts(url: string, signal: AbortSignal): Promise<LogoFileFacts> {
  const requestSignal = AbortSignal.any([signal, AbortSignal.timeout(20000)]);
  const response = await fetch(url, { headers: { Range: 'bytes=0-262143' }, signal: requestSignal });
  if (!response.ok) throw new Error('The original file details could not be loaded.');
  const reader = response.body?.getReader();
  if (!reader) throw new Error('The original file could not be read.');
  const chunks: Uint8Array[] = []; let length = 0;
  try {
    while (length < 262144) {
      const { done, value } = await reader.read();
      if (done) break;
      const part = value.subarray(0, 262144 - length); chunks.push(part); length += part.length;
    }
  } finally { await reader.cancel(); }
  const bytes = new Uint8Array(length); let at = 0;
  for (const chunk of chunks) { bytes.set(chunk, at); at += chunk.length; }
  const facts = parseLogoHeader(bytes);
  const size = response.status === 206 ? response.headers.get('Content-Range')?.split('/')[1] : response.headers.get('Content-Length');
  if (size && /^\d+$/.test(size)) facts.bytes = Number(size);
  if (!facts.width && !['SVG', 'PDF'].includes(facts.format)) {
    Object.assign(facts, await decodeDimensions(url, ['MP4', 'WebM'].includes(facts.format), requestSignal));
  }
  return facts;
}

export function logoFileSummary(facts: LogoFileFacts): string {
  return [facts.format, facts.width && facts.height ? `${facts.width} × ${facts.height} px` : null,
    facts.bytes ? facts.bytes >= 1048576 ? `${(facts.bytes / 1048576).toFixed(1)} MB` : `${Math.ceil(facts.bytes / 1024)} KB` : null,
  ].filter(Boolean).join(' · ');
}
