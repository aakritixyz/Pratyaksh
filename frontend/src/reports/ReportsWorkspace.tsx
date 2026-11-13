import React,{useEffect,useMemo,useRef,useState} from 'react';
import {reportApi,type SavedReport,type ReportRevision} from './api';
import {classification} from '../model';
import {translate} from '../i18n';
import './reports.css';

export function ReportsWorkspace({caseId,baseUrl}:{caseId:string;baseUrl:string}){
 const api=useMemo(()=>reportApi(baseUrl),[baseUrl]);
 const [preparer,setPreparer]=useState('');
 const [revisions,setRevisions]=useState<ReportRevision[]>([]);
 const [saved,setSaved]=useState<SavedReport|null>(null);
 const [busy,setBusy]=useState(false);
 const [loading,setLoading]=useState(true);
 const [error,setError]=useState('');
 const [message,setMessage]=useState('');
 const generation=useRef(0);
 useEffect(()=>{
  const controller=new AbortController();generation.current++;setSaved(null);setRevisions([]);setError('');setMessage('');setBusy(false);setLoading(true);
  api.list(caseId,controller.signal).then(items=>{if(!controller.signal.aborted)setRevisions(items)})
   .catch(error=>{if(!controller.signal.aborted)setError(error instanceof Error?error.message:'Reports unavailable')})
   .finally(()=>{if(!controller.signal.aborted)setLoading(false)});
  return()=>{generation.current++;controller.abort()};
 },[api,caseId]);
 async function perform(action:()=>Promise<void>){
  const current=generation.current;setBusy(true);setError('');setMessage('');
  try{await action()}catch(error){if(current===generation.current)setError(error instanceof Error?error.message:'Report request failed')}
  finally{if(current===generation.current)setBusy(false)}
 }
 async function save(){
  const current=generation.current;
  await perform(async()=>{
   const result=await api.save(caseId,preparer.trim());
   if(current!==generation.current)return;
   setSaved(result);setRevisions(items=>[{report_id:result.snapshot.report_id,revision:result.snapshot.revision,sha256:result.sha256},...items]);
   setMessage(`Revision ${result.snapshot.revision} saved on the server.`);
  });
 }
 async function reopen(id:string){const current=generation.current;setSaved(null);await perform(async()=>{const result=await api.get(id);if(current===generation.current)setSaved(result)})}
 const report=saved?.snapshot;
 return <div className="reports-layout d5-workspace">
  <section className="panel report-settings">
   <h2>{translate("Save a report")}</h2><p className="muted">{translate("Freeze the registered case records into a permanent revision.")}</p>
   <label className="field">{translate("Prepared by")}<input maxLength={200} value={preparer} onChange={event=>setPreparer(event.target.value)} placeholder={translate("Your name")}/></label>
   <p className="notice">{translate("Preparer names are self-declared. Each save includes all registered findings and reviewer notes for this case.")}</p>
   {error&&<p role="alert">{error}</p>}{message&&<p role="status">{message}</p>}
   <button className="button primary full" disabled={busy||loading||!preparer.trim()} onClick={save}>{translate(busy?'Working…':'Save report revision')}</button>
   <button className="button secondary full" disabled={busy||!report} onClick={()=>report&&perform(()=>api.download(report.report_id,'json'))}>{translate("Export saved JSON")}</button>
   <button className="button secondary full" disabled={busy||!report} onClick={()=>report&&perform(()=>api.download(report.report_id,'zip'))}>{translate("Export ZIP with manifest")}</button>
   <button className="button secondary full" disabled={busy||!report} onClick={()=>window.print()}>{translate("Print / Save as PDF")}</button>
   <div className="revision-history"><h3>{translate("Saved revisions")}</h3>{loading?<p role="status">{translate("Loading revisions…")}</p>:!revisions.length?<p>{translate("No saved revisions yet.")}</p>:revisions.map(item=><button key={item.report_id} className="button subtle full" disabled={busy} aria-pressed={report?.report_id===item.report_id} onClick={()=>reopen(item.report_id)}>{translate("Revision")} {item.revision}{report?.report_id===item.report_id?translate(' · selected'):''}</button>)}</div>
  </section>
  <section className="report-preview"><div className="preview-title">{translate("SAVED DOCUMENT PREVIEW")}</div>{!report?<div className="panel"><h2>{translate("Select a saved revision")}</h2><p>{translate("Save a report or open a revision. Downloads and printing use that exact saved record.")}</p></div>:<article className="paper">
   <div className="paper-brand">{translate("PRATYAKSH · FORENSIC REVIEW")}</div><div className="paper-rule"/>
   <p className="paper-eyebrow">{translate("INVESTIGATION REPORT · REVISION")} {report.revision}</p><h2>{report.case.title}</h2>
   <p>{report.report_id}<br/>{report.case.id} · {report.generated_at}<br/>{translate("Prepared by")} {report.preparer} {translate("(self-declared)")}</p>
   <div className="paper-warning">{translate(report.fixture?'Includes illustrative findings':'Registered case records')} {translate("· Unreviewed report")}</div>
   <h3>{translate("1. Methods and scope")}</h3><p>{report.case.description||translate('No case description recorded.')}</p>
   <p>{report.evidence.length} {translate("evidence records ·")} {report.findings.length} {translate("registered findings. No new inference was performed when this revision was saved.")}</p>
   <h3>{translate("2. Evidence inventory")}</h3>{report.evidence.length?report.evidence.map(item=><section key={item.evidence_id}><h4>{item.evidence_id} · {item.filename}</h4><p>{item.media_type} · {item.role} · {item.size_bytes} {translate("bytes")}<br/>SHA-256: {item.sha256}<br/>{translate("Hash source:")} {item.hash_source} · {translate(item.preserved?'Original preserved':'Inventory only')}<br/>{translate("Registered")} {item.registered_at} {translate("by")} {item.registered_by} {translate("(self-declared)")}</p></section>):<p>{translate("No registered evidence.")}</p>}
   <h3>{translate("3. Forensic findings")}</h3>{report.findings.length?report.findings.map(record=><section key={record.finding_id}><h4>{record.finding_id} · {record.finding.category}</h4><p>{classification(record.finding)} {translate("· Execution:")} {record.finding.execution_status}</p><p>{record.finding.observation}</p><p>{translate("Evidence:")} {record.finding.evidence_id} {translate("· Run:")} {record.finding.run_id}<br/>{translate("Method:")} {record.finding.method} · {record.finding.method_version}<br/>{translate("Scope:")} {record.finding.scope}<br/>{translate("Source SHA-256:")} {record.finding_sha256}</p>
    {record.finding.error&&<p>{translate("Error:")} {record.finding.error.code} · {record.finding.error.message}</p>}
    {record.finding.score&&<p>{translate("Score:")} {record.finding.score.value??translate('Unavailable')} {translate("· Range:")} {record.finding.score.range.join(' to ')} {translate("· Positive class:")} {record.finding.score.positive_class}<br/>{record.finding.score.interpretation} {translate("· Calibration:")} {record.finding.score.calibration_status}</p>}
    <p>{translate("Artifact references:")} {record.finding.support_refs.join(', ')||translate('None recorded')}</p>{record.finding.limitations.map((text,index)=><p key={index}>{translate("Limitation:")} {text}</p>)}
   </section>):<p>{translate("No registered findings. This report makes no authenticity determination.")}</p>}
   <h3>{translate("4. Examination coverage")}</h3><table><thead><tr><th>{translate("Evidence")}</th><th>{translate("Channel")}</th><th>{translate("Recorded checks")}</th></tr></thead><tbody>{report.coverage.map(item=><tr key={item.evidence_id+item.category}><td>{item.evidence_id}</td><td>{item.category}</td><td>{item.status==='not_assessed'?translate('Not assessed'):item.finding_ids.join(', ')}</td></tr>)}</tbody></table><p>{translate("A recorded check can be failed or inconclusive. See each finding’s execution status.")}</p>
   <h3>{translate("5. Reviewer notes")}</h3>{Object.values(report.review_notes).flat().length?Object.values(report.review_notes).flat().map(note=><p key={note.note_id}>{note.text}<br/>{note.author} {translate("(self-declared) ·")} {note.status} · {note.created_at}</p>):<p>{translate("No reviewer notes recorded.")}</p>}
   <h3>{translate("6. Limitations")}</h3>{report.limitations.map((text,index)=><p key={index}>{text}</p>)}
   <footer>{translate("Report SHA-256 (canonical JSON):")} {saved?.sha256}</footer>
  </article>}</section>
 </div>;
}
