import type { GymElement } from '@/hooks/useGyms';
import { fetchAssetFile, inspectAsset } from './assetFiles';

export const elementTypes = ['divider', 'banner', 'animation', 'shape', 'background', 'icon', 'social', 'contact', 'other'];

export const elementTypeLabel = (type: string) => type === 'social' ? 'Social icons' : type === 'contact' ? 'Contact icons' : type;

/** Name the saved collection by its contents, without promising absent asset types. */
export function elementCollectionName(elements: readonly Pick<GymElement, 'element_type'>[], plural = true) {
  const types = [...new Set(elements.map(element => element.element_type))];
  const names: Record<string, string> = { divider: 'Divider', banner: 'Banner', animation: 'Animation', shape: 'Shape', background: 'Background', icon: 'Icon', social: 'Social icon', contact: 'Contact icon' };
  const name = types.length === 1 ? names[types[0]] || 'Graphic' : 'Graphic';
  return plural ? `${name}s` : name;
}

export const isInlineSvg = (value: string) => /^\s*</.test(value) && /<svg(?:\s|>)/i.test(value);

export function elementSource(element: GymElement) {
  return isInlineSvg(element.svg_data)
    ? `data:image/svg+xml;charset=utf-8,${encodeURIComponent(element.svg_data)}`
    : element.svg_data;
}

/** Only the bundled artwork has hand-supplied PNGs. A category change or rename can't invent files. */
export function contactFiles(element: Pick<GymElement, 'svg_data'>) {
  const url = element.svg_data;
  if (!/^\/brand-elements\/([A-Z0-9_-]+)\/\1_contact-(phone|email|maps|address)\.svg$/.test(url)) return;
  const file = (src: string, label: string, detail: string) => ({
    url: src, name: src.slice(src.lastIndexOf('/') + 1), label, detail,
  });
  const stem = url.slice(0, -4);
  return {
    pngs: [file(stem + '-240.png', 'Email PNG', '240 px'), file(stem + '-1024.png', 'Large PNG', '1024 px')],
    original: file(url, 'SVG', 'Vector'),
  };
}

export function elementFilename(element: GymElement) {
  const contact = contactFiles(element);
  if (contact) return contact.original.name;
  const extension = isInlineSvg(element.svg_data) ? 'svg'
    : new URL(element.svg_data, window.location.origin).pathname.match(/\.([a-z0-9]+)$/i)?.[1] || 'png';
  const name = [...(element.display_name || element.element_type)].filter(c => c.charCodeAt(0) >= 32).join('').replace(/\.[a-z0-9]+$/i, '')
    .replace(/[<>:"/\\|?*]/g, '-').replace(/^\.+|[. ]+$/g, '').trim().slice(0, 150) || 'graphic';
  return `${name}.${extension}`;
}

export async function loadElementFile(element: GymElement) {
  if (isInlineSvg(element.svg_data)) return new Blob([element.svg_data], { type: 'image/svg+xml' });
  const contact = contactFiles(element);
  if (contact) return fetchAssetFile(contact.original.url, contact.original.name);
  const response = await fetch(element.svg_data, { signal: AbortSignal.timeout(25000) });
  if (!response.ok) throw new Error(`Could not download ${element.display_name || element.element_type} (HTTP ${response.status}).`);
  const blob = await response.blob();
  if (!blob.size || !blob.type.startsWith('image/')) throw new Error(`${element.display_name || element.element_type} did not return an image.`);
  return blob;
}

/** Email-friendly PNG companion, rendered from the exact SVG on a clear canvas. */
export async function elementPng(blob: Blob): Promise<Blob> {
  if (blob.type !== 'image/svg+xml') throw new Error('PNG conversion requires an SVG original.');
  const info = await inspectAsset(blob);
  return (await fetch(info.preview)).blob();
}

/** The gallery ZIP and complete kit must ship the same files as the individual downloads. */
export async function graphicCompanions(element: GymElement, originalName: string, blob: Blob, preview?: string) {
  const contact = contactFiles(element);
  if (contact) return Promise.all(contact.pngs.map(async ({ url, name }) => {
    const png = await fetchAssetFile(url, name);
    if (png.type !== 'image/png') throw new Error('Expected a PNG for ' + name);
    return { name, blob: png };
  }));
  return [{ name: originalName.replace(/\.svg$/i, '.png'), blob: preview ? await (await fetch(preview)).blob() : await elementPng(blob) }];
}
