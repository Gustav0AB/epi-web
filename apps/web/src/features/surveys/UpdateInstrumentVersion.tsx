import { useState } from "react";
import { Button, Modal } from "@epi/ui";
import { useI18n } from "../../lib/i18n";
import { useAuthStore } from "../../store/auth.store";
import { apiClient, ApiError } from "../../lib/api-client";

type Instrument = { sourceId: string; title: string; formId: string; currentVersion: number; latestId: string; latestVersion: number };
type Choices = { revision: number; status: string; instruments: Instrument[] };
type Conflict = { question: string; current: string[]; incoming: string[] };
type Preview = { previews: { courseId: string; revision: number; compatible: boolean; reasons: string[]; previewHash: string }[] };
export function UpdateInstrumentVersion({ courseId, kind, onChanged }: { courseId: string; kind: "LEARNING" | "CQS"; onChanged: () => void }) {
 const { t }=useI18n();const role=useAuthStore(state=>state.currentUser?.role);
 const [open,setOpen]=useState(false);const [busy,setBusy]=useState(false);const [data,setData]=useState<Choices|null>(null);const [selected,setSelected]=useState("");const [error,setError]=useState("");const [notice,setNotice]=useState("");const [conflict,setConflict]=useState<Conflict|null>(null);const [policy,setPolicy]=useState<""|"keep_course"|"use_new">("");
 if(role!=="system_admin")return null;
 const eligible=data?.instruments.filter(item=>item.latestVersion>item.currentVersion) ?? [];
 const item=eligible.find(value=>value.sourceId===selected);
 async function show(){setConflict(null);setPolicy("");setOpen(true);setBusy(true);setError("");setNotice("");setData(null);try{const result=await apiClient.get<Choices>(`/api/surveys/courses/${encodeURIComponent(courseId)}/latest-versions?kind=${kind}`);setData(result);setSelected(result.instruments.find(value=>value.latestVersion>value.currentVersion)?.sourceId ?? "");}catch(reason){setError(reason instanceof Error?reason.message:t("version.updateError"))}finally{setBusy(false)}}
 async function apply(){if(!data||!item)return;setBusy(true);setError("");try{
  if(kind==="LEARNING"){
   const preview=await apiClient.post<Preview>(`/api/surveys/jotform/forms/${encodeURIComponent(item.formId)}/course-versions/preview`,{targetDefinitionId:item.latestId,courseIds:[courseId]});
   const course=preview.previews.find(value=>value.courseId===courseId);if(!course||!course.compatible)throw new Error(course?.reasons.join(" · ") || t("version.incompatible"));
   await apiClient.post(`/api/surveys/courses/${encodeURIComponent(courseId)}/version`,{targetDefinitionId:item.latestId,expectedRevision:course.revision,previewHash:course.previewHash,reason:"Actualización solicitada desde el curso"});
  }else await apiClient.post(`/api/surveys/courses/${encodeURIComponent(courseId)}/cqs-version`,{sourceDefinitionId:item.sourceId,targetDefinitionId:item.latestId,expectedRevision:data.revision,...(policy ? {recommendationConflict:policy} : {})});
  setOpen(false);setNotice(t("version.updatedFromCourse"));onChanged();
 }catch(reason){if(reason instanceof ApiError && reason.code === "CQS_RECOMMENDATION_CONFLICT" && reason.details && typeof reason.details === "object") { const value=reason.details as Partial<Conflict>; if(typeof value.question === "string" && Array.isArray(value.current) && Array.isArray(value.incoming)) { setConflict(value as Conflict); setPolicy("use_new"); setError(""); } else setError(t("version.updateError")); } else setError(reason instanceof Error?reason.message:t("version.updateError"))}finally{setBusy(false)}}
 return <><Button variant="secondary" disabled={busy} onClick={()=>void show()}>{t("version.updateButton")}</Button>{notice && <span role="status" className="text-sm">{notice}</span>}<Modal open={open} title={t("version.updateButton")} onClose={()=>{if(!busy)setOpen(false)}} footer={<><Button variant="secondary" disabled={busy} onClick={()=>setOpen(false)}>{t("common.cancel")}</Button><Button loading={busy} disabled={busy || !item || !!conflict && !policy} onClick={()=>void apply()}>{t("version.updateConfirm")}</Button></>}>
 <p className="mb-3 text-sm">{t("version.courseUpdateHelp")}</p>{data?.status==="COMPLETED" && <p className="mb-3 text-sm text-amber-700">{t("version.reopenNotice")}</p>}{data && !eligible.length && <p role="status">{t("version.alreadyLatest")}</p>}{!!eligible.length && <label className="block text-sm">{t("version.chooseInstrument")}<select className="mt-1 block w-full rounded border p-2" value={selected} onChange={event=>{setSelected(event.target.value);setConflict(null);setPolicy("");setError("");}}>{eligible.map(value=><option key={value.sourceId} value={value.sourceId}>{value.title} · v{value.currentVersion} → v{value.latestVersion}</option>)}</select></label>}{conflict && <div role="alert" className="mt-4 space-y-2 rounded border border-amber-400 bg-amber-50 p-3 text-sm"><p>{t("version.recommendationConflict")}</p><p><strong>{conflict.question}</strong></p><p>{t("version.currentFavorable")}: {conflict.current.join(", ")}</p><p>{t("version.newFavorable")}: {conflict.incoming.join(", ")}</p><label className="block">{t("version.chooseRecommendationRule")}<select className="mt-1 block w-full rounded border p-2" value={policy} onChange={event=>setPolicy(event.target.value as ""|"keep_course"|"use_new")}><option value="">{t("version.chooseRecommendationPlaceholder")}</option><option value="keep_course">{t("version.keepCourseRule")}</option><option value="use_new">{t("version.useNewRule")}</option></select></label></div>}{error && <p role="alert" className="mt-3 text-danger">{error}</p>}
 </Modal></>;
}
