import { useState } from 'react';
import { Check, Image as Photo, Maximize2, X } from 'lucide-react';
import { brandPresentation } from '@/lib/brandExamples';
import { named, theme, inkOn } from '@/lib/logoAppearance';
import { validation, type Artwork, type Output } from '@/lib/logoStudio';
import { originalOnly } from '@/lib/logoStudioExport';
import { darkSurface } from '@/lib/raisedMatrix';
import { LogoMedia } from './LogoMedia';
import { Dialog, DialogTrigger, DialogContent, DialogTitle, DialogClose } from './ui/dialog';

function previewColor(a: Artwork, whiteArtwork: boolean) {
  if (darkSurface(a)) return '#0a2338';
  const roles = brandPresentation(a.gym.code)?.logoRoles;
  return whiteArtwork || [roles?.dark, roles?.white].includes(a.logo.file_url) ? theme(a.gym).ink : '#ffffff';
}

export function Thumbnail({ a }: { a: Artwork }) {
  const [dark, setDark] = useState(false);
  const [failed,setFailed] = useState(false);
  const [ready,setReady] = useState(false);
  return <span className="lw-thumb" data-loading={!ready&&!failed||undefined} style={{ background: previewColor(a, dark) }}>
    {failed ? <span className="lb-failed">Preview unavailable</span>
      : <LogoMedia url={a.logo.file_url} alt={a.title} onContrast={setDark} onReady={()=>setReady(true)} onUnavailable={()=>setFailed(true)} />}
  </span>;
}

export function EnlargeLogo({ a }: { a: Artwork }) {
  return <Dialog>
    <DialogTrigger asChild>
      <button className="lw-enlarge" aria-label="View logo full screen" title="View logo full screen">
        <Maximize2/>
      </button>
    </DialogTrigger>
    <DialogContent aria-describedby={undefined} className="lw-enlarged">
      <DialogTitle className="sr-only">{named(a)}</DialogTitle>
      <Thumbnail a={a}/>
      <DialogClose asChild>
        <button type="button" className="lw-dismiss"><X size={18}/>Close</button>
      </DialogClose>
    </DialogContent>
  </Dialog>;
}

// Display the actual canvas. The low-contrast transparency pattern is preview-only.
function OutputPreview({ a, settings }: { a: Artwork; settings: Output }) {
  const [dark, setDark] = useState(false);
  const { width, height, fill } = settings;
  if (validation(settings)) return null;
  return <div className="lw-proof">
    <div className="lw-output" data-clear={!fill} style={{
      aspectRatio: width / height, backgroundColor: fill || previewColor(a,dark),
      width: `min(92cqw, ${88 * width / height}cqh)`,
    }}>
      <div style={{position:'absolute', inset: (100 * settings.padding / height) + '% ' + (100 * settings.padding / width) + '%'}}>
        <LogoMedia url={a.logo.file_url} alt={a.title} onContrast={setDark} className={'lw-align-' + settings.align}/>
      </div>
    </div>
  </div>;
}

export function ArtworkView({ a, settings, background = 'auto' }: {
  a: Artwork; settings?: Output; background?: string;
}) {
  const [dark, setDark] = useState(false);
  if (settings && !originalOnly(a)) return <OutputPreview a={a} settings={settings} />;
  const fill = background === 'auto' ? previewColor(a, dark) : background;
  return <>
    {fill !== 'photo' && <div key={fill} className={'lw-surface '+(fill?'':'lw-checker')} style={{backgroundColor:fill}}/>}
    <LogoMedia url={a.logo.file_url} alt={a.title} className="lw-feature" onContrast={setDark}/>
  </>;
}

export function Swatches({ palette, value, choose, photo, jpeg }: {
  palette: string[]; value: string; choose: (v: string) => void; photo?: boolean; jpeg?: boolean;
}) {
  const options = [...new Set([...(photo ? ['photo'] : []), ...(!jpeg ? [''] : []), ...palette, '#ffffff', '#000000'].map(c => c.toLowerCase()))];
  return <div className="lw-swatches" role="group" aria-label={photo !== undefined ? 'Preview background' : 'Output background'}>
    {photo !== undefined && <button type="button" className="lw-auto" aria-pressed={value === 'auto'}
      title="Show the original logo on a plain surface" onClick={() => choose('auto')}>Logo only</button>}
    {options.map(v => {
      const label = v === 'photo' ? 'Gym photo' : v || 'Transparent';
      return <button type="button" key={label} title={label} aria-label={label} aria-pressed={v === value}
        style={v.startsWith('#') ? { backgroundColor:v, color: inkOn(v) } : undefined}
        className={v === 'photo' ? 'lw-photo' : v ? '' : 'lw-checker'} onClick={() => choose(v)}>
        {v === 'photo' ? <><Photo size={18}/>Gym photo</> : v === value && <Check size={17} strokeWidth={3}/>}
      </button>;
    })}
  </div>;
}
