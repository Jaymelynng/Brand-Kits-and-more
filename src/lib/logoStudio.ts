import type { GymWithColors, GymLogo } from '@/hooks/useGyms';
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

export function activeArtwork(gym: GymWithColors): Artwork[] {
  const rows = gym.logos.filter(isActiveLogo);
  const titles = logoTitles(gym.code, rows);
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
    item.terms += ' ' + [logo.filename, logo.treatment, logo.category, logo.variant, logo.colorway,
      ...(logo.tags || []), format, titles.get(logo.id)].filter(Boolean).join(' ').toLowerCase();
    index.set(key, item);
  }
  return [...index.values()];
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
