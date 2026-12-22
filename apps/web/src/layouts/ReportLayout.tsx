import { Outlet } from "react-router-dom";
import { Header } from "./Header";
import { ViewWatermark } from "./ViewWatermark";
import { OfflineBanner } from "../shared/components";

export function ReportLayout() {
  return (
    <div className="sge-report-layout flex h-screen flex-col overflow-hidden">
      <Header />
      <main className="sge-main flex-1 overflow-y-auto p-4 sm:p-8">
        <div className="sge-view"><ViewWatermark /><div className="sge-view-content"><Outlet /></div></div>
      </main>
      <OfflineBanner />
    </div>
  );
}
