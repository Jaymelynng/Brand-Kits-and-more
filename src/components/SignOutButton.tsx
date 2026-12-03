import { useState } from 'react';
import { LogOut } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '@/hooks/useAuth';
import { useToast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';

export function SignOutButton({ className = '' }: { className?: string }) {
  const { signOut } = useAuth();
  const navigate = useNavigate();
  const { toast } = useToast();
  const [busy, setBusy] = useState(false);
  const leave = async () => {
    setBusy(true);
    try {
      await signOut();
      navigate('/', { replace: true });
      toast({ description: 'Logged out of this browser. You are viewing the public brand kits.' });
    } catch {
      toast({ description: 'Log out failed. You are still signed in; please try again.', variant: 'destructive' });
      setBusy(false);
    }
  };
  return <button type="button" className={cn('inline-flex shrink-0 cursor-pointer items-center justify-center gap-2 rounded-lg bg-slate-900 px-3 py-2 text-[15px] font-bold text-white shadow hover:bg-slate-700 disabled:cursor-wait disabled:opacity-70', className)}
    onClick={() => void leave()} disabled={busy} title="Log out of this browser">
    <LogOut size={17} aria-hidden="true" />{busy ? 'Logging out…' : 'Log out'}
  </button>;
}
