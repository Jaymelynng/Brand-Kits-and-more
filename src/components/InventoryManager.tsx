import { logoCategoryLabel } from '@/lib/logoOrder';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, ArrowRight, CheckSquare, Copy, Download, Eye, Filter, Grid2X2, Layers, List, Pencil, RefreshCw, RotateCcw, Search, Table2, X } from 'lucide-react';
import { useInventory } from '@/hooks/useInventory';
import { useGyms } from '@/hooks/useGyms';
import { useLogoCategories } from '@/hooks/useLogoCategories';
import { supabase } from '@/integrations/supabase/client';
import type { Json } from '@/integrations/supabase/types';
import { filterInventory, inventoryChanges, inventoryUrls, makeInventory, reverseInventoryChanges, selectRange, type InventoryChange, type InventoryDraft, type InventoryItem } from '@/lib/inventory';
import { inventoryCsv, downloadInventory } from '@/lib/inventoryExport';
import { saveDownload } from '@/lib/assetFiles';
import { copyText } from '@/lib/copyText';
import { elementTypes } from '@/lib/brandElements';
import { LogoMedia } from './LogoMedia';
import { LogoPreview } from './LogoPreview';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from './ui/dialog';
import { groupInventoryStyles, inventoryLogoActive, inventoryStyleKey, inventoryStyleLabel, styleCoverageCsv, toggleInventoryBatch, UNASSIGNED_STYLE, type StyleGroup } from '@/lib/inventoryStyles';
import { InventoryStyleCards, InventoryStyleMatrix, InventoryStyleDetail } from './InventoryStyleViews';
import './InventoryManager.css';

const PAGE_SIZE = 48;
const blankDraft: InventoryDraft = { field: 'rename', value: '', find: '', replace: '' };
const toggle = (set: Set<string>, value: string) => { const next = new Set(set); if (next.has(value)) next.delete(value); else next.add(value); return next; };

function InventoryThumbnail({ item, surface }: { item: InventoryItem; surface: string }) {
  const [dark, setDark] = useState(false);
  return <div className="inventory-thumbnail" style={{ background: surface === 'Auto' ? dark ? '#172433' : '#dbe3ea' : surface === 'Dark' ? '#172433' : '#fff' }}>
    <LogoMedia key={item.file_url} url={item.file_url} alt={item.filename} className="inventory-image" onContrast={setDark} />
  </div>;
}

/** Mounted only inside the authenticated administrator frame. */
export function InventoryManager() {
  const inventory = useInventory();
  const gymQuery = useGyms();
  const categories = useLogoCategories();
  const qc = useQueryClient();
  const gyms = gymQuery.data || [];
  const items = useMemo(() => inventory.data ? makeInventory(inventory.data, gymQuery.data || []) : [], [inventory.data, gymQuery.data]);
  const [kind, setKind] = useState('Logos');
  const [gymIds, setGymIds] = useState(new Set<string>());
  const [groups, setGroups] = useState(new Set<string>());
  const [search, setSearch] = useState('');
  const [featured, setFeatured] = useState(false);
  const [selected, setSelected] = useState(new Set<string>());
  const [selectedOnly, setSelectedOnly] = useState(false);
  const [layout, setLayout] = useState('styles');
  const [style, setStyle] = useState('');
  const [status, setStatus] = useState('active');
  const [gapsOnly, setGapsOnly] = useState(false);
  const [detail, setDetail] = useState<{ key: string; gymId?: string } | null>(null);
  const [comparing, setComparing] = useState(false);
  const [surface, setSurface] = useState('Auto');
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [page, setPage] = useState(0);
  const [preview, setPreview] = useState<InventoryItem | null>(null);
  const [editing, setEditing] = useState<InventoryItem[] | null>(null);
  const [draft, setDraft] = useState(blankDraft);
  const [undo, setUndo] = useState<InventoryChange[] | null>(null);
  const [busy, setBusy] = useState('');
  const [message, setMessage] = useState('');
  const [actionError, setActionError] = useState('');
  const [copyFallback, setCopyFallback] = useState('');
  const controller = useRef<AbortController | null>(null);
  const anchor = useRef<string | null>(null);
  const resultsRef = useRef<HTMLDivElement>(null);
  useEffect(() => () => controller.current?.abort(), []);
  // Remove stale selection keys after a record has actually disappeared.
  useEffect(() => { const keys = new Set(items.map(i => i.key)); setSelected(old => new Set([...old].filter(k => keys.has(k)))); }, [items]);
  const scoped = useMemo(() => filterInventory(items, { kind, gymIds, groups, search, featured }).filter(i => i.kind !== 'Logos' || status === 'all' || (status === 'active' ? inventoryLogoActive(i) : !inventoryLogoActive(i))), [items, kind, gymIds, groups, search, featured, status]);
  const filtered = useMemo(() => scoped.filter(i => !style || inventoryStyleKey(i) === style), [scoped, style]);
  const styleOptions = useMemo(() => groupInventoryStyles(items), [items]);
  const chosen = useMemo(() => items.filter(i => selected.has(i.key)), [items, selected]);
  const visible = selectedOnly ? chosen : filtered;
  const shownGyms = gyms.filter(g => !gymIds.size || gymIds.has(g.id));
  const styleGroups = groupInventoryStyles(visible).filter(g => !gapsOnly || g.key !== UNASSIGNED_STYLE && shownGyms.some(gym => !g.activeGymIds.has(gym.id)));
  const detailGroup = detail ? styleGroups.find(g => g.key === detail.key) : undefined;
  const styleView = kind === 'Logos' && ['styles', 'matrix'].includes(layout);
  const pageCount = Math.max(1, Math.ceil(visible.length / PAGE_SIZE));
  const safePage = Math.min(page, pageCount - 1);
  const pageItems = visible.slice(safePage * PAGE_SIZE, (safePage + 1) * PAGE_SIZE);
  const outside = chosen.filter(i => !filtered.some(f => f.key === i.key)).length;
  const groupOptions = [...new Set(items.filter(i => !kind || i.kind === kind).map(i => i.group))].sort();
  const uniqueFiles = new Set(items.map(i => i.file_url)).size;
  const previewItems = selectedOnly ? chosen : filtered;
  const previewLogos = previewItems.map(i => ({ ...i, id: i.key, variant: `${i.gyms} · ${i.kind === 'Logos' ? logoCategoryLabel(i.group) : i.group}` }));
  const previewLogo = preview ? { ...preview, id: preview.key, variant: `${preview.gyms} · ${preview.kind === 'Logos' ? logoCategoryLabel(preview.group) : preview.group}` } : null;
  const commonSource = editing?.every(i => i.source === editing[0].source) ? editing[0]?.source : null;
  let changes: InventoryChange[] = [], draftError = '';
  try { changes = inventoryChanges(editing || [], draft); } catch (e) { draftError = (e as Error).message; }
  const resetPage = () => { setPage(0); resultsRef.current?.scrollTo({ top: 0 }); };
  const clearFilters = () => { setGymIds(new Set()); setGroups(new Set()); setSearch(''); setFeatured(false); setStyle(''); setGapsOnly(false); setDetail(null); setSelectedOnly(false); resetPage(); };
  const refresh = async () => { await Promise.all([inventory.refetch(), gymQuery.refetch(), categories.refetch()]); };
  const beginEdit = (rows: InventoryItem[]) => { setEditing(rows); setDraft(rows.length === 1 ? { ...blankDraft, field: rows[0].source === 'gym_elements' ? 'display_name' : 'filename', value: rows[0].filename } : blankDraft); setActionError(''); };
  const assignStyle = (value = '') => { const logos = chosen.filter(i => i.kind === 'Logos'); if (!logos.length) { setActionError('Select one or more logos to assign a style.'); return; } beginEdit(logos); setDraft({ ...blankDraft, field: 'treatment', value }); };
  const selectBatch = (rows: InventoryItem[]) => setSelected(old => toggleInventoryBatch(old, rows));
  const openStyle = (group: StyleGroup, gym?: { id: string }) => setDetail({ key: group.key, gymId: gym?.id });
  const changeSelection = (item: InventoryItem, shift: boolean) => {
    setSelected(old => selectRange(old, visible.map(i => i.key), anchor.current, item.key, shift, !old.has(item.key)));
    anchor.current = item.key;
  };
  const save = async (batch: InventoryChange[], isUndo = false) => {
    if (!batch.length || busy) return;
    setBusy(isUndo ? 'Undoing changes…' : 'Saving changes…'); setActionError(''); setMessage('');
    try {
      const { data, error } = await supabase.rpc('edit_inventory_items', { p_changes: batch as unknown as Json });
      if (error) throw error;
      if (data !== batch.length) throw new Error('The saved count was unexpected. Refresh inventory before editing again.');
      setUndo(isUndo ? null : reverseInventoryChanges(batch)); setEditing(null);
      setMessage(`${data} ${data === 1 ? 'record' : 'records'} ${isUndo ? 'restored' : 'saved'}.`);
      await Promise.all([qc.invalidateQueries({ queryKey: ['admin-inventory'] }), qc.invalidateQueries({ queryKey: ['gyms'] }), qc.invalidateQueries({ queryKey: ['assets-with-assignments'] })]);
    } catch (e) { setActionError(e instanceof Error ? e.message : (e as { message?: string }).message || 'Changes could not be saved.'); }
    finally { setBusy(''); }
  };
  const copyUrls = async () => {
    setActionError(''); const urls = inventoryUrls(chosen, window.location.origin), text = urls.join('\n');
    if (!urls.length) { setActionError('These items contain inline artwork with no hosted URL. Use Download ZIP.'); return; }
    const ok = await copyText(text);
    if (!ok) setCopyFallback(text);
    const inline = chosen.filter(i => i.file_url.startsWith('data:')).length;
    setMessage(`${ok ? 'Copied' : 'Ready to copy'} ${urls.length} unique URLs.${inline ? ` ${inline} inline graphics have no hosted URL; download them instead.` : ''}`);
  };
  const download = async () => {
    const abort = new AbortController(); controller.current = abort;
    setBusy('Preparing files…'); setActionError(''); setMessage('');
    try { const count = await downloadInventory(chosen, window.location.origin, abort.signal, setBusy); setMessage(`ZIP prepared: ${count} original files and a CSV matching all ${chosen.length} selected records.`); }
    catch (e) { setActionError(abort.signal.aborted ? 'Download cancelled. No partial ZIP was saved.' : (e as Error).message); }
    finally { controller.current = null; setBusy(''); }
  };
  const loadError = inventory.error || gymQuery.error;
  if (inventory.isLoading || gymQuery.isLoading) return <div className="admin-state" role="status">Loading complete inventory…</div>;
  if (loadError) return <div className="admin-state" role="alert"><h2>Inventory could not be loaded</h2><p>{loadError.message}</p><button className="admin-action" onClick={() => void refresh()}>Try again</button></div>;

  return <section className="admin-panel inventory-panel" aria-label="Logo and asset inventory">
    <div className="inventory-heading"><div><h2>Logo & asset manager</h2><p title="Collection counts are saved records. Multiple records can reference the same file URL.">{uniqueFiles.toLocaleString()} distinct URLs · {gyms.length} gyms</p></div><button className="admin-action" disabled={!!busy || inventory.isFetching} onClick={() => void refresh()} aria-label="Refresh inventory"><RefreshCw size={18} /></button></div>
    <div className="inventory-kinds" role="group" aria-label="Inventory collection">{['Logos', 'Graphics', 'Library', ''].map(value => <button key={value} aria-pressed={kind === value && !selectedOnly} onClick={() => { setKind(value); setGroups(new Set()); setStyle(''); setDetail(null); setFeatured(false); setSelectedOnly(false); if (value !== 'Logos') setLayout('grid'); resetPage(); }}><strong>{value ? items.filter(i => i.kind === value).length : items.length}</strong><span>{value || 'All'}</span></button>)}</div>
    <div className="inventory-tools">
      <label className="admin-search"><Search size={18} /><input aria-label="Search inventory" placeholder="Search names, gym codes, styles or tags" value={search} onChange={e => { setSearch(e.target.value); setSelectedOnly(false); resetPage(); }} />{search && <button aria-label="Clear inventory search" onClick={() => { setSearch(''); resetPage(); }}><X size={17} /></button>}</label>
      <button className="admin-action inventory-filter-toggle" aria-expanded={filtersOpen} onClick={() => setFiltersOpen(!filtersOpen)}><Filter size={17} />Filters{gymIds.size + groups.size + Number(featured) > 0 ? ` (${gymIds.size + groups.size + Number(featured)})` : ''}</button>
      <div className="inventory-toggle" role="group" aria-label="Inventory view">{kind === 'Logos' && <><button aria-pressed={layout === 'styles'} onClick={() => { setLayout('styles'); setDetail(null); }}><Layers size={18} />By style</button><button aria-pressed={layout === 'matrix'} onClick={() => { setLayout('matrix'); setDetail(null); }}><Table2 size={18} />Matrix</button></>}<button aria-label="Grid view" aria-pressed={layout === 'grid'} onClick={() => { setLayout('grid'); setDetail(null); }}><Grid2X2 size={18} />Grid</button><button aria-label="List view" aria-pressed={layout === 'list'} onClick={() => { setLayout('list'); setDetail(null); }}><List size={18} />List</button></div>
      <div className="inventory-toggle inventory-surfaces" role="group" aria-label="Preview background">{['Auto', 'Light', 'Dark'].map(s => <button key={s} aria-pressed={surface === s} onClick={() => setSurface(s)}>{s}</button>)}</div>
    </div>
    <div className="inventory-workspace">
    <div className={`inventory-filters ${filtersOpen ? 'is-open' : ''}`}>
      {kind === 'Logos' && <div className="inventory-filter-row" role="group" aria-label="Logo status"><strong>Status</strong>{[['active', 'Active'], ['archived', 'Retired / review'], ['all', 'All statuses']].map(([value, label]) => <button key={value} aria-pressed={status === value} onClick={() => { setStatus(value); setGroups(new Set()); setSelectedOnly(false); resetPage(); }}>{label}</button>)}</div>}
      <div className="inventory-filter-row" role="group" aria-label="Filter by gym"><strong>Gyms</strong><button aria-pressed={!gymIds.size} onClick={() => { setGymIds(new Set()); setSelectedOnly(false); resetPage(); }}>All gyms</button>{gyms.map(g => <button key={g.id} title={g.name} aria-label={`Filter ${g.code}`} aria-pressed={gymIds.has(g.id)} onClick={() => { setGymIds(toggle(gymIds, g.id)); setSelectedOnly(false); resetPage(); }}>{g.code}</button>)}{items.some(i => !i.gymIds.length && !i.allGyms) && <button aria-pressed={gymIds.has('unassigned')} onClick={() => { setGymIds(toggle(gymIds, 'unassigned')); resetPage(); }}>Unassigned</button>}</div>
      {kind === 'Logos' && <div className="inventory-filter-row inventory-style-filter" role="group" aria-label="Filter by style"><strong>Styles</strong><button aria-pressed={!style} onClick={() => { setStyle(''); setDetail(null); resetPage(); }}>All styles</button>{styleOptions.map(g => <button key={g.key} aria-pressed={style === g.key} onClick={() => { setStyle(g.key); setSelectedOnly(false); setDetail(null); setLayout('grid'); resetPage(); }}>{g.label}<span>{g.items.length}</span></button>)}</div>}
      <details className="inventory-category-filter"><summary>Gallery categories{groups.size > 0 ? ` · ${groups.size} selected` : ''}</summary><div className="inventory-filter-row" role="group" aria-label="Filter by category"><button aria-pressed={!groups.size} onClick={() => { setGroups(new Set()); setSelectedOnly(false); resetPage(); }}>All categories</button>{groupOptions.map(g => <button key={g} aria-pressed={groups.has(g)} onClick={() => { setGroups(toggle(groups, g)); if (['Retired', 'Needs review'].includes(g)) setStatus('all'); setSelectedOnly(false); resetPage(); }}>{logoCategoryLabel(g)}</button>)}</div></details>
      <div className="inventory-filter-row"><label><input type="checkbox" checked={featured} onChange={e => { setFeatured(e.target.checked); setSelectedOnly(false); resetPage(); }} /> Display logos only</label><button onClick={clearFilters}>Reset filters</button></div>
    </div>
    <div className="inventory-browse">
    <div className="inventory-results-heading"><strong>{style ? `${inventoryStyleLabel(style)} · ` : ''}{selectedOnly ? `${chosen.length} selected records` : `${filtered.length} matching records`}</strong><div><button className="admin-action" disabled={!visible.length || !!busy} onClick={() => setSelected(old => new Set([...old, ...(styleView ? styleGroups.flatMap(g => g.items) : visible).map(i => i.key)]))}><CheckSquare size={16} />Select all {styleView ? styleGroups.reduce((n, g) => n + g.items.length, 0) : visible.length}</button>{!styleView && <button className="admin-action" disabled={!pageItems.length || !!busy} onClick={() => setSelected(old => new Set([...old, ...pageItems.map(i => i.key)]))}>Select page</button>}</div></div>
    {styleView && <div className="inventory-coverage-toolbar"><label><input type="checkbox" checked={gapsOnly} onChange={e => { setGapsOnly(e.target.checked); setDetail(null); }} />Styles with coverage gaps</label><span>Counts follow your filters. — = no assignment in this view.</span><button className="admin-action" onClick={() => saveDownload(new Blob(['\uFEFF' + styleCoverageCsv(styleGroups, shownGyms)], { type: 'text/csv;charset=utf-8' }), 'Logo-Style-Coverage.csv')}>Export matrix</button></div>}
    <div className="inventory-results-and-detail">
    <div ref={resultsRef} className={`inventory-results inventory-${styleView ? layout : layout === 'list' ? 'list' : 'grid'}`} aria-label="Inventory results" aria-busy={!!busy}>
      {!visible.length && <div className="admin-state"><h3>{selectedOnly ? 'No items selected' : 'No matching items'}</h3><button className="admin-action" onClick={clearFilters}>Reset filters</button></div>}
      {styleView ? <>{!styleGroups.length && visible.length > 0 && <p className="admin-state">No styles match this coverage filter.<button className="admin-action" onClick={() => setGapsOnly(false)}>Show all styles</button></p>}{layout === 'matrix' ? <InventoryStyleMatrix groups={styleGroups} gyms={shownGyms} selected={selected} busy={!!busy} onSelect={selectBatch} onOpen={openStyle} onAssign={assignStyle} /> : <InventoryStyleCards surface={surface} groups={styleGroups} gyms={shownGyms} selected={selected} busy={!!busy} onSelect={selectBatch} onOpen={openStyle} onAssign={assignStyle} />}</> : pageItems.map(item => <article key={item.key} className={`inventory-card ${selected.has(item.key) ? 'is-selected' : ''}`}>
        <label className="inventory-select"><input type="checkbox" aria-label={`Select ${item.gyms} ${item.filename}`} checked={selected.has(item.key)} disabled={!!busy} onChange={() => {}} onClick={e => changeSelection(item, e.shiftKey)} /><span className="sr-only">Select {item.filename}</span></label>
        <button className="inventory-preview-button" aria-label={`Preview ${item.gyms} ${item.filename}`} onClick={() => setPreview(item)}><InventoryThumbnail item={item} surface={surface} /></button>
        <div className="inventory-card-info"><div className="inventory-card-meta"><strong>{item.gyms}</strong>{item.featured && <span>Display</span>}</div><button className="inventory-name" onClick={() => setPreview(item)}>{item.filename}</button><p>{item.kind === 'Logos' ? logoCategoryLabel(item.group) : item.group}</p>{item.kind === 'Logos' && <button className="inventory-style-link" title="Show this style across all gyms" onClick={() => { setGymIds(new Set()); setGroups(new Set()); setSearch(''); setStyle(inventoryStyleKey(item)); setSelectedOnly(false); resetPage(); }}>{inventoryStyleLabel(inventoryStyleKey(item))} ↗</button>}</div>
        <button className="inventory-edit" aria-label={`Edit ${item.gyms} ${item.filename}`} disabled={!!busy || item.source === 'gym_asset_assignments'} onClick={() => beginEdit([item])}><Pencil size={16} /><span>Edit</span></button>
      </article>)}
    </div>
    {styleView && detailGroup && <InventoryStyleDetail key={`${detailGroup.key}:${detail?.gymId || ''}`} group={detailGroup} gym={gyms.find(g => g.id === detail?.gymId)} gyms={shownGyms} selected={selected} busy={!!busy} onClose={() => setDetail(null)} onSelect={selectBatch} onPreview={setPreview} onEdit={item => beginEdit([item])} onAssign={() => assignStyle(detailGroup.key)} onShowAll={() => { setGymIds(new Set()); setDetail({ key: detailGroup.key }); }} onRename={() => { beginEdit(items.filter(i => i.kind === 'Logos' && inventoryStyleKey(i) === detailGroup.key)); setDraft({ ...blankDraft, field: 'treatment', value: detailGroup.key }); }} onFindUnassigned={() => { setStyle(UNASSIGNED_STYLE); setGymIds(new Set(detail?.gymId ? [detail.gymId] : [])); setGroups(new Set()); setSearch(''); setLayout('grid'); setDetail(null); resetPage(); }} />}
    </div>
    {!styleView && <div className="inventory-pagination"><span>{visible.length ? `${safePage * PAGE_SIZE + 1}–${Math.min((safePage + 1) * PAGE_SIZE, visible.length)} of ${visible.length}` : '0 records'}</span><div><button className="admin-action" aria-label="Previous inventory page" disabled={!safePage} onClick={() => { setPage(safePage - 1); resultsRef.current?.scrollTo({ top: 0 }); }}><ArrowLeft size={16} /></button><span>Page {safePage + 1} / {pageCount}</span><button className="admin-action" aria-label="Next inventory page" disabled={safePage + 1 >= pageCount} onClick={() => { setPage(safePage + 1); resultsRef.current?.scrollTo({ top: 0 }); }}><ArrowRight size={16} /></button></div></div>}
    </div></div>
    {chosen.length > 0 ? <div className="inventory-action-bar">
      <div className="inventory-selection-count"><strong>{chosen.length} selected</strong>{outside > 0 && <span>{outside} outside current filters</span>}</div>
      <button disabled={!chosen.length || !!busy} onClick={() => { setSelectedOnly(!selectedOnly); resetPage(); }} aria-pressed={selectedOnly}><Eye size={17} />{selectedOnly ? 'Back to results' : 'View selection'}</button>
      <button disabled={!chosen.length || !!busy} onClick={() => void copyUrls()}><Copy size={17} />Copy URLs</button>
      <button disabled={!chosen.length || !!busy} onClick={() => void download()}><Download size={17} />Download ZIP</button>
      <button disabled={!chosen.length || !!busy} onClick={() => { saveDownload(new Blob(['\uFEFF' + inventoryCsv(chosen, window.location.origin)], { type: 'text/csv;charset=utf-8' }), 'Brand-Kit-Inventory.csv'); setMessage(`CSV prepared for ${chosen.length} records.`); }}>Export CSV</button>
      <button disabled={!chosen.length || !!busy} onClick={() => beginEdit(chosen)}><Pencil size={17} />Bulk edit</button>
      {chosen.some(i => i.kind === 'Logos') && <button disabled={!!busy} onClick={() => assignStyle()}>Assign style ({chosen.filter(i => i.kind === 'Logos').length})</button>}
      <button disabled={chosen.length < 2 || chosen.length > 4 || !!busy} onClick={() => setComparing(true)}>Compare (2–4)</button>
      <button disabled={!chosen.length || !!busy} aria-label="Clear selection" onClick={() => { setSelected(new Set()); setSelectedOnly(false); }}><X size={17} /></button>
    </div> : <p className="inventory-hint">Select items to copy, download or bulk edit.<span className="inventory-desktop-note"> Shift-click selects a range.</span></p>}
    {(busy || message || actionError || undo) && <div className="inventory-status" role={actionError ? 'alert' : 'status'}><span>{busy || actionError || message}</span>{controller.current && <button className="admin-action" onClick={() => controller.current?.abort()}>Cancel download</button>}{undo && !busy && <button className="admin-action" onClick={() => void save(undo, true)}><RotateCcw size={16} />Undo last edit ({undo.length})</button>}</div>}
    {previewLogo && <LogoPreview logo={previewLogo} logos={previewLogos} palette={gyms.find(g => g.id === preview?.gymIds[0])?.colors.map(c => c.color_hex) || []} onChoose={i => setPreview(items.find(x => x.key === i.key) || null)} onClose={() => setPreview(null)} kind={preview?.kind === 'Logos' ? 'logo' : 'graphic'}><button className="admin-action" onClick={() => { const item = preview!; setPreview(null); beginEdit([item]); }} disabled={preview?.source === 'gym_asset_assignments'}>Edit this item</button></LogoPreview>}
    <Dialog open={comparing} onOpenChange={setComparing}><DialogContent className="inventory-compare"><DialogTitle>Compare selected logos</DialogTitle><DialogDescription>The same selected originals, side by side.</DialogDescription><div className="inventory-toggle" role="group" aria-label="Comparison background">{['Auto', 'Light', 'Dark'].map(s => <button key={s} aria-pressed={surface === s} onClick={() => setSurface(s)}>{s}</button>)}</div><div className="inventory-compare-grid">{chosen.map(item => <figure key={item.key}><InventoryThumbnail item={item} surface={surface} /><figcaption><strong>{item.gyms}</strong><p>{item.filename}</p><p>{inventoryStyleLabel(inventoryStyleKey(item))}</p></figcaption></figure>)}</div></DialogContent></Dialog>
    <Dialog open={!!copyFallback} onOpenChange={open => { if (!open) setCopyFallback(''); }}><DialogContent><DialogTitle>Copy selected URLs</DialogTitle><DialogDescription>Your browser blocked automatic copying. Select and copy these links.</DialogDescription><textarea aria-label="Selected URLs" className="inventory-copy-field" readOnly value={copyFallback} onFocus={e => e.target.select()} /></DialogContent></Dialog>
    <Dialog open={!!editing} onOpenChange={open => { if (!open && !busy) setEditing(null); }}><DialogContent className="inventory-editor">
      <DialogTitle>{editing?.length === 1 ? 'Edit item' : `Bulk edit ${editing?.length || 0} items`}</DialogTitle><DialogDescription>Preview the changes below, then save. Original files and their URLs stay the same.</DialogDescription>
      <div className="inventory-edit-fields" role="group" aria-label="Field to edit">
        {(editing?.length === 1 ? [{ key: commonSource === 'gym_elements' ? 'display_name' : 'filename', label: 'Name' }] : [{ key: 'rename', label: 'Find & replace names' }]).concat(commonSource === 'gym_logos' ? [{ key: 'variant', label: 'Gallery category' }, { key: 'treatment', label: 'Style' }, { key: 'colorway', label: 'Color version' }] : commonSource === 'gym_elements' ? [{ key: 'element_type', label: 'Graphic type' }] : commonSource === 'gym_assets' ? [{ key: 'category_id', label: 'Category' }, { key: 'description', label: 'Description' }] : []).map(f => <button key={f.key} className="admin-action" aria-pressed={draft.field === f.key} onClick={() => setDraft({ ...blankDraft, field: f.key })}>{f.label}</button>)}
      </div>
      {draft.field === 'treatment' && <div className="inventory-edit-choices" aria-label="Existing styles">{styleOptions.filter(g => g.key !== UNASSIGNED_STYLE).map(g => <button className="admin-action" key={g.key} aria-pressed={draft.value === g.key} onClick={() => setDraft({ ...draft, value: g.key })}>{g.label}</button>)}</div>}
      {draft.field === 'rename' ? <div className="inventory-rename-fields"><label>Find text (exact case)<input value={draft.find} onChange={e => setDraft({ ...draft, find: e.target.value })} /></label><label>Replace with<input value={draft.replace} onChange={e => setDraft({ ...draft, replace: e.target.value })} /></label></div> : ['variant', 'element_type', 'category_id'].includes(draft.field) ? <div className="inventory-edit-choices">
        {(draft.field === 'variant' ? (categories.data || []).map(c => ({ value: c.name, label: logoCategoryLabel(c.name) })) : draft.field === 'element_type' ? elementTypes.map(t => ({ value: t, label: t })) : [{ value: '', label: 'Uncategorized' }, ...(inventory.data?.categories || []).map(c => ({ value: c.id, label: c.name }))]).map(option => <button key={option.value} className="admin-action" aria-pressed={draft.value === option.value} onClick={() => setDraft({ ...draft, value: option.value })}>{option.label}</button>)}
        {draft.field === 'variant' && categories.error && <p role="alert">Categories could not be loaded. Close this editor and refresh inventory.</p>}
      </div> : <label className="inventory-value-field">{draft.field === 'description' ? 'Description' : draft.field === 'treatment' ? 'Style name — choose above or enter a name' : 'New value'}<input maxLength={2000} value={draft.value} onChange={e => setDraft({ ...draft, value: e.target.value })} />{['treatment', 'colorway', 'description'].includes(draft.field) && <span>{draft.field === 'treatment' ? 'The same style name groups these logos across brands. Blank moves them to Unassigned style.' : 'Leave blank to clear this field.'}</span>}</label>}
      <p><strong>{changes.length} of {editing?.length || 0} records will change.</strong>{editing?.some(i => i.source === 'gym_asset_assignments') && ' Gym-specific library versions inherit their name from the library asset.'}{['Retired','Needs review'].includes(draft.value) && ' This category hides these logos from public kit galleries.'}</p>
      <div className="inventory-edit-preview" aria-label="Proposed changes">{changes.map(c => { const item = editing?.find(i => i.id === c.id && i.source === c.source); const oldValue = Object.values(c.before)[0], newValue = Object.values(c.after)[0]; const label = (v: string | null) => draft.field === 'category_id' ? inventory.data?.categories.find(x => x.id === v)?.name || 'Uncategorized' : draft.field === 'variant' ? logoCategoryLabel(v) : v || '(empty)'; return <div key={`${c.source}:${c.id}`}><strong>{item?.gyms} · {item?.filename}</strong><span>{label(oldValue)} <span aria-hidden>→</span> {label(newValue)}</span></div>; })}</div>
      {(draftError || actionError) && <p className="admin-error" role="alert">{draftError || actionError}</p>}
      <div className="inventory-editor-actions"><button className="admin-action" disabled={!!busy} onClick={() => setEditing(null)}>Cancel</button><button className="admin-action admin-action-primary" disabled={!changes.length || !!draftError || !!busy} onClick={() => void save(changes)}>{busy || `Save ${changes.length} changes`}</button></div>
    </DialogContent></Dialog>
  </section>;
}
