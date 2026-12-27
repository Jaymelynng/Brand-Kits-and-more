import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  ArrowLeft, ArrowRight, Check, ChevronRight, Columns2, Copy, Download, Heart,
  Mail, Monitor, Pin, X, AlignLeft, AlignCenter, AlignRight, FolderInput,
  FileText, Instagram, Plus, Scaling, LayoutGrid,
} from 'lucide-react';
import type { GymWithColors } from '@/hooks/useGyms';
import { useFontPairings, useGoogleFonts } from '@/hooks/useFontPairings';
import { brandPresentation, logoUsage } from '@/lib/brandExamples';
import { copyText } from '@/lib/copyText';
import { assetLink } from '@/lib/assetLibrary';
import {
  activeArtwork, ALL, EMAIL, FAVORITES, inGroup, matchesArt, placement, PRIMARY,
  byCollection, logoColumns, sizes, stepArt, validation, styleShelves, toggleArtwork,
  type Artwork, type Output,
} from '@/lib/logoStudio';
import { downloadOriginals, originalOnly, prepareCopy, saveFiles, type Prepared } from '@/lib/logoStudioExport';
import { Dialog, DialogTrigger, DialogContent, DialogTitle } from './ui/dialog';
import { LogoBrowser, type View, type Shelf } from './LogoBrowser';
import { ArtworkView, EnlargeLogo, Thumbnail, Swatches } from './LogoArtwork';
import { named, theme, inkOn, type Vars } from '@/lib/logoAppearance';
import { raisedMatrix, matrixFiles, type MatrixScope } from '@/lib/raisedMatrix';
import './LogoWorkbench.css';
import './LogoBrowser.css';

type Gym = GymWithColors;
type Props = {
  matrix?: boolean; onMatrix?:()=>void; onCloseMatrix?:()=>void;
  portfolio?: boolean;
  onCloseShelf?: () => void;
  canManage:boolean; gym: Gym; gyms: Gym[]; hidden: boolean; across: boolean; group: string; onGroup: (name: string) => void;
  detail: boolean; onOpenLogo: () => void; onCloseLogo: () => void;
  resizing: boolean; onResize: () => void; onCloseResize: () => void;
};

const tools = [Mail, Instagram, FileText, Monitor];
const presets = Object.keys(sizes);
const pad = (n:number) => String(n).padStart(2,'0');
const savedKey = 'kit-favorite-artwork';
const selectionKey = 'kit-preview-selection';
const motion = () => !matchMedia('(prefers-reduced-motion: reduce)').matches;
function readKeys(storage: 'localStorage'|'sessionStorage', name:string):string[] {
  try {
    const value=JSON.parse(window[storage].getItem(name)||'[]');
    return Array.isArray(value)?value.filter(key=>typeof key==='string'):[];
  } catch { return []; }
}
function LogoSheet({ list, last, select, favorites, restore, comparing = false }: {
  list: Artwork[]; last?: string; select: (a: Artwork) => void; favorites: string[]; restore: boolean; comparing?: boolean;
}) {
  const sheet = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = sheet.current!;
    const measure = () => {
      const css = getComputedStyle(el);
      const width = el.clientWidth - 2 * parseFloat(css.paddingInlineStart);
      const height = el.clientHeight - 2 * parseFloat(css.paddingTop);
      if (width <= 0 || height <= 0) return;
      const cols = logoColumns(list.length, width, height, parseFloat(css.columnGap));
      el.style.setProperty('--cols', String(cols));
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [list.length]);
  useLayoutEffect(() => {
    if (!restore) return;
    const el = sheet.current!;
    const current = el.querySelector<HTMLButtonElement>('[aria-current=true]') ?? el.querySelector('button');
    current?.focus({preventScroll:true});
    if (current) el.scrollTop = Math.max(0, current.offsetTop - (el.clientHeight - current.offsetHeight) / 2);
  }, [restore]);
  return <div className="lw-sheet" role="group" aria-label={comparing ? 'Choose a second logo' : 'Choose a logo to enlarge'} ref={sheet}>
    {list.map((a, i) => {
      const badge = a.format === 'SVG' ? 'SVG' : a.groups.includes('Animation') ? a.format : '';
      const label = named(a) + ' · ' + a.format;
      return <button type="button" key={a.key} title={label} aria-label={(comparing ? 'Compare with ' : 'Open ') + label}
        aria-current={a.key === last || undefined} onClick={()=>select(a)}
        style={{'--delay':Math.min(i, 12) * 10 + 'ms'} as Vars}>
        <Thumbnail a={a}/>
        {badge && <small>{badge}</small>}
        {favorites.includes(a.key) && <Heart className="lw-saved" fill="currentColor" aria-hidden/>}
      </button>;
    })}
  </div>;
}


export default function LogoWorkbench({gym, gyms, hidden, across, group, onGroup, detail, onOpenLogo, onCloseLogo, resizing, onResize, onCloseResize,canManage,portfolio,onCloseShelf,matrix,onMatrix,onCloseMatrix}: Props) {
  const location=useLocation(), navigate=useNavigate();
  const state=location.state||{};
  const nextScreen=(patch:Record<string,unknown>,replace=false)=>{
    const {pathname,search,hash}=location;
    const depth = portfolio && state.libraryDepth && !replace ? {libraryDepth: state.libraryDepth + 1} : {};
    navigate({pathname,search,hash},{state:{...state,...depth,...patch},replace});
  };
  const [last,setLast]=useState('');
  const [favorite,setFavorite]=useState(()=>readKeys('localStorage',savedKey));
  const [keys,setKeys]=useState(()=>readKeys('sessionStorage',selectionKey));
  const wasHidden=useRef(hidden);
  useEffect(()=>{
    if(wasHidden.current && !hidden) {
      setKeys(readKeys('sessionStorage',selectionKey));
      setFavorite(readKeys('localStorage',savedKey));
    }
    wasHidden.current=hidden;
  },[hidden]);
  const [removed,setRemoved]=useState<string[]>([]);
  const [search,setSearch]=useState('');
  const [filters,setFilters]=useState<string[]>([]);
  const [view,setView]=useState<View>('Styles');
  const [insideView,setInsideView]=useState<View>('Grid');
  const [back,setBack]=useState('auto');
  const [scale,setScale]=useState('Large');
  const [pinned,setPinned]=useState<Artwork>();
  const [choosingSecond,setChoosingSecond]=useState(false);
  const [perGym,setPerGym]=useState(false);
  const [customFills,setCustomFills]=useState<Record<string,string>>({});
  const [output,setOutput]=useState<Output>({...sizes[presets[0]],align:'Center',fill:'',format:'PNG'});
  const [progress,setProgress]=useState<number>();
  const [total,setTotal]=useState(0);
  const [message,setMessage]=useState('');
  const [dir,setDir]=useState(1);
  const job=useRef<AbortController>();
  const drag=useRef(0);
  const root=useRef<HTMLElement>(null);
  const returnButton=useRef<HTMLButtonElement>(null);
  const backButton=useRef<HTMLButtonElement>(null);
  const resizeButton=useRef<HTMLButtonElement>(null);
  const catalog=useMemo(()=>gyms.map(g=>({gym:g,items:activeArtwork(g,brandPresentation(g.code))})),[gyms]);
  const allFiles=useMemo(()=>catalog.flatMap(r=>r.items),[catalog]);
  const index=useMemo(()=>new Map(allFiles.map(a=>[a.key,a])),[allFiles]);
  const selection=keys.flatMap(k=>index.get(k)??[]);
  const review=!!state.review && !!selection.length;
  const compare=!!state.compare && selection.length>=2 && selection.length<=4;
  const batch=compare||(!detail&&resizing);
  const browsing=!detail&&!resizing&&!compare;
  const all=across?allFiles:catalog.find(row=>row.gym.id===gym.id)?.items??[];
  const groups=[...new Set([PRIMARY,'Variations',EMAIL,...all.flatMap(a=>a.groups)])].filter(g=>all.some(a=>a.groups.includes(g)));
  const current=groups.includes(group)||group===FAVORITES||group===ALL?group:ALL;
  const matches=byCollection(all.filter(a=>inGroup(a,current,favorite)&&matchesArt(a,search,'')&&
    filters.every(f=>matchesArt(a,'',f))),groups);
  const isStyles=view==='Styles'&&(!search&&!filters.length||!!state.shelf);
  const primary=current===ALL ? matches.filter(a=>a.groups.includes(PRIMARY)):[];
  const others=matches.filter(a=>!primary.includes(a));
  const byStyle = !!portfolio && state.byStyle === true;
  const shelves:Shelf[]=byStyle?styleShelves(matches):across?catalog.map(({gym:g})=>({
    name:g.code,gym:g,files:matches.filter(a=>a.gym.id===g.id),
  })):isStyles&&others.length>0&&(current===ALL||current==='Variations')
    ? styleShelves(others):[];
  const folder=review||!state.shelf?undefined:shelves.find(s=>s.name===state.shelf)??{name:state.shelf,files:[]};
  const inventory=useMemo(()=>matrix?raisedMatrix(catalog):undefined,[matrix,catalog]);
  const scope:MatrixScope=state.matrixScope??{};
  const matrixFocus=matrix&&!!state.matrixScope;
  const reference=inventory&&scope.reference!=null?inventory.samples[scope.reference]?.file:undefined;
  const list=review?selection:inventory?matrixFiles(inventory,scope):folder?.files??matches;
  const showing=folder||review?insideView:view==='Styles'&&!shelves.length?'Grid':view;
  const active=list.find(a=>a.key===last)??list[0];
  const fixed=pinned&&list.includes(pinned)&&active!==pinned?pinned:undefined;
  const items=batch?selection:active?(fixed?[fixed,active]:[active]):[];
  const idx=active?list.indexOf(active):0;
  const artGym=detail&&active?active.gym:gym;
  const {data:fonts}=useFontPairings(artGym.id);
  useGoogleFonts(fonts?.length?[fonts[0].heading_font,fonts[0].body_font]:[]);
  const {vars,palette}=theme(artGym);
  const disabled=items.some(originalOnly);
  const editing=resizing&&!disabled;
  const settingsFor=(item:Artwork)=>perGym&&batch
    ? {...output, fill:customFills[item.gym.id]||item.gym.colors[0]?.color_hex||'#ffffff'}:output;
  const invalid=editing?validation(output):'';
  const enlarged=editing&&!invalid&&items.filter(({logo,format})=>format!=='SVG'&&logo.width&&logo.height&&
    placement(output,logo.width,logo.height).scale>1.001).length;
  const busy=progress!==undefined;
  const selected=!!active&&favorite.includes(active.key);
  const usage=active&&logoUsage(artGym.code,active.logo.file_url);
  const direction=dir>0?'next':'previous';
  const pick=(item:Artwork)=>{
    setLast(item.key);
    if(item.key===fixed?.key)setPinned(active);
    setMessage('');
  };
  const setCategory=(name:string)=>{
    onGroup(name);setSearch('');setFilters([]);setMessage('');setPinned(undefined);
    if(state.shelf||state.review)nextScreen({shelf:undefined,review:false},true);
  };
  const change=(files:Artwork[])=>{
    const next=toggleArtwork(keys,files);
    setKeys(next);setRemoved([]);setMessage('');
    if(!next.length&&review)navigate(-1);
  };
  const clear=()=>{
    setRemoved(keys);setKeys([]);setMessage('');
    if(review)navigate(-1);
  };
  const manage=canManage?(files:Artwork[])=>{
    if(!files.length||files.some(a=>a.gym.id!==files[0].gym.id))return;
    navigate('/manage/'+encodeURIComponent(files[0].gym.code)+'#logo-gallery',
      {state:{fromKitView:true,kitSelection:files.map(a=>a.logo.id)}});
  }:undefined;
  const step=(n:number)=>{
    if(!active)return;
    setDir(n);
    let next=stepArt(list,active.key,n);
    if(fixed&&next===fixed&&list.length>2)next=stepArt(list,next.key,n);
    pick(next);
  };
  function star(item:Artwork){
    const next=selected?favorite.filter(key=>key!==item.key):[...favorite,item.key];
    setFavorite(next);
    try{localStorage.setItem(savedKey,JSON.stringify(next));}
    catch{setMessage('Favorites are available for this session only.');}
    if(current===FAVORITES&&selected&&list.length===1)onCloseLogo();
  }
  function chooseLayout(name:string) {
    setMessage('');setOutput(prev=>({...prev,...sizes[name]}));
  }
  useEffect(()=>{
    try{sessionStorage.setItem(selectionKey,JSON.stringify(keys));}catch{/* The current tab still holds the picks. */}
  },[keys]);
  useEffect(()=>{
    if(!removed.length)return;
    const id=setTimeout(()=>setRemoved([]),6500);
    return ()=>clearTimeout(id);
  },[removed]);
  useEffect(()=>{
    if(hidden||(!detail&&!resizing&&!state.shelf&&!review&&!compare&&!matrix))return;
    const handle=(e:KeyboardEvent)=>{
      if(e.defaultPrevented||e.repeat||document.querySelector('[role="dialog"][data-state="open"]'))return;
      if(e.key==='Escape'){
        e.preventDefault();
        if(matrix&&!matrixFocus&&!detail&&!resizing&&!review&&!compare) onCloseMatrix?.();
        else if(onCloseShelf&&state.shelf&&!review&&!detail&&!resizing&&!compare) onCloseShelf();
        else navigate(-1);
      }
    };
    window.addEventListener('keydown',handle);
    return ()=>window.removeEventListener('keydown',handle);
  },[hidden,detail,resizing,state.shelf,review,compare,navigate,onCloseShelf,matrix,matrixFocus,onCloseMatrix]);
  useEffect(()=>{
    setPinned(detail&&!review?reference:undefined);setChoosingSecond(false);setBack('auto');
    setMessage('');setPerGym(false);
  },[gym.id,detail,compare,reference,review]);
  useEffect(()=>()=>job.current?.abort(),[]);
  useEffect(()=>{
    if(!message)return;
    const id=setTimeout(()=>setMessage(''),3600);
    return ()=>clearTimeout(id);
  },[message]);
  // Animate from the tile the user actually opened. Restore its scroll offset,
  // focus and on-screen position when returning, including via browser Back.
  const origin=useRef<DOMRect>();
  const previous=useRef('');
  const offsets=useRef(new Map<string,number>());
  const scene=hidden?'hidden':resizing?'resize':compare?'compare':detail?'detail':review?'review':
    matrix?'matrix:'+JSON.stringify(scope):folder?'shelf:'+folder.name:'root';
  const remember=(node?:Element|null)=>{origin.current=node?.getBoundingClientRect();};
  const findTile=(key:string)=>Array.from(root.current?.querySelectorAll<HTMLElement>('[data-key]')||[])
    .find(n=>n.dataset.key===key);
  const panelKey=[gym.code,across,scene,current,showing,search,...filters].join('|');
  useLayoutEffect(()=>{
    const prev=previous.current;
    previous.current=scene;
    const el=root.current;
    if(!el||hidden)return;
    const scrollOffsets=offsets.current;
    const panel=el.querySelector<HTMLElement>('.lb-panel, .rm-scroll');
    const table=el.querySelector<HTMLElement>('.rm-table');
    const tableKey=panelKey+'|left';
    const onPan=()=>{if(table?.clientWidth)scrollOffsets.set(tableKey,table.scrollLeft);};
    if(table)table.scrollLeft=scrollOffsets.get(tableKey)??0;
    table?.addEventListener('scroll',onPan,{passive:true});
    // The grid can be detached by the time the preview mounts. Record its position while visible.
    const onScroll=()=>{if(panel?.clientHeight)scrollOffsets.set(panelKey,panel.scrollTop);};
    if(panel)panel.scrollTop=scrollOffsets.get(panelKey)??0;
    panel?.addEventListener('scroll',onScroll,{passive:true});
    if(prev!==scene){
      const tile=findTile(last);
      const stack=Array.from(el.querySelectorAll<HTMLElement>('[data-stack]')).find(n=>'shelf:'+n.dataset.stack===prev);
      const focus=scene==='resize'?backButton.current:scene==='detail'?
        (prev==='resize'?resizeButton.current:returnButton.current):
        scene==='compare'?returnButton.current:prev.startsWith('shelf:')?stack:
        prev==='detail'?tile?.querySelector<HTMLElement>('.lb-art, .rm-photo'):
        prev==='compare'||prev==='resize'||prev==='review'?el.querySelector<HTMLElement>('.lb-review'):
        scene.startsWith('shelf:')?el.querySelector<HTMLElement>('.lb-up'):
        scene.startsWith('matrix:')?el.querySelector<HTMLElement>('.rm-back'):
        prev.startsWith('matrix:')?el.querySelector<HTMLElement>('.rm-enter'):undefined;
      focus?.focus({preventScroll:true});
      if(panel&&focus&&panel.contains(focus)){
        const r=focus.getBoundingClientRect(), parent=panel.getBoundingClientRect();
        if(r.top<parent.top||r.bottom>parent.bottom)panel.scrollTop+=r.top-parent.top-(parent.height-r.height)/2;
      }
      const target=scene==='detail'?el.querySelector<HTMLElement>('.lw-current'):
        prev==='detail'?tile:stack||panel;
      if(motion()&&target){
        const from=origin.current,r=target.getBoundingClientRect();
        if(from&&r.width&&r.height){
          const dx=from.x+from.width/2-r.x-r.width/2,dy=from.y+from.height/2-r.y-r.height/2;
          const scale=Math.max(.2,Math.min(2,from.width/r.width));
          target.animate([{transform:'translate('+dx+'px,'+dy+'px) scale('+scale+')',opacity:.3},
            {transform:'none',opacity:1}],{duration:285,easing:'cubic-bezier(.22,.8,.2,1)'});
        }else if(stack||tile&&prev==='detail'){
          target.animate([{transform:'scale(1.13)',filter:'brightness(1.4)'},{transform:'none',filter:'none'}],{duration:280});
        }
      }
      origin.current=undefined;
    }
    return ()=>{
      panel?.removeEventListener('scroll',onScroll);
      table?.removeEventListener('scroll',onPan);
    };
  },[panelKey,scene,hidden,last]);
  const [fallback,setFallback]=useState('');
  async function copy(files:Artwork[],withNames=false){
    const text=files.map(a=>(withNames?(portfolio ? a.gym.code+' · ' : '')+a.logo.filename+'\t':'')+
      (portfolio ? assetLink(a.logo.file_url) : new URL(a.logo.file_url,window.location.href).href)).join('\n');
    const ok=await copyText(text);
    if(!ok)setFallback(text);
    setMessage(ok?(files.length===1?'URL copied':files.length+' URLs copied'):'Clipboard unavailable');
  }
  async function save(filesToSave=items) {
    if (busy || !filesToSave.length || invalid) return;
    const task = new AbortController();
    job.current = task;
    setTotal(filesToSave.length);
    setProgress(0);
    setMessage('');
    try {
      if (editing) {
        const files: Prepared[] = [];
        // Limit simultaneous full-resolution image decodes on smaller devices.
        for (let i=0; i<filesToSave.length; i+=2) {
          task.signal.throwIfAborted();
          files.push(...await Promise.all(filesToSave.slice(i,i+2).map(item=>prepareCopy(item,settingsFor(item),task.signal))));
          setProgress(files.length);
        }
        await saveFiles(files,task.signal,(preset || 'Custom size')+' logos');
      } else await downloadOriginals(filesToSave,task.signal,setProgress);
      setMessage('Download started');
    } catch (e) {
      if (!task.signal.aborted) setMessage(e instanceof Error ? e.message : 'Unable to download. Try again.');
    } finally { setProgress(undefined); }
  }

  const title=batch?compare?'Compare logos':'Selected logos':fixed?'Compare logos':active?named(active):current;
  const artProps={settings:editing?output:undefined,background:back};
  const preset = presets.find(k => sizes[k].width === output.width && sizes[k].height === output.height);
  const label = editing ? 'Download ' + (items.length > 1 ? 'ZIP' : output.format)
    : items.length > 1 ? 'Download originals' : 'Download original';
  return <section id={hidden ? undefined : 'logo-gallery'} className="lw" hidden={hidden}
    aria-label="Logo library" data-browsing={browsing} data-across={batch} data-shared={portfolio && !detail || undefined} ref={root} data-resizing={resizing} data-direction={direction} data-scale={scale}
    style={{...vars,'--lw-heading': fonts?.[0]?.heading_font ? '"'+fonts[0].heading_font+'", "Arial Narrow", "Segoe UI", sans-serif' : '"Arial Narrow", "Segoe UI", sans-serif',
      '--lw-body': fonts?.[0]?.body_font ? '"'+fonts[0].body_font+'", sans-serif' : 'inherit'} as Vars}>

    {hidden?null:browsing?<LogoBrowser gym={gym} across={across} all={all} groups={groups} category={current}
      onMatrix={onMatrix}
      matrix={inventory&&!review&&onCloseMatrix?{inventory,scope,back:matrixFocus?()=>navigate(-1):onCloseMatrix,
        focus:matrixScope=>nextScreen({matrixScope},!!matrixFocus)}:undefined}
      byStyle={byStyle} switchGrouping={portfolio ? value=>nextScreen({byStyle:value,shelf:undefined},true) : undefined}
      setCategory={setCategory} favorites={favorite} view={showing}
      setView={v=>{if(review||folder)setInsideView(v);else {if(v==='Styles'){setSearch('');setFilters([]);}setView(v);}}}
      search={search} setSearch={setSearch} filters={filters} setFilters={setFilters} list={list}
      featured={primary} shelves={review||folder?[]:shelves} folder={folder?.name}
      openFolder={name=>{
        remember(Array.from(root.current?.querySelectorAll<HTMLElement>('[data-stack]')||[]).find(n=>n.dataset.stack===name));
        setInsideView('Grid');nextScreen({shelf:name,resumed:false});
      }}
      back={onCloseShelf&&!review?onCloseShelf:()=>navigate(-1)} selected={selection} change={change} clear={clear}
      undo={removed.length?()=>{setKeys(removed);setRemoved([]);}:undefined}
      review={review} openReview={()=>{setInsideView('Grid');nextScreen({review:true});}}
      compare={()=>nextScreen({compare:true})} resize={onResize}
      open={a=>{remember(findTile(a.key));pick(a);onOpenLogo();}} download={save} copy={copy} manage={manage}
      busy={busy} cancel={()=>job.current?.abort()} last={last} message={message}/>
    :<>
    {resizing ? <div className="lw-resize-nav">
      <button type="button" className="lw-return" ref={backButton} onClick={onCloseResize} aria-keyshortcuts="Escape">
        <ArrowLeft/>{!detail ? 'Back to selection' : 'Back to preview'}
      </button>
      <div className="lw-presets" role="group" aria-label="Resize presets">
        {presets.map((name,i)=>{
          const Icon=tools[i];
          return <button key={name} disabled={disabled} aria-pressed={name===preset} onClick={()=>chooseLayout(name)}>
            <Icon/><span>{name}</span><small>{sizes[name].width} × {sizes[name].height}</small>
          </button>;
        })}
      </div>

    </div>:null}
    <div className="lw-desk">
      <div className="lw-studio">
        {!batch && back==='photo' && !editing && artGym.hero_video_url &&
          <video aria-hidden key={artGym.id} className="lw-scene" muted playsInline preload="auto" src={artGym.hero_video_url.split('#')[0]+'#t=0.05'}/>}
        <div className="lw-veil"/>
        <div className="lw-ribbons" aria-hidden><i/><i/><i/></div>
        <header>
          {!resizing && <button type="button" className="lw-back-grid" ref={returnButton}
            aria-keyshortcuts="Escape" onClick={()=>{remember(root.current?.querySelector('.lw-current'));onCloseLogo();}}>
            <LayoutGrid/>{matrix&&!review&&!batch?'Back to matrix':'Back to logos'}</button>}
          <div className="lw-title">
            <span className="lw-eyebrow">{batch?new Set(items.map(a=>a.gym.code)).size+' gym'+(new Set(items.map(a=>a.gym.code)).size===1?'':'s'):artGym.name}</span>
            <h2 aria-live="polite">{title}</h2>
          </div>
          {!batch&&!resizing&&active&&<div className="lw-commands">
            {fixed ? <button aria-pressed onClick={()=>{pick(fixed);setPinned(undefined);}}>
              <X/>End comparison
            </button> : <Dialog open={choosingSecond} onOpenChange={setChoosingSecond}>
              <DialogTrigger asChild><button disabled={list.length<2}><Columns2/>Compare</button></DialogTrigger>
              <DialogContent className="lw lw-compare-grid" aria-describedby={undefined} style={vars}>
                <DialogTitle>Choose a second logo</DialogTitle>
                <LogoSheet comparing list={list.filter(a=>a.key!==active.key)} favorites={favorite} restore={false}
                  select={a=>{setPinned(active);pick(a);setChoosingSecond(false);}}/>
              </DialogContent>
            </Dialog>}
            <button className="lb-add" aria-pressed={keys.includes(active.key)} onClick={()=>change([active])}>
              {keys.includes(active.key)?<><Check/>Selected</>:<><Plus/>Select</>}
            </button>
            <button className="lw-heart" aria-label={selected ? 'Remove from favorites' : 'Add to favorites'} aria-pressed={selected} onClick={()=>star(active)}>
              <Heart fill={selected?'currentColor':'none'}/>
            </button>
          </div>}

        </header>
        {batch?<div className="lb-proofs" data-many={items.length>4} data-count={items.length}>
          {items.map(a=><figure key={a.key} style={theme(a.gym).vars}>
            <div className="lw-change">
              <ArtworkView a={a} settings={editing?settingsFor(a):undefined} background={back}/>
              {!editing&&<EnlargeLogo a={a}/>}
            </div>
            <figcaption><b>{a.gym.code}</b>{named(a)}</figcaption>
            {editing&&perGym&&<div className="lw-location-fills" aria-label={a.gym.code+' background'}>
              {[...new Set([...a.gym.colors.map(c=>c.color_hex.toLowerCase()),'#ffffff','#000000'])].map(color=>
                <button key={color} aria-label={a.gym.code+' '+color} aria-pressed={settingsFor(a).fill.toLowerCase()===color}
                  title={color} style={{background:color,color:inkOn(color)}} onClick={()=>setCustomFills({...customFills,[a.gym.id]:color})}>
                  {settingsFor(a).fill.toLowerCase()===color&&<Check/>}
                </button>)}
            </div>}
          </figure>)}
        </div> : active ? <>
          <div className="lw-centre" tabIndex={0} role="group" aria-label="Browse logos with arrow keys" data-split={!!fixed}
            onKeyDown={e => { if(e.key === 'ArrowRight' || e.key === 'ArrowLeft') {e.preventDefault(); step(e.key==='ArrowRight'?1:-1);} }}
            onTouchStart={e => {drag.current=e.touches[0].clientX;}}
            onTouchEnd={e=>{ const d=drag.current-e.changedTouches[0].clientX; if(Math.abs(d)>52) step(Math.sign(d));}}>
            <button type="button" className="lw-arrow" disabled={list.length<2 || !!fixed && list.length===2} onClick={()=>step(-1)} aria-label="Previous logo"><ArrowLeft/></button>
            {fixed && <figure className="lw-fixed">
              <div className="lw-change" key={fixed.key}><ArtworkView a={fixed} {...artProps}/></div>
              <figcaption><Pin/>{matrix&&fixed.gym.code+' · '}{named(fixed)}</figcaption>
            </figure>}
            <figure className="lw-current">
              <div className="lw-change" key={active.key}>
                <ArtworkView a={active} {...artProps}/>
                {!fixed && !editing && <EnlargeLogo a={active}/>}
              </div>
              {fixed && <figcaption>{matrix&&active.gym.code+' · '}{named(active)}</figcaption>}
            </figure>
            <button type="button" className="lw-arrow" disabled={list.length<2 || !!fixed && list.length===2} onClick={()=>step(1)} aria-label="Next logo"><ArrowRight/></button>
          </div>
          <div className="lw-stagefoot">
            {editing ? <strong>{preset || 'Custom size'} · {output.width} × {output.height} px{!output.fill && ' · Transparent canvas'}</strong> : <>
              <div className="lw-scale" role="group" aria-label="Preview size">
                <span>Preview size</span>
                {['Small','Medium','Large'].map(size => <button key={size} type="button"
                  aria-pressed={scale === size} onClick={()=>setScale(size)}>{size}</button>)}
              </div>
              <div className="lw-background">
                <span>Preview background</span>
                <Swatches photo={!!artGym.hero_video_url} palette={palette} value={back} choose={setBack}/>
              </div>
            </>}
          </div>

          {!resizing && list.length>1 && <div className="lb-strip" aria-label="Related logos">
            {list.map(a=><button key={a.key} aria-pressed={active.key===a.key} title={named(a)}
              ref={el=>{if(el&&a===active){
                const rail=el.parentElement!;
                rail.scrollLeft=el.offsetLeft-(rail.clientWidth-el.clientWidth)/2;
              }}}
              aria-label={'Preview '+named(a)} onClick={()=>pick(a)}><Thumbnail a={a}/></button>)}
          </div>}
        </> : <div className="lw-empty"><strong>No matching logos</strong>
          <button onClick={onCloseLogo}>Back to logos</button></div>}
      </div>
      <aside>
        <div className="lw-info" aria-live="polite">
          {editing ? <>
            <div className="lw-topline"><h3>Resize {items.length>1 ? items.length + ' copies' : 'a copy'}</h3>
              <button onClick={onCloseResize} aria-label="Close resize" title="Back to logos (Esc)"><X/></button>
            </div>
          </> : batch ? <>
            <span className="lw-eyebrow">Selection</span><h3>{items.length} originals</h3>
            <strong>Preview background</strong>
            <div className="lw-stagefoot"><Swatches photo={false} palette={palette} value={back} choose={setBack}/></div>
            <p>Change the background for all previews together.</p>
          </> : active ? <>
            <span className="lw-eyebrow">{fixed ? 'Comparing two logos' : (matrix&&!review?'Logo matrix':current) + ' · ' + pad(idx+1) + ' of ' + pad(list.length)}</span>
            <h3>{fixed ? 'Both originals' : 'Original file'}</h3>
            {fixed ? <p>The first logo stays pinned. Use the arrows to change the second logo.</p> : <>
            <div className="lw-meta"><b>{active.format}</b>
              {active.logo.width && active.logo.height ? <span>{active.logo.width} × {active.logo.height} px</span>:null}
              {active.logo.has_alpha != null && <span>{active.logo.has_alpha?'Transparent':'Solid background'}</span>}
            </div>
            {usage && <p><strong>{usage}</strong></p>}
            <p>{active.logo.has_alpha
              ? 'The preview background isn’t part of the file.'
              : 'Preview settings leave the original file unchanged.'}</p>
            </>}
          </> : <h3>{current}</h3>}
        </div>
        {editing && <div className="lw-editor">
          <div className="lw-sizes">{(['width','height','padding'] as const).map(k=>
            <label key={k}>{k} (px)<input type="number" min={k==='padding'?0:1} max={4096} value={output[k]|| (k==='padding'?0:'')}
              onChange={e=>setOutput({...output,[k]:Number(e.target.value)})}/></label>)}</div>
          <div className="lw-segments">
            {(['PNG','JPEG'] as const).map(f=><button aria-pressed={f===output.format} key={f}
              onClick={()=>setOutput({...output,format:f,fill:f==='JPEG'?output.fill||'#ffffff':output.fill})}>{f}</button>)}
            <span/>
            {(['Left','Center','Right'] as const).map((v,i)=>{
              const Icon=[AlignLeft,AlignCenter,AlignRight][i];
              return <button aria-label={'Align '+v} aria-pressed={v===output.align} key={v} onClick={()=>setOutput({...output,align:v})}><Icon/></button>;
            })}
          </div>
          <div className="lw-fill">
            <strong>{perGym && batch ? 'Gym colors' : output.fill ? 'Fill ' + output.fill.toUpperCase() : 'Transparent canvas'}</strong>
            {batch && <button aria-pressed={perGym} onClick={()=>setPerGym(!perGym)}>{perGym ? 'Common fill' : 'Each gym’s color'}</button>}
          </div>
          {perGym && batch && <p>Pick a swatch under any logo to change just that background.</p>}
          {!(perGym && batch) && <Swatches palette={across ? [] : palette} value={output.fill} jpeg={output.format==='JPEG'} choose={fill=>setOutput({...output,fill})}/>}
          {invalid ? <p role="alert">{invalid}</p> : enlarged ? <p className="lw-warning">{enlarged} {enlarged===1?'logo is':'logos are'} enlarged and may look soft.</p>
            : items.some(a=>a.logo.has_alpha===false) && <p>Solid backgrounds stay in the artwork.</p>}
        </div>}

        <div className="lw-actions">
          <button className="lw-main" disabled={!items.length || !!invalid || busy} onClick={()=>save()}>
            <Download/>{busy?'Preparing '+progress+' / '+total:label}{items.length>1 && !busy ? ' ('+items.length+')':''}
          </button>
          {busy ? <button onClick={()=>job.current?.abort()}>Cancel</button> : !editing && <button disabled={!items.length}
            onClick={()=>copy(items)}><Copy/>{items.length>1?'Copy URLs':'Copy URL'}</button>}
          {message && <div role="status" className="lw-status">{message}</div>}
        </div>
        {!editing && <div className="lw-copy-tools">
          {disabled ? <p>Use the original download to keep this format and any motion.</p> :
            <button type="button" ref={resizeButton} disabled={!items.length} onClick={onResize}>
              <Scaling/> Resize {items.length>1?'copies':'a copy'} <ChevronRight/>
            </button>}
          {manage&&items.length>0&&items.every(a=>a.gym.id===items[0].gym.id)&&
            <button onClick={()=>manage(items)}><FolderInput/> Manage gym <ChevronRight/></button>}
        </div>}
      </aside>
    </div>
    </>}
    <Dialog open={!!fallback&&!hidden} onOpenChange={open=>{if(!open)setFallback('');}}>
      <DialogContent aria-describedby={undefined}><DialogTitle>Copy these links</DialogTitle>
        <textarea readOnly aria-label="Selected links" rows={6} onFocus={e=>e.currentTarget.select()} value={fallback}/>
      </DialogContent>
    </Dialog>
    {busy&&<div className="lb-progress" role="status">
      <span>Preparing {progress} of {total}</span><progress max={total} value={progress}/>
      <button onClick={()=>job.current?.abort()}>Cancel</button>
    </div>}
  </section>;
}
