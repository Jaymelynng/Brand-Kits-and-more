import { useState } from 'react';
import { Download, FileArchive, Maximize2, X } from 'lucide-react';
import { brandPresentation } from '@/lib/brandExamples';
import { loadBaseLogoFiles } from '@/lib/baseLogoPackage';
import { saveDownload } from '@/lib/assetFiles';
import { Dialog, DialogContent, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import './BaseLogoPackage.css';

export function BaseLogoPackage({ code }: { code: string }) {
  const pkg = brandPresentation(code)?.baseLogoPackage;
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [enlarged, setEnlarged] = useState(false);
  if (!pkg) return null;
  async function download(index?: number) {
    if (busy || !pkg) return;
    setError(''); setBusy(index === undefined ? 'package' : String(index));
    try {
      const files = await loadBaseLogoFiles(pkg, index);
      if (index !== undefined) saveDownload(files[0].blob, files[0].filename);
      else {
        const { default: JSZip } = await import('jszip');
        const zip = new JSZip();
        files.forEach(file => zip.file(file.filename, file.blob));
        zip.file('About these files.txt', `${code} — ${pkg.label}\n${pkg.provenance}\n\nSVG and PDF contain scalable artwork. PNG is a transparent raster export at the dimensions shown on the page.\n`);
        saveDownload(await zip.generateAsync({ type: 'blob' }), `${code}-Base-Logo-Package.zip`);
      }
    } catch (err) { setError(err instanceof Error ? err.message : 'Download failed. Please try again.'); }
    finally { setBusy(''); }
  }
  return <section id="base-logo-package" className="base-logo-package" aria-label="Base logo package">
    <button className="base-logo-preview" style={{ background: pkg.previewBackground }} onClick={() => setEnlarged(true)} aria-label="View base logo larger">
      <img src={pkg.preview} alt={`${code} base logo`} loading="lazy" />
      <span><Maximize2 size={16} />View larger</span>
    </button>
    <div className="base-logo-content">
      <div className="base-logo-heading"><div><p className="base-logo-eyebrow">SCALABLE ARTWORK</p><h2>Base logo package</h2></div><span className="base-logo-badge">SVG + PDF + PNG</span></div>
      <p>{pkg.provenance}</p>
      <div className="base-logo-downloads">
        <button className="base-logo-all" onClick={() => void download()} disabled={!!busy}><FileArchive size={19} />{busy === 'package' ? 'Preparing…' : 'Download package'}</button>
        {pkg.files.map((file, i) => <button key={file.url} onClick={() => void download(i)} disabled={!!busy}><Download size={17} /><span>{busy === String(i) ? 'Preparing…' : file.label}{file.width && <small>{file.width.toLocaleString()} × {file.height?.toLocaleString()} px</small>}</span></button>)}
      </div>
      {error && <p className="base-logo-error" role="alert">{error}</p>}
    </div>
    <Dialog open={enlarged} onOpenChange={setEnlarged}><DialogContent className="base-logo-dialog"><DialogTitle>{code} — Base logo</DialogTitle><DialogDescription>{pkg.provenance}</DialogDescription><div style={{ background: pkg.previewBackground }}><img src={pkg.preview} alt={`${code} scalable base logo`} /></div><button className="base-logo-close" onClick={() => setEnlarged(false)}><X size={17} />Close preview</button></DialogContent></Dialog>
  </section>;
}
