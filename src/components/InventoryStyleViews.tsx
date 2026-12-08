import { CheckSquare, Eye, Pencil, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { InventoryItem } from '@/lib/inventory';
import { inventoryLogoActive, styleCell, UNASSIGNED_STYLE, type StyleGroup } from '@/lib/inventoryStyles';
import { LogoMedia } from './LogoMedia';

type Gym = { id: string; code: string; name: string };
type Props = {
  groups: StyleGroup[]; gyms: Gym[]; selected: Set<string>; busy: boolean;
  surface?: string;
  onSelect: (items: InventoryItem[]) => void;
  onOpen: (group: StyleGroup, gym?: Gym) => void;
  onAssign: (key: string) => void;
};

function BatchCheckbox({ items, selected, label, onSelect, busy }: { items: InventoryItem[]; selected: Set<string>; label: string; onSelect: Props['onSelect']; busy: boolean }) {
  const ref = useRef<HTMLInputElement>(null);
  const count = items.filter(i => selected.has(i.key)).length;
  useEffect(() => { if (ref.current) ref.current.indeterminate = count > 0 && count < items.length; }, [count, items.length]);
  return <input ref={ref} type="checkbox" aria-label={label} checked={items.length > 0 && count === items.length} disabled={busy || !items.length} onChange={() => onSelect(items)} />;
}

function StyleSample({ item, surface }: { item: InventoryItem; surface: string }) {
  const [dark, setDark] = useState(false);
  return <span><span className="inventory-style-artwork" style={{ backgroundColor: surface === 'Dark' || (surface === 'Auto' && dark) ? '#172433' : surface === 'Light' ? '#fff' : '#dbe3ea' }}><LogoMedia url={item.file_url} alt={item.gyms} onContrast={setDark} /></span><b>{item.gyms}</b></span>;
}

export function InventoryStyleCards({ groups, gyms, selected, busy, surface = 'Auto', onSelect, onOpen, onAssign }: Props) {
  return <div className="inventory-style-cards">{groups.map(group => {
    const sample = [...new Map(group.items.map(i => [i.gymIds[0] || i.key, i])).values()].slice(0, 3);
    return <article className="inventory-style-card" key={group.key}>
      <div className="inventory-style-title"><BatchCheckbox items={group.items} selected={selected} label={`Select style ${group.label}`} onSelect={onSelect} busy={busy} /><button onClick={() => onOpen(group)}>{group.label}</button></div>
      <button className="inventory-style-samples" onClick={() => onOpen(group)} aria-label={`Open ${group.label} across gyms`}>{sample.map(item => <StyleSample key={item.key} item={item} surface={surface} />)}</button>
      <div className="inventory-style-coverage"><strong>{group.activeGymIds.size}/{gyms.length} gyms with active logos</strong><span>{group.items.length} files</span></div>
      <div className="inventory-style-actions"><button className="admin-action" onClick={() => onOpen(group)}><Eye size={16} />View brands</button>{group.key !== UNASSIGNED_STYLE && selected.size > 0 && <button className="admin-action" disabled={busy} onClick={() => onAssign(group.key)} title="Preview assigning selected logos to this style">Assign selected here</button>}</div>
    </article>;
  })}</div>;
}

export function InventoryStyleMatrix({ groups, gyms, selected, busy, onSelect, onOpen }: Props) {
  return <table className="inventory-style-matrix"><caption className="sr-only">Logo styles by gym. Counts are saved assignments, not artwork approval.</caption><thead><tr><th scope="col">Style / Gym</th>{gyms.map(gym => {
    const rows = groups.flatMap(group => styleCell(group, gym.id).items);
    return <th scope="col" key={gym.id}><label title={gym.name}><BatchCheckbox items={rows} selected={selected} label={`Select all styles for ${gym.code}`} onSelect={onSelect} busy={busy} /><span>{gym.code}</span></label></th>;
  })}</tr></thead><tbody>{groups.map(group => <tr key={group.key}><th scope="row"><div><BatchCheckbox items={group.items} selected={selected} label={`Select style ${group.label}`} onSelect={onSelect} busy={busy} /><button onClick={() => onOpen(group)}>{group.label}<span>{group.activeGymIds.size}/{gyms.length} active</span></button></div></th>{gyms.map(gym => {
    const cell = styleCell(group, gym.id);
    const picked = cell.items.filter(i => selected.has(i.key)).length;
    return <td key={gym.id}><button className={`inventory-matrix-cell is-${cell.state} ${picked ? 'has-selection' : ''}`} onClick={() => onOpen(group, gym)} aria-label={`${group.label}, ${gym.code}: ${cell.active.length} active, ${cell.archived.length} retired or review${!cell.items.length ? ', no assigned logo' : ''}`}>
      <strong>{cell.active.length ? `${cell.active.length} active` : cell.archived.length ? 'Archived' : '—'}</strong>{cell.archived.length > 0 && <span>{cell.archived.length} retired/review</span>}{picked > 0 && <span>✓ {picked} selected</span>}
    </button></td>;
  })}</tr>)}</tbody></table>;
}

export function InventoryStyleDetail({ group, gym, gyms, selected, busy, onClose, onSelect, onPreview, onEdit, onAssign, onShowAll, onRename, onFindUnassigned }: {
  group: StyleGroup; gym?: Gym; gyms: Gym[]; selected: Set<string>; busy: boolean;
  onClose: () => void; onSelect: Props['onSelect']; onPreview: (item: InventoryItem) => void;
  onEdit: (item: InventoryItem) => void; onAssign: () => void; onShowAll: () => void; onRename: () => void; onFindUnassigned: () => void;
}) {
  const panel = useRef<HTMLElement>(null);
  useEffect(() => {
    const returnFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    panel.current?.focus({ preventScroll: true });
    return () => { if (returnFocus?.isConnected) returnFocus.focus({ preventScroll: true }); };
  }, []);
  const rows = gym ? styleCell(group, gym.id).items : group.items;
  const active = rows.filter(inventoryLogoActive);
  return <aside ref={panel} tabIndex={-1} className="inventory-style-detail" aria-label="Style details" onKeyDown={event => { if (event.key === 'Escape') { event.stopPropagation(); onClose(); } }}>
    <div className="inventory-detail-heading"><div><h3>{group.label}</h3><p>{gym ? gym.name : 'Across all selected gyms'}</p></div><button className="admin-action" aria-label="Close style details" onClick={onClose}><X size={18} /></button></div>
    <div className="inventory-detail-actions"><button className="admin-action" disabled={busy || !rows.length} onClick={() => onSelect(rows)}><CheckSquare size={16} />Select these {rows.length}</button>{gym && <button className="admin-action" onClick={onShowAll}>All gyms</button>}{group.key !== UNASSIGNED_STYLE && <><button className="admin-action" disabled={busy || !selected.size} onClick={onAssign}>Assign selected</button><button className="admin-action" disabled={busy} onClick={onRename}><Pencil size={15} />Rename style</button></>}</div>
    <p className="inventory-detail-summary">{active.length} active · {rows.length - active.length} retired/review</p>
    <div className="inventory-detail-content">
      {!rows.length && <div className="inventory-empty-cell"><strong>No logo assigned to this style for {gym?.code}.</strong><p>Check this gym’s unassigned logos before treating this as missing artwork.</p><button className="admin-action" onClick={onFindUnassigned}>Review unassigned logos</button></div>}
      {rows.map(item => <article key={item.key} className={`inventory-detail-card ${selected.has(item.key) ? 'is-selected' : ''}`}><div className="inventory-detail-card-heading"><label><input type="checkbox" aria-label={`Select ${item.gyms} ${item.filename}`} checked={selected.has(item.key)} disabled={busy} onChange={() => onSelect([item])} /><strong>{item.gyms}</strong></label><span>{inventoryLogoActive(item) ? 'Active' : 'Retired / review'}</span></div><button className="inventory-detail-preview" onClick={() => onPreview(item)} aria-label={`Preview ${item.gyms} ${item.filename}`}><LogoMedia url={item.file_url} alt={item.filename} /><span><Eye size={15} />View larger</span></button><p>{item.filename}</p>{item.colorway && <p>{item.colorway}</p>}<button className="admin-action" onClick={() => onEdit(item)} disabled={busy}><Pencil size={15} />Edit</button></article>)}
      {!gym && group.key !== UNASSIGNED_STYLE && <p className="inventory-coverage-note">{gyms.filter(g => !group.activeGymIds.has(g.id)).map(g => g.code).join(', ') || 'All shown gyms'}{group.activeGymIds.size < gyms.length ? ': no active assignment in this view.' : ' have an active assignment.'}</p>}
    </div>
  </aside>;
}
