import * as Dialog from '@radix-ui/react-dialog';
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { ArrowLeft, Check, ChevronLeft, ChevronRight, ChevronsUpDown, Copy, Download, ExternalLink,
  Heart, Layers, ListOrdered, Search, X, Upload, SlidersHorizontal, Columns2, Images, CheckSquare, Expand, Pin, Plus, Grid3X3, LayoutGrid } from 'lucide-react';
import type { GymWithColors } from '@/hooks/useGyms';
import { activeArtwork, type Artwork, ALL, FAVORITES, PRIMARY, inGroup, matchesArt, quickFilters, stepArt } from '@/lib/logoStudio';
import { downloadOriginals, originalOnly } from '@/lib/logoStudioExport';
import { isActiveLogo } from '@/lib/logoOrder';
import { contrast, luminance } from '@/lib/shade';
import { copyText } from '@/lib/copyText';
import { LogoMedia } from './LogoMedia';
import { LogoFileDetails } from './LogoFileDetails';
import { LogoFormats } from './LogoFormats';
import './LogoStudio.css';

type Gym = GymWithColors;
type Props = { gyms: Gym[]; initialGym: Gym; userId: string; onClose: () => void };
type Mode = 'gallery' | 'inspect' | 'compare' | 'review' | 'format';
const toggle = (list: string[], value: string) => list.includes(value) ? list.filter(v => v !== value) : [...list, value];
const palette = (gym: Gym) => gym.colors.map(c => c.color_hex.toLowerCase());
function ink(gym: Gym) {
  const dark = palette(gym).sort((a, b) => luminance(a) - luminance(b))[0];
  return dark && contrast(dark, '#ffffff') >= 5 ? dark : '#11283f';
}
function loadFavorites(key: string) {
  try {
    const parsed = JSON.parse(localStorage.getItem(key) || '[]');
    if (Array.isArray(parsed)) return parsed.filter((s): s is string => typeof s === 'string');
  } catch { /* Private browsing may deny storage. */ }
  return [];
}

function ArtworkPreview({ item, ground = 'Auto' }: { item: Artwork; ground?: string }) {
  const [dark, setDark] = useState(false);
  const background = ground === 'Auto' ? (dark || /\bdark backgrounds\b/i.test(item.logo.filename) ? ink(item.gym) : '#f3f6fa')
    : ground === 'Dark' ? '#102238' : ground === 'Light' ? 'white' : ground === 'Clear' ? undefined : ground;
  return <span className={'ls-image' + (background ? '' : ' ls-checks')} style={{ background }}>
    <LogoMedia url={item.logo.file_url} alt={item.title} onContrast={setDark} />
  </span>;
}

function Stepper({ item, list, choose }: { item: Artwork; list: Artwork[]; choose: (a: Artwork) => void }) {
  if (list.length < 2) return null;
  return <div className="ls-step">
    <button aria-label={'Previous logo for ' + item.gym.code} onClick={() => choose(stepArt(list, item.key, -1))}><ChevronLeft /></button>
    <span>{list.indexOf(item) + 1} / {list.length}</span>
    <button aria-label={'Next logo for ' + item.gym.code} onClick={() => choose(stepArt(list, item.key, 1))}><ChevronRight /></button>
  </div>;
}

function OptionsRow({ children, label, value, tabs = false }: { children: ReactNode; label: string; value: string; tabs?: boolean }) {
  const row = useRef<HTMLDivElement>(null);
  const [overflow, setOverflow] = useState(false);
  useLayoutEffect(() => {
    const el = row.current!;
    const measure = () => setOverflow(el.scrollWidth > el.parentElement!.clientWidth + 1);
    const observer = new ResizeObserver(measure);
    observer.observe(el.parentElement!);
    measure();
    return () => observer.disconnect();
  }, [children]);
  useLayoutEffect(() => {
    const el = row.current!;
    const current = el.querySelector<HTMLElement>('[aria-pressed=true]');
    if (current && (current.offsetLeft < el.scrollLeft || current.offsetLeft + current.offsetWidth > el.scrollLeft + el.clientWidth)) {
      el.scrollLeft = current.offsetLeft - 5;
    }
  }, [overflow, value]);
  const move = (dir: number) => {
    const el = row.current!;
    el.scrollBy({ left: dir * el.clientWidth * .82, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
  };
  return <div className="ls-row" role="group" aria-label={label}>
    <div className={tabs ? 'ls-tabs' : 'ls-options'} ref={row}>{children}</div>
    {overflow && <div className="ls-arrows">
      <button aria-label={'Scroll left · ' + label} onClick={() => move(-1)}><ChevronLeft /></button>
      <button aria-label={'Scroll right · ' + label} onClick={() => move(1)}><ChevronRight /></button>
    </div>}
  </div>;
}

function Scope({ gyms, selected, change }: { gyms: Gym[]; selected: Gym[]; change: (ids: string[]) => void }) {
  const [multiple, setMultiple] = useState(false);
  const [startFresh, setStartFresh] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const single = selected.length === 1 ? selected[0] : null;
  const all = selected.length === gyms.length;
  const label = all ? 'All gyms' : single ? single.name : selected.length + ' gyms';
  const path = single && '/gym/' + encodeURIComponent(single.code);
  return <aside className={'ls-scope' + (expanded ? ' is-expanded' : '')}>
    <button className="ls-toggle-gyms" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
      {label}<ChevronsUpDown />
    </button>
    <div className="ls-scope-inner">
      <div className="ls-scope-title"><h3>Gyms</h3>
        <button aria-pressed={multiple} onClick={() => {
          if (multiple) setExpanded(false);
          setStartFresh(!multiple && all);
          setMultiple(!multiple);
        }}><CheckSquare />{multiple ? 'Done' : 'Pick gyms'}</button>
      </div>
      <button className="ls-all" aria-pressed={all} onClick={() => { change(gyms.map(g => g.id)); setMultiple(false); setExpanded(false); }}>
        <Layers />All gyms <span>{gyms.length}</span>
      </button>
      <div className="ls-gyms">{gyms.map(g => {
        const main = g.logos.find(l => l.is_main_logo && isActiveLogo(l));
        const active = selected.includes(g) && (!all || (multiple && !startFresh));
        return <button key={g.id} title={g.name} aria-label={g.code + ' · ' + g.name} aria-pressed={active}
          style={{ '--gym': palette(g)[0] || '#475569' } as CSSProperties}
          onClick={() => {
            if (!multiple) { change([g.id]); setExpanded(false); }
            else if (startFresh) { change([g.id]); setStartFresh(false); }
            else if (!active || selected.length > 1) change(toggle(selected.map(s => s.id), g.id));
          }}>
          {main && <LogoMedia url={main.file_url} alt="" />}
          {g.code}{multiple && active && <Check />}
        </button>;
      })}</div>
      <div className="ls-live">
        <h3>Live tools ↗</h3>
        {path && <>
          <a href={path + '#upload-logo'} target="_blank" rel="noopener"><Upload />Upload logo</a>
          <a href={path + '#reorder-logos'} target="_blank" rel="noopener"><ListOrdered />Reorder logos</a>
        </>}
        <a href="/admin?tab=inventory" target="_blank" rel="noopener"><ExternalLink />Manage inventory</a>
      </div>
    </div>
  </aside>;
}

export default function LogoStudio({ gyms, initialGym, userId, onClose }: Props) {
  const allArt = useMemo(() => gyms.flatMap(activeArtwork), [gyms]);
  const indexed = useMemo(() => new Map(allArt.map(a => [a.key, a])), [allArt]);
  const [gymIds, setGymIds] = useState([initialGym.id]);
  const scope = gyms.filter(g => gymIds.includes(g.id));
  const single = scope.length === 1 ? scope[0] : null;
  const [group, setGroup] = useState(initialGym.logos.some(l => l.variant === PRIMARY) ? PRIMARY : ALL);
  const [filter, setFilter] = useState('');
  const [query, setQuery] = useState('');
  const [mode, setMode] = useState<Mode>('gallery');
  const [beforeFormat, setBeforeFormat] = useState<Mode>('gallery');
  const [formats, setFormats] = useState<Artwork[]>([]);
  const [picks, setPicks] = useState<string[]>([]);
  const favoriteKey = 'logo-studio:favorites:' + userId;
  const [favorites, setFavorites] = useState<string[]>(() => loadFavorites(favoriteKey));
  const [choices, setChoices] = useState<Record<string, string>>({});
  const [compact, setCompact] = useState<boolean>();
  const overview = compact ?? !single;
  const [focus, setFocus] = useState('');
  const [ground, setGround] = useState('Auto');
  const [message, setMessage] = useState('');
  const [fallback, setFallback] = useState('');
  const [busy, setBusy] = useState(false);
  const job = useRef<AbortController | null>(null);
  const scroll = useRef<HTMLDivElement>(null);
  const previousScroll = useRef(0);
  const origin = useRef<DOMRect | null>(null);
  const touch = useRef<{x: number; y: number} | undefined>(undefined);
  const active = indexed.get(focus);
  const selected = picks.flatMap(k => indexed.has(k) ? [indexed.get(k)!] : []);
  const scopeItems = allArt.filter(a => gymIds.includes(a.gym.id));
  const categories = [...new Set([PRIMARY,'Variations','Vector logos','Themed','Animation',
    ...scopeItems.flatMap(a => a.groups)])].filter(name => scopeItems.some(a => a.groups.includes(name)) || name === group);
  const collection = scopeItems.filter(a => inGroup(a, group, favorites));
  const results = collection.filter(a => matchesArt(a, query, filter));
  const perGym = scope.map(gym => {
    const list = results.filter(a => a.gym === gym);
    const chosen = choices[gym.id + group];
    return { gym, list, item: list.find(a => a.key === chosen) || list[0] };
  });
  const shown = single ? results : perGym.map(g => g.item).filter(Boolean);
  const hidden = selected.filter(a => !shown.includes(a)).length;
  const inspectList = results.filter(a => a.gym === active?.gym);
  const displayed = mode === 'inspect' && active ? [active] : selected;
  const comparing = mode === 'compare';
  const title = single ? single.name : scope.length === gyms.length ? 'All gyms' : scope.length + ' gyms';
  const visibleStage = mode === 'inspect' || comparing;
  const colors = [...new Set(displayed.flatMap(a => palette(a.gym)))];

  useEffect(() => () => job.current?.abort(), []);
  useEffect(() => {
    if (!message || busy) return;
    const timer = setTimeout(() => setMessage(''), 3800);
    return () => clearTimeout(timer);
  }, [message, busy]);
  useLayoutEffect(() => {
    const el = scroll.current;
    if (!el) return;
    if (mode === 'gallery') el.scrollTop = previousScroll.current;
    else el.scrollTop = 0;
    const target = el.querySelector<HTMLElement>('[data-studio-focus]');
    target?.focus({ preventScroll: true });
    const rect = origin.current;
    if (rect && target && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      const dest = target.getBoundingClientRect();
      if (dest.width && dest.height) target.animate([
        { transformOrigin: 'top left', transform: 'translate(' + (rect.left - dest.left) + 'px,' + (rect.top - dest.top) +
          'px) scale(' + Math.min(rect.width / dest.width, rect.height / dest.height) + ')', opacity: .6 },
        { transformOrigin: 'top left', transform: 'none', opacity: 1 },
      ], { duration: 245, easing: 'cubic-bezier(.2,.7,.2,1)' });
    }
    origin.current = null;
  }, [mode]);
  useLayoutEffect(() => {
    if (mode === 'inspect') scroll.current?.querySelector('[aria-current=true]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [mode, focus]);

  function open(next: Mode) {
    if (mode === 'gallery') previousScroll.current = scroll.current?.scrollTop || 0;
    setFallback(''); setMessage(''); setMode(next);
  }
  function back() {
    if (mode === 'gallery') { onClose(); return; }
    if (mode === 'inspect') origin.current = scroll.current?.querySelector('[data-studio-focus]')?.getBoundingClientRect() || null;
    open(mode === 'format' ? beforeFormat : 'gallery');
  }
  function resetScroll() {
    previousScroll.current = 0;
    if (scroll.current) scroll.current.scrollTop = 0;
  }
  function switchGroup(next: string) {
    setGroup(next); setFilter(''); setQuery(''); resetScroll();
  }
  function choose(item: Artwork) {
    setChoices(old => ({ ...old, [item.gym.id + group]: item.key }));
    setFocus(item.key);
  }
  function format(items: Artwork[]) {
    setFormats(items); setBeforeFormat(mode); open('format');
  }
  function favorite(a: Artwork) {
    const next = toggle(favorites, a.key);
    setFavorites(next);
    try { localStorage.setItem(favoriteKey, JSON.stringify(next)); }
    catch { setMessage('Favorites are available for this session only.'); }
    if (group === FAVORITES && mode === 'inspect' && !next.includes(a.key)) back();
  }
  async function copy(items: Artwork[]) {
    const text = items.map(a => a.logo.file_url).join('\n');
    if (await copyText(text)) setMessage(items.length === 1 ? 'Original URL copied' : items.length + ' original URLs copied');
    else setFallback(text);
  }
  async function download(items: Artwork[]) {
    if (busy) return;
    const controller = new AbortController();
    job.current = controller;
    setBusy(true); setMessage('Preparing originals…');
    try {
      await downloadOriginals(items, controller.signal, n => setMessage('Preparing ' + n + ' of ' + items.length));
      setMessage('Download started');
    } catch (e) {
      setMessage(controller.signal.aborted ? 'Cancelled' : e instanceof Error ? e.message : 'Could not download. Try again.');
    } finally { setBusy(false); }
  }
  function heart(item: Artwork) {
    return <button className="ls-heart" aria-pressed={favorites.includes(item.key)} onClick={() => favorite(item)}
      title="Favorite on this browser" aria-label={'Favorite ' + item.title}><Heart /></button>;
  }
  function select(item: Artwork) {
    const on = picks.includes(item.key);
    return <button className="ls-pick" aria-pressed={on} title={on ? 'Remove from selection' : 'Add to selection'}
      aria-label={'Select ' + item.title + ' · ' + item.gym.code} onClick={() => setPicks(toggle(picks, item.key))}>{on ? <Check /> : <Plus />}</button>;
  }
  function card(item: Artwork, i: number, list?: Artwork[]) {
    const { gym, title, logo, format } = item;
    const selectedCard = picks.includes(item.key);
    return <article key={list ? gym.id : item.key} className={'ls-card' + (selectedCard ? ' picked' : '')}
      style={{ '--delay': Math.min(i, 8) * 16 + 'ms' } as CSSProperties}>
      {list && <div className="ls-between ls-gym-row"><b>{gym.code}</b><Stepper item={item} list={list} choose={next => {
        choose(next);
        if (selectedCard) setPicks([...new Set(picks.map(k => k === item.key ? next.key : k))]);
      }} /></div>}
      <div className="ls-tile">
        <button className="ls-open" title={title + ' · ' + format} aria-label={'Inspect ' + gym.code + ' · ' + title}
          data-studio-focus={focus === item.key || undefined} onClick={e => {
            origin.current = e.currentTarget.getBoundingClientRect();
            choose(item); setGround('Auto'); open('inspect');
          }}>
          <ArtworkPreview key={item.key} item={item} />
          <Expand />
        </button>
        {select(item)}{heart(item)}
      </div>
      {!overview && <div className="ls-caption">
        <div><b>{title}</b><span>{format}{logo.width && logo.height ? ' · ' + logo.width + ' × ' + logo.height : ''}</span></div>
        <button title="Download original" aria-label={'Download original ' + title} disabled={busy} onClick={() => download([item])}><Download /></button>
      </div>}
    </article>;
  }
  function actions(items: Artwork[]) {
    const originalsOnly = items.some(originalOnly);
    return <>
      <button onClick={() => copy(items)}><Copy />{items.length > 1 ? 'Copy URLs' : 'Copy URL'}</button>
      <button onClick={() => download(items)} disabled={busy}><Download />{items.length > 1 ? 'Originals ZIP' : 'Original'}</button>
      {originalsOnly ? <span>Original format only</span> :
        <button className="ls-cta" onClick={() => format(items)}><SlidersHorizontal />Format &amp; export</button>}
    </>;
  }
  function changeGym(ids: string[]) {
    setGymIds(ids); resetScroll();
  }
  function browse() {
    return <>
      <div className="ls-library-head">
        <div className="ls-heading">
          <h2>{title}</h2>
          {single && <span className="ls-brand" aria-label="Gym colors">{palette(single).map((c,i) => <i key={i} title={c} style={{ background: c }} />)}</span>}
          <label className="ls-search"><Search /><input type="search" aria-label="Search collection" placeholder="Search logos" value={query}
            onChange={e => { setQuery(e.target.value); resetScroll(); }} /></label>
          <button onClick={() => { setCompact(!overview); resetScroll(); }}>
            {overview ? <><LayoutGrid />Show details</> : <><Grid3X3 />Compact view</>}
          </button>
        </div>
        <OptionsRow label="Logo collections" value={group} tabs>
          {[...categories, ALL, FAVORITES].map(name => <button key={name} aria-pressed={group === name}
            onClick={() => switchGroup(name)}>
            {name === FAVORITES && <Heart />}{name}
            <span>{scopeItems.filter(a => inGroup(a, name, favorites)).length}</span>
          </button>)}
        </OptionsRow>
        <div className="ls-filters">
          <OptionsRow label="Refine collection" value={filter}>
            <button aria-pressed={!filter} onClick={() => { setFilter(''); resetScroll(); }}>All styles</button>
            {Object.entries(quickFilters).map(([name, test]) => {
              const count = collection.filter(a => test(a) && matchesArt(a, query, '')).length;
              return count || name === filter ? <button key={name} aria-pressed={filter === name}
                onClick={() => { setFilter(name); resetScroll(); }}>{name} <span>{count}</span></button> : null;
            })}
          </OptionsRow>
          <button disabled={!shown.length} onClick={() => setPicks([...new Set([...picks, ...shown.map(a => a.key)])])}>
            <CheckSquare />{single ? 'Select all' : 'Select shown'} ({shown.length})</button>
        </div>
        {!single && <p>Arrows swap one gym’s logo, including in your selection.</p>}
        {group === ALL && scopeItems.some(a => a.groups.length > 1) && <p>Files in multiple collections appear once per gym here.</p>}
        {group === FAVORITES && <p>Favorites are saved on this browser for your account.</p>}
      </div>
      <div ref={scroll} className="ls-scroll">
        {results.length === 0 ? <div className="ls-empty">
          <Images /><h3>{group === FAVORITES && !collection.length ? 'Use the heart to save your favorites here.' : 'No matching artwork in this collection.'}</h3>
          <button onClick={() => switchGroup(ALL)}>Show all logos</button>
        </div> : <div className={'ls-grid' + (overview ? ' ls-compact' : '')} key={group + gymIds.join()}>
          {single ? results.map((a, i) => card(a, i)) : perGym.map(({ gym, list, item }, i) =>
            item ? card(item, i, list) : <article key={gym.id} className="ls-card ls-empty">
              <b>{gym.code}</b><p>No matches here</p><button onClick={() => { changeGym([gym.id]); switchGroup(ALL); }}>Browse {gym.code}</button>
            </article>)}
        </div>}
      </div>
    </>;
  }
  function stage() {
    const inspected = !comparing && active;
    return <>
      <div className="ls-heading ls-stage-head">
        <button onClick={back}><ArrowLeft />Library</button>
        <h2>{inspected ? active.gym.name : 'Compare logos'}</h2>
        {inspected && <Stepper item={active} list={inspectList} choose={choose} />}
      </div>
      <div className="ls-scroll ls-stage" ref={scroll}>
        <div className="ls-options ls-swatches" role="group" aria-label="Preview background">
          <b>Preview on</b>
          {['Auto','Light','Dark','Clear',...colors].map(c => <button key={c} aria-label={'Preview on ' + c}
            title={c} aria-pressed={ground === c} style={c.startsWith('#') ? { background: c } : undefined}
            onClick={() => setGround(c)}>{!c.startsWith('#') && c}</button>)}
        </div>
        <div className={'ls-boards count-' + displayed.length}>
          {displayed.map((item, i) => {
            const pool = results.includes(item) ? results : allArt.filter(a => a.groups.some(g => item.groups.includes(g)));
            const list = pool.filter(a => a.gym === item.gym && (a === item || !picks.includes(a.key)));
            const swap = (next: Artwork) => setPicks(selected.map(s => s === item ? next.key : s.key));
            return <article key={i} className="ls-board">
              {comparing && <div className="ls-between"><b>{item.gym.code}</b>
                {i === 0 ? <span><Pin />Pinned</span> : <>
                  {list.includes(item) && <Stepper item={item} list={list} choose={swap} />}
                  <button title="Pin as reference" onClick={() => setPicks([item.key, ...picks.filter(k => k !== item.key)])}><Pin />Pin</button>
                </>}
              </div>}
              <div tabIndex={-1} data-studio-focus={i === 0 || undefined} className="ls-canvas"
                onTouchStart={e => { touch.current = { x: e.touches[0].clientX, y: e.touches[0].clientY }; }}
                onTouchEnd={e => {
                  const start = touch.current; touch.current = undefined;
                  if (!inspected || !start) return;
                  const dx = start.x - e.changedTouches[0].clientX;
                  if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(start.y - e.changedTouches[0].clientY)) {
                    choose(stepArt(inspectList, item.key, dx > 0 ? 1 : -1));
                  }
                }}>
                <ArtworkPreview item={item} key={item.key} ground={ground} />
              </div>
              <div className="ls-caption">
                <div><b>{item.title}</b><LogoFileDetails url={item.logo.file_url} /></div>
                {heart(item)}
                {comparing && <button aria-label={'Remove ' + item.title} onClick={() => {
                  setPicks(toggle(picks, item.key)); if (selected.length <= 2) back();
                }}><X /></button>}
              </div>
            </article>;
          })}
        </div>
        {inspected && <div className="ls-strip">
          {inspectList.map(item => <button key={item.key} aria-label={'Show ' + item.title} aria-current={active === item}
            onClick={() => choose(item)}><ArtworkPreview item={item} /></button>)}
        </div>}
      </div>
    </>;
  }
  function review() {
    return <>
      <div className="ls-heading ls-stage-head">
        <button onClick={back}><ArrowLeft />Library</button>
        <h2>Selected logos ({selected.length})</h2>
      </div>
      <div className="ls-scroll" ref={scroll}>
        <div className="ls-grid">
        {selected.map(item => <article className="ls-card" key={item.key}>
          <div className="ls-between"><b>{item.gym.code}</b>
            <button onClick={() => { setPicks(toggle(picks, item.key)); if (selected.length === 1) back(); }}><X />Remove</button>
          </div>
          <div className="ls-tile"><ArtworkPreview item={item} /></div>
          <div className="ls-caption"><b>{item.title}</b></div>
        </article>)}
        </div>
      </div>
    </>;
  }
  function tray() {
    if (mode === 'inspect' && active) return <footer className="ls-tray">
      <button aria-pressed={picks.includes(active.key)} onClick={() => setPicks(toggle(picks, active.key))}>
        {picks.includes(active.key) ? <Check /> : <Plus />}{picks.includes(active.key) ? 'Selected' : 'Select'}</button>
      {compareButton()}
      {actions([active])}
    </footer>;
    if (comparing) return <footer className="ls-tray"><span>Backgrounds are for preview only.</span>{actions(selected)}</footer>;
    return <footer className="ls-tray">
        {selected.length === 0 ? <span><Plus />Select 2–4 to compare, or any number to download together.</span> : <>
        <button className="ls-selection" onClick={() => mode === 'review' ? back() : open('review')}>
          {selected.slice(0, 3).map(a => <ArtworkPreview key={a.key} item={a} />)}
          {mode === 'review' ? 'Return to library' : selected.length + ' selected' + (hidden ? ' · ' + hidden + ' outside view' : '')}
        </button>
        <button onClick={() => { setPicks([]); if (mode === 'review') back(); }}>Clear</button>
        {compareButton()}
        {actions(selected)}
      </>}
    </footer>;
  }
  function compareButton() {
    return selected.length >= 2 && selected.length <= 4 && <button onClick={() => { setGround('Auto'); open('compare'); }}>
      <Columns2 />Compare {selected.length}</button>;
  }
  const shellStyle = { '--ink': single ? ink(single) : '#10243d', '--stripe': single ? palette(single)[0] : '#14b8a6' } as CSSProperties;
  return <Dialog.Root open onOpenChange={open => { if (!open) onClose(); }}>
    <Dialog.Portal>
      <Dialog.Overlay className="ls-overlay" />
      <Dialog.Content aria-describedby={undefined} className="ls" style={shellStyle}
        onEscapeKeyDown={event => { event.preventDefault(); back(); }}
        onKeyDown={e => {
          if (mode !== 'inspect' || !active || !inspectList.length || e.altKey || e.ctrlKey || e.metaKey) return;
          if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
            e.preventDefault(); choose(stepArt(inspectList, active.key, e.key === 'ArrowRight' ? 1 : -1));
          }
        }}>
        <header className="ls-header">
          <Dialog.Title><Layers />Logo studio</Dialog.Title>
          <span>Admin preview</span>
          <div className="ls-switch">
            <button onClick={onClose}><ArrowLeft />Current experience</button>
            <span><Check />New experience</span>
          </div>
          <Dialog.Close aria-label="Close studio"><X /></Dialog.Close>
        </header>
        <div className="ls-body">
          {mode === 'gallery' && <Scope gyms={gyms} selected={scope} change={changeGym} />}
          <section className="ls-main">
            {mode === 'gallery' && browse()}
            {visibleStage && stage()}
            {mode === 'review' && review()}
            {mode === 'format' && <LogoFormats items={formats} back={back} />}
            {fallback && <div className="ls-notice"><textarea readOnly value={fallback} aria-label="Original URLs" onFocus={e => e.target.select()} />
              <button onClick={() => setFallback('')}>Close</button></div>}
            {message && <div className="ls-notice" role="status">{message}
              {busy && <button onClick={() => job.current?.abort()}>Cancel</button>}</div>}
            {mode !== 'format' && tray()}
          </section>
        </div>
      </Dialog.Content>
    </Dialog.Portal>
  </Dialog.Root>;
}
