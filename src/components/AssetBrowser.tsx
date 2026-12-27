import { useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import {
  ArrowLeft, Check, ChevronRight, CirclePlay, Copy, Download, Grid3X3, Images, Layers, LayoutGrid,
  Loader2, Maximize, MessageCircle, Minus, Moon, PanelsTopLeft, Phone, Plus, Search, Shapes,
  SquareCheck, Sun, Trophy, X,
} from 'lucide-react';
import type { GymElement, GymWithColors } from '@/hooks/useGyms';
import { useToast } from '@/hooks/use-toast';
import { assetCaption, assetLink, collections, contactPngs, groupTitle, matchesAsset, toggleAssets } from '@/lib/assetLibrary';
import { elementFilename, elementSource, isInlineSvg } from '@/lib/brandElements';
import { copyText } from '@/lib/copyText';
import { theme, type Vars } from '@/lib/logoAppearance';
import { logoColumns } from '@/lib/logoStudio';
import { LogoPreview } from './LogoPreview';
import './LogoWorkbench.css';
import './LogoBrowser.css';
import './AssetBrowser.css';

type Props = {
  gym: GymWithColors;
  elements: GymElement[];
  heading?: string;
  body?: string;
  busy: string | null;
  download: (items: GymElement[], zip?: boolean, png?: boolean) => Promise<void>;
  socialActions: (item: GymElement) => ReactNode;
};

const icons = {all: Images, icon: Trophy, shape: Shapes, social: MessageCircle, contact: Phone,
  banner: PanelsTopLeft, divider: Minus, animation: CirclePlay, background: Images};
const layouts = [['Collections', Layers], ['Grid', LayoutGrid], ['Fit all', Maximize]] as const;
type Layout = typeof layouts[number][0];
const copyValue = (item:GymElement) => isInlineSvg(item.svg_data)
  ? item.svg_data : assetLink(item.svg_data);
const nameOf = (item:GymElement) => item.display_name || groupTitle(item.element_type);

function Artwork({item, dark, measure}: {
  item: GymElement;
  dark: boolean;
  measure?: (id:string) => void;
}) {
  const [failed, setFailed] = useState(false);
  return <span className="lw-thumb" data-dark={dark}>
    {failed ? <span className="lb-failed">{assetCaption(item)} · Unavailable</span> :
      <img alt="" src={elementSource(item)} onError={() => setFailed(true)}
        onLoad={e => {
          const img = e.currentTarget;
          if (item.element_type === 'banner' && img.naturalWidth < img.naturalHeight * .6) measure?.(item.id);
        }} />}
  </span>;
}

export default function AssetBrowser({ gym, elements, busy, download, heading, body, socialActions }: Props) {
  const [layout, setLayout] = useState<Layout>('Fit all');
  const [category, setCategory] = useState('all');
  const [folder, setFolder] = useState('');
  const [search, setSearch] = useState('');
  const [dark, setDark] = useState(false);
  const [selected, setSelected] = useState(new Set<string>());
  const [review, setReview] = useState(false);
  const [previewId, setPreviewId] = useState('');
  const [tall, setTall] = useState(new Set<string>());
  const panel = useRef<HTMLDivElement>(null);
  const anchor = useRef<HTMLButtonElement>();
  const origin = useRef('center');
  const { toast } = useToast();
  const { vars, palette } = theme(gym);
  const groups = collections(elements);
  const picked = elements.filter(item => selected.has(item.id));
  const reviewing = review && !!picked.length;
  const filter = folder || category;
  const activeLayout = reviewing && layout === 'Collections' ? 'Fit all' : layout;
  const stacks = activeLayout === 'Collections' && !folder;
  const fit = activeLayout === 'Fit all';
  const matches = elements.filter(item => matchesAsset(item, search));
  const shown = reviewing ? picked : matches.filter(item => filter === 'all' || item.element_type === filter);
  const buckets = collections(shown);
  const allSelected = !!shown.length && shown.every(item => selected.has(item.id));
  const split = fit && buckets.length > 1;
  const current = shown.find(item => item.id === previewId);
  const mode = stacks ? 'collections' : fit ? 'fit' : 'grid';
  const context = [mode,filter,reviewing,search].join('|');

  useLayoutEffect(() => {
    document.getElementById('assets-heading')?.focus({ preventScroll: true });
  }, []);
  useLayoutEffect(() => {
    const node = panel.current;
    if (!node) return;
    node.scrollTop = 0;
    if (split || mode === 'grid') return;
    const measure = () => {
      const style = getComputedStyle(node);
      const width = node.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
      const height = node.clientHeight - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom);
      const count = mode === 'collections' ? buckets.length : shown.length;
      const cols = mode === 'collections' && count === 7 && width >= 620 && height >= 270
        ? 4 : logoColumns(count, width, height, parseFloat(style.columnGap));
      node.style.setProperty('--ab-cols', String(Math.max(1, Math.min(cols, Math.floor(width / (mode === 'collections' ? 140 : 54))))));
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    return () => observer.disconnect();
  }, [context, mode, split, buckets.length, shown.length]);

  function choose(type:string) {
    setCategory(type);
    setFolder('');
    setReview(false);
    setSearch('');
    if (layout === 'Collections' && type !== 'all') setLayout('Fit all');
  }
  function switchLayout(next:Layout) {
    if (next === 'Collections') {
      setCategory('all');
      setFolder('');
      setReview(false);
    }
    setLayout(next);
  }
  function openGroup(type:string, button:HTMLButtonElement) {
    const box = button.getBoundingClientRect(), frame = panel.current!.getBoundingClientRect();
    origin.current = (box.left + box.width/2 - frame.left) + 'px ' + (box.top + box.height/2 - frame.top) + 'px';
    setFolder(type);
    setLayout('Fit all');
  }
  function toggle(items:GymElement[]) {
    const next = toggleAssets(selected,items);
    setSelected(next);
    if (!next.size) setReview(false);
  }
  async function copy(items:GymElement[]) {
    const ok = await copyText(items.map(copyValue).join('\n'));
    toast({variant:ok?'default':'destructive', description:!ok ? 'Could not copy. Please try again.'
      : items.length > 1 ? items.length+' assets copied.' : nameOf(items[0])+' copied.'});
  }
  function measureBanner(id:string) {
    setTall(old => old.has(id) ? old : new Set([...old,id]));
  }
  function back() {
    if (reviewing) setReview(false);
    else if (folder) switchLayout('Collections');
    else choose('all');
  }
  const tile = (item:GymElement, index:number) => {
    const title = nameOf(item), checked = selected.has(item.id);
    const svg = /\.svg$/i.test(elementFilename(item));
    const copyLabel = isInlineSvg(item.svg_data) ? 'Copy SVG' : 'Copy URL';
    return <div className="lb-file" key={item.id} data-element-id={item.id} data-activity-asset={title}
      data-selected={checked} style={{'--lag': Math.min(index,8)*14+'ms'} as Vars}>
      <button className="lb-art" title={title} aria-label={'Preview '+title} onClick={event => {
        anchor.current = event.currentTarget;
        setPreviewId(item.id);
      }}>
        <Artwork item={item} dark={dark} measure={measureBanner}/>
        <span className="lb-name">
          {item.element_type === 'animation' && <CirclePlay/>}
          <span>{fit ? assetCaption(item) : title}</span>
        </span>
      </button>
      <button className="lb-check" aria-pressed={checked} title={checked?'Deselect':'Select'}
        aria-label={'Select '+title} onClick={() => toggle([item])}>{checked ? <Check/> : <Plus/>}</button>
      <div className={fit ? 'lb-quick':'ab-actions'}>
        <button title={'Download '+title} aria-label={'Download '+title} disabled={!!busy} onClick={() => download([item])}>
          {busy === item.id ? <Loader2 className="animate-spin"/> : <Download/>}{!fit && (svg?'SVG':'Download')}
        </button>
        {!fit && svg && <button disabled={!!busy} onClick={() => download([item],false,true)}>PNG</button>}
        <button title={copyLabel} aria-label={copyLabel+' for '+title} onClick={() => copy([item])}><Copy/>{!fit && copyLabel}</button>
      </div>
    </div>;
  };

  // Pair the small sets on shared rows. A tall border can use the height
  // of both landscape rows, without cropping its artwork or altering the file.
  const group = (type:string) => buckets.find(b => b.type === type)?.items || [];
  const landscape = group('banner').filter(item => !tall.has(item.id));
  const portrait = group('banner').filter(item => tall.has(item.id));
  const row = (type:string, items = group(type), label = groupTitle(type)) => {
    if (!items.length) return null;
    const Icon = icons[type] || Images;
    return <section className="ab-set" key={label} style={{'--n':items.length} as Vars}>
      <h3><Icon/>{label}</h3>
      <div>{items.map(tile)}</div>
    </section>;
  };
  const small = [['icon','shape'],['social','contact']];
  const other = buckets.filter(b => ![...small.flat(),'banner','divider'].includes(b.type));
  // Keep Next / Previous in the same visual order as the contact sheet.
  const sequence = split ? [...small.flat().flatMap(group), ...landscape, ...group('divider'), ...portrait,
    ...other.flatMap(b => b.items)] : shown;
  const previewItems = sequence.map(item => ({
    id:item.id, filename:elementFilename(item), file_url:elementSource(item), variant:groupTitle(item.element_type),
  }));
  const preview = previewItems.find(item => item.id === previewId);
  const pngs = current ? contactPngs(current) : [];
  const zip = (items:GymElement[], label:string) => <button className="ab-zip" disabled={!!busy || !items.length}
    onClick={() => download(items,true)}>{busy === 'zip'? <Loader2 className="animate-spin"/>:<Download/>}{label}</button>;
  const inside = !!folder || reviewing;
  return <>
    <section id="brand-elements" data-brand-elements className="lw ab" data-browsing="true" aria-label="Asset library"
      style={{...vars, '--lw-heading':heading ? JSON.stringify(heading)+', sans-serif' : 'sans-serif',
        '--lw-body':body ? JSON.stringify(body)+', sans-serif' : 'sans-serif'} as CSSProperties}
      onKeyDown={e => {
        if (e.key !== 'Escape' || current) return;
        if (search) setSearch('');
        else if (inside || category !== 'all') back();
      }}>
      <div className="lb-body">
        <nav className="lb-rail" aria-label="Asset categories">
          <div className="lb-brand">
            <div className="lb-kicker"><i/>Asset library</div>
            <h2 id="assets-heading" tabIndex={-1}>{gym.name}</h2>
            <span>{gym.colors.map(color => <i key={color.id} style={{background:color.color_hex}}/>)}</span>
          </div>
          <div className="lb-links">
            {[{type:'all',items:elements},...groups].map(({type,items}) => {
              const Icon = icons[type] || Grid3X3;
              return <button key={type} aria-pressed={!reviewing && filter === type} onClick={() => choose(type)}>
                <Icon/>{type === 'all' ? 'All assets' : groupTitle(type)}<b>{items.length}</b>
              </button>;
            })}
          </div>
          <div className="ab-download">{!reviewing && zip(shown, (filter === 'all' && !search ? 'Download all' : 'Download shown')+' ('+shown.length+')')}</div>
        </nav>
        <div className="lb-work">
          <div className="lb-tools">
            {inside && <button className="lb-up" onClick={back}><ArrowLeft/>{reviewing ? 'Back to assets':'Collections'}</button>}
            <div className="lb-layout" role="group" aria-label="Asset layout">
              {layouts.map(([name,Icon]) => inside && name === 'Collections' ? null :
                <button key={name} aria-pressed={activeLayout === name} onClick={() => switchLayout(name)}><Icon/>{name}</button>)}
            </div>
            {!reviewing && <label className="lb-search"><Search/>
              <input value={search} aria-label="Search assets" placeholder="Search assets" onChange={e => setSearch(e.target.value)}/>
              {search && <button aria-label="Clear search" onClick={() => setSearch('')}><X/></button>}
            </label>}
            <button className="lb-filter" aria-pressed={dark} title="Change preview background" aria-label="Dark preview background" onClick={() => setDark(!dark)}>
              {dark ? <Sun/> : <Moon/>}
            </button>
            {!reviewing && <button className="lb-all" disabled={!shown.length} onClick={() => toggle(shown)}>
              <SquareCheck/>{allSelected?'Deselect':'Select all'} · {shown.length}
            </button>}
          </div>
          <div ref={panel} key={context} className={'ab-panel ab-'+mode} data-grouped={split}
            data-expanded={!!folder} data-selecting={!!picked.length} style={{'--from':origin.current} as Vars}>
            {!shown.length ? <div className="lb-empty" role="status">{!elements.length ? 'No assets available.' : <>
              No matches. <button onClick={() => choose('all')}>Show all assets</button></>}</div> :
              stacks ? buckets.map(({type,items}) =>
                <div className="lb-stack-wrap" key={type}>
                  <button className="lb-stack" aria-label={'Open '+groupTitle(type)+' · '+items.length}
                    onClick={e => openGroup(type,e.currentTarget)}>
                    <span className="lb-fan">{items.slice(0,3).map(item => <Artwork key={item.id} item={item} dark={dark}/>)}</span>
                    <span className="lb-caption">{groupTitle(type)}<b>{items.length}</b><ChevronRight/></span>
                  </button>
                </div>) :
              split ? <div className="ab-mosaic">
                {small.map(pair => pair.some(t => group(t).length > 0) &&
                  <div key={pair[0]} className="ab-band">{pair.map(type => row(type))}</div>)}
                {(landscape.length > 0 || group('divider').length > 0 || portrait.length > 0) &&
                  <div className="ab-band ab-strips" style={{flexGrow:Math.max(1,Number(!!landscape.length)+Number(!!group('divider').length))}}>
                    {(!!landscape.length || !!group('divider').length) && <div className="ab-horizontal">
                      {row('banner',landscape)}{row('divider')}
                    </div>}
                    {row('banner', portrait, 'Vertical banners')}
                  </div>}
                {other.map(({type}) => row(type))}
              </div> : sequence.map(tile)}
          </div>
        </div>
      </div>
      {!!picked.length && <div className="lb-tray" role="group" aria-label="Selected assets">
        <button className="lb-review" onClick={() => setReview(!reviewing)}>
          <Check/><strong aria-live="polite">{picked.length} selected</strong>{reviewing ? ' · Back' : ' · Review'}
        </button>
        <button onClick={() => copy(picked)}><Copy/>{picked.some(item => isInlineSvg(item.svg_data))?'Copy artwork':'Copy URLs'}</button>
        {zip(picked, 'Download selected')}
        <button className="lb-clear" aria-label="Clear selection" title="Clear selection" onClick={() => {setSelected(new Set()); setReview(false);}}><X/></button>
      </div>}
    </section>
    {preview && current && <LogoPreview logo={preview} logos={previewItems} palette={palette} kind="graphic"
      onChoose={item => setPreviewId(item.id)} onClose={() => {setPreviewId(''); anchor.current?.focus({preventScroll:true});}}
      copyValue={copyValue(current)} copyLabel={isInlineSvg(current.svg_data)?'Copy SVG':'Copy URL'}>
      <div className="ab-extras">
        {socialActions(current)}
        {pngs.length ? pngs.map((png,i) => <div className="ab-png" key={png.svg_data}>
          <button disabled={!!busy} onClick={() => download([png])}><Download/>{i ? 'Large PNG · 1024 px' : 'Email PNG · 240 px'}</button>
          <button onClick={() => copy([png])} aria-label={'Copy '+png.display_name+' PNG URL'}><Copy/>Copy URL</button>
        </div>) : /\.svg$/i.test(elementFilename(current)) && <button disabled={!!busy} onClick={() => download([current],false,true)}><Download/>Download PNG</button>}
        <button onClick={() => toggle([current])}>{selected.has(current.id)?<><Check/>Deselect</>:<><Plus/>Select asset</>}</button>
      </div>
    </LogoPreview>}
  </>;
}
