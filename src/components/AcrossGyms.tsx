import { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, Check, Building2, Copy, Palette, Plus, SquareCheck, X } from 'lucide-react';
import { useLocation, useNavigate } from 'react-router-dom';
import type { GymWithColors as Gym } from '@/hooks/useGyms';
import { brandPresentation } from '@/lib/brandExamples';
import { activeArtwork, ALL } from '@/lib/logoStudio';
import { buildCopyText, paletteScope } from '@/lib/copyFormats';
import { copyText } from '@/lib/copyText';
import { assetLink } from '@/lib/assetLibrary';
import { publicEntries } from '@/lib/acrossGyms';
import { elementSource } from '@/lib/brandElements';
import { theme, type Vars } from '@/lib/logoAppearance';
import { KitShortcut } from './KitShortcut';
import { Thumbnail } from './LogoArtwork';
import LogoWorkbench from './LogoWorkbench';
import { AcrossAssets } from './AcrossAssets';
import './AcrossGyms.css';

type Catalog = {gym:Gym; files:ReturnType<typeof activeArtwork>}[];
type Page = 'logos'|'colors'|'assets';
const paths = {logos:'#across-gyms', colors:'#across-gyms/colors', assets:'#across-gyms/assets'};

function Palettes({catalog}:{catalog:Catalog}) {
  const [selected,setSelected]=useState(new Set<string>());
  const [feedback,setFeedback]=useState('');
  const available=paletteScope(catalog.map(row=>row.gym));
  const targets=paletteScope(available,selected);
  const all=selected.size>0&&targets.length===available.length;
  const toggle=(id:string)=>{
    const next = new Set(selected);
    if(next.has(id)) next.delete(id); else next.add(id);
    setSelected(next);
  };
  useEffect(()=>{
    if(!feedback) return;
    const timer=setTimeout(()=>setFeedback(''),1700);
    return ()=>clearTimeout(timer);
  },[feedback]);
  async function copy(value:string,label:string){
    setFeedback(await copyText(value)?label+' copied':'Copy failed. Please try again.');
  }
  return <section className="lw ag-palettes" data-shared="true" data-browsing="true" aria-label="Brand colors">
    <header className="lb-tools">
      <h2><Palette/>Brand colors</h2>
      <button className="lb-all" disabled={!available.length} onClick={()=>setSelected(new Set(all?[]:available.map(gym=>gym.code)))}>
        <SquareCheck/>{all?'Clear selection':'Select all'} · {available.length}
      </button>
    </header>
    <div className="ag-cards">
      {catalog.map(({gym,files},i)=>{
        const logo=files.find(a=>a.logo.is_main_logo)??files[0];
        const picked=selected.has(gym.code);
        return <article key={gym.id} style={{...theme(gym).vars,'--lag':Math.min(i,8)*15+'ms'} as Vars} data-picked={picked}>
          <button className="ag-pick" aria-label={'Select '+gym.name+' colors'} aria-pressed={picked}
            title={gym.name} disabled={!gym.colors.length} onClick={()=>toggle(gym.code)}>
            {logo && <Thumbnail a={logo}/>}
            <span><strong>{gym.code}</strong><small>{gym.name}</small></span>
            {picked?<Check/>:<Plus/>}
          </button>
          <div className="ag-swatches">
            {gym.colors.length ? gym.colors.map(c=><button key={c.id} title={'Copy '+c.color_hex} aria-label={'Copy '+gym.code+' '+c.color_hex}
              style={{backgroundColor:c.color_hex}} onClick={()=>copy(c.color_hex,gym.code+' '+c.color_hex)}>
              {feedback===gym.code+' '+c.color_hex+' copied'&&<Check/>}
            </button>):<span>No saved colors</span>}
          </div>
        </article>;
      })}
    </div>
    <div className="lb-tray" role="group" aria-label="Copy brand colors">
      <strong aria-live="polite" data-confirmed={!!feedback}>{feedback||(selected.size?targets.length+' selected':'All '+targets.length+' gyms')}</strong>
      <button className="lb-go" disabled={!targets.length} onClick={()=>copy(buildCopyText(targets,'colors','named'),targets.length+(targets.length===1?' palette':' palettes'))}><Copy/>Copy with gym names</button>
      <button disabled={!targets.length} onClick={()=>copy(buildCopyText(targets,'colors','bare'),'HEX codes')}><Copy/>Colors only</button>
      <button disabled={!targets.length} onClick={()=>copy(buildCopyText(targets,'colors-main','named',assetLink('/')),'Colors + links')}><Copy/>Colors + logo URLs</button>
      {selected.size>0&&<button className="lb-clear" aria-label="Clear color selection" onClick={()=>setSelected(new Set())}><X/></button>}
    </div>
  </section>;
}

export default function AcrossGyms({origin,gyms,canManage}:{origin:Gym;gyms:Gym[];canManage:boolean}) {
  const location=useLocation(), navigate=useNavigate();
  const {pathname,search,hash}=location;
  const page:Page=hash===paths.assets?'assets':hash===paths.colors?'colors':'logos';
  const matrix=hash==='#across-gyms/matrix';
  const state=location.state??{};
  const [group,setGroup]=useState(ALL);
  const catalog=useMemo(()=>gyms.map(gym=>({gym,files:activeArtwork(gym,brandPresentation(gym.code))})),[gyms]);
  const entries=useMemo(()=>publicEntries(gyms),[gyms]);
  const sample=[catalog[0],catalog[Math.floor(catalog.length/2)],catalog[catalog.length-1]].filter(Boolean);
  const next=(patch:Record<string,unknown>,replace=false)=>{
    const depth=state.libraryDepth&&!replace?state.libraryDepth+1:state.libraryDepth;
    navigate({pathname,search,hash},{replace,state:{...state,...patch,libraryDepth:depth}});
  };
  const leave=()=>{
    if(state.libraryDepth) navigate(-state.libraryDepth);
    else navigate(pathname.replace(/\/assets$/, '')+search+'#kit-overview',{replace:true});
  };
  const go=(tab:Page)=>{
    const atHome=tab==='assets'?!state.assetFolder&&!state.assetReview:
      tab==='logos'?!state.shelf&&!state.review&&!state.logoDetail&&!state.compare&&!state.resizeLogo:true;
    if(tab===page && atHome && !matrix) return;
    // Remember the open folders across tabs, but leave dialogs, editing and review behind.
    const shelf=tab===page&&tab==='logos'?undefined:state.shelf;
    const assetFolder=tab===page&&tab==='assets'?undefined:state.assetFolder;
    navigate({pathname,search,hash:paths[tab]}, {state:{
      kitFrom:state.kitFrom,libraryDepth:state.libraryDepth?state.libraryDepth+1:undefined,
      byStyle:state.byStyle,shelf,assetFolder,
      resumed:(tab==='logos'&&!!shelf)||(tab==='assets'&&!!assetFolder),
    }});
  };
  const back=()=>navigate(-1);
  // A resumed folder's previous browser entry belongs to a different tab.
  const up=()=>state.resumed?next({[page==='assets'?'assetFolder':'shelf']:undefined,resumed:false},true):back();
  const detail=!!state.logoDetail;
  const fromLogos=state.kitFrom==='#logo-gallery'||(state.kitFrom===''&&pathname.startsWith('/kit/'));
  const chooserLabel=pathname.endsWith('/assets')?'assets':fromLogos?'logos':
    ['#brand-colors','#brand-fonts'].includes(state.kitFrom)?'colors':'kit';
  return <div className="ag-shell kit-preview-shell" data-library="true" data-page={page}>
    <header className="ag-heading">
      <button onClick={leave}><ArrowLeft/>Back to {origin.code} {chooserLabel}</button>
      <h1><Building2/>Across gyms</h1>
      <div className="ag-total"><b>{gyms.length} gyms</b>
        <span aria-hidden>{gyms.map(gym=><i key={gym.id} style={{background:theme(gym).accent}}/>)}</span>
      </div>
    </header>
    <main className="ag-main">
      <LogoWorkbench gym={origin} gyms={gyms} hidden={page!=='logos'} across portfolio canManage={canManage}
        matrix={matrix} onMatrix={()=>navigate({pathname,search,hash:'#across-gyms/matrix'},
          {state:{...state,fromLogos:true,libraryDepth:state.libraryDepth?state.libraryDepth+1:undefined}})}
        onCloseMatrix={()=>state.fromLogos?back():go('logos')}
        detail={detail} onOpenLogo={()=>next({logoDetail:true})} onCloseLogo={back} onCloseShelf={up}
        resizing={!!state.resizeLogo} onResize={()=>next({resizeLogo:true})} onCloseResize={back}
        group={group} onGroup={setGroup}/>
      <div hidden={page!=='colors'}><Palettes catalog={catalog}/></div>
      <div hidden={page!=='assets'}><AcrossAssets gyms={gyms} active={page==='assets'} entries={entries}
        folder={state.assetFolder} reviewing={!!state.assetReview} preview={state.assetPreview}
        next={next} back={state.assetReview||state.assetPreview?back:up}/></div>
    </main>
    <nav className="kit-shortcuts" aria-label="Across gyms libraries">
      <KitShortcut across kind="logos" label="Logos" name="Logos across gyms" current={page==='logos'}
        count={catalog.reduce((n,g)=>n+g.files.length,0)} onOpen={()=>go('logos')}
        samples={sample.map(row=>({src:row.files[0]?.logo.file_url}))}/>
      <KitShortcut across kind="colors" label="Colors" name="Colors across gyms" current={page==='colors'}
        count={gyms.reduce((n,g)=>n+g.colors.length,0)} onOpen={()=>go('colors')}
        samples={sample.flatMap(row=>row.gym.colors.slice(0,1).map(c=>({color:c.color_hex})))}/>
      <KitShortcut across kind="assets" label="Assets" name="Assets across gyms" current={page==='assets'}
        count={entries.length} onOpen={()=>go('assets')}
        samples={sample.flatMap(({gym},i)=>{
          const first=entries.filter(e=>e.gym.id===gym.id && e.item.element_type==='icon')[i];
          return first?[{src:elementSource(first.item)}]:[];
        })}/>
    </nav>
  </div>;
}
