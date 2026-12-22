import { Skeleton } from "@epi/ui";
import SchoolOutlinedIcon from "@mui/icons-material/SchoolOutlined";
import PendingActionsOutlinedIcon from "@mui/icons-material/PendingActionsOutlined";
import AssignmentOutlinedIcon from "@mui/icons-material/AssignmentOutlined";
import QueryStatsOutlinedIcon from "@mui/icons-material/QueryStatsOutlined";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Card, Label, Table } from "@epi/ui";
import { surveyApi } from "../features/surveys/api";
import { useAuthStore } from "../store/auth.store";

type Summary = Awaited<ReturnType<typeof surveyApi.homeSummary>>;
export function HomePage() {
  const [data, setData] = useState<Summary | null>(null);
  const [error, setError] = useState(false);
  const user = useAuthStore(state => state.currentUser);
  const canViewCourses = user?.role === "system_admin" || user?.role === "org_admin" || user?.featureKeys.includes("surveys");
  useEffect(() => { let active = true; void surveyApi.homeSummary().then(value => { if (active) setData(value); }).catch(() => { if (active) setError(true); }); return () => { active = false; }; }, []);
  const cards = [
    { label: "Cursos revisados", value: data?.reviewed, icon: SchoolOutlinedIcon, tone: "ocean" },
    { label: "Pendientes de revisión", value: data?.pending, icon: PendingActionsOutlinedIcon, tone: "sand" },
    { label: "Respuestas recibidas", value: data?.responses, icon: AssignmentOutlinedIcon, tone: "turquoise" },
    { label: "Reportes publicados", value: data?.reports, icon: QueryStatsOutlinedIcon, tone: "purple" },
  ];
  return <div className="space-y-6"><Label variant="title">Inicio</Label>
    {error && <p role="alert">No se pudo cargar la información de inicio. Actualiza la página para reintentar.</p>}
    <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">{cards.map(card => <Card key={card.label} className="sge-summary-card">
        <span className={"sge-summary-icon sge-tone-" + card.tone} aria-hidden="true"><card.icon fontSize="small" /></span>
        <p className="mt-3 text-sm text-gray-600">{card.label}</p>
        <p className="mt-1 text-3xl font-semibold text-primary">{card.value ?? "—"}</p>
      </Card>)}</div>
    <Card><div className="mb-4 flex flex-wrap items-center justify-between gap-3"><h2 className="text-lg font-semibold">Actividad reciente</h2>{canViewCourses && <Link className="text-primary underline" to="/courses">Ir a Cursos</Link>}</div>
      {!data && !error && <Skeleton />}
      {data && !data.recent.length && <p>No hay respuestas recientes.</p>}
      {!!data?.recent.length && <Table rows={data.recent} keyExtractor={row => row.id} columns={[
        { key: "receivedAt", header: "Respuesta recibida", render: row => new Date(row.receivedAt).toLocaleString("es") },
        { key: "instrument", header: "Instrumento" },
        { key: "site", header: "Sitio" },
        { key: "program", header: "Programa" },
      ]} />}
    </Card>
  </div>;
}
