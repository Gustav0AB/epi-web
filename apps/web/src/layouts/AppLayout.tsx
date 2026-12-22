import { Navigate, Outlet } from "react-router-dom";
import { Sidebar } from "./Sidebar";
import { Header } from "./Header";
import { ViewWatermark } from "./ViewWatermark";
import { useAuthStore } from "../store/auth.store";
import { OfflineBanner } from "../shared/components";

export function AppLayout() {
  const reportViewer = useAuthStore(state => state.currentUser?.role === "report_viewer");
  if (reportViewer) return <Navigate to="/interactive-reports" replace />;

  return (
    <div className="sge-shell flex h-screen overflow-hidden">
      <Sidebar />
      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        <Header />
        <main className="sge-main min-w-0 flex-1 overflow-x-hidden overflow-y-auto p-4 sm:p-8">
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
