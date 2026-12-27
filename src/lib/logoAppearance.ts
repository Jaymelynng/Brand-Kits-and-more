import type { CSSProperties } from 'react';
import type { GymWithColors as Gym } from '@/hooks/useGyms';
import { contrast, luminance, shade, tint } from './shade';
import { PRIMARY, type Artwork } from './logoStudio';

export type Vars = CSSProperties & Record<string, string | number>;
export function named({ gym, logo, title }: Artwork) {
  // Some upload names are GUIDs or old export sizes that disagree with the file.
  // Keep them for downloads. Surface a factual label instead of an invented name.
  if (/^[\da-f]{8}[- ]/i.test(title) || /^(?:logos?|image|img)[ .·_\d()x×-]*$/i.test(title)) {
    return (logo.is_main_logo ? 'Display logo' : logo.variant === PRIMARY ? 'Primary logo' : 'Logo') +
      (logo.width && logo.height ? ' · ' + (logo.width === logo.height ? 'Square' : logo.width > logo.height ? 'Landscape' : 'Portrait') : '');
  }
  const name = title.toLowerCase().startsWith(gym.name.toLowerCase() + ' · ') ? title.slice(gym.name.length + 3) : title;
  return name.replace(/^[A-Z]{2,4} v\d+ /i, '').replace(/ · Transparent$/i, '').replace(/^./, c=>c.toUpperCase());
}
export const inkOn = (bg: string) => contrast(bg, '#080e15') >= 4.5 ? '#080e15' : '#ffffff';

export function theme(gym: Gym) {
  const palette = [...new Set(gym.colors.map(c => c.color_hex).filter(Boolean))];
  const base = palette[0] || '#182335';
  const deep = [...palette].sort((a, b) => luminance(a) - luminance(b))[0] || base;
  const ink = luminance(deep) > .105 ? shade(deep, .54) : deep;
  const accent = palette.find(color => contrast(color, ink) >= 3 && luminance(color) < .86)
    || (contrast(base, ink) > 3 ? base : tint(base, .52));
  const stripe = palette.find(color => color !== accent && contrast(color, ink) >= 2) || tint(base, .72);
  return { palette, ink, accent, vars: {
    '--lw-ink': ink, '--lw-dark': shade(ink, .51), '--lw-accent': accent, '--lw-type': inkOn(accent),
    '--lw-band': stripe, '--lw-frame': base, '--lw-frame-type': inkOn(base),
  } as Vars };
}
