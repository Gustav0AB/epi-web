import { getReportTemplate, type ReportData, type ReportDocumentTemplate } from "@epi/shared";
import { brandColors } from "../../config/theme";
import type { surveyApi } from "../surveys/api";

type Result = Awaited<ReturnType<typeof surveyApi.followupCohort>>;
export function followupReport(result: Result, showPost: boolean, commentary: string): { template: ReportDocumentTemplate; data: ReportData } {
  const base = getReportTemplate("course-impacts-general");
  if (!base) throw new Error("La plantilla del reporte no está disponible.");
  const series = [{key:"pre",label:"Pre",color:brandColors.orange}, ...(showPost ? [{key:"post",label:"Post",color:brandColors.darkBlue}] : []), {key:"followup",label:"Post-post",color:brandColors.blue}];
  const columns = [{key:"name",label:"Área"}, {key:"pre",label:"Pre"}, ...(showPost ? [{key:"post",label:"Post"}] : []), {key:"followup",label:"Post-post"}, {key:"issue",label:"Revisión"}];
  const template: ReportDocumentTemplate = { ...base, key:"seguimiento", title:"Reporte de seguimiento", subtitle:"EPI · Comparación entre poblaciones", category:"followup", blocks: [
    { id:"summary", type:"text", title:"Bases", content:`${result.courses} cursos · ${result.pre} envíos Pre${showPost ? ` · ${result.post} envíos Post` : ""} · ${result.followup} envíos Post-post. Los envíos no representan necesariamente personas únicas.` },
    { id:"categories", type:"chart", title:"Resultados por categoría", chartType:"bar", dataKey:"categories", xKey:"name", series },
    { id:"category-table", type:"table", title:"Categorías y advertencias", dataKey:"categories", columns },
    { id:"subcategories", type:"chart", title:"Resultados por subcategoría", chartType:"bar", dataKey:"subcategories", xKey:"name", series },
    { id:"subcategory-table", type:"table", title:"Subcategorías y bases", dataKey:"subcategories", columns:[...columns, {key:"bases",label:"Bases disponibles"}] },
    { id:"notes", type:"text", title:"Notas", dataKey:"commentary" },
    { id:"method", type:"text", title:"Interpretación", content:"Comparación de poblaciones agregadas, sin vincular participantes. Solo se muestran categorías y subcategorías comunes; los valores ausentes requieren revisión y no se representan como cero." },
  ] };
  const categories = result.categories.map(row => ({name:row.category,pre:row.pre,post:row.post,followup:row.followup,issue:row.issue ?? ""}));
  const subcategories = result.comparisons.map(row => ({name:`${row.category} / ${row.subcategory}`,pre:row.pre,post:row.post,followup:row.followup,issue:row.issue ?? "",bases:`Pre ${row.preN}${showPost ? ` · Post ${row.postN}` : ""} · Post-post ${row.followupN}`}));
  return { template, data:{ kpis:{}, series:{categories,subcategories}, tables:{categories,subcategories}, texts:{commentary} } };
}
