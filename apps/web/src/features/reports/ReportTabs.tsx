import { useI18n as useScreenTranslations } from "../../lib/i18n";
import { TabNavigation } from "../../shared/components/TabNavigation";
export function ReportTabs() {
  const { t: translateScreen } = useScreenTranslations();
  return <TabNavigation label={translateScreen("nav.reports")} items={[{ to: "/reports", label: translateScreen("interface.extra3") }, { to: "/reports/internal", label: translateScreen("interface.extra10") }]} />;
}
