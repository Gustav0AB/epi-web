import { useState } from "react";
import { Button, Modal } from "@epi/ui";
import { useI18n } from "../../lib/i18n";
import { useAuthStore } from "../../store/auth.store";
import { apiClient } from "../../lib/api-client";

type Instrument = { sourceId: string; title: string; formId: string; currentVersion: number; latestId: string; latestVersion: number };
type Choices = { revision: number; status: string; instruments: Instrument[] };
type Preview = { previews: { courseId: string; revision: number; compatible: boolean; reasons: string[]; previewHash: string }[] };
export function UpdateInstrumentVersion({ courseId, kind, onChanged }: { courseId: string; kind: "LEARNING" | "CQS"; onChanged: () => void }) {
 const { t }=useI18n();const role=useAuthStore(state=>state.currentUser?.role);
 const [open,setOpen]=useState(false);const [busy,setBusy]=useState(false);const [data,setData]=useState<Choices|null>(null);const [selected,setSelected]=useState("");const [error,setError]=useState("");const [notice,setNotice]=useState("");
 if(role!=="system_admin")return null;
 const eligible=data?.instruments.filter(item=>item.latestVersion>item.currentVersion) ?? [];
 const item=eligible.find(value=>value.sourceId===selected);
 async function show(){setOpen(true);setBusy(true);setError("");setNotice("");setData(null);try{const result=await apiClient.get<Choices>(`/api/surveys/courses/${encodeURIComponent(courseId)}/latest-versions?kind=${kind}`);setData(result);setSelected(result.instruments.find(value=>value.latestVersion>value.currentVersion)?.sourceId ?? "");}catch(reason){setError(reason instanceof Error?reason.message:t("version.updateError"))}finally{setBusy(false)}}
 async function apply(){if(!data||!item)return;setBusy(true);setError("");try{
  if(kind==="LEARNING"){
   const preview=await apiClient.post<Preview>(`/api/surveys/jotform/forms/${encodeURIComponent(item.formId)}/course-versions/preview`,{targetDefinitionId:item.latestId,courseIds:[courseId]});
   const course=preview.previews.find(value=>value.courseId===courseId);if(!course||!course.compatible)throw new Error(course?.reasons.join(" · ") || t("version.incompatible"));
   await apiClient.post(`/api/surveys/courses/${encodeURIComponent(courseId)}/version`,{targetDefinitionId:item.latestId,expectedRevision:course.revision,previewHash:course.previewHash,reason:"Actualización solicitada desde el curso"});
  }else await apiClient.post(`/api/surveys/courses/${encodeURIComponent(courseId)}/cqs-version`,{sourceDefinitionId:item.sourceId,targetDefinitionId:item.latestId,expectedRevision:data.revision});
  setOpen(false);setNotice(t("version.updatedFromCourse"));onChanged();
 }catch(reason){setError(reason instanceof Error?reason.message:t("version.updateError"))}finally{setBusy(false)}}
 return <><Button variant="secondary" disabled={busy} onClick={()=>void show()}>{t("version.updateButton")}</Button>{notice && <span role="status" className="text-sm">{notice}</span>}<Modal open={open} title={t("version.updateButton")} onClose={()=>{if(!busy)setOpen(false)}} footer={<><Button variant="secondary" disabled={busy} onClick={()=>setOpen(false)}>{t("common.cancel")}</Button><Button loading={busy} disabled={busy || !item} onClick={()=>void apply()}>{t("version.updateConfirm")}</Button></>}>
 <p className="mb-3 text-sm">{t("version.courseUpdateHelp")}</p>{data?.status==="COMPLETED" && <p className="mb-3 text-sm text-amber-700">{t("version.reopenNotice")}</p>}{data && !eligible.length && <p role="status">{t("version.alreadyLatest")}</p>}{!!eligible.length && <label className="block text-sm">{t("version.chooseInstrument")}<select className="mt-1 block w-full rounded border p-2" value={selected} onChange={event=>setSelected(event.target.value)}>{eligible.map(value=><option key={value.sourceId} value={value.sourceId}>{value.title} · v{value.currentVersion} → v{value.latestVersion}</option>)}</select></label>}{error && <p role="alert" className="mt-3 text-danger">{error}</p>}
 </Modal></>;
}
