import { LogIn, Upload } from 'lucide-react';
import { Link, useLocation, useMatch, useNavigate } from 'react-router-dom';
import { useAuth } from '@/hooks/useAuth';
import { SignOutButton } from '@/components/SignOutButton';

/** One account control for every route, independent of the kit's view mode. */
export function AccountBar() {
  const { user, isAdmin, loading } = useAuth();
  const location = useLocation(), navigate = useNavigate();
  const shared = useMatch('/kit/:gymCode');
  const working = useMatch('/gym/:gymCode');
  const gymCode = (shared ?? working)?.params.gymCode;
  const canUpload = !loading && user && isAdmin && gymCode;
  return <div className="account-bar" role="region" aria-label="Account access" data-no-activity>
    {canUpload && <Link to={`/gym/${encodeURIComponent(gymCode)}#upload-logo`}
      className="mr-auto inline-flex min-h-10 shrink-0 cursor-pointer items-center gap-2 rounded-lg bg-blue-700 px-3 text-[15px] font-bold text-white shadow-md hover:bg-blue-800 focus-visible:ring-2 focus-visible:ring-blue-700 focus-visible:ring-offset-2">
      <Upload size={18} aria-hidden="true" />Upload logo
    </Link>}
    <span className={canUpload ? 'max-sm:sr-only' : undefined}>{loading ? 'Checking access…' : isAdmin ? 'Administrator' : 'Visitor view'}</span>
    {!loading && (user ? <SignOutButton /> : <button type="button"
      className="inline-flex cursor-pointer items-center gap-2 rounded-lg bg-slate-900 px-3 py-2 text-[15px] font-bold text-white shadow hover:bg-slate-700"
      onClick={() => navigate('/auth', { state: { returnTo: location.pathname + location.search + location.hash } })}>
      <LogIn size={17} aria-hidden="true" />Admin log in
    </button>)}
  </div>;
}
