import { logoCategoryLabel } from '@/lib/logoOrder';
import { useState } from 'react';
import { Check, FolderInput, Loader2 } from 'lucide-react';
import type { GymLogo } from '@/hooks/useGyms';
import { useLogoCategories, useSetLogoCategory } from '@/hooks/useLogoCategories';
import { useToast } from '@/hooks/use-toast';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { ToastAction } from '@/components/ui/toast';

export function LogoCategoryControl({ logo }: { logo: GymLogo }) {
  const { data: categories = [], isError } = useLogoCategories();
  const change = useSetLogoCategory();
  const { toast } = useToast();
  const [open, setOpen] = useState(false);
  const [destination, setDestination] = useState(logo.variant || 'Uncategorized');
  const current = logo.variant || 'Uncategorized';
  const retiringDisplay = destination === 'Retired' && logo.is_main_logo;

  const save = async () => {
    const previous = logo.variant ?? null;
    try {
      await change.mutateAsync({ logoId: logo.id, expected: previous, name: destination });
      setOpen(false);
      toast({
        description: `${logo.filename} moved to ${logoCategoryLabel(destination)}`,
        duration: 15000,
        action: <ToastAction altText="Undo logo category change" onClick={async () => {
          try {
            await change.mutateAsync({ logoId: logo.id, expected: destination, name: previous });
            toast({ description: `Restored ${logo.filename} to ${logoCategoryLabel(previous)}` });
          } catch (error) {
            toast({ variant: 'destructive', description: error instanceof Error ? error.message : 'Could not undo the category change.' });
          }
        }}>Undo</ToastAction>,
      });
    } catch (error) {
      toast({ variant: 'destructive', description: error instanceof Error ? error.message : 'Could not save the logo category.' });
    }
  };

  return <div className="mt-3 min-w-0" onClick={event => event.stopPropagation()}>
    <Popover open={open} onOpenChange={next => { setOpen(next); if (next) setDestination(current); }}>
      <PopoverTrigger asChild>
        <button type="button" aria-label={`Change logo category for ${logo.filename}; current: ${logoCategoryLabel(current)}`}
          className="flex min-h-11 w-full cursor-pointer items-center justify-between gap-2 rounded-lg border border-slate-900 bg-slate-900 px-3 py-2 text-left text-[15px] leading-snug text-white shadow-sm hover:bg-slate-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900">
          <span className="min-w-0"><span className="block font-normal">Logo category</span><strong className="break-words">{logoCategoryLabel(current)}</strong></span>
          <FolderInput className="h-5 w-5 shrink-0" aria-hidden="true" />
        </button>
      </PopoverTrigger>
      <PopoverContent align="start" side="top" className="z-[140] w-[min(360px,calc(100vw-24px))] space-y-3 bg-white p-4 text-slate-950"
        onClick={event => event.stopPropagation()}>
        <p className="text-[15px] font-bold">Move logo to</p>
        <div className="grid grid-cols-2 gap-2" role="group" aria-label="Logo category choices">
          {categories.map(category => <button key={category.id} type="button" aria-pressed={destination === category.name}
            onClick={() => setDestination(category.name)} disabled={change.isPending}
            className={`flex min-h-11 cursor-pointer items-center justify-between gap-1 rounded-lg border px-3 py-2 text-left text-[15px] font-semibold shadow-sm disabled:cursor-wait ${destination === category.name ? 'border-slate-900 bg-slate-900 text-white hover:bg-slate-700' : 'border-slate-400 bg-white text-slate-950 hover:bg-slate-100'}`}>
            {logoCategoryLabel(category.name)}{destination === category.name && <Check className="h-4 w-4 shrink-0" />}
          </button>)}
        </div>
        {isError && <p role="alert" className="text-[15px]">Categories could not be loaded. Close this panel and try again.</p>}
        {retiringDisplay && <p role="alert" className="rounded-lg bg-amber-100 p-3 text-[15px] text-slate-950">Choose another logo with “Use as display” before moving this one to Retired / Inactive.</p>}
        <p className="text-[15px]">{logoCategoryLabel(current)} → <strong>{logoCategoryLabel(destination)}</strong></p>
        <button type="button" disabled={change.isPending || destination === current || retiringDisplay || isError || !categories.length}
          onClick={save} className="flex min-h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-lg bg-slate-900 px-3 py-2 text-[15px] font-bold text-white shadow-md hover:bg-slate-700 disabled:cursor-not-allowed disabled:opacity-50">
          {change.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
          {change.isPending ? 'Saving…' : `Move to ${logoCategoryLabel(destination)}`}
        </button>
      </PopoverContent>
    </Popover>
  </div>;
}
