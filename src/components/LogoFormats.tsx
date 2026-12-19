import { useEffect, useState } from 'react';
import { ArrowLeft, Download, AlertTriangle, Check, RefreshCw } from 'lucide-react';
import { type Artwork, type Output, sizes, validation } from '@/lib/logoStudio';
import { type Prepared, originalOnly, prepareCopy, saveFiles } from '@/lib/logoStudioExport';

type Proof = Prepared & { url: string };
const sizesLabel = (n: number) => n < 1024 * 1024 ? Math.ceil(n / 1024) + ' KB' : (n / 1024 / 1024).toFixed(1) + ' MB';

export function LogoFormats({ items, back }: { items: Artwork[]; back: () => void }) {
  const [preset, setPreset] = useState('Email header');
  const [settings, setSettings] = useState<Output>({ ...sizes[preset], fill: '', format: 'PNG', align: 'Center' });
  const [result, setResult] = useState<{ settings: Output; proofs: Proof[]; error?: string }>();
  const [attempt, setAttempt] = useState(0);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const [stop] = useState(() => new AbortController());
  const update = (patch: Partial<Output>) => { setSettings(old => ({ ...old, ...patch })); setMessage(''); };
  const blocked = items.find(originalOnly);
  const reason = validation(settings) || (blocked ? blocked.title + ' needs the original download. Return and remove it to format the remaining logos.' : '');
  const current = result?.settings === settings ? result : undefined;
  const proofs = current?.proofs || [];
  const palette = [...new Set(items.flatMap(i => i.gym.colors.map(c => c.color_hex.toLowerCase())))];
  const colors = [...new Set(['#ffffff', '#101f30', ...palette])];

  useEffect(() => () => stop.abort(), [stop]);
  useEffect(() => {
    if (reason) return;
    const controller = new AbortController();
    const list: Proof[] = [];
    const timer = setTimeout(async () => {
      for (const item of items) {
        try {
          const file = await prepareCopy(item, settings, controller.signal);
          if (controller.signal.aborted) return;
          list.push({ ...file, url: URL.createObjectURL(file.blob) });
          setResult({ settings, proofs: list.slice() });
        } catch (err) {
          if (!controller.signal.aborted) setResult({ settings, proofs: list.slice(),
            error: item.gym.code + ' · ' + item.title + ' — ' + (err instanceof Error ? err.message : 'Could not prepare this file.') });
          return;
        }
      }
    }, 225);
    return () => { clearTimeout(timer); controller.abort(); list.forEach(f => URL.revokeObjectURL(f.url)); };
  }, [settings, items, reason, attempt]);

  const save = async () => {
    setSaving(true);
    try {
      await saveFiles(proofs, stop.signal, 'Formatted logos');
      setMessage('Download started');
    } catch (err) { setMessage(err instanceof Error ? err.message : 'Download failed. Try again.'); }
    finally { setSaving(false); }
  };
  const ready = proofs.length === items.length && !!items.length && !reason && !current?.error;
  return <>
    <div className="ls-heading">
      <button onClick={back}><ArrowLeft />Back</button>
      <h2>Format &amp; export</h2>
      <span>{items.length} selected</span>
    </div>
    <div className="ls-format ls-scroll">
      <fieldset disabled={saving} className="ls-settings">
        <legend>Output size</legend>
        <div className="ls-presets">
          {Object.entries(sizes).map(([name, size]) => <button key={name} aria-pressed={preset === name}
            onClick={() => { setPreset(name); update(size); }}>{name}</button>)}
        </div>
        <div className="ls-dimensions">
          {(['width','height','padding'] as const).map(key => <label key={key}>{key} (px)
            <input type="number" min={key === 'padding' ? 0 : 1} max={4096} value={Number.isNaN(settings[key]) ? '' : settings[key]}
              onChange={e => { setPreset(''); update({ [key]: e.target.valueAsNumber }); }} />
          </label>)}
        </div>
        <h3>Placement</h3>
        <div className="ls-options">{(['Left','Center','Right'] as const).map(align =>
          <button key={align} aria-pressed={settings.align === align} onClick={() => update({ align })}>{align}</button>)}</div>
        <h3>File type</h3>
        <div className="ls-options">{(['PNG','JPEG'] as const).map(format => <button key={format}
          aria-pressed={settings.format === format} onClick={() => update({ format, fill: format === 'JPEG' && !settings.fill ? '#ffffff' : settings.fill })}>{format}</button>)}</div>
        <h3>Canvas background</h3>
        <div className="ls-options ls-swatches">
          {settings.format === 'PNG' && <button aria-pressed={!settings.fill} onClick={() => update({ fill: '' })}>Clear</button>}
          {colors.map(fill => <button key={fill} aria-label={'Fill ' + fill} title={fill} style={{ background: fill }}
            aria-pressed={fill === settings.fill} onClick={() => update({ fill })} />)}
        </div>
        <p>{settings.fill ? 'Fill ' + settings.fill.toUpperCase() + '. ' : 'Checks show clear space. '}Existing backgrounds stay in the artwork.</p>
      </fieldset>
      <section className="ls-proofs">
        <div className="ls-heading">
          <h3>Download preview</h3>
          {!reason && !current?.error && <span role="status">{ready ? 'Ready' : 'Preparing'} · {proofs.length} of {items.length}</span>}
        </div>
        {!ready && !reason && !current?.error && <progress max={items.length} value={proofs.length} aria-label="Preparing copies" />}
        {reason && <p role="alert">{reason}</p>}
        {current?.error && <div role="alert">{current.error} <button onClick={() => { setResult(undefined); setAttempt(attempt + 1); }}><RefreshCw />Retry</button></div>}
        <div className="ls-proof-grid">{proofs.map(f => <figure key={f.item.key}>
          <div className="ls-checks"><img src={f.url} alt={f.filename} /></div>
          <figcaption><b>{f.item.gym.code} · {f.item.title}</b>
            <span>{settings.format} · {settings.width} × {settings.height} px · {sizesLabel(f.blob.size)}</span>
            {f.enlarged && <strong className="ls-warning"><AlertTriangle />Enlarged beyond original size. Check sharpness.</strong>}
          </figcaption>
        </figure>)}</div>
      </section>
    </div>
    <footer className="ls-tray"><span role="status">{message || 'Exports a copy of each logo.'}</span>
      <button className="ls-cta" disabled={!ready || saving || stop.signal.aborted} onClick={save}>
        {message === 'Download started' ? <Check /> : <Download />}{saving ? 'Packing…' : items.length > 1 ? 'Download ZIP' : 'Download ' + settings.format}
      </button>
    </footer>
  </>;
}
