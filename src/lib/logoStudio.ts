import type { GymWithColors, GymLogo } from '@/hooks/useGyms';
import type { BrandPresentation } from './brandExamples';
import { isActiveLogo } from './logoOrder';
import { logoTitles } from './logoGallery';

export type Artwork = {
  key: string;
  gym: GymWithColors;
  logo: GymLogo;
  title: string;
  groups: string[];
  tags: string[];
  terms: string;
  format: string;
};

export const ALL = 'All logos';
export const PRIMARY = 'Primary logos';
export const FAVORITES = 'Favorites';
export const EMAIL = 'Email logos';
export const EMAIL_TAG = 'Email size';

// Fit the largest readable set of thumbnails into the space left by the kit
// navigation. Allow vertical scrolling if a small screen can't fit every row.
export function logoColumns(count: number, width: number, height: number, gap: number) {
  const limit = Math.min(count, Math.floor((width + gap) / (48 + gap)));
  let best = 1, bestSize = 0;
  for (let cols = 1; cols <= limit; cols++) {
    const rows = Math.ceil(count / cols);
    const cellWidth = (width + gap) / cols - gap;
    const cellHeight = (height + gap) / rows - gap;
    // Most artwork ranges from a circle to a wide wordmark.
    const size = Math.min(cellWidth / 1.52, cellHeight) + (cellHeight >= 44 ? 44 : 0);
    if (size > bestSize) { bestSize = size; best = cols; }
  }
  return best;
}

// Keep the saved order within each collection. A shared file appears only
// once, at its first category in the library rather than its upload date.
export function byCollection(artwork: Artwork[], groups: string[]) {
  const categories = groups.filter(group => group !== EMAIL);
  const rank = (a: Artwork) => {
    const index = categories.findIndex(group => a.groups.includes(group));
    return index === -1 ? categories.length : index;
  };
  return [...artwork].sort((a, b) => rank(a) - rank(b));
}

export function activeArtwork(gym: GymWithColors, presentation?: BrandPresentation): Artwork[] {
  const rows = gym.logos.filter(isActiveLogo);
  const titles = logoTitles(gym.code, rows, presentation);
  const index = new Map<string, Artwork>();
  for (const logo of rows) {
    // The same hosted original can be filed under multiple gallery entries.
    // Scope its identity to the gym, even if two locations use the same file.
    const key = gym.id + '|' + logo.file_url;
    const format = (logo.file_url.split(/[?#]/)[0].match(/\.([a-z0-9]+)$/i)?.[1]
      || logo.filename.split('.').pop() || '').toUpperCase().replace(/^JPEG$/, 'JPG');
    const item: Artwork = index.get(key) || {
      key, gym, logo, format, title: titles.get(logo.id) || logo.filename, tags: [], groups: [], terms: '',
    };
    item.groups.push(logo.variant || 'Uncategorized');
    item.tags = [...new Set([...item.tags, ...(logo.tags || [])])];
    item.terms += ' ' + [gym.code, gym.name, logo.filename, logo.treatment, logo.category, logo.variant, logo.colorway,
      ...(logo.tags || []), format, titles.get(logo.id)].filter(Boolean).join(' ').toLowerCase();
    index.set(key, item);
  }
  // Email size is a saved tag. Keep each original in its own category as well.
  const artwork = [...index.values()];
  for (const item of artwork) {
    if (item.tags.includes(EMAIL_TAG) && !item.groups.includes(EMAIL)) item.groups.push(EMAIL);
  }
  return artwork;
}

export function inGroup(item: Artwork, group: string, favorites: string[]) {
  return group === ALL || (group === FAVORITES ? favorites.includes(item.key) : item.groups.includes(group));
}

export const quickFilters: Record<string, (item: Artwork) => boolean> = {
  Transparent: a => a.logo.has_alpha ?? a.tags.includes('Transparent'),
  'Solid background': a => a.logo.has_alpha === false || (a.logo.has_alpha == null && a.tags.includes('Solid background')),
  Wide: a => a.tags.includes('Wide'),
  Circle: a => a.tags.includes('Circle'),
  'Textured & raised': a => /\b(raised|textured)\b/.test(a.terms),
  Glow: a => a.tags.includes('Glow'),
};

export function matchesArt(a: Artwork, search: string, filter: string) {
  return (!filter || quickFilters[filter]?.(a)) &&
    search.trim().toLowerCase().split(/\s+/).every(word => a.terms.includes(word));
}

// Visual families are for browsing only. Keep the original tags and filing
// intact, including a file used by both Primary and Variations.
export function artworkFamily(a: Artwork) {
  if (a.format === 'SVG' || a.groups.includes('Vector logos')) return 'Vectors';
  if (a.groups.some(g => g === 'Animation' || g === 'Themed')) return 'Themes & motion';
  const name = a.title.toLowerCase().replace(/[_-]/g, ' ');
  if (/\b(raised|layered|textured|3d|tile|chrome)\b/.test(name)) return 'Raised & layered';
  if (/\b(athletic|condensed|lettering|brush|horizontal|navy on orange|orange on navy|orange on white)\b/.test(name)) return 'Lettering';
  if (/\b(circle|ring|round|badge)\b/.test(name) || a.tags.includes('Circle')) return 'Circles & rings';
  if (/\b(shadow|glow|sticker|die cut)\b/.test(name)) return 'Glow & shadow';
  if (/\b(frame|outline|edge|line|underline|border)\b/.test(name)) return 'Frames & lines';
  if (/\b(pill|capsule|squircle|tombstone|card)\b/.test(name)) return 'Cards & shapes';
  if (/\b(backdrop|background|warm white)\b/.test(name)) return 'Backdrops';
  if (/\btransparent\b/.test(name)) return 'Transparent';
  return 'Other designs';
}

export function styleShelves(items: Artwork[]) {
  const shelves = new Map<string, Artwork[]>();
  for (const a of items) {
    const family = artworkFamily(a);
    if (!shelves.has(family)) shelves.set(family, []);
    shelves.get(family)!.push(a);
  }
  return [...shelves].map(([name, files]) => ({name, files}))
    .sort((a,b) => a.name.localeCompare(b.name));
}

export function toggleArtwork(keys: string[], items: Artwork[]) {
  const change = new Set(items.map(a => a.key));
  const selected = new Set(keys);
  return items.every(a => selected.has(a.key))
    ? keys.filter(key => !change.has(key))
    : [...new Set([...keys, ...change])];
}

export function stepArt(items: Artwork[], key: string, delta: number) {
  return items[(Math.max(0, items.findIndex(a => a.key === key)) + items.length + delta) % items.length];
}

export type OutputSize = { width: number; height: number; padding: number };
export type Output = OutputSize & { fill: string; format: 'PNG' | 'JPEG'; align: 'Left' | 'Center' | 'Right' };

export const sizes: Record<string, OutputSize> = {
  'Email header': { width: 1200, height: 400, padding: 24 },
  'Social square': { width: 1080, height: 1080, padding: 64 },
  'Flyer logo': { width: 1500, height: 900, padding: 30 },
  'Website header': { width: 800, height: 240, padding: 16 },
};

export function validation(s: OutputSize) {
  if (![s.width, s.height].every(n => Number.isInteger(n) && n > 0 && n <= 4096))
    return 'Enter a width and height between 1 and 4096 pixels.';
  if (!Number.isInteger(s.padding) || s.padding < 0 || s.padding * 2 >= Math.min(s.width, s.height))
    return 'Leave space for the logo. Reduce the padding.';
  return '';
}

export function placement(s: Output, width: number, height: number) {
  const scale = Math.min((s.width - s.padding * 2) / width, (s.height - s.padding * 2) / height);
  const w = width * scale, h = height * scale;
  const x = s.align === 'Left' ? s.padding : s.align === 'Right' ? s.width - w - s.padding : (s.width - w) / 2;
  return { x, y: (s.height - h) / 2, w, h, scale };
}
