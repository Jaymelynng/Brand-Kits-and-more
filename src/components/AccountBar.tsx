import { Layers, ListOrdered, LogIn, Upload } from 'lucide-react';
import { Link, useLocation, useMatch, useNavigate } from 'react-router-dom';
import { useAuth } from '@/hooks/useAuth';
import { SignOutButton } from '@/components/SignOutButton';

/** Shared kits link to the protected editor. Only the working route mounts it. */
export function LogoActions({ gymCode, gallery }: {
  gymCode: string;
  gallery?: { ids: string[]; label: string; category?: string };
}) {
  const path = `/gym/${encodeURIComponent(gymCode)}`;
  const location = useLocation();
  return <div className="logo-actions" role="group" aria-label={gallery ? 'Gallery logo tools' : 'Primary logo tools'}>
    <Link to={`${path}#upload-logo`} state={{ fromLogoActions: true, category: gallery?.category }} aria-haspopup="dialog">
      <Upload size={18} aria-hidden="true" />Upload logo
    </Link>
    <Link to={`${path}#reorder-logos`} state={{ fromLogoActions: true, gallery }} aria-haspopup="dialog">
      <ListOrdered size={19} aria-hidden="true" />Reorder logos
    </Link>
    <Link to={{ pathname: location.pathname, search: location.search, hash: '#logo-studio' }}
      className="studio-link" state={{ fromKit: true }} aria-haspopup="dialog">
      <Layers size={18} aria-hidden="true" />New experience
    </Link>
  </div>;
}

/** One account control for every route, independent of the kit's view mode. */
export function AccountBar() {
  const { user, isAdmin, loading } = useAuth();
  const location = useLocation(), navigate = useNavigate();
  const shared = useMatch('/kit/:gymCode');
  const working = useMatch('/gym/:gymCode');
  const gymCode = (shared ?? working)?.params.gymCode;
  const canManageLogos = !loading && user && isAdmin && gymCode;
  return <div className="account-bar" role="region" aria-label="Account access" data-no-activity>
    {canManageLogos && <LogoActions gymCode={gymCode} />}
    <span className={canManageLogos ? 'max-sm:sr-only' : undefined}>{loading ? 'Checking access…' : isAdmin ? 'Administrator' : 'Visitor view'}</span>
    {!loading && (user ? <SignOutButton /> : <button type="button"
      className="inline-flex cursor-pointer items-center gap-2 rounded-lg bg-slate-900 px-3 py-2 text-[15px] font-bold text-white shadow hover:bg-slate-700"
      onClick={() => navigate('/auth', { state: { returnTo: location.pathname + location.search + location.hash } })}>
      <LogIn size={17} aria-hidden="true" />Admin log in
    </button>)}
  </div>;
}
