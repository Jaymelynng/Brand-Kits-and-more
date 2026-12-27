import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  ArrowLeft, Check, ChevronRight, CirclePlay, Copy, Download, Heart, Images, Layers,
  LayoutGrid, Mail, Maximize, PenTool, Search, SlidersHorizontal, Sparkles, Star, X,
  SquareCheck, Columns2, Scaling, FolderInput, Grid3x3, Plus, Undo2,
} from 'lucide-react';
import {
  ALL, EMAIL, PRIMARY, FAVORITES, logoColumns, quickFilters, matchesArt, inGroup,
  type Artwork,
} from '@/lib/logoStudio';
import { Thumbnail } from './LogoArtwork';
import { RaisedMatrix, type MatrixControl } from './RaisedMatrix';
import { named, theme, type Vars } from '@/lib/logoAppearance';
import type { GymWithColors as Gym } from '@/hooks/useGyms';
import { originalOnly } from '@/lib/logoStudioExport';

export type View = 'Styles' | 'Grid' | 'Fit all';
export type Shelf = {name:string; files:Artwork[]; gym?:Gym};
type Props = {
  matrix?: MatrixControl; onMatrix?:()=>void;
  byStyle?: boolean; switchGrouping?:(byStyle:boolean)=>void;
  gym: Gym; across: boolean; all: Artwork[]; groups: string[]; category: string;
  setCategory: (s:string)=>void; favorites:string[];
  view:View; setView:(v:View)=>void; search:string; setSearch:(s:string)=>void;
  filters:string[]; setFilters:(s:string[])=>void;
  list:Artwork[]; featured:Artwork[]; shelves:Shelf[]; folder?:string;
  openFolder:(s:string)=>void; back:()=>void;
  selected:Artwork[]; change:(a:Artwork[])=>void; clear:()=>void; undo?:()=>void;
  review:boolean; openReview:()=>void; compare:()=>void; resize:()=>void;
  open:(a:Artwork)=>void; download:(a:Artwork[])=>void; copy:(a:Artwork[],withNames?:boolean)=>void;
  manage?:(a:Artwork[])=>void; busy:boolean; cancel:()=>void; progress?:number;
  last?: string; message:string;
};
const icons:Record<string,typeof Star> = {
  [PRIMARY]:Star, [ALL]:Images, [EMAIL]:Mail, [FAVORITES]:Heart,
  Variations:Layers, Animation:CirclePlay, Themed:Sparkles, 'Vector logos':PenTool,
};
const layouts = [['Styles',Layers],['Grid',LayoutGrid],['Fit all',Maximize]] as const;
const animate = () => !matchMedia('(prefers-reduced-motion: reduce)').matches;

// Keep the source tile visible while its small copy joins the selection.
function flyToTray(el: HTMLElement) {
  if (!animate()) return;
  const source = el.closest('.lb-file,.lb-stack-wrap')?.querySelector<HTMLElement>('.lw-thumb');
  if (!source) return;
  const rect = source.getBoundingClientRect();
  requestAnimationFrame(()=>{
    const target = document.querySelector('.lb-tray .lb-review')?.getBoundingClientRect();
    if (!target) return;
    const ghost = source.cloneNode(true) as HTMLElement;
    ghost.className = 'lb-flight';
    Object.assign(ghost.style,{left:rect.x+'px', top:rect.y+'px', width:rect.width+'px',height:rect.height+'px'});
    document.body.append(ghost);
    const dx=target.left+30-rect.left-rect.width/2, dy=target.top+target.height/2-rect.top-rect.height/2;
    const flight = ghost.animate([{transform:'scale(.93)'},{transform:'translate('+dx+'px,'+dy+'px) scale(.19)',opacity:.6}],
      {duration:330,easing:'cubic-bezier(.3,.04,.25,1)'});
    flight.onfinish=flight.oncancel=()=>ghost.remove();
  });
}

function Stack({s, open, selected,change,byStyle}: {s:Shelf; open:()=>void; selected:Set<string>;change:Props['change'];byStyle?:boolean}) {
  const count = s.files.filter(f=>selected.has(f.key)).length;
  // Lead with a representative still. For gym stacks the face is also the
  // exact file selected by One per gym, even in a filtered set.
  const face=s.gym?s.files[0]:byStyle?s.files[Math.floor(s.files.length/2)]:s.files.find(a=>!a.groups.includes('Animation')&&
    (a.logo.colorway||/ring|frame|glow/i.test(a.title)))??s.files.find(a=>!a.groups.includes('Animation'))??s.files[0];
  const others=s.files.filter(a=>a!==face);
  const alternates=byStyle?[...new Map(others.filter(a=>a.gym.id!==face?.gym.id).map(a=>[a.gym.id,a])).values()]:[];
  const examples=face?[face,...[...new Set([...alternates,...others])].slice(0,2)]:[];
  const picked=face&&selected.has(face.key);
  return <div className="lb-stack-wrap" style={s.gym ? theme(s.gym).vars : undefined}>
    <button type="button" className="lb-stack" data-stack={s.name}
    onClick={open} disabled={!s.files.length}
    title={s.gym?.name ?? s.name} aria-label={'Open '+s.name+' · '+s.files.length+' logos'}>
    <span className="lb-fan" aria-hidden>
      {examples.map(a=><Thumbnail key={a.key} a={a}/>)}
      {!examples.length && <span>No match</span>}
    </span>
    {count>0 && <span className="lb-picked"><Check/>{count}</span>}
    <span className="lb-caption">{s.name}<b>{s.files.length}</b><ChevronRight/></span>
    {byStyle && <span className="ag-style-count">{new Set(s.files.map(a=>a.gym.id)).size} {s.files.every(a=>a.gym.id===face.gym.id)?'gym':'gyms'}</span>}
    </button>
    {s.gym && face && <button className="lb-check" aria-pressed={picked} aria-label={'Select '+s.name+' · '+named(face)}
      title={named(face)} onClick={e=>{if(!picked)flyToTray(e.currentTarget);change([face]);}}>
      {picked?<Check/>:<Plus/>}
    </button>}
  </div>;
}

function FileTile({a,p,marked,index,compact}:{
  a:Artwork; p:Props; marked:boolean; index:number; compact:boolean;
}) {
  const title=named(a), full=a.gym.code+' · '+title;
  const short=title.replace(/^Brush lettering on navy$/,'Brush on navy')
    .replace(/^Orange on navy · Horizontal · 500x300$/,'Orange on navy')
    .replace('Circle badge · Sky blue ring','Sky blue ring')
    .replace(/^Square · Navy background$/,'Navy square');
  return <div className="lb-file" data-key={a.key} data-selected={marked} data-last={p.last===a.key}
    style={{'--lag':Math.min(index,9)*14+'ms'} as Vars}>
    <button className="lb-art" onClick={()=>p.open(a)} aria-label={'Open '+full} title={compact?undefined:full+' · '+a.format}>
      <Thumbnail a={a}/>
      {!compact && <span className="lb-name">
        {p.across || p.review ? <b>{a.gym.code}</b> : null}
        <span>{short}</span>
      </span>}
    </button>
    <button className="lb-check" aria-label={'Select '+full} aria-pressed={marked}
      title={marked?'Remove from selection':'Select for comparison or bulk actions'}
      onClick={e=>{if(!marked) flyToTray(e.currentTarget);p.change([a]);}}>
      {marked?<Check/>:<Plus/>}
    </button>
    {p.favorites.includes(a.key) && <Heart className="lb-heart" fill="currentColor" aria-hidden/>}
    {!compact && <span className="lb-quick">
      <button aria-label={'Copy URL for '+full} title="Copy URL" onClick={()=>p.copy([a])}><Copy/></button>
      <button aria-label={'Download '+full} title="Download original" disabled={p.busy} onClick={()=>p.download([a])}><Download/></button>
    </span>}
  </div>;
}

function Tray({p}: {p:Props}) {
  const n=p.selected.length, gyms=new Set(p.selected.map(a=>a.gym.id)).size;
  const canResize=!p.selected.some(originalOnly);
  if (!n) return p.undo && <div className="lb-undo"><button onClick={p.undo}><Undo2/> Undo clear</button></div>;
  return <div className="lb-tray" role="group" aria-label="Selection actions">
    <button className="lb-review" onClick={p.review?p.back:p.openReview}>
      <span aria-hidden>{p.selected.slice(-3).map(a=><Thumbnail key={a.key} a={a}/>)}</span>
      <span><strong key={n}>{n} selected</strong><small>{p.review?'Back to logos':'Review'} · {gyms} {gyms===1?'gym':'gyms'}</small></span>
    </button>
    {p.busy ? <button onClick={p.cancel}>Cancel download</button> : <>
      {n>=2 && n<=4 && <button onClick={p.compare}><Columns2/>Compare</button>}
      {canResize && <button onClick={p.resize}><Scaling/>Resize</button>}
      {p.manage && gyms===1 && <button onClick={()=>p.manage!(p.selected)}><FolderInput/>Manage gym</button>}
      <button onClick={()=>p.copy(p.selected)}><Copy/>Copy {n>1?'URLs':'URL'}</button>
      {p.review&&<button onClick={()=>p.copy(p.selected,true)}><Copy/>With filenames</button>}
      <button className="lb-go" onClick={()=>p.download(p.selected)}><Download/>Download{n>1?' ZIP':''}</button>
      <button className="lb-clear" aria-label="Clear selection" title="Clear selection" onClick={p.clear}><X/></button>
    </>}
  </div>;
}

export function LogoBrowser(p:Props) {
  const [filtersOpen, setFiltersOpen]=useState(false);
  const panel=useRef<HTMLDivElement>(null);
  const marked=new Set(p.selected.map(a=>a.key));
  const home=!p.folder&&!p.review;
  const acrossHome=p.across&&home;
  const fit=p.view==='Fit all' && !p.shelves.length;
  const [peek,setPeek]=useState<{a:Artwork;left:number;top:number}>();
  const allMarked=p.list.length>0 && p.list.every(a=>marked.has(a.key));
  const available=p.all.filter(a=>inGroup(a,p.category,p.favorites));
  const quick=Object.keys(quickFilters).filter(f=>p.filters.includes(f)||available.some(a=>matchesArt(a,'',f)));
  const firstPerGym = new Map<string,Artwork>();
  for(const a of p.list) if(!firstPerGym.has(a.gym.id)) firstPerGym.set(a.gym.id,a);
  const inScope=!acrossHome ? p.list : p.byStyle ? [...firstPerGym.values()] : p.shelves.flatMap(s=>s.files.slice(0,1));
  const scopeMarked=acrossHome ? inScope.length>0&&inScope.every(a=>marked.has(a.key)) : allMarked;
  const clear=()=>{p.setSearch('');p.setFilters([]);setFiltersOpen(false);};
  const flip=(f:string)=>p.setFilters(p.filters.includes(f)?p.filters.filter(t=>t!==f):[...p.filters,f]);
  const context=[p.gym.code,p.across,p.byStyle,!!p.matrix,p.category,p.folder,p.review,p.view,p.search,...p.filters].join('|');
  // The contact sheet stays steady. Only the file under the pointer enlarges,
  // on the side with room, so the adjacent files remain in their places.
  useEffect(()=>{
    const el=panel.current;
    if(!el || !matchMedia('(hover:hover) and (min-width:881px)').matches)return;
    let timer:number;
    const hide=()=>{clearTimeout(timer);setPeek(undefined);};
    const show=(e:Event)=>{
      const target=(e.target as Element).closest<HTMLElement>('.lb-art');
      const a=p.list.find(item=>item.key===target?.parentElement?.dataset.key);
      hide();
      if(!a||!target||(!fit&&target.clientWidth>=165))return;
      timer=window.setTimeout(()=>{
        const rect=target.getBoundingClientRect(), box=el.closest('.lw')!.getBoundingClientRect();
        const left=rect.left+rect.width/2>box.left+box.width/2?rect.left-box.left-292:rect.right-box.left+12;
        setPeek({a,left,top:Math.max(5,Math.min(box.height-252,rect.top+rect.height/2-box.top-122))});
      },fit?260:480);
    };
    el.addEventListener('pointerover',show);
    el.addEventListener('focusin',show);
    el.addEventListener('pointerleave',hide);
    el.addEventListener('focusout',hide);
    el.addEventListener('scroll',hide);
    return ()=>{
      hide();el.removeEventListener('pointerover',show);el.removeEventListener('focusin',show);
      el.removeEventListener('pointerleave',hide);el.removeEventListener('focusout',hide);el.removeEventListener('scroll',hide);
    };
  },[context,fit,p.list]);
  useLayoutEffect(()=>{
    const el=panel.current;
    if (!el || p.shelves.length) return;
    const measure=()=>{
      const gap=fit?6:parseFloat(getComputedStyle(el).columnGap);
      const width=el.clientWidth-(fit?16:gap*2.4);
      const cols=logoColumns(p.list.length,width,el.clientHeight-(fit?16:gap*2+4),gap);
      const limit=fit?cols:Math.min(cols,Math.floor((width+gap)/(Math.max(135,Math.min(width*.125,232))+gap)));
      el.style.setProperty('--lb-cols',String(Math.max(1,limit)));
    };
    measure();
    const ro=new ResizeObserver(measure);ro.observe(el);return ()=>ro.disconnect();
  },[fit,p.list.length,p.shelves.length,context]);
  const file=(a:Artwork,i:number)=><FileTile key={a.key} a={a} p={p} marked={marked.has(a.key)} index={i} compact={fit}/>;
  const stacks=p.shelves.map(s=><Stack key={s.name} byStyle={p.byStyle} selected={marked} change={p.change} s={s} open={()=>p.openFolder(s.name)}/>);
  const rest=p.shelves.reduce((n,s)=>n+s.files.length,0);
  if(p.matrix) return <>
    <RaisedMatrix {...p.matrix} open={p.open} change={p.change} selected={marked}/>
    <Tray p={p}/>
    {p.message&&<div role="status" className="lb-status">{p.message}</div>}
  </>;
  return <>
    <div className="lb-body">
      <nav className="lb-rail" aria-label="Logo categories">
        <div className="lb-brand">
          <div className="lb-kicker"><i/>Logo library</div>
          {p.switchGrouping && <Images/>}
          <h2>{p.switchGrouping?'Logos':p.across?'Across gyms':p.gym.name}</h2>
          {!p.switchGrouping && <span>{p.gym.colors.map(c=><i key={c.id} style={{background:c.color_hex}}/>)}</span>}
        </div>
        <div className="lb-links">
          {[ALL,...p.groups,FAVORITES].map(g=>{
            const Icon=icons[g]||Grid3x3;
            return <button key={g} aria-pressed={!p.review&&p.category===g} onClick={()=>{p.setCategory(g);clear();}}>
              <Icon/>{g===PRIMARY?'Primary':g}<b>{p.all.filter(a=>inGroup(a,g,p.favorites)).length}</b>
            </button>;
          })}
        </div>
      </nav>
      <div className="lb-work">
        <div className="lb-tools">
          {!home && <button className="lb-up" onClick={p.back}><ArrowLeft/>{p.review?'Back to logos':p.across&&!p.byStyle?'All gyms':'All styles'}</button>}
          {acrossHome && p.switchGrouping ? <>
            <div className="lb-layout" role="group" aria-label="Group logos">
              <button aria-pressed={!p.byStyle} onClick={()=>p.switchGrouping?.(false)}>By gym</button>
              <button aria-pressed={p.byStyle} onClick={()=>p.switchGrouping?.(true)}>By style</button>
              {p.onMatrix&&<button className="rm-enter" onClick={p.onMatrix}><Grid3x3/>Matrix</button>}
            </div>
            <strong className="ag-result">{p.list.length} logos · {firstPerGym.size} gyms</strong>
          </> : acrossHome ? <strong className="lb-count">{p.shelves.filter(s=>s.files.length).length} of {p.shelves.length} gyms</strong>
            : <div className="lb-layout" role="group" aria-label="Gallery layout">
              {layouts.map(([name,Icon])=>name==='Styles'&&(!home||p.across||![ALL,'Variations'].includes(p.category))?null:
              <button key={name} aria-pressed={name===p.view} onClick={()=>p.setView(name)}><Icon/>{name}</button>)}
            </div>}
          {!p.review && <>
            <label className="lb-search"><Search/><input aria-label="Search logos" placeholder={p.across?'Search gyms or logos':'Search logos'} value={p.search}
              onChange={e=>p.setSearch(e.target.value)} onKeyDown={e=>{if(e.key==='Escape')clear();}}/>
              {p.search&&<button aria-label="Clear search" onClick={()=>p.setSearch('')}><X/></button>}
            </label>
            <button className="lb-filter" aria-expanded={filtersOpen} aria-label="Filters" aria-pressed={filtersOpen||!!p.filters.length} onClick={()=>setFiltersOpen(!filtersOpen)}>
              <SlidersHorizontal/><span>Filters</span>{p.filters.length||null}
            </button>
          </>}
          {!p.review && <button className="lb-all" disabled={!inScope.length} onClick={()=>p.change(inScope)}>
            <SquareCheck/>{acrossHome?(scopeMarked?'Deselect first':'One per gym')+(p.switchGrouping?' · '+inScope.length:''):(scopeMarked?'Deselect':'Select all')+' · '+inScope.length}
          </button>}
          {p.byStyle && p.folder && !p.review && firstPerGym.size<p.list.length &&
            <button className="lb-all" onClick={()=>p.change([...firstPerGym.values()])}>
              <SquareCheck/>{[...firstPerGym.values()].every(a=>marked.has(a.key))?'Deselect first':'One per gym'} · {firstPerGym.size}
            </button>}
        </div>
        {!p.review && (filtersOpen||p.filters.length>0) && <div className="lb-filters">
          {(filtersOpen?quick:p.filters).map(f=><button key={f} aria-pressed={p.filters.includes(f)} onClick={()=>flip(f)}>{p.filters.includes(f)&&<Check/>}{f}</button>)}
          <button onClick={clear}><X/>Clear filters</button>
        </div>}
        {!home && <div className="lb-row-title"><h3>{p.review?'Selected logos':p.folder}</h3><b>{p.list.length}</b></div>}
        {p.list.length===0 ? <div className="lw-empty"><strong>{p.category===FAVORITES&&!p.search?'Open a logo and use the heart to save it.':'No matching logos'}</strong>
          <button onClick={()=>{p.setCategory(ALL);clear();}}>Show all logos</button></div>
        : <div key={context} ref={panel} className={'lb-panel '+(acrossHome?p.byStyle?'ag-styles':'lb-gyms':p.shelves.length?'lb-home':fit?'lb-fit':'lb-grid')}
          style={{'--lb-primary':p.featured.length,'--lb-stacks':p.shelves.length,'--lb-n':p.list.length} as Vars}>
          {acrossHome?stacks:p.shelves.length ? <>
            {p.featured.length>0&&<div className="lb-section">
              <div className="lb-row-title"><Star fill="currentColor"/><h3>Primary logos</h3><b>{p.featured.length}</b>
                <button onClick={()=>p.setCategory(PRIMARY)}>View primary<ChevronRight/></button>
              </div>
              <div className="lb-lineup">{p.featured.map(file)}</div>
            </div>}
            <div className="lb-section">
              <div className="lb-row-title"><Layers/><h3>{p.featured.length?'More styles':'By style'}</h3><b>{rest}</b>
                <button onClick={()=>p.setView('Grid')}>View all {p.list.length}<ChevronRight/></button>
              </div>
              <div className="lb-stacks">{stacks}</div>
            </div>
          </>:p.list.map(file)}
        </div>}
      </div>
    </div>
    <Tray p={p}/>
    {peek && <div className="lb-peek" aria-hidden style={{left:peek.left,top:peek.top}}>
      <Thumbnail key={peek.a.key} a={peek.a}/>
      <strong>{named(peek.a)}</strong>
      <small>{peek.a.gym.code} · {peek.a.format} {peek.a.logo.width&&peek.a.logo.height?' · '+peek.a.logo.width+' × '+peek.a.logo.height+' px':''}</small>
    </div>}
    {p.message&&<div role="status" className="lb-status">{p.message}</div>}
  </>;
}
