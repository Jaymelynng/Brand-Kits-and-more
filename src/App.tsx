import { useAuth } from "@/hooks/useAuth";
import { useSecretTap } from "@/hooks/useSecretTap";
import { useGyms } from "@/hooks/useGyms";
import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route, Navigate, Outlet, Link, useLocation } from "react-router-dom";
import { lazy, Suspense, useState } from "react";
import { PageBoundary } from "@/components/PageBoundary";
import GymProfile from "./pages/GymProfile";
import NotFound from "./pages/NotFound";

// Shared kits load immediately; working screens load only when visited.
const Index = lazy(() => import("./pages/Index"));
const Auth = lazy(() => import("./pages/Auth"));
const Themes = lazy(() => import("./pages/Themes"));
const ThemeDetail = lazy(() => import("./pages/ThemeDetail"));
const Admin = lazy(() => import("./pages/Admin"));
const Review = lazy(() => import("./pages/Review"));
const MyBrand = lazy(() => import("./pages/MyBrand"));
const VariationGallery = lazy(() => import("./pages/VariationGallery"));

const queryClient = new QueryClient();

function KitDirectory() {
  const { data, isLoading, error } = useGyms();
  const [open, setOpen] = useState(false);
  const { onTap } = useSecretTap({ taps: 5, windowMs: 1200, onUnlock: () => setOpen(true) });
  if (open) return <Auth onClose={() => setOpen(false)} />;
  return <main className="min-h-screen bg-slate-950 p-6 sm:p-12 text-white">
    <section className="mx-auto max-w-6xl">
      <h1 onClick={onTap} className="w-fit touch-manipulation select-none text-3xl font-bold mb-2">Gym Brand Kits</h1>
      <p className="mb-8 text-slate-300">Choose a gym to view and download its brand kit.</p>
      {isLoading && <p role="status">Loading kits…</p>}
      {error && <p role="alert">Unable to load kits. Please reload.</p>}
      <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
        {data?.map(gym => {
          const logo = gym.logos.find(l => l.is_main_logo && !/^(retired|needs review)$/i.test(l.variant?.trim() ?? ""));
          return <Link key={gym.id} to={`/kit/${encodeURIComponent(gym.code)}`}
            className="flex flex-col items-center justify-center gap-4 rounded-xl bg-white p-5 text-center font-bold text-slate-900 shadow-lg transition hover:-translate-y-1 focus-visible:outline focus-visible:outline-4 focus-visible:outline-sky-400">
            {logo && <img src={logo.file_url} alt="" className="h-20 w-full object-contain"/>}
            {gym.name}
          </Link>;
        })}
      </div>
    </section>
  </main>;
}

function Workspace() {
  const { loading, isAdmin } = useAuth();
  const { pathname } = useLocation();
  if (loading) return <p role="status">Loading page.</p>;
  if (isAdmin) return <Outlet />;
  if (pathname === "/") return <KitDirectory />;
  if (/^\/gym\//i.test(pathname)) return <Navigate replace to={pathname.replace(/^\/gym\//i, "/kit/")} />;
  return <NotFound />;
}

const App = () => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <Toaster />
      <Sonner />
      <BrowserRouter>
        <PageBoundary>
          <Suspense fallback={<div role="status" className="flex min-h-[60vh] items-center justify-center bg-white p-6 text-lg font-semibold text-slate-900">Loading page…</div>}>
            <Routes>
              <Route path="/kit/:gymCode/variations" element={<VariationGallery solo />} />
              <Route path="/kit/:gymCode/variations/:gallerySlug" element={<VariationGallery solo />} />
              {/* Public share link: visible gym-logo strip, no editing or routes out. */}
              <Route path="/kit/:gymCode" element={<GymProfile solo />} />
              <Route element={<Workspace />}>
                <Route path="/" element={<Index />} />
                <Route path="/gym/:gymCode" element={<GymProfile />} />
                <Route path="/gym/:gymCode/variations" element={<VariationGallery />} />
                <Route path="/gym/:gymCode/variations/:gallerySlug" element={<VariationGallery />} />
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
      </BrowserRouter>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;
