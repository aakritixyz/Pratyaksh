import type {ProvenanceReport} from '../data/provenance';
import {useState} from 'react';
import {ArrowRight,BrainCircuit,Clock3,FileText,FolderOpen,Network} from 'lucide-react';
import type {ReactNode} from 'react';
import type {CaseRecord,Evidence,Finding} from '../model';
import type {RunRecord} from '../runs/types';
import {CaseAutomationProgress} from '../components/CaseAutomationProgress';
import {ReportsWorkspace} from '../reports/ReportsWorkspace';
import {ExplainabilityDashboard} from './ExplainabilityDashboard';
import {CaseInvestigationGraph} from './CaseInvestigationGraph';
import {CaseTimeline} from './CaseTimeline';
import './caseBuilder.css';

const views=[
  {id:'builder',label:'Case builder',Icon:FolderOpen},
  {id:'explain',label:'Explainable AI',Icon:BrainCircuit},
  {id:'graph',label:'Investigation graph',Icon:Network},
  {id:'timeline',label:'Timeline',Icon:Clock3},
  {id:'reports',label:'Reports',Icon:FileText},
] as const;

type View=typeof views[number]['id'];
type Props={
  record:CaseRecord; cases:CaseRecord[]; evidence:Evidence[]; findings:Finding[]; runs:RunRecord[];
  provenance?:ProvenanceReport|null; onRelationship?:(id:string)=>void;
  baseUrl?:string; revision:number; briefing?:ReactNode; localReport?:ReactNode;
  onSelect:(id:string)=>void; onNew:()=>void; onAdd:()=>void; onProvenance:()=>void; onUpdated:()=>void;
  onEvidence:(item:Evidence)=>void; onFinding:(item:Finding)=>void; onEvent:(id:string,run?:string|null)=>void;
};

export function CaseBuilder({record,cases,evidence,findings,runs,baseUrl,revision,briefing,localReport,
    onSelect,onNew,onAdd,onProvenance,onUpdated,onEvidence,onFinding,onEvent,provenance,onRelationship}:Props){
  const [view,setView]=useState<View>('builder');
  const [reportRefresh,setReportRefresh]=useState(0);
  const pending=runs.filter(run=>run.execution_status==='running'||run.execution_status==='queued').length;
  return <div className="case-builder">
    <header className="case-builder-hero">
      <div><span className="eyebrow">{record.id}</span><h1>Case Builder &amp; Reports</h1><p>{record.title}</p></div>
      <label className="field">Investigation<select value={record.id} onChange={event=>onSelect(event.target.value)}>
        {cases.some(item=>item.id===record.id)?null:<option value={record.id}>{record.title}</option>}
        {cases.map(item=><option key={item.id} value={item.id}>{item.title} · {item.id}</option>)}
      </select></label>
    </header>
    <nav className="case-builder-navigation" aria-label="Case Builder views">
      {views.map(({id,label,Icon})=><button key={id} type="button" aria-current={view===id?'page':undefined}
        onClick={()=>setView(id)}><Icon size={17}/>{label}</button>)}
    </nav>
    {view==='builder'&&<>
      <section className="panel case-builder-intake">
        <div className="case-builder-section-heading"><div><h2>Intake and analysis</h2>
          <p>{baseUrl?'Start a new case with media files or a ZIP to preserve supported files, run applicable checks, compare evidence and save a report automatically.':'Add evidence to this case to begin an examination.'}</p></div>
          <button className="button primary" onClick={onNew}>{baseUrl?'New case / import media':'New case'}</button></div>
        {record.description&&<p>{record.description}</p>}
        <dl className="case-builder-counts"><div><dt>Evidence items</dt><dd>{evidence.length}</dd></div>
          <div><dt>Recorded findings</dt><dd>{findings.length}</dd></div><div><dt>Pending or active runs</dt><dd>{pending}</dd></div></dl>
        <div className="heading-actions"><button className="button secondary" onClick={onAdd}>Add evidence</button>
          <button className="button secondary" onClick={onProvenance}>Compare evidence</button>
          <button className="button subtle" onClick={()=>setView('reports')}>Open reports <ArrowRight size={16}/></button></div>
      </section>
      <section className="panel case-builder-evidence"><h2>Evidence in this case</h2>{evidence.length?
        <ul>{evidence.map(item=><li key={item.id}><button onClick={()=>onEvidence(item)}><span><strong>{item.name}</strong>
          <small>{item.id} · {item.type} · {item.preserved?'Original preserved':'Inventory record'}</small></span><ArrowRight size={16}/></button></li>)}</ul>:
        <p>Add media to start building the case.</p>}</section>
    </>}
    {baseUrl&&<div hidden={view!=='builder'}><CaseAutomationProgress caseId={record.id} baseUrl={baseUrl} onUpdated={onUpdated}
      onOpenReports={()=>setView('reports')} onReportReady={()=>setReportRefresh(value=>value+1)}/></div>}
    {view==='explain'&&<>
      <ExplainabilityDashboard cases={cases} activeCaseId={record.id} evidence={evidence} findings={findings} runs={runs} onCaseSelect={onSelect} onOpenFinding={onFinding} embedded/>
      {briefing}
    </>}
    {view==='graph'&&<CaseInvestigationGraph caseRecord={record} evidence={evidence} findings={findings} provenance={provenance} onRelationship={onRelationship} onEvidence={onEvidence} onFinding={onFinding}/>}
    {view==='timeline'&&(baseUrl?<CaseTimeline caseId={record.id} baseUrl={baseUrl} revision={revision} onOpen={onEvent}/>:
      <section className="panel case-builder-intake"><h2>Case timeline</h2><p>Connect the case service to load recorded activity.</p></section>)}
    {view==='reports'&&(baseUrl?<ReportsWorkspace caseId={record.id} baseUrl={baseUrl} refresh={reportRefresh}/>:localReport)}
  </div>;
}
