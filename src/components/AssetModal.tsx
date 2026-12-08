import { logoCategoryLabel } from '@/lib/logoOrder';
import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { ToastAction } from '@/components/ui/toast';
import { LogoMedia } from '@/components/LogoMedia';
import { LogoCategoryControl } from '@/components/LogoCategoryControl';
import { LogoFileDetails } from '@/components/LogoFileDetails';
import { useGyms, type GymLogo, type GymWithColors } from '@/hooks/useGyms';
import { useAuth } from '@/hooks/useAuth';
import { useToast } from '@/hooks/use-toast';
import { supabase } from '@/integrations/supabase/client';
import { copyText } from '@/lib/copyText';
import { assetFilename, fetchAssetFile, saveDownload } from '@/lib/assetFiles';

type Details = { filename: string; file_url: string; gym_id: string | null };
const details = (logo: GymLogo): Details => ({ filename: logo.filename, file_url: logo.file_url, gym_id: logo.gym_id });
const outline = 'min-h-11 cursor-pointer border-slate-400 text-slate-950 hover:bg-slate-100';
const action = 'min-h-11 cursor-pointer bg-slate-900 text-white hover:bg-slate-700';

/** Open the gallery record by identity, including newly uploaded logos. */
export default function AssetModal({ open, onOpenChange, logoId }: {
  open: boolean; onOpenChange: (open: boolean) => void; logoId: string | null;
}) {
  const { isAdmin } = useAuth();
  const { data: gyms = [], isLoading, isError } = useGyms();
  const logo = gyms.flatMap(gym => gym.logos).find(item => item.id === logoId);
  if (!open || !isAdmin) return null;
  return <Dialog open onOpenChange={onOpenChange}>
    <DialogContent className="max-h-[92dvh] max-w-5xl overflow-y-auto bg-white p-6 text-slate-950">
      <DialogTitle className="pr-8 text-xl">Edit logo</DialogTitle>
      <DialogDescription className="text-[15px] text-slate-800">Changes here update the gallery and shared brand kit.</DialogDescription>
      {isLoading ? <p role="status">Loading logo…</p> : isError ? <p role="alert">The logo could not be loaded. Close and reopen this editor to retry.</p> : logo
        ? <LogoDetails key={logo.id} logo={logo} gyms={gyms} onClose={() => onOpenChange(false)} />
        : <p role="alert">This logo has moved or is unavailable. Close this editor and reopen it from the gallery.</p>}
    </DialogContent>
  </Dialog>;
}

function LogoDetails({ logo, gyms, onClose }: { logo: GymLogo; gyms: GymWithColors[]; onClose: () => void }) {
  const [before, setBefore] = useState(() => details(logo));
  const [draft, setDraft] = useState(() => details(logo));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [dark, setDark] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const qc = useQueryClient();
  const { toast } = useToast();
  const from = gyms.find(g => g.id === before.gym_id);
  const to = gyms.find(g => g.id === draft.gym_id);
  const moving = draft.gym_id !== before.gym_id;
  const changed = JSON.stringify(draft) !== JSON.stringify(before);
  const refresh = () => Promise.all(['gyms', 'gym-assets', 'all-assets-with-assignments', 'admin-inventory'].map(key => qc.invalidateQueries({ queryKey: [key] })));
  const persist = async (expected: Details, next: Details) => {
    const { error: failure } = await supabase.rpc('save_logo_details', {
      p_logo_id: logo.id, p_expected: expected, p_filename: next.filename,
      p_file_url: next.file_url, p_gym_id: next.gym_id!,
    });
    if (failure) throw new Error(failure.message);
  };
  const save = async () => {
    setSaving(true); setError('');
    const previous = before;
    const next = { ...draft, filename: draft.filename.trim(), file_url: draft.file_url.trim() };
    try {
      await persist(previous, next);
      setBefore(next); setDraft(next);
      await refresh();
      toast({ description: moving ? `Moved ${next.filename} from ${from?.code} to ${to?.code}.` : 'Logo saved. The gallery and shared kit use this version.', duration: 15000,
        action: <ToastAction altText="Undo logo edit" onClick={async () => {
          try { await persist(next, previous); await refresh(); setBefore(previous); setDraft(previous); toast({ description: 'Logo edit undone.' }); }
          catch (failure) { toast({ variant: 'destructive', description: failure instanceof Error ? failure.message : 'Could not undo this edit.' }); }
        }}>Undo</ToastAction>,
      });
      if (moving) onClose();
    } catch (failure) { setError(failure instanceof Error ? failure.message : 'Could not save the logo.'); }
    finally { setSaving(false); }
  };
  return <div className="grid gap-6 md:grid-cols-[minmax(0,1fr)_minmax(300px,0.9fr)]">
    <div className="min-w-0 space-y-3">
      <div className={`flex min-h-64 items-center justify-center rounded-xl border-2 border-slate-300 p-5 shadow-inner ${dark ? 'bg-slate-900' : 'bg-white'}`}>
        <LogoMedia url={logo.file_url} alt={logo.filename} className="max-h-[48dvh] w-full object-contain" />
      </div>
      <div className="flex flex-wrap gap-2">
        <Button variant="outline" className={outline} onClick={() => setDark(!dark)}>{dark ? 'Light preview' : 'Dark preview'}</Button>
        <Button variant="outline" className={outline} onClick={async () => {
          try { if (!await copyText(logo.file_url.startsWith('/') ? new URL(logo.file_url, location.origin).href : logo.file_url)) throw new Error('Copy failed'); toast({ description: 'Logo URL copied.' }); }
          catch { setError('The URL could not be copied. Copy it from the Image URL field.'); }
        }}>Copy URL</Button>
        <Button disabled={downloading} className={action} onClick={async () => {
          setDownloading(true);
          try { const blob = await fetchAssetFile(logo.file_url, logo.filename); saveDownload(blob, assetFilename(logo.filename, blob)); }
          catch (failure) { setError(failure instanceof Error ? failure.message : 'Download failed.'); }
          finally { setDownloading(false); }
        }}>{downloading ? 'Downloading…' : 'Download'}</Button>
      </div>
      <p className="break-words text-[15px]">Saved in <strong>{gyms.find(g => g.id === logo.gym_id)?.code}</strong> · <strong>{logoCategoryLabel(logo.variant)}</strong></p>
      <LogoFileDetails url={logo.file_url} />
      {logo.tags?.length ? <p className="text-[15px]">Tags: {logo.tags.join(' · ')}</p> : null}
    </div>
    <div className="min-w-0 space-y-4">
      <div className="space-y-2"><Label htmlFor="logo-name" className="text-[15px] font-bold">Name</Label>
        <Input id="logo-name" value={draft.filename} onChange={e => setDraft({ ...draft, filename: e.target.value })} disabled={saving} className="text-[15px]" /></div>
      <LogoCategoryControl logo={logo} />
      <p className="text-[15px] text-slate-800">Category changes save when you press “Move to”.</p>
      <div className="space-y-2"><Label htmlFor="logo-image-url" className="text-[15px] font-bold">Image URL</Label>
        <Input id="logo-image-url" value={draft.file_url} onChange={e => setDraft({ ...draft, file_url: e.target.value })} disabled={saving} className="text-[15px]" /></div>
      <div className="space-y-2"><p className="text-[15px] font-bold">Assigned gym</p>
        <div role="group" aria-label="Choose logo gym" className="grid grid-cols-4 gap-2">
          {gyms.map(gym => <button key={gym.id} type="button" aria-pressed={draft.gym_id === gym.id} disabled={saving || (!!logo.is_main_logo && gym.id !== logo.gym_id)}
            onClick={() => setDraft({ ...draft, gym_id: gym.id })} title={gym.name}
            className={`min-h-11 cursor-pointer rounded-lg border px-2 py-2 text-[15px] font-bold shadow-sm disabled:cursor-not-allowed disabled:opacity-50 ${draft.gym_id === gym.id ? 'border-slate-900 bg-slate-900 text-white hover:bg-slate-700' : 'border-slate-400 bg-white text-slate-950 hover:bg-slate-100'}`}>{gym.code}</button>)}
        </div>
        {logo.is_main_logo && <p className="text-[15px]">Choose another display logo before transferring this one.</p>}
        {moving && <p className="rounded-lg bg-amber-100 p-3 text-[15px] text-slate-950">Move <strong>{from?.code} → {to?.code}</strong>. This moves the logo to {to?.name} and removes it from {from?.name} when saved.</p>}
      </div>
      {error && <p role="alert" className="rounded-lg border border-red-700 bg-red-50 p-3 text-[15px] text-red-950">{error}</p>}
      <div className="flex gap-2">
        <Button variant="outline" onClick={onClose} disabled={saving} className={outline}>Close</Button>
        <Button onClick={save} disabled={saving || !changed || !draft.filename.trim() || !draft.file_url.trim() || !draft.gym_id} className={action + ' flex-1'}>{saving ? 'Saving…' : moving ? `Save and move to ${to?.code}` : 'Save changes'}</Button>
      </div>
    </div>
  </div>;
}
