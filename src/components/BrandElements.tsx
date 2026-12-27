import { type CSSProperties, lazy, Suspense, useLayoutEffect, useRef, useState } from 'react';
import { Download, Copy, Grid3X3, Rows3, Columns, Plus, Trash2, Moon, Sun, Loader2, Eye, ArrowUp, ArrowLeft, ChevronLeft, ChevronRight } from 'lucide-react';
import { useFontPairings, useGoogleFonts } from '@/hooks/useFontPairings';
import './BrandElements.css';
import type { GymElement, GymWithColors } from '@/hooks/useGyms';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { InlineRename } from '@/components/shared/InlineRename';
import { useToast } from '@/hooks/use-toast';
import { cn, scrollToSection } from '@/lib/utils';
import { LogoPreview, type PreviewAsset } from '@/components/LogoPreview';
import { contrast, luminance } from '@/lib/shade';
import { copyText } from '@/lib/copyText';
import { elementCollectionName, elementFilename, elementSource, elementTypes, elementTypeLabel, elementPng, isInlineSvg, loadElementFile } from '@/lib/brandElements';
import { safeFilename, saveDownload } from '@/lib/brandKit';
import { isActiveLogo } from '@/lib/logoOrder';
import { graphicRank, socialDestination } from '@/lib/publicGraphics';
import { contactPngs } from '@/lib/assetLibrary';

const AssetBrowser = import.meta.env.DEV ? lazy(() => import('./AssetBrowser')) : null;

const typeName = (type: string) => type === 'other' || !elementTypes.includes(type)
  ? elementTypeLabel(type) : elementCollectionName([{element_type: type}]);

interface Props {
  gym: GymWithColors;
  sharedNavigation?: boolean;
  library?: boolean;
  onBack?: (section?: string) => void;
  isAdmin: boolean;
  onUpload: () => void;
  onRename: (id: string, name: string) => void;
  onTypeChange: (id: string, type: string) => void;
  onDelete: (id: string, name: string) => void;
}

export function BrandElements({ gym, isAdmin, onUpload, onRename, onTypeChange, onDelete, onBack, sharedNavigation, library }: Props) {
  const [view, setView] = useState<'grid' | 'strip' | 'list'>('grid');
  const [category, setCategory] = useState('all');
  const [position, setPosition] = useState({ gym: gym.id, index: 0 });
  const [space, setSpace] = useState({ width: 0, height: 0 });
  const shelf = useRef<HTMLDivElement>(null);
  const touch = useRef<{ x: number; y: number }>();
  const standalone = !!onBack;
  const { data: fonts } = useFontPairings(standalone ? gym.id : undefined);
  const pairing = fonts?.[0];
  useGoogleFonts(pairing ? [pairing.heading_font, pairing.body_font] : []);
  useLayoutEffect(() => {
    const node = shelf.current;
    if (!standalone || library || !node) return;
    const measure = () => setSpace({ width: node.clientWidth, height: node.clientHeight });
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    return () => observer.disconnect();
  }, [standalone, library]);
  const [darkPreview, setDarkPreview] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [previewId, setPreviewId] = useState<string | null>(null);
  const { toast } = useToast();
  const accent = gym.colors[0]?.color_hex || '#111827';
  const ink = [...gym.colors].sort((a, b) => luminance(a.color_hex) - luminance(b.color_hex))[0]?.color_hex || '#111827';
  const darkFill = contrast(ink, '#FFFFFF') >= 4.5 ? ink : '#111827';
  const accentText = contrast(accent, '#FFFFFF') >= 4.5 ? '#FFFFFF' : contrast(accent, '#111111') >= 4.5 ? '#111111' : '#000000';
  const typeOrder: Record<string, number> = { icon: 0, social: 1, shape: 2, banner: 3, background: 4, divider: 5 };
  const orderedElements = [...gym.elements].sort((a, b) => graphicRank(a) - graphicRank(b)
    || (typeOrder[a.element_type] ?? 5) - (typeOrder[b.element_type] ?? 5));
  const socialActions = (element: GymElement) => {
    const url = element.element_type === 'social' && socialDestination(gym, element.display_name);
    if (!url) return null;
    return <div className="mb-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-[15px] font-semibold">
      <a href={url} target="_blank" rel="noopener noreferrer" className="text-slate-900 underline underline-offset-4"
        aria-label={`Open ${gym.name} on ${element.display_name}`}>Open<span className="asset-network"> {element.display_name}</span></a>
      <button type="button" className="text-slate-700 underline underline-offset-4" aria-label={`Copy ${element.display_name} link`}
        onClick={async () => {
          const ok = await copyText(url);
          toast({ variant: ok ? 'default' : 'destructive', description: ok ? 'Link copied.' : 'Could not copy the link.' });
        }}>Copy link</button>
    </div>;
  };
  const types = [...new Set(orderedElements.map(e => e.element_type))];
  const filter = types.includes(category) ? category : 'all';
  const collectionName = elementCollectionName(gym.elements);
  const visible = filter === 'all' ? orderedElements : orderedElements.filter(e => e.element_type === filter);
  // Page the shelf only. The viewer and ZIP always work across the full category.
  const compact = view === 'grid' && space.width < 580;
  const columns = view === 'list' ? 1 : compact ? 2
    : Math.max(1, Math.min(6, Math.floor((space.width + 14) / (view === 'strip' ? 430 : 294))));
  const rowHeight = view === 'list' ? (space.width < 420 ? 178 : space.width < 835 ? 154 : 122) : compact ? 210 : 224;
  const rows = view === 'strip' ? 1 : Math.max(1, Math.min(view === 'list' ? 8 : 3, Math.floor((space.height + 14) / rowHeight)));
  const perPage = columns * rows;
  const totalPages = Math.max(1, Math.ceil(visible.length / perPage));
  const cursor = position.gym === gym.id ? position.index : 0;
  const page = Math.min(totalPages - 1, Math.floor(cursor / perPage));
  const start = page * perPage;
  const shown = standalone ? visible.slice(start, start + perPage) : visible;
  // Keep pagination stable while letting shorter collections use larger previews.
  const gridRows = view === 'grid'
    ? Math.min(rows, Math.max(shown.length > 4 ? 2 : 1, Math.ceil(shown.length / columns)))
    : rows;
  const gridColumns = view === 'grid' ? Math.max(1, Math.ceil(shown.length / gridRows)) : columns;
  const layout = standalone ? {
    gridTemplateColumns: `repeat(${gridColumns}, minmax(0,1fr))`,
    gridTemplateRows: `repeat(${gridRows}, 1fr)`,
  } : undefined;
  const goTo = (index: number) => setPosition({gym: gym.id, index: Math.max(0, Math.min(index, visible.length - 1))});
  const jumpCount = Math.min(5, totalPages);
  const firstJump = Math.max(0, Math.min(page - 2, totalPages - jumpCount));
  const pageStyle = {
    '--asset-ink': darkFill, '--asset-fill': accent, '--asset-text': accentText,
    '--asset-trim': gym.colors[2]?.color_hex || gym.colors[1]?.color_hex || accent,
    '--asset-title': pairing ? JSON.stringify(pairing.heading_font) : 'inherit',
    fontFamily: pairing ? JSON.stringify(pairing.body_font) + ', sans-serif' : undefined,
  } as CSSProperties;
  const previewAssets: PreviewAsset[] = visible.map(element => ({
    id: element.id, filename: elementFilename(element), file_url: elementSource(element), variant: element.element_type,
  }));
  const preview = previewAssets.find(asset => asset.id === previewId);
  const previewElement = visible.find(element => element.id === previewId);
  const buttonClass = 'h-10 min-w-0 cursor-pointer px-2 text-[15px] font-semibold shadow-sm hover:brightness-90';
  const actionStyle = { backgroundColor: accent, color: accentText };
  const secondaryStyle = { backgroundColor: darkFill, color: '#FFFFFF' };

  const download = async (elements: GymElement[], zipped = false, png = false) => {
    if (busy) return;
    setBusy(zipped ? 'zip' : elements[0].id);
    try {
      if (!zipped) {
        const blob = await loadElementFile(elements[0]);
        saveDownload(png ? await elementPng(blob) : blob, png ? elementFilename(elements[0]).replace(/\.svg$/i, '.png') : elementFilename(elements[0]));
      }
      else {
        const { default: JSZip } = await import('jszip');
        const zip = new JSZip();
        const folder = `${safeFilename(gym.code)}-${elementCollectionName(elements)}`;
        const used = new Set<string>();
        const addFile = (original: string, blob: Blob) => {
          let name = original, suffix = 2;
          while (used.has(name.toLowerCase())) name = original.replace(/(\.[^.]+)?$/, `-${suffix++}$1`);
          used.add(name.toLowerCase());
          zip.file(`${folder}/${name}`, blob);
          return name;
        };
        for (let i = 0; i < elements.length; i += 4) {
          const batch = await Promise.all(elements.slice(i, i + 4).map(async element => ({ element, blob: await loadElementFile(element) })));
          for (const { element, blob } of batch) {
            const name = addFile(elementFilename(element), blob);
            const prepared = library ? contactPngs(element) : [];
            if (prepared.length) {
              for (const png of prepared) addFile(elementFilename(png), await loadElementFile(png));
            } else if (blob.type === 'image/svg+xml') {
              addFile(name.replace(/\.svg$/i, '.png'), await elementPng(blob));
            }
          }
        }
        saveDownload(await zip.generateAsync({ type: 'blob', compression: 'DEFLATE' }), `${folder}.zip`);
      }
      toast({ description: `${elements.length === 1 ? elementCollectionName(elements, false) : `${elements.length} ${elementCollectionName(elements).toLowerCase()}`} downloaded.` });
    } catch (error) {
      toast({ variant: 'destructive', description: error instanceof Error ? error.message : 'Download could not finish. Please try again.' });
    } finally { setBusy(null); }
  };

  if (library && AssetBrowser) return <Suspense fallback={<p role="status">Loading assets…</p>}>
    <AssetBrowser key={gym.id} gym={gym} elements={orderedElements} busy={busy} download={download}
      heading={pairing?.heading_font} body={pairing?.body_font} socialActions={socialActions} />
  </Suspense>;

  if (!gym.elements.length && !isAdmin && !standalone) return null;
  return <><Card id="brand-elements" data-brand-elements className="mb-8 scroll-mt-24 border-2 bg-white shadow-xl" style={standalone ? pageStyle : { borderColor: `${accent}65` }}>
    <CardHeader className="asset-controls gap-3 p-4 sm:p-6 sm:pb-4">
      <div className={standalone ? 'asset-mast' : 'contents'}>
      {onBack && <>
        {!sharedNavigation && <Button className="asset-return" onClick={() => onBack()}><ArrowLeft size={20}/>Brand kit</Button>}
        <h1 id="assets-heading" tabIndex={-1}>{gym.name} <span>Assets</span></h1>
      </>}
      {!sharedNavigation && <nav aria-label={`Browse from ${standalone ? 'assets' : collectionName.toLowerCase()}`} className="flex flex-wrap gap-2">
        {[...(gym.logos.some(isActiveLogo) || isAdmin && gym.logos.length ? [{ id: 'logo-gallery', label: 'Logos' }] : []), { id: 'brand-colors', label: 'Brand colors' },
          ...(gym.logos.some(logo => logo.variant === 'Primary logos') ? [{ id: 'brand-fonts', label: 'Fonts' }] : [])].map(section =>
          <Button key={section.id} onClick={() => onBack ? onBack(section.id) : scrollToSection(section.id)} className={buttonClass} style={standalone ? undefined : secondaryStyle}>{!standalone && <ArrowUp className="mr-1 h-4 w-4" />}{section.label}</Button>)}
      </nav>}
      <div className="flex flex-wrap items-center justify-between gap-3">
        {!standalone && <CardTitle className="text-2xl text-slate-950">{collectionName} <span className="text-base font-medium">({gym.elements.length})</span></CardTitle>}
        <div className="flex flex-wrap gap-2">
          {!!gym.elements.length && <Button disabled={!!busy || !visible.length} onClick={() => download(visible, true)} className={buttonClass} style={actionStyle}>
            {busy === 'zip' ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Download className="mr-2 h-4 w-4" />}Download {standalone ? `${filter === 'all' ? 'all' : typeName(filter).toLowerCase()} (${visible.length})` : filter === 'all' ? 'all' : 'shown'}
          </Button>}
          {isAdmin && <Button onClick={onUpload} className={buttonClass} style={secondaryStyle}><Plus className="mr-2 h-4 w-4" />Add graphics</Button>}
        </div>
      </div>
      </div>
      {!!gym.elements.length && <div className="asset-tools flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2" role="group" aria-label="Graphic categories">
          {['all', ...types].map(type => <Button key={type} aria-pressed={filter === type} onClick={() => { if (filter !== type) { setCategory(type); goTo(0); } }}
            className={cn(buttonClass, 'capitalize')} style={filter === type ? actionStyle : secondaryStyle}>
            {type === 'all' ? 'All' : standalone ? typeName(type) : elementTypeLabel(type)} <span>{standalone ? '' : '· '}{type === 'all' ? gym.elements.length : gym.elements.filter(e => e.element_type === type).length}</span>
          </Button>)}
        </div>
        <div className="flex gap-2" role="group" aria-label="Graphic views">
          {([{ value: 'grid', label: 'Grid', Icon: Grid3X3 }, { value: 'strip', label: 'Strip', Icon: Columns }, { value: 'list', label: 'List', Icon: Rows3 }] as const).map(({ value, label, Icon }) =>
            <Button key={value} title={label} aria-label={`${label} view`} aria-pressed={view === value} onClick={() => setView(value)} className={cn(buttonClass, 'px-3')} style={view === value ? actionStyle : secondaryStyle}><Icon className="h-4 w-4" /></Button>)}
          <Button onClick={() => setDarkPreview(!darkPreview)} title="Change preview background" aria-label="Change graphic preview background" aria-pressed={darkPreview} className={cn(buttonClass, 'px-3')} style={secondaryStyle}>
            {darkPreview ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </Button>
        </div>
      </div>}
    </CardHeader>
    <CardContent ref={shelf} className="asset-shelf p-3 pt-0 sm:p-6 sm:pt-0"
      onTouchStart={e => { const t = e.touches[0]; touch.current = e.touches.length === 1 ? { x: t.clientX, y: t.clientY } : undefined; }}
      onTouchEnd={e => {
        if (!standalone || !touch.current) return;
        const dx = e.changedTouches[0].clientX - touch.current.x;
        if (Math.abs(dx) > Math.max(55, Math.abs(e.changedTouches[0].clientY - touch.current.y) * 2)) goTo(start + (dx < 0 ? perPage : -perPage));
        touch.current = undefined;
      }}>
      {!gym.elements.length ? <p className="text-base text-slate-950">{standalone ? 'No graphics have been published for this gym.' : 'Add dividers, banners, backgrounds or icons to this kit.'}</p> :
        <div data-graphic-view={view} style={layout}
          className={cn(view === 'strip' ? 'flex snap-x snap-mandatory gap-4 overflow-x-auto pb-4' : 'grid auto-rows-fr gap-4', view === 'grid' && (filter === 'social' ? 'grid-cols-1 sm:grid-cols-2 xl:grid-cols-4' : 'grid-cols-1 sm:grid-cols-2 xl:grid-cols-3'))}>
          {shown.map(element => <article key={element.id} data-element-id={element.id} data-activity-asset={element.display_name || element.element_type} className={cn('flex min-w-0 flex-col rounded-xl border-2 bg-white p-4 shadow-md', view === 'strip' && 'w-[min(90%,440px)] shrink-0 snap-start', view === 'list' && 'sm:grid sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] sm:items-center sm:gap-5')} style={{ borderColor: `${accent}55` }}>
            <button type="button" aria-label={`Preview ${elementCollectionName([element], false).toLowerCase()}: ${element.display_name || element.element_type}`} onClick={() => setPreviewId(element.id)}
              className="group relative flex h-40 w-full min-w-0 cursor-pointer items-center justify-center overflow-hidden rounded-lg border border-slate-300 p-2 transition-shadow hover:shadow-lg focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2" style={{ backgroundColor: darkPreview ? darkFill : '#FFFFFF' }}>
              <img src={elementSource(element)} alt={element.display_name || element.element_type} className="max-h-full w-full object-contain" loading="lazy" />
              <span className="absolute right-2 top-2 flex items-center gap-1 rounded-full px-2 py-1 text-[15px] font-semibold shadow-md" style={secondaryStyle}><Eye className="h-4 w-4" />{!standalone && 'Preview'}</span>
            </button>
            <div className="flex min-w-0 flex-1 flex-col">
              <h3 className="my-3 break-words text-base font-bold text-slate-950">
                {isAdmin ? <InlineRename value={element.display_name || element.element_type} onSave={name => onRename(element.id, name)} /> : element.display_name || element.element_type}
              </h3>
              {socialActions(element)}
              <div className={cn('mt-auto grid gap-2', /\.svg$/i.test(elementFilename(element)) ? 'grid-cols-3' : 'grid-cols-2')}>
                <Button disabled={!!busy} onClick={() => download([element])} className={buttonClass} style={actionStyle} title="Download">
                  <Download className="hidden h-4 w-4 shrink-0 sm:block" />
                  {/\.svg$/i.test(elementFilename(element)) ? 'SVG' : <span>Download</span>}
                </Button>
                {/\.svg$/i.test(elementFilename(element)) && <Button disabled={!!busy} onClick={() => download([element], false, true)} className={buttonClass} style={secondaryStyle}>PNG</Button>}
                <Button title="Copy artwork" onClick={async () => {
                  const value = isInlineSvg(element.svg_data) ? element.svg_data : new URL(element.svg_data, window.location.origin).href;
                  const ok = await copyText(value);
                  toast({ variant: ok ? 'default' : 'destructive', description: ok ? 'Copied.' : 'Could not copy. Please try again.' });
                }} className={buttonClass} style={secondaryStyle}>
                  <Copy className={/\.svg$/i.test(elementFilename(element)) ? 'hidden' : 'hidden h-4 w-4 shrink-0 sm:block'} />
                  <span>{isInlineSvg(element.svg_data) ? 'Copy SVG' : 'Copy URL'}</span>
                </Button>
              </div>
              {isAdmin && <div className="mt-2 flex gap-2">
                <Select value={element.element_type} onValueChange={type => onTypeChange(element.id, type)}>
                  <SelectTrigger aria-label="Graphic category" className="min-w-0 flex-1 capitalize text-slate-950"><SelectValue /></SelectTrigger>
                  <SelectContent>{[...new Set([...elementTypes, element.element_type])].map(type => <SelectItem key={type} value={type} className="capitalize">{elementTypeLabel(type)}</SelectItem>)}</SelectContent>
                </Select>
                <Button onClick={() => onDelete(element.id, element.display_name || element.element_type)} aria-label={`Delete ${element.display_name || element.element_type}`} className={buttonClass} style={{ backgroundColor: '#b91c1c', color: '#FFFFFF' }}><Trash2 className="h-4 w-4" /></Button>
              </div>}
            </div>
          </article>)}
        </div>}
    </CardContent>
    {standalone && visible.length > 0 && <nav className="asset-pages" aria-label="Asset pages">
      <span aria-live="polite">{shown.length === 1 ? start + 1 : `${start + 1}–${start + shown.length}`} of {visible.length}</span>
      {totalPages > 1 && <>
      <Button disabled={!page} aria-label="Previous page" onClick={() => goTo(start - perPage)}><ChevronLeft/><span>Previous</span></Button>
      <strong className="md:sr-only">Page {page + 1} of {totalPages}</strong>
      <div className="hidden md:flex gap-2">
        {Array.from({ length: jumpCount }, (_, i) => firstJump + i).map(i =>
          <Button key={i} aria-label={`Page ${i + 1} of ${totalPages}`} aria-current={i === page ? 'page' : undefined}
            onClick={() => goTo(i * perPage)}>{i + 1}</Button>)}
      </div>
      <Button disabled={page + 1 >= totalPages} aria-label="Next page" onClick={() => goTo(start + perPage)}><span>Next</span><ChevronRight/></Button>
      </>}
    </nav>}
  </Card>
    {preview && previewElement && <LogoPreview logo={preview} logos={previewAssets} kind="graphic"
      palette={gym.colors.map(color => color.color_hex)} onChoose={asset => {
        setPreviewId(asset.id);
        if (standalone) goTo(visible.findIndex(element => element.id === asset.id));
      }} onClose={() => setPreviewId(null)}
      copyValue={isInlineSvg(previewElement.svg_data) ? previewElement.svg_data : new URL(previewElement.svg_data, window.location.origin).href}
      copyLabel={isInlineSvg(previewElement.svg_data) ? 'Copy SVG' : 'Copy URL'} />}
  </>;
}
