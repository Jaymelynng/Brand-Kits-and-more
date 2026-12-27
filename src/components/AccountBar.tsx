import { ArrowLeft, ListOrdered, LogIn, Settings, Upload } from 'lucide-react';
import { Link, useLocation, useMatch, useNavigate } from 'react-router-dom';
import { useAuth } from '@/hooks/useAuth';
import { SignOutButton } from '@/components/SignOutButton';

/** Upload and ordering live inside Manage gym. */
export function LogoActions({ gymCode, gallery }: {
  gymCode: string;
  gallery?: { ids: string[]; label: string; category?: string };
}) {
  const path = `/manage/${encodeURIComponent(gymCode)}`;
  return <div className="logo-actions" role="group" aria-label={gallery ? 'Gallery logo tools' : 'Primary logo tools'}>
    <Link to={`${path}#upload-logo`} state={{ fromLogoActions: true, category: gallery?.category }} aria-haspopup="dialog">
      <Upload size={18} aria-hidden="true" />Upload logo
    </Link>
    <Link to={`${path}#reorder-logos`} state={{ fromLogoActions: true, gallery }} aria-haspopup="dialog">
      <ListOrdered size={19} aria-hidden="true" />Reorder logos
    </Link>
  </div>;
}

/** One account control for every route, independent of the kit's view mode. */
export function AccountBar() {
  const { user, isAdmin, loading } = useAuth();
  const location = useLocation(), navigate = useNavigate();
  const shared = useMatch('/kit/:gymCode/*');
  const working = useMatch('/gym/:gymCode/*');
  const library = useMatch('/library/:gymCode/*');
  const editor = useMatch('/manage/:gymCode/*');
  const match = editor ?? shared ?? working ?? library;
  const code = match?.params.gymCode;
  const gallery = match?.params['*']?.startsWith('variations') ? '/' + match.params['*'] : '';
  const canManage = !loading && user && isAdmin && code && !location.hash.startsWith('#across-gyms');
  return <div className="account-bar" role="region" aria-label="Account access" data-no-activity>
    {canManage && (editor ? <>
      {location.state?.fromKitView
        ? <button type="button" className="gym-mode-link" onClick={() => navigate(-1)}>
            <ArrowLeft size={17} aria-hidden />Back to kit
          </button>
        : <Link className="gym-mode-link" to={`/library/${encodeURIComponent(code)}`}>
            <ArrowLeft size={17} aria-hidden />Back to kit
          </Link>}
      {!gallery && <LogoActions gymCode={code} />}
    </> : <Link className="gym-mode-link" to={`/manage/${encodeURIComponent(code)}${gallery}`} state={{ fromKitView: true }}>
      <Settings size={17} aria-hidden />Manage gym
    </Link>)}
    <span className={canManage ? 'max-md:sr-only' : undefined}>{loading ? 'Checking access…' : isAdmin ? 'Administrator' : 'Visitor view'}</span>
    {!loading && (user ? <SignOutButton /> : <button type="button"
      className="inline-flex cursor-pointer items-center gap-2 rounded-lg bg-slate-900 px-3 py-2 text-[15px] font-bold text-white shadow hover:bg-slate-700"
      onClick={() => navigate('/auth', { state: { returnTo: location.pathname + location.search + location.hash } })}>
      <LogIn size={17} aria-hidden="true" />Admin log in
    </button>)}
  </div>;
}
