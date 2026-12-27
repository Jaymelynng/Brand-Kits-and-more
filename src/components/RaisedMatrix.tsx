import { useState } from 'react';
import { ArrowLeft, Check, CheckSquare2, ChevronRight, Columns2, Grid3X3, Layers3, Minus, Square } from 'lucide-react';
import { darkSurface, type Matrix, type MatrixScope } from '@/lib/raisedMatrix';
import type { Artwork } from '@/lib/logoStudio';
import { named, theme, type Vars } from '@/lib/logoAppearance';
import { LogoMedia } from './LogoMedia';
import './RaisedMatrix.css';

export type MatrixControl = {
  inventory:Matrix; scope:MatrixScope; focus:(s:MatrixScope)=>void; back:()=>void;
};
type Props = MatrixControl & {
  selected:Set<string>; open:(file:Artwork)=>void; change:(files:Artwork[])=>void;
};

function Art({file,dark}:{file:Artwork; dark?:boolean}) {
  const [failed,setFailed]=useState(false);
  return <span className="rm-art" data-dark={!!dark}>
    {failed?<span>Unavailable</span>:<LogoMedia url={file.logo.file_url} alt={named(file)} onUnavailable={()=>setFailed(true)}/>}
  </span>;
}

export function RaisedMatrix({inventory,scope,focus,back,selected,open,change}:Props) {
  const {columns,rows,samples,related}=inventory;
  const [selecting,setSelecting]=useState(false);
  const [hover,setHover]=useState<string>();
  const row=rows.find(r=>r.id===scope.finish);
  const gym=columns.find(c=>c.gym.id===scope.gymId);
  const ref=scope.reference!=null?samples[scope.reference]:undefined;
  const matching=ref?.file?ref:undefined;
  const focused=!!(row||gym||matching);
  const total=columns.length;
  const matches=matching?columns.filter(c=>c.references[matching.i].length).length:0;
  const available=samples.filter(s=>s.file);
  const chosen=(files:Artwork[])=>files.length>0&&files.every(a=>selected.has(a.key));
  const tick=(files:Artwork[])=>chosen(files)?<CheckSquare2/>:<Square/>;
  const toggle=(files:Artwork[])=>{if(files.length)change(files);};
  const peek=(a:Artwork)=>selecting?toggle([a]):open(a);
  const visible=matching?columns.flatMap(c=>c.references[matching.i]):
    gym?rows.flatMap(r=>gym.groups[r.id]):row?.files??related;
  const first=available.find(s=>s.label==='Raised · navy')??available[0];
  const refs=available.flatMap(s=>s.file?[s.file]:[]);
  const exclusive=columns.every(c=>c.gym.code==='TIG'||available.every(s=>c.references[s.i].length===0));
  const selectedIcon=(a:Artwork)=>selected.has(a.key)?<span className="rm-check"><Check/></span>:null;

  function tile(a:Artwork,label:string,sub:string){
    return <div className="rm-tile" key={a.key} data-key={a.key} style={theme(a.gym).vars}>
      <button className="rm-photo" onClick={()=>peek(a)} aria-pressed={selecting?selected.has(a.key):undefined}
        data-selected={selected.has(a.key)} aria-label={(selecting?'Select ':matching&&a!==matching.file?'Compare ':'Open ')+a.gym.code+' · '+named(a)}>
        <Art file={a} dark={darkSurface(a)}/>
        <span className="rm-description"><b>{label}</b><span>{sub}</span></span>
        {selectedIcon(a)}
      </button>
    </div>;
  }

  return <div className="rm" data-selecting={selecting}>
    <div className="rm-tools">
      <button className="rm-back" onClick={back}><ArrowLeft/>{focused?'Matrix':'Logos'}</button>
      <h2>{focused?matching?'Lettering match':row?.label||gym?.gym.name:'Raised logo matrix'}</h2>
      {!focused&&<span className="rm-legend"><Minus/> No saved match</span>}
      {focused&&!matching&&<span className="rm-legend">{visible.length} files</span>}
      <div className="rm-actions">
        {!focused&&first&&!selecting&&<button onClick={()=>focus({reference:first.i})}><Columns2/>Match TIGAR</button>}
        {selecting&&<button disabled={!visible.length} onClick={()=>toggle(visible)}>{tick(visible)}
          {chosen(visible)?'Clear':'Select'} {matching?'matches':focused?'group':'finishes'} · {visible.length}</button>}
        <button className="rm-select" aria-pressed={selecting} onClick={()=>setSelecting(v=>!v)}>
          {selecting?<><Check/>Done</>:<><CheckSquare2/>Select</>}
        </button>
      </div>
    </div>

    <div className="rm-scroll">
      {(!focused||matching)&&available.length>0&&<div className="rm-samples" style={{'--samples':available.length} as Vars}>
        <div className="rm-label">
          <b>TIGAR</b>
          <span>Lettering</span>
          {selecting?<button onClick={()=>toggle(refs)}>{chosen(refs)?'Clear':'All'} · {available.length}</button>
            :<span className="rm-small">{available.length} styles{exclusive?' · TIG only':''}</span>}
        </div>
        {available.map(s=>{
          const file=s.file!;
          const active=matching?.i===s.i;
          return <div key={file.key} data-key={file.key} className="rm-ref">
            <button className="rm-photo" data-match={active} data-selected={selected.has(file.key)}
              aria-pressed={selecting?selected.has(file.key):active}
              aria-label={(selecting?'Select ':active?'Open ':'Match ')+s.label}
              onClick={()=>selecting||active?peek(file):focus({reference:s.i})}>
              <Art file={file} dark/>
              <span className="rm-ref-caption">{s.label}</span>
              {selectedIcon(file)}
            </button>
          </div>;
        })}
      </div>}

      {!focused?<div className="rm-table" role="table" aria-label="Related raised logos by finish and gym"
        style={{'--gyms':total} as Vars} onMouseLeave={()=>setHover(undefined)}>
        <div className="rm-line rm-top" role="row">
          <div className="rm-corner" role="columnheader"><Layers3/>{related.length} related</div>
          {columns.map(c=>{
            const files=rows.flatMap(r=>c.groups[r.id]);
            return <div key={c.gym.id} role="columnheader" className="rm-code" style={theme(c.gym).vars} data-hover={hover===c.gym.id}>
              <button onClick={()=>selecting?toggle(files):focus({gymId:c.gym.id})}
                aria-label={(selecting?'Select ':'View ')+c.gym.name+' raised logos'} title={c.gym.name+' · '+files.length+' raised files'}
                aria-pressed={selecting?chosen(files):undefined}>
                {selecting&&chosen(files)&&<Check/>}{c.gym.code}
              </button>
            </div>;
          })}
        </div>
        {rows.map((r,index)=><div role="row" key={r.id} className="rm-line" style={{'--step':index} as Vars}>
          <div role="rowheader" className="rm-heading">
            <button onClick={()=>selecting?toggle(r.files):focus({finish:r.id})} aria-pressed={selecting?chosen(r.files):undefined}
              aria-label={(selecting?'Select ':'View ')+r.label+' across gyms'}>
              <b>{r.label}</b>
              <span>{r.coverage} / {total} gyms {selecting?tick(r.files):<ChevronRight/>}</span>
              <i><i style={{width:(total?100*r.coverage/total:0)+'%'}}/></i>
            </button>
          </div>
          {columns.map(c=>{
            const files=c.groups[r.id];
            return <div role="cell" key={c.gym.id} className="rm-cell" data-empty={!files.length} data-hover={hover===c.gym.id}
              onMouseEnter={()=>setHover(c.gym.id)}>
              {!files.length?<span aria-label={c.gym.code+' · No saved '+r.label} title={'No saved '+r.label+' file for '+c.gym.code}><Minus/></span>:
                files.map(a=><div key={a.key} data-key={a.key}>
                  <button className="rm-photo" data-selected={selected.has(a.key)}
                    aria-pressed={selecting?selected.has(a.key):undefined}
                    aria-label={(selecting?'Select ':'Open ')+c.gym.code+' · '+named(a)}
                    title={c.gym.code+' · '+named(a)} onClick={()=>peek(a)}>
                    <Art file={a} dark={darkSurface(a)}/>
                    {selectedIcon(a)}
                  </button>
                </div>)}
            </div>;
          })}
        </div>)}
      </div>:matching?<div className="rm-focus">
        <div className="rm-notice"><span><Grid3X3/><strong>{matches} / {total}</strong> gyms with this style</span>
          <span>Pick a logo to compare with TIGAR</span></div>
        <div key={matching.i} className="rm-detail" style={{'--cols':Math.ceil(total/2)} as Vars}>
          {columns.map(c=>{
            const exact=c.references[matching.i];
            const file=exact[0]||c.groups.brand[0];
            return file?tile(file,c.gym.code,exact.length?'Match':'Base logo'):
              <div className="rm-none" key={c.gym.id}>{c.gym.code} · No base logo</div>;
          })}
        </div>
      </div>:<div className="rm-focus">
        {visible.length?<div className="rm-detail" style={{'--cols':visible.length>4?Math.ceil(visible.length/2):visible.length} as Vars}>
          {visible.map(a=>{
            const kind=rows.find(r=>r.files.includes(a));
            return tile(a,gym?kind?.label||a.gym.code:a.gym.code,
              gym?((kind&&gym.groups[kind.id].length>1?a.logo.colorway:null)||a.format):'');
          })}
        </div>:<div className="rm-none">No raised files in this group.</div>}
      </div>}
    </div>
  </div>;
}
