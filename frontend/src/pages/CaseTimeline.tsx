import {useEffect,useMemo,useState} from 'react';
import {Clock3,FileText} from 'lucide-react';
import {reportApi,type ReportRevision} from '../reports/api';
import {appendEventPage,CaseEventsApi,type CaseEvent} from '../data/caseEvents';

const labels:Record<CaseEvent['type'],string>={
  'case.created':'Case created','evidence.registered':'Evidence registered',
  'run.started':'Analysis started','run.completed':'Analysis completed','run.failed':'Analysis failed',
  'run.partial':'Analysis partially completed','note.added':'Review note added','finding.created':'Finding recorded',
};

export function CaseTimeline({caseId,baseUrl,revision,onOpen}:{caseId:string;baseUrl:string;revision:number;onOpen:(id:string,run?:string|null)=>void}){
  const api=useMemo(()=>new CaseEventsApi(baseUrl),[baseUrl]);
  const [reports,setReports]=useState<ReportRevision[]>([]);
  const [items,setItems]=useState<CaseEvent[]>([]);
  const [cursor,setCursor]=useState<string|null>(null);
  const [busy,setBusy]=useState(true);
  const [error,setError]=useState('');
  const [retry,setRetry]=useState(0);
  useEffect(()=>{
    let active=true;
    setBusy(true);setError('');
    api.list(caseId).then(page=>{
      if(active){setItems(page.items);setCursor(page.next_cursor);}
    }).catch(error=>{if(active)setError(error.message);}).finally(()=>{if(active)setBusy(false);});
    const controller=new AbortController();
    reportApi(baseUrl).list(caseId,controller.signal).then(revisions=>{if(active)setReports(revisions);})
      .catch(()=>{if(active)setReports([]);});
    return()=>{active=false;controller.abort();};
  },[api,baseUrl,caseId,revision,retry]);
  async function older(){
    if(!cursor||busy)return;
    setBusy(true);setError('');
    try{
      const page=await api.list(caseId,{},cursor);
      setItems(previous=>appendEventPage(previous,page.items));setCursor(page.next_cursor);
    }catch(error){setError(error instanceof Error?error.message:'Could not load more events.');}
    finally{setBusy(false);}
  }
  return <section className="case-story panel">
    <div className="case-builder-section-heading"><div><h2>Case timeline</h2><p>Recorded activity from intake through analysis and review, newest first.</p></div></div>
    {error&&<p role="alert">{error} <button className="button secondary" onClick={()=>setRetry(value=>value+1)}>Retry</button></p>}
    {busy&&<p role="status">Loading case activity…</p>}
    {!busy&&!error&&!items.length&&!reports.length&&<p>No case events recorded yet.</p>}
    <ol>{[
      ...items.map(event=>({type:'event' as const,date:event.created_at,event})),
      ...reports.flatMap(report=>report.generated_at?[{type:'report' as const,date:report.generated_at,report}]:[]),
    ].sort((a,b)=>Date.parse(b.date)-Date.parse(a.date)).map(entry=>entry.type==='event'?
      <li key={entry.event.id}>
        <span className="case-story-marker"><Clock3 size={15}/></span>
        <div><time dateTime={entry.date}>{new Date(entry.date).toLocaleString()}</time>
          <h3>{labels[entry.event.type]}</h3><p>{entry.event.summary}</p>
          <small>{entry.event.actor}{entry.event.evidence_id&&' · '+entry.event.evidence_id}</small></div>
        {entry.event.evidence_id&&<button className="button secondary" onClick={()=>onOpen(entry.event.evidence_id!,entry.event.run_id)}>Open record</button>}
      </li>:
      <li key={entry.report.report_id}>
        <span className="case-story-marker"><FileText size={15}/></span>
        <div><time dateTime={entry.date}>{new Date(entry.date).toLocaleString()}</time><h3>Report revision saved</h3><p>Revision {entry.report.revision}</p></div>
        <a className="button secondary" href={baseUrl.replace(/\/$/,'')+'/api/reports/'+encodeURIComponent(entry.report.report_id)+'/brief'}
          target="_blank" rel="noopener noreferrer">Open brief</a>
      </li>)}</ol>
    {cursor&&<button className="button secondary" disabled={busy} onClick={()=>void older()}>Load older activity</button>}
  </section>;
}
