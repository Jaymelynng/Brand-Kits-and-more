import type { GymElement } from '@/hooks/useGyms';

export const assetGroups: Record<string,string> = {
  icon: 'Gym icons', shape: 'Shapes', social: 'Social icons', contact: 'Contact',
  banner: 'Banners', divider: 'Dividers', animation: 'Animations', background: 'Backgrounds',
  other: 'Other',
};

export const groupTitle = (type:string) => assetGroups[type] || type.replace(/[_-]/g, ' ').replace(/^./, c => c.toUpperCase());

// The kit preview runs on localhost. Shared links must still open outside it.
export function assetLink(path: string) {
  return new URL(path, 'https://brandkits.mygymtools.com').href;
}

// Contact icons have two prepared PNG companions in the published kit.
export function contactPngs(item: GymElement) {
  if (!/^\/brand-elements\/([A-Z0-9_-]+)\/\1_contact-(phone|email|maps|address)\.svg$/.test(item.svg_data)) return [];
  return [240,1024].map(width => ({
    ...item, svg_data:item.svg_data.replace(/\.svg$/, '-' + width + '.png'),
    display_name:(item.display_name || 'Contact')+'-'+width,
  }));
}

export function collections(elements: GymElement[]) {
  const buckets = new Map<string, GymElement[]>();
  for (const item of elements) {
    const type = item.element_type;
    if (!buckets.has(type)) buckets.set(type, []);
    buckets.get(type)!.push(item);
  }
  return [...new Set([...Object.keys(assetGroups), ...buckets.keys()])]
    .filter(type => buckets.has(type))
    .map(type => ({type, items: buckets.get(type)!}));
}

export function matchesAsset(item: GymElement, query: string) {
  const text = [item.display_name, groupTitle(item.element_type), item.element_type].join(' ').toLowerCase();
  return query.trim().toLowerCase().split(/\s+/).every(term => text.includes(term));
}

// Only shorten captions on the contact sheet. The full name stays on the
// original, search, hover, screen reader, preview, and download.
export function assetCaption(item: GymElement) {
  return (item.display_name || groupTitle(item.element_type))
    .replace(/ · Animated$/i, '').replace(/^Level Pass · /i, '')
    .replace(/^Wave · /i, '').replace(/ \(\d+ \+ gold\)/i, '')
    .replace(/^Social photo frame$/i,'Photo frame')
    .replace(/^Hero and top ribbon$/i, 'Top ribbon')
    .replace(/^Bottom and corner star$/i,'Bottom ribbon');
}

export function toggleAssets(ids: Set<string>, items: GymElement[]) {
  const next = new Set(ids);
  const remove = items.every(item => ids.has(item.id));
  for (const item of items) {
    if (remove) next.delete(item.id);
    else next.add(item.id);
  }
  return next;
}
