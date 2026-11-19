import './caseAutomation.css';
import {useEffect,useRef,useState} from 'react';

type Stage={status:string;error?:string;reason?:string};
type Job={
 id:string;case_id:string;status:string;message:string;updated_at?:string;
 files:Array<{name:string;media_type:string|null;status:string;reason?:string;evidence_id?:string;detection?:Stage;authentication?:Stage}>;
 provenance:Stage & {result?:{analysis_id:string}};report:Stage & {result?:{report_id:string}};
};

export function CaseAutomationProgress({baseUrl,caseId,onUpdated,onOpenReports,onReportReady,jobId,onComparisonReady}:{jobId?:string;onComparisonReady?:(analysis:string)=>void;baseUrl:string;caseId:string;onUpdated:()=>void;onOpenReports?:()=>void;onReportReady?:()=>void}){
 const[job,setJob]=useState<Job|null>(null),[error,setError]=useState('');
 const comparisonCallback=useRef(onComparisonReady);
 comparisonCallback.current=onComparisonReady;
 const analysisId=job?.provenance.result?.analysis_id;
 useEffect(()=>{if(analysisId)comparisonCallback.current?.(analysisId);},[analysisId]);
 const reportId=job?.report.result?.report_id;
 const reportUrl=reportId ? baseUrl.replace(/\/$/,'')+'/api/reports/'+encodeURIComponent(reportId) : null;
 const reportCallback=useRef(onReportReady);
 reportCallback.current=onReportReady;
 useEffect(()=>{if(reportId)reportCallback.current?.();},[reportId]);
 const [refresh,setRefresh]=useState(0);
 const [resuming,setResuming]=useState(false);
 const callback=useRef(onUpdated);
 callback.current=onUpdated;
 const changed=useRef('');
 useEffect(()=>{
  const controller=new AbortController();
  let timer:ReturnType<typeof setTimeout>;
  changed.current='';setJob(null);setError('');
  async function poll(){
   try{
    const response=await fetch(baseUrl.replace(/\/$/,'')+'/api/cases/'+encodeURIComponent(caseId)+'/automation'+(jobId?'/'+encodeURIComponent(jobId):''),{signal:AbortSignal.any([controller.signal,AbortSignal.timeout(15000)])});
    if(!response.ok)throw new Error('Could not load automatic case progress.');
    const body=await response.json() as {job:Job|null};
    if(controller.signal.aborted)return;
    setJob(body.job);setError('');
    if(body.job){
     const version=body.job.updated_at??body.job.status;
     if(version!==changed.current){changed.current=version;callback.current();}
     if(['queued','running'].includes(body.job.status))timer=setTimeout(poll,2000);
    }
   }catch(err){
    if(!controller.signal.aborted){setError(err instanceof DOMException&&err.name==='TimeoutError'
     ?'The case backend did not respond. Retrying progress in a few seconds.'
     :err instanceof Error?err.message:'Progress unavailable.');timer=setTimeout(poll,5000);}
   }
  }
  void poll();
  return()=>{controller.abort();clearTimeout(timer);};
 },[baseUrl,caseId,refresh,jobId]);
 async function resume(){
  if(!job||resuming)return;
  setResuming(true);
  setError('');
  try{
   const response=await fetch(baseUrl.replace(/\/$/,'')+'/api/automation/'+encodeURIComponent(job.id)+'/resume',{method:'POST'});
   if(!response.ok)throw new Error('Could not resume this analysis. Try again.');
   setRefresh(current=>current+1);
  }catch(err){
   setError(err instanceof Error ? err.message : 'Could not reach the backend.');
  }finally{
   setResuming(false);
  }
 }
 if(!job&&!error)return null;
 return <section className="panel automation-progress" aria-label="Automatic case analysis">
  <div className="panel-heading"><h2>Automatic case analysis</h2><span className={'badge '+(job?.status==='completed'?'intact':'neutral')}>{job?.status??'Status unavailable'}</span></div>
  {error&&<p className="automation-error" role="alert">{error}</p>}
  {job&&<div className="automation-body">
   <p role="status">{job.message}</p>
   <ol className="case-automation-stages" aria-label="Automation stages">
    <li><strong>Evidence intake</strong><span>{job.files.filter(item=>item.evidence_id).length} registered</span></li>
    <li><strong>Media checks</strong><span>{job.files.filter(item=>item.status==='completed'||item.status==='partial').length} processed</span></li>
    <li><strong>Evidence comparison</strong><span>{job.provenance.status}</span></li>
    <li><strong>Report generation</strong><span>{job.report.status}</span></li>
   </ol>
   <details><summary>File-by-file results</summary>
   <div className="detection-table-scroll"><table><thead><tr><th>Evidence file</th><th>Media</th><th>Detection</th><th>Authentication &amp; tampering</th></tr></thead>
    <tbody>{job.files.map(item=><tr key={item.name}><td>{item.name}{item.reason&&<small style={{display:'block'}}>{item.reason}</small>}</td><td>{item.media_type??'Unsupported'}</td>
     <td>{item.detection?.status??item.status}{item.detection?.error&&<small style={{display:'block'}}>{item.detection.error}</small>}</td>
     <td>{item.authentication?.status??(item.media_type?'pending':'skipped')}{item.authentication?.error&&<small style={{display:'block'}}>{item.authentication.error}</small>}</td></tr>)}</tbody>
   </table></div>
   </details>
   {job.provenance.reason&&<p>Evidence comparison · {job.provenance.reason}</p>}
   {job.provenance.error&&<p role="alert">Evidence comparison · {job.provenance.error}</p>}
   {job.report.error&&<p role="alert">Report generation · {job.report.error}</p>}
   {reportUrl && <div className="heading-actions">
    {onOpenReports?<button className="button primary" onClick={onOpenReports}>Open investigation report</button>:
    <a className="button primary" href={reportUrl+'/brief'} target="_blank" rel="noopener noreferrer">Open investigation report</a>}
    <a className="button secondary" href={reportUrl+'/export?format=pdf'}>Download PDF brief</a>
   </div>}
   {['interrupted','failed','partial'].includes(job.status)&&<button type="button" className="button secondary" disabled={resuming} onClick={()=>void resume()}>Resume / retry unfinished analysis</button>}
  </div>}
 </section>;
}
