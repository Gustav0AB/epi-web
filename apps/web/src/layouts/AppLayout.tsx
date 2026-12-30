import { Navigate, Outlet, useLocation } from "react-router-dom";
import { useEffect, useRef, useState } from "react";
import { Sidebar } from "./Sidebar";
import { Header } from "./Header";
import { ViewWatermark } from "./ViewWatermark";
import { useAuthStore } from "../store/auth.store";
import { OfflineBanner } from "../shared/components";

export function AppLayout() {
  const reportViewer = useAuthStore(state => state.currentUser?.role === "report_viewer");
  const [mobileOpen, setMobileOpen] = useState(false);
  const { pathname } = useLocation();
  const mainRef = useRef<HTMLElement>(null);
  useEffect(() => { if (mainRef.current) mainRef.current.scrollTop = 0; }, [pathname]);
  useEffect(() => { setMobileOpen(false); }, [pathname]);
  useEffect(() => {
    if (!mobileOpen) return;
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") setMobileOpen(false); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [mobileOpen]);
  if (reportViewer) return <Navigate to="/interactive-reports" replace />;

  return (
    <div className="sge-shell flex h-screen flex-col overflow-hidden">
      <Header onOpenNavigation={() => setMobileOpen(true)} navigationOpen={mobileOpen} />
      <div className="flex min-h-0 flex-1 overflow-hidden">
        {mobileOpen && <button type="button" className="sge-mobile-backdrop" aria-label="Cerrar navegación / Close navigation" onClick={() => setMobileOpen(false)} />}
        <Sidebar mobileOpen={mobileOpen} onMobileClose={() => setMobileOpen(false)} />
        <main ref={mainRef} className="sge-main min-w-0 flex-1 overflow-x-hidden overflow-y-auto p-4 sm:p-8 sm:pl-12">
          <div className="sge-view">
            <ViewWatermark />
            <div className="sge-view-content"><Outlet /></div>
          </div>
        </main>
      </div>
      <OfflineBanner />
    </div>
  );
}
