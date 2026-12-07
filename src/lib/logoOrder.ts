import type { GymLogo } from '@/hooks/useGyms';

export const isActiveLogo = (logo: GymLogo) =>
  logo.variant !== 'Retired' && logo.variant !== 'Needs review';

// Keep the saved Retired key: existing access rules and downloads use it.
export const logoCategoryLabel = (name: string | null | undefined) =>
  name === 'Retired' ? 'Retired / Inactive' : name || 'Uncategorized';

/** All logos is active only; the archive opens only as an explicit admin view. */
export function logosForGallery(logos: GymLogo[], categories: string[], isAdmin: boolean): GymLogo[] {
  const archive = isAdmin && categories.length === 1 && categories[0] === 'Retired';
  return logos.filter(logo => {
    if (archive) return logo.variant === 'Retired';
    if (isAdmin && categories.length === 1 && categories[0] === 'Needs review') return logo.variant === 'Needs review';
    return isActiveLogo(logo) && (!categories.length || categories.includes(logo.variant || 'Uncategorized'));
  });
}

export const compareLogoOrder = (a: GymLogo, b: GymLogo) =>
  (a.sort_order ?? Number.MAX_SAFE_INTEGER) - (b.sort_order ?? Number.MAX_SAFE_INTEGER)
  || (a.created_at || '').localeCompare(b.created_at || '')
  || a.id.localeCompare(b.id);

/** Reordering a filtered category changes its slots, not other categories. */
export function mergeLogoOrder(all: GymLogo[], reordered: GymLogo[]): string[] {
  const ids = new Set(reordered.map(logo => logo.id));
  let next = 0;
  return all.map(logo => ids.has(logo.id) ? reordered[next++].id : logo.id);
}
