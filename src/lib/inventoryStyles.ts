import type { InventoryItem } from './inventory';

/** Style membership is the saved treatment field. Never infer it from a filename. */
export const UNASSIGNED_STYLE = '__unassigned_style__';
export const inventoryStyleKey = (item: InventoryItem) => item.treatment || UNASSIGNED_STYLE;
export const inventoryStyleLabel = (key: string) => key === UNASSIGNED_STYLE ? 'Unassigned style' : key.replace(/^\d{2}\s+/, '');
export const inventoryLogoActive = (item: InventoryItem) => !['Retired', 'Needs review'].includes(item.group);
export type StyleGroup = { key: string; label: string; items: InventoryItem[]; activeGymIds: Set<string> };

export function groupInventoryStyles(items: InventoryItem[]): StyleGroup[] {
  const groups = new Map<string, InventoryItem[]>();
  for (const item of items) {
    if (item.kind !== 'Logos') continue;
    const key = inventoryStyleKey(item);
    groups.set(key, [...(groups.get(key) || []), item]);
  }
  return [...groups].map(([key, rows]) => ({ key, label: inventoryStyleLabel(key), items: rows,
    activeGymIds: new Set(rows.filter(inventoryLogoActive).flatMap(i => i.gymIds)),
  })).sort((a, b) => a.key === UNASSIGNED_STYLE ? 1 : b.key === UNASSIGNED_STYLE ? -1 : a.key.localeCompare(b.key));
}

export function styleCell(group: StyleGroup, gymId: string) {
  const items = group.items.filter(i => i.allGyms || i.gymIds.includes(gymId));
  const active = items.filter(inventoryLogoActive);
  return { items, active, archived: items.filter(i => !inventoryLogoActive(i)), state: active.length ? 'active' : items.length ? 'archived' : 'unassigned' };
}

export function toggleInventoryBatch(selected: Set<string>, items: InventoryItem[]) {
  const next = new Set(selected), remove = items.length > 0 && items.every(i => next.has(i.key));
  items.forEach(i => remove ? next.delete(i.key) : next.add(i.key));
  return next;
}

export function styleCoverageCsv(groups: StyleGroup[], gyms: { id: string; code: string }[]) {
  const rows = [['Style', ...gyms.map(g => g.code)], ...groups.map(group => [group.label, ...gyms.map(g => {
    const cell = styleCell(group, g.id);
    return `${cell.active.length} active; ${cell.archived.length} retired/review`;
  })])];
  return rows.map(row => row.map(value => {
    const safe = /^[\s]*[=+@-]/.test(String(value)) ? `'${value}` : String(value);
    return `"${safe.replace(/"/g, '""')}"`;
  }).join(',')).join('\r\n');
}
