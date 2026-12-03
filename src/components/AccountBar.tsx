import { LogIn } from 'lucide-react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '@/hooks/useAuth';
import { SignOutButton } from '@/components/SignOutButton';

/** One account control for every route, independent of the kit's view mode. */
export function AccountBar() {
  const { user, isAdmin, loading } = useAuth();
  const location = useLocation(), navigate = useNavigate();
  return <div className="account-bar" role="region" aria-label="Account access" data-no-activity>
    <span>{loading ? 'Checking access…' : isAdmin ? 'Administrator' : 'Visitor view'}</span>
    {!loading && (user ? <SignOutButton /> : <button type="button"
      className="inline-flex cursor-pointer items-center gap-2 rounded-lg bg-slate-900 px-3 py-2 text-[15px] font-bold text-white shadow hover:bg-slate-700"
      onClick={() => navigate('/auth', { state: { returnTo: location.pathname + location.search + location.hash } })}>
      <LogIn size={17} aria-hidden="true" />Admin log in
    </button>)}
  </div>;
}
