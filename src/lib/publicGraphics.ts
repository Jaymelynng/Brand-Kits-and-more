import type { GymElement, GymWithColors } from '@/hooks/useGyms';

const essentials = ['Vault', 'Bars', 'Beam', 'Floor', 'Facebook', 'Instagram', 'Messenger', 'YouTube', 'TikTok',
  'Phone', 'Email', 'Maps', 'Address'];
export function graphicRank(element: GymElement) {
  const index = essentials.indexOf(element.display_name ?? '');
  return index < 0 ? essentials.length : index;
}

/** Shared by visitor profiles and refreshed kit exports. Keep the saved inventory intact. */
export function publicGraphics(elements: readonly GymElement[]) {
  return elements.filter(element => element.is_public ?? (element.element_type.trim().toLowerCase() !== 'divider'
    && !!(element.display_name?.trim() || !/\/gym-logos\/[\da-f-]+-banner-0\.\d+\.(png|gif)$/i.test(element.svg_data))))
    .sort((a, b) => graphicRank(a) - graphicRank(b));
}

export function socialDestination(gym: Pick<GymWithColors, 'facebook_url' | 'instagram_url'>, name?: string | null) {
  if (!name || !['Facebook', 'Instagram', 'Messenger'].includes(name)) return;
  const platform = name === 'Instagram' ? 'instagram' : 'facebook';
  const source = platform === 'instagram' ? gym.instagram_url : gym.facebook_url;
  if (!source) return;
  try {
    const url = new URL(source);
    if (url.protocol !== 'https:' || url.username || url.password || url.port
      || ![platform + '.com', 'www.' + platform + '.com'].includes(url.hostname)) return;
    const handle = url.pathname.replace(/^\/|\/$/g, '');
    const id = handle === 'profile.php' ? url.searchParams.get('id') : handle;
    if (!id || !/^[a-z\d_.]+$/i.test(id) || (handle === 'profile.php' && !/^\d+$/.test(id))) return;
    return name === 'Messenger' ? 'https://m.me/' + id : url.href;
  } catch { return; }
}
