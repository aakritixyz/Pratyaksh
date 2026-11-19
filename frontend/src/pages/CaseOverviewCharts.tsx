import {useState} from 'react';
import type {ProvenanceReport,ProvenanceRelationship} from '../data/provenance';
import {channels,type Evidence,type Finding} from '../model';
import {runStatuses,type RunRecord,type RunStatus} from '../runs/types';

type Segment={label:string;count:number;color:string};
const runColors:Record<RunStatus,string>={
  completed:'#35877a',queued:'#7c87a0',running:'#427bc1',partial:'#b87421',
  failed:'#b74151',unsupported:'#8066b8',cancelled:'#6d7682',
};
const relationshipTypes:Record<ProvenanceRelationship['kind'],string>={
  exact_copy:'Exact copies',matching_content:'Matching content',shared_metadata:'Shared metadata',shared_credentials:'Shared credentials',
};
const chartColors=['#507bba','#378a80','#ad678f','#8072bc'];

function DonutChart({title,segments,totalLabel,empty}:{title:string;segments:Segment[];totalLabel:string;empty:string}){
  const [selection,setSelection]=useState<string|null>(null);
  const total=segments.reduce((sum,item)=>sum+item.count,0);
  const active=segments.find(item=>item.label===selection&&item.count>0);
  let start=0;
  const slices=segments.filter(item=>item.count>0).map(item=>{
    const end=start+100*item.count/total;
    const slice=`${item.color} ${start}% ${end}%`;
    start=end;
    return slice;
  });
  const background=slices.length?`conic-gradient(${slices.join(',')})`:'var(--border)';
  return <section className="panel overview-chart">
    <h2>{title}</h2>
    <div className="overview-donut-layout">
      <div className="overview-donut" style={{background}} aria-hidden="true">
        <div><strong>{active?.count??total}</strong><span>{active?.label??totalLabel}</span></div>
      </div>
      {total?<ul className="overview-chart-legend" aria-label={title}>{segments.filter(item=>item.count>0).map(item=><li key={item.label}>
        <button type="button" aria-pressed={active?.label===item.label} onClick={()=>setSelection(value=>value===item.label?null:item.label)}>
          <i style={{background:item.color}} aria-hidden="true"/><span>{item.label}</span>
          <strong>{item.count}</strong><small>{Math.round(100*item.count/total)}%</small>
        </button>
      </li>)}</ul>:<p className="overview-chart-empty">{empty}</p>}
    </div>
  </section>;
}

function BarChart({title,segments,empty}:{title:string;segments:Segment[];empty:string}){
  const maximum=Math.max(0,...segments.map(item=>item.count));
  return <section className="panel overview-chart"><h2>{title}</h2>
    {maximum?<ul className="overview-chart-bars">{segments.map(item=><li key={item.label}>
      <span>{item.label}</span><strong>{item.count}</strong>
      <div className="overview-chart-track" aria-hidden="true"><i style={{width:`${100*item.count/maximum}%`,background:item.color}}/></div>
    </li>)}</ul>:<p className="overview-chart-empty">{empty}</p>}
  </section>;
}

export function CaseOverviewCharts({evidence,findings,runs,provenance}:{evidence:Evidence[];findings:Finding[];runs:RunRecord[];provenance:ProvenanceReport|null}){
  const media=[
    {type:'image',label:'Images',color:'#507bba'},
    {type:'video',label:'Videos',color:'#ad678f'},
    {type:'audio',label:'Recordings',color:'#8072bc'},
  ].map(item=>({...item,count:evidence.filter(file=>file.type===item.type).length}));
  const statuses=runStatuses.map(status=>({label:status[0].toUpperCase()+status.slice(1),color:runColors[status],
    count:runs.filter(item=>item.execution_status===status).length}));
  const results=channels.map((channel,index)=>({label:channel.name,color:chartColors[index],
    count:findings.filter(item=>item.category===channel.key).length}));
  const comparisons=Object.entries(relationshipTypes).map(([kind,label],index)=>({label,color:chartColors[index],
    count:provenance?.relationships.filter(item=>item.kind===kind).length??0}));
  return <div className="case-overview-charts" aria-label="Investigation charts">
    <DonutChart title="Evidence by media type" segments={media} totalLabel="Files" empty="No evidence added yet."/>
    <DonutChart title="Analysis runs by status" segments={statuses} totalLabel="Runs" empty="No analysis runs recorded yet."/>
    <BarChart title="Recorded findings by channel" segments={results} empty="No findings recorded yet."/>
    <BarChart title="Saved comparisons by relationship type" segments={comparisons}
      empty={provenance?'The saved comparison found no relationships.':'No evidence comparison available yet.'}/>
  </div>;
}
