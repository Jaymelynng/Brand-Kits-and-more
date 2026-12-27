import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, Check, Copy, Download, Images, Loader2, Plus, Search, SquareCheck, X } from 'lucide-react';
import type { GymWithColors as Gym } from '@/hooks/useGyms';
import { assetCaption, assetLink, collections, groupTitle, toggleAssets } from '@/lib/assetLibrary';
import { assetTopics, searchEntry, sharedSource, visibleTopics, type Entry } from '@/lib/acrossGyms';
import { assetFilename, fetchAssetFile, safeFilename, saveDownload, uniqueAssetPath } from '@/lib/assetFiles';
import { elementSource, isInlineSvg } from '@/lib/brandElements';
import { copyText } from '@/lib/copyText';
import { theme, type Vars } from '@/lib/logoAppearance';
import { LogoPreview } from './LogoPreview';
import './AssetBrowser.css';

type Props = {
  gyms:Gym[]; active:boolean; entries:Entry[]; folder?:string; reviewing:boolean;
  preview?:string; next:(patch:Record<string,unknown>,replace?:boolean)=>void; back:()=>void;
};
const label=({gym,item}:Entry)=>gym.code+' · '+(item.display_name || groupTitle(item.element_type));
const src=({item}:Entry)=>isInlineSvg(item.svg_data)?elementSource(item):sharedSource(item);
const link=({item}:Entry)=>isInlineSvg(item.svg_data)?item.svg_data:assetLink(item.svg_data);

function Art({entry}:{entry:Entry}) {
  const [failed,setFailed]=useState(false);
  return <span className="lw-thumb">{failed?<small>Unavailable</small>:
    <img alt="" src={src(entry)} onError={()=>setFailed(true)}/>}</span>;
}

export function AcrossAssets({gyms,active,entries,folder,reviewing,preview,next,back}:Props) {
  const [category,setCategory]=useState('');
  const [query,setQuery]=useState('');
  const [byGym,setByGym]=useState(false);
  const [selected,setSelected]=useState(new Set<string>());
  const [progress,setProgress]=useState('');
  const root=useRef<HTMLElement>(null);
  const last=useRef<HTMLButtonElement>();
  const previewButton=useRef<HTMLButtonElement>();
  const launch=useRef<DOMRect>();
  const [feedback,setFeedback]=useState('');
  useEffect(()=>{
    if(!feedback)return;
    const timer=setTimeout(()=>setFeedback(''),3200);
    return ()=>clearTimeout(timer);
  },[feedback]);
  const groups=useMemo(()=>collections(entries.map(e=>e.item)),[entries]);
  const inventory=useMemo(()=>assetTopics(entries),[entries]);
  const captions=useMemo(()=>new Map(inventory.flatMap(t=>t.entries.map(e=>[e.item.id,t.label] as const))),[inventory]);
  const matches=useMemo(()=>entries.filter(e=>(!category||e.item.element_type===category)&&searchEntry(e,query)),[entries,category,query]);
  const topics=useMemo(()=>visibleTopics(inventory,matches),[inventory,matches]);
  const picks=entries.filter(e=>selected.has(e.item.id));
  const topic=reviewing?undefined:topics.find(t=>t.key===folder);
  const gym=reviewing?undefined:gyms.find(g=>g.id===folder);
  const inside=!!folder||reviewing;
  const files=reviewing?picks:topic?.entries??matches.filter(e=>e.gym.id===gym?.id);
  const missing=topic?gyms.filter(g=>!files.some(e=>e.gym.id===g.id)):[];
  const scope=files.map(e=>e.item);
  const checked=scope.length>0 && scope.every(item=>selected.has(item.id));
  const chosen=files.find(e=>e.item.id===preview);
  const previews=chosen?files.map(e=>({id:e.item.id,file_url:src(e),filename:label(e),variant:groupTitle(e.item.element_type)})):[];
  const current=previews.find(p=>p.id===preview);
  const change=(items:typeof scope)=>{
    const updated=toggleAssets(selected,items);
    setSelected(updated);
    if(reviewing&&(!updated.size||preview))back();
  };
  const open=(id:string,button:HTMLButtonElement)=>{
    last.current=button;
    launch.current=button.getBoundingClientRect();
    next({assetFolder:id,resumed:false});
  };
  useLayoutEffect(()=>{
    if(active&&!preview&&previewButton.current){
      previewButton.current.focus({preventScroll:true});
      previewButton.current=undefined;
    }
  },[active,preview]);
  useLayoutEffect(()=>{
    if(!active) return;
    const motion=!matchMedia('(prefers-reduced-motion: reduce)').matches;
    if(inside) {
      root.current?.querySelector<HTMLElement>('.lb-up')?.focus({preventScroll:true});
      const panel=root.current?.querySelector<HTMLElement>('.ag-files');
      const from=launch.current;
      if(from&&panel&&motion){
        const box=panel.getBoundingClientRect();
        const dx=from.left+from.width/2-box.left-box.width/2;
        const dy=from.top+from.height/2-box.top-box.height/2;
        panel.animate([{transform:'translate('+dx+'px,'+dy+'px) scale(.28)',opacity:.35},{transform:'none',opacity:1}],
          {duration:255,easing:'cubic-bezier(.22,.8,.2,1)'});
      }
      launch.current=undefined;
    }
    else if(last.current){
      const button=Array.from(root.current?.querySelectorAll<HTMLButtonElement>('[data-folder]')||[])
        .find(b=>b.dataset.folder===last.current?.dataset.folder);
      button?.focus({preventScroll:true});
      button?.scrollIntoView({block:'nearest'});
      if(button&&motion)button.animate([{transform:'scale(1.08)',boxShadow:'0 0 0 4px #51efcf'},{transform:'none'}],{duration:330});
      last.current=undefined;
    }
  },[active,inside,folder]);
  useEffect(()=>{
    if(!active||!inside||chosen)return;
    const escape=(e:KeyboardEvent)=>{if(e.key==='Escape'&&!e.defaultPrevented)back();};
    window.addEventListener('keydown',escape);
    return ()=>window.removeEventListener('keydown',escape);
  },[active,inside,chosen,back]);
  const copy=async(withNames:boolean)=>{
    const value=picks.map(e=>(withNames?e.gym.name+' ('+e.gym.code+') · '+(e.item.display_name||e.item.element_type)+'\t':'')+link(e)).join('\n');
    const ok=await copyText(value);
    setFeedback(ok?picks.length+(picks.length===1?' asset copied':' assets copied'):'Could not copy the selection');
  };
  async function save(){
    if(!picks.length||progress)return;
    setProgress('Preparing…');
    try{
      const used=new Set<string>();
      const {default:JSZip}=await import('jszip');
      const archive=new JSZip();
      for(let i=0;i<picks.length;i+=4){
        const batch=await Promise.all(picks.slice(i,i+4).map(async e=>({e,blob:await fetchAssetFile(src(e),label(e))})));
        for(const {e,blob} of batch){
          const name=assetFilename(label(e),blob);
          if(picks.length===1)saveDownload(blob,name);
          else archive.file(uniqueAssetPath(safeFilename(e.gym.code)+'/'+name,used),blob);
        }
        setProgress(Math.min(i+4,picks.length)+' / '+picks.length);
      }
      if(picks.length>1)saveDownload(await archive.generateAsync({type:'blob'}),'Gym assets.zip');
      setFeedback(picks.length+' original file'+(picks.length>1?'s':'')+' downloaded');
    }catch(error){
      setFeedback(error instanceof Error?error.message:'Could not download files');
    }finally{setProgress('');}
  }
  const file=(entry:Entry,i:number)=>{
    const picked=selected.has(entry.item.id);
    return <div className="lb-file" key={entry.item.id} data-selected={picked}
      style={{...theme(entry.gym).vars,'--lag':Math.min(i,8)*15+'ms'} as Vars}>
      <button className="lb-art" aria-label={'Preview '+label(entry)} title={entry.gym.name+' · '+entry.item.display_name}
        onClick={e=>{previewButton.current=e.currentTarget;next({assetPreview:entry.item.id});}}>
        <Art entry={entry}/>
        <span className="lb-name">{!gym&&<b>{entry.gym.code}</b>}{(!topic||topic.coverage!==files.length)&&
          <span>{captions.get(entry.item.id)??assetCaption(entry.item)}</span>}</span>
      </button>
      <button className="lb-check" aria-label={'Select '+label(entry)} aria-pressed={picked}
        onClick={()=>change([entry.item])}>{picked?<Check/>:<Plus/>}</button>
    </div>;
  };
  const total=reviewing?picks.length:topic?files.length+missing.length:gym?files.length:byGym?gyms.length:topics.length;
  const title=reviewing?'Selected assets':topic?.label??gym?.name;
  return <section className="lw ag-assets" data-shared="true" data-browsing="true" aria-label="Shared assets" ref={root}>
    <div className="lb-body" data-inside={inside}>
      {!inside&&<nav className="lb-rail" aria-label="Asset categories">
        <div className="lb-brand"><Images/><h2>Assets</h2></div>
        <div className="lb-links">
          {[{type:'',items:entries},...groups].map(({type,items})=><button key={type} aria-pressed={category===type}
            onClick={()=>{setCategory(type);setQuery('');}}>
            {type?groupTitle(type):'All assets'}<b>{items.length}</b>
          </button>)}
        </div>
      </nav>}
      <div className="lb-work">
        <div className="lb-tools">
          {inside?<><button className="lb-up" onClick={back}><ArrowLeft/>{reviewing?'Back':byGym?'All gyms':'All topics'}</button>
            <h2>{title}</h2>
            <strong className="ag-coverage">{topic?topic.coverage+' of '+gyms.length+' gyms'+(query?' match':''):files.length+(files.length===1?' file':' files')}</strong>
            {!reviewing&&<button className="lb-all" disabled={!files.length} onClick={()=>change(scope)}><SquareCheck/>{checked?'Deselect':'Select all'} · {files.length}</button>}
          </>:<>
            <div className="lb-layout" role="group" aria-label="Group assets">
              <button aria-pressed={!byGym} onClick={()=>setByGym(false)}>By topic</button>
              <button aria-pressed={byGym} onClick={()=>setByGym(true)}>By gym</button>
            </div>
            <strong className="ag-result">{matches.length} files · {topics.length} topics</strong>
            <label className="lb-search"><Search/><input aria-label="Search shared assets" placeholder="Search gyms or assets" value={query}
              onChange={e=>setQuery(e.target.value)} onKeyDown={e=>{if(e.key==='Escape')setQuery('');}}/>
              {query&&<button aria-label="Clear search" onClick={()=>setQuery('')}><X/></button>}</label>
          </>}
        </div>
        {inside&&!files.length?<div className="lw-empty" role="status">{reviewing?'No assets selected':'No matching assets'}<button onClick={back}>Go back</button></div>:
          !matches.length&&!inside?<div className="lw-empty">No matching assets<button onClick={()=>{setQuery('');setCategory('');}}>Show all assets</button></div>:
          <div className={'lb-panel '+(inside?'ag-files':byGym?'lb-gyms':'ag-topics')} data-total={total} key={[folder,category,byGym,reviewing].join('|')}>
            {inside?<>{files.map(file)}{missing.map(g=><div className="ag-missing" key={g.id}><b>{g.code}</b>{query?'No match':'No file'}</div>)}</>:
              byGym?gyms.map(g=>{
                const group=matches.filter(e=>e.gym.id===g.id);
                return <div key={g.id} className="lb-stack-wrap" style={theme(g).vars}>
                  <button className="lb-stack" disabled={!group.length} data-folder={g.id} title={g.name} onClick={e=>open(g.id,e.currentTarget)}>
                    <span className="lb-fan">{group.slice(0,3).map(entry=><Art key={entry.item.id} entry={entry}/>)}{!group.length&&'No match'}</span>
                    <span className="lb-caption">{g.code}<b>{group.length}</b></span>
                  </button>
                </div>;
              }):topics.map((t,i)=><button className="ag-topic" key={t.key} data-folder={t.key} data-partial={t.coverage<gyms.length}
                style={{'--lag':Math.min(i,9)*14+'ms'} as Vars} aria-label={'Open '+t.label+' · '+t.coverage+' of '+gyms.length+' gyms'}
                title={t.entries[0].item.display_name+' · '+t.coverage+' of '+gyms.length+' gyms'} onClick={e=>open(t.key,e.currentTarget)}>
                <Art key={t.face.item.id} entry={t.face}/>
                <span className="ag-caption">{t.label}<b>{t.coverage}/{gyms.length}</b></span>
              </button>)}
          </div>}
      </div>
    </div>
    {picks.length>0&&<div className="lb-tray" aria-label="Asset selection" role="group">
      <button className="lb-review" onClick={()=>reviewing?back():next({assetReview:true})}><Check/><strong>{picks.length} selected · {reviewing?'Back':'Review'}</strong></button>
      <button onClick={()=>copy(true)}><Copy/>With gym names</button>
      <button onClick={()=>copy(false)}><Copy/>{picks.some(e=>isInlineSvg(e.item.svg_data))?'Copy artwork':'Copy URLs'}</button>
      <button className="lb-go" onClick={save} disabled={!!progress}>{progress?<><Loader2 className="animate-spin"/>{progress}</>:<><Download/>Download{picks.length>1?' ZIP':''}</>}</button>
      <button className="lb-clear" aria-label="Clear asset selection" onClick={()=>{setSelected(new Set());if(reviewing)back();}}><X/></button>
    </div>}
    {feedback&&<div role="status" className="lb-status">{feedback}</div>}
    {active&&current&&chosen&&<LogoPreview logo={current} logos={previews} palette={theme(chosen.gym).palette} kind="graphic"
      onChoose={art=>next({assetPreview:art.id},true)} onClose={back} copyValue={link(chosen)}
      copyLabel={isInlineSvg(chosen.item.svg_data)?'Copy SVG':'Copy URL'}>
      <div className="ab-extras"><button onClick={()=>change([chosen.item])}>{selected.has(chosen.item.id)?'Deselect':'Select asset'}</button></div>
    </LogoPreview>}
  </section>;
}
