import { useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, GripVertical, Loader2 } from 'lucide-react';
import type { GymLogo } from '@/hooks/useGyms';
import { useSaveLogoOrder } from '@/hooks/useGyms';
import { logoOrderViews, mergeLogoOrder } from '@/lib/logoOrder';
import { contrast } from '@/lib/shade';
import { LogoMedia } from './LogoMedia';
import { Button } from './ui/button';
import { Dialog, DialogContent, DialogTitle, DialogDescription } from './ui/dialog';
import { useToast } from '@/hooks/use-toast';

function Thumbnail({ logo, dark }: { logo: GymLogo; dark: string }) {
  const [darkGround, setDarkGround] = useState(false);
  return <div className="pointer-events-none flex h-20 items-center justify-center rounded-lg p-2" style={{ background: darkGround ? dark : '#F1F5F9' }}>
    <LogoMedia url={logo.file_url} alt={logo.filename} className="max-h-full max-w-full object-contain" onContrast={setDarkGround} />
  </div>;
}

/** Mounted for one editing session so refetches cannot reset an unsaved draft. */
export function LogoOrderEditor({ gymId, gymName, gymCode, allLogos, category, gallery, uploadedIds = [], ink, accent, onClose }: {
  gymId: string; gymName: string; gymCode: string; allLogos: GymLogo[]; category: string;
  gallery?: { ids: string[]; label: string }; uploadedIds?: string[];
  ink: string; accent: string; onClose: () => void;
}) {
  const [snapshot] = useState(allLogos);
  const [views] = useState(() => logoOrderViews(snapshot, category, gallery));
  const [viewIndex, setViewIndex] = useState(0);
  const original = views[viewIndex].logos;
  const [draft, setDraft] = useState(original);
  const orderList = useRef<HTMLOListElement>(null);
  const [dragId, setDragId] = useState<string | null>(null);
  const [overId, setOverId] = useState<string | null>(null);
  const [message, setMessage] = useState('');
  const save = useSaveLogoOrder();
  const { toast } = useToast();
  const changed = draft.some((logo, i) => logo.id !== original[i]?.id);
  const dark = contrast(ink, '#FFFFFF') >= 4.5 ? ink : '#0F172A';
  const fill = contrast(accent, '#FFFFFF') >= 4.5 ? accent : '#1D4ED8';
  const buttonClass = 'h-11 cursor-pointer whitespace-nowrap px-3 text-[15px] font-semibold text-white shadow-sm hover:brightness-125 disabled:cursor-default';

  const move = (id: string, to: number) => {
    if (save.isPending) return;
    const from = draft.findIndex(logo => logo.id === id);
    if (from < 0 || to < 0 || to >= draft.length || from === to) return;
    const next = [...draft];
    const [logo] = next.splice(from, 1);
    next.splice(to, 0, logo);
    setDraft(next);
    setMessage(`Moved ${logo.filename} to position ${to + 1}.`);
    requestAnimationFrame(() => orderList.current?.children[to]?.scrollIntoView({ block: 'nearest' }));
  };

  return <Dialog open onOpenChange={open => { if (!open && !save.isPending) onClose(); }}>
    <DialogContent className="flex max-h-[calc(100dvh-24px)] w-[calc(100%-24px)] max-w-5xl flex-col gap-3 rounded-xl border-2 bg-white p-4 text-slate-950 sm:p-5" style={{ borderColor: accent }}
      onOpenAutoFocus={event => {
        if (!uploadedIds.length) return;
        const i = draft.findIndex(logo => uploadedIds.includes(logo.id));
        const card = orderList.current?.children[i];
        if (card) {
          event.preventDefault();
          card.querySelector('select')?.focus({ preventScroll: true });
          card.scrollIntoView({ block: 'nearest' });
        }
      }}
      onInteractOutside={event => event.preventDefault()} onEscapeKeyDown={event => { if (save.isPending) event.preventDefault(); }}>
      <div className="pr-8">
        <DialogTitle className="text-xl">Reorder logos · {gymName}</DialogTitle>
        <DialogDescription className="mt-1 text-[15px] text-slate-800">Choose a position, drag a logo or use the arrows. Select <strong>Save order</strong> to update the kit.</DialogDescription>
      </div>
      <div role="group" aria-label="Logos to reorder" className="flex flex-wrap items-center gap-2">
        {views.map((view, i) => <button key={i} type="button" aria-pressed={i === viewIndex}
          disabled={save.isPending || changed}
          className="min-h-10 cursor-pointer rounded-lg bg-slate-100 px-3 text-[15px] font-bold text-slate-950 hover:bg-blue-100 aria-pressed:bg-slate-900 aria-pressed:text-white disabled:cursor-default"
          onClick={() => { setViewIndex(i); setDraft(view.logos); setMessage(''); save.reset(); }}>
          {view.label} · {view.logos.length}
        </button>)}
      </div>
      {draft.length < 2 && <p role="status" className="text-[15px]">You need at least two logos in this group to change their order.</p>}
      <ol ref={orderList} aria-label="Logo order" className="grid min-h-0 grid-cols-1 gap-3 overflow-y-auto p-1 min-[400px]:grid-cols-2 sm:grid-cols-3 lg:grid-cols-5">
        {draft.map((logo, index) => <li key={logo.id} data-logo-id={logo.id}
          className="flex min-w-0 cursor-grab flex-col gap-2 rounded-xl border-2 p-2 transition-colors focus-within:ring-2 focus-within:ring-blue-600 active:cursor-grabbing"
          style={{ borderColor: overId === logo.id ? fill : '#CBD5E1', background: dragId === logo.id ? '#E2E8F0' : '#FFFFFF' }}
          draggable={!save.isPending && draft.length > 1}
          onDragStart={event => { setDragId(logo.id); event.dataTransfer.effectAllowed = 'move'; event.dataTransfer.setData('text/plain', logo.id); }}
          onDragEnd={() => { setDragId(null); setOverId(null); }}
          onDragOver={event => { if (dragId && !save.isPending) { event.preventDefault(); event.dataTransfer.dropEffect = 'move'; setOverId(logo.id); } }}
          onDrop={event => { event.preventDefault(); event.stopPropagation(); if (dragId) move(dragId, index); setDragId(null); setOverId(null); }}>
          <div className="flex min-h-10 items-center justify-between gap-1 rounded-md px-2 text-[15px] font-bold text-white" style={{ background: dark }}>
            <label className="flex items-center gap-1">Position
              <select aria-label={`Position of ${logo.filename}`} value={index + 1} disabled={save.isPending || draft.length < 2}
                className="h-8 cursor-pointer rounded bg-white px-1 text-[15px] font-bold text-slate-950"
                onChange={event => move(logo.id, Number(event.target.value) - 1)}>
                {draft.map((_, i) => <option key={i} value={i + 1}>{i + 1}</option>)}
              </select>
            </label>
            <GripVertical className="h-4 min-w-0 w-4" aria-hidden="true" />
          </div>
          <Thumbnail logo={logo} dark={dark} />
          <span title={logo.filename} className="flex-1 break-words text-[15px] font-semibold leading-snug">
            {uploadedIds.includes(logo.id) && <span className="block font-bold text-blue-800">Just uploaded</span>}
            {(logo.filename.startsWith(`${gymCode} - `) ? logo.filename.slice(gymCode.length + 3) : logo.filename).replace(/\.(png|jpe?g|webp|gif|svg|mp4|webm)$/i, '')}
          </span>
          <div className="grid grid-cols-2 gap-2">
            <Button type="button" aria-label={`Move ${logo.filename} earlier`} disabled={index === 0 || save.isPending}
              className={buttonClass} style={{ background: dark }} onClick={() => move(logo.id, index - 1)}><ArrowLeft className="h-4 w-4 max-[399px]:rotate-90" /></Button>
            <Button type="button" aria-label={`Move ${logo.filename} later`} disabled={index === draft.length - 1 || save.isPending}
              className={buttonClass} style={{ background: dark }} onClick={() => move(logo.id, index + 1)}><ArrowRight className="h-4 w-4 max-[399px]:rotate-90" /></Button>
          </div>
        </li>)}
      </ol>
      <div role="status" className="sr-only">{message}</div>
      {save.isError && <p role="alert" className="text-[15px] font-medium text-red-800">{save.error.message}</p>}
      <div className="flex items-center justify-between gap-2 border-t border-slate-200 pt-3">
        {changed ? <button type="button" disabled={save.isPending} className="min-h-10 cursor-pointer text-[15px] font-semibold text-blue-800 underline"
          onClick={() => { setDraft(original); setMessage('Changes reset.'); save.reset(); }}>Reset<span className="max-sm:sr-only"> changes</span></button>
          : <span className="text-[15px] font-medium max-sm:sr-only">Current order</span>}
        <div className="flex gap-2">
          <Button className={buttonClass} style={{ background: dark }} disabled={save.isPending} onClick={onClose}>Cancel</Button>
          <Button className={buttonClass} style={{ background: fill }} disabled={!changed || save.isPending}
            onClick={async () => {
              try {
                await save.mutateAsync({ gymId, orderedIds: mergeLogoOrder(snapshot, draft), expectedIds: snapshot.map(logo => logo.id) });
                toast({ description: 'Logo order saved. The shared kit uses this order too.' });
                onClose();
              } catch { /* Keep the draft and show the server error above. */ }
            }}>{save.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}{save.isPending ? 'Saving…' : 'Save order'}</Button>
        </div>
      </div>
    </DialogContent>
  </Dialog>;
}
