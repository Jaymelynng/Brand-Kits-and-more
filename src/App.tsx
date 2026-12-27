import { useAuth } from "@/hooks/useAuth";
import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route, Outlet, Navigate, useLocation, useNavigate, useParams } from "react-router-dom";
import { lazy, Suspense } from "react";
import { PageBoundary } from "@/components/PageBoundary";
import { AccountBar } from "@/components/AccountBar";
import GymProfile from "./pages/GymProfile";
import NotFound from "./pages/NotFound";

// Shared kits load immediately; working screens load only when visited.
const Index = lazy(() => import("./pages/Index"));
const Themes = lazy(() => import("./pages/Themes"));
const ThemeDetail = lazy(() => import("./pages/ThemeDetail"));
const Admin = lazy(() => import("./pages/Admin"));
const Review = lazy(() => import("./pages/Review"));
const MyBrand = lazy(() => import("./pages/MyBrand"));
const VariationGallery = lazy(() => import("./pages/VariationGallery"));
const Auth = lazy(() => import("./pages/Auth"));

function Login() {
  const location = useLocation(), navigate = useNavigate();
  const requested = location.state?.returnTo;
  const returnTo = typeof requested === 'string' && requested.startsWith('/') && !requested.startsWith('//') && !requested.startsWith('/auth') ? requested : '/';
  return <Auth onClose={() => navigate(returnTo, { replace: true })} />;
}

const queryClient = new QueryClient();

/** Ordinary gym bookmarks open the kit. Preserve explicit editor shortcuts for admins. */
function GymEntry() {
  const { gymCode } = useParams();
  const { hash, search, state } = useLocation();
  const { isAdmin, loading } = useAuth();
  if (hash === '#upload-logo' || hash === '#reorder-logos' || state?.kitSelection) {
    if (loading) return <p role="status">Checking access…</p>;
    if (isAdmin) return <Navigate replace to={`/manage/${encodeURIComponent(gymCode!)}${search}${hash}`} state={state} />;
  }
  return <GymProfile solo library />;
}

function Workspace() {
  const { loading, isAdmin } = useAuth();
  if (loading) return <p role="status">Loading page.</p>;
  return isAdmin ? <Outlet /> : <NotFound />;
}

const App = () => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <Toaster />
      <Sonner />
      <BrowserRouter>
        <AccountBar />
        <div className="app-view">
        <PageBoundary>
          <Suspense fallback={<div role="status" className="flex min-h-[60vh] items-center justify-center bg-white p-6 text-lg font-semibold text-slate-900">Loading page…</div>}>
            <Routes>
              <Route path="/auth" element={<Login />} />
              {/* The full library is separate from focused, single-gym share links. */}
              <Route path="/library/:gymCode" element={<GymProfile solo library />} />
              <Route path="/library/:gymCode/assets" element={<GymProfile solo library assetsPage />} />
              <Route path="/kit/:gymCode/variations" element={<VariationGallery solo />} />
              <Route path="/kit/:gymCode/variations/:gallerySlug" element={<VariationGallery solo />} />
              <Route path="/kit/:gymCode/assets" element={<GymProfile solo assetsPage />} />
              {/* Public share link: visible gym-logo strip, no editing or routes out. */}
              <Route path="/kit/:gymCode" element={<GymProfile solo />} />
              <Route path="/" element={<Index />} />
              <Route path="/kits" element={<Index readOnly />} />
              <Route path="/gym/:gymCode" element={<GymEntry />} />
              <Route path="/gym/:gymCode/variations/:gallerySlug?" element={<VariationGallery solo />} />
              <Route element={<Workspace />}>
                <Route path="/manage/:gymCode" element={<GymProfile />} />
                <Route path="/manage/:gymCode/variations/:gallerySlug?" element={<VariationGallery />} />
                <Route path="/assets" element={<Themes />} />
                <Route path="/themes" element={<Themes />} />
                <Route path="/themes/:categoryId" element={<ThemeDetail />} />
                <Route path="/admin" element={<Admin />} />
                <Route path="/review" element={<Review />} />
                <Route path="/my-brand" element={<MyBrand />} />
              </Route>
              <Route path="*" element={<NotFound />} />
            </Routes>
          </Suspense>
        </PageBoundary>
        </div>
      </BrowserRouter>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;
