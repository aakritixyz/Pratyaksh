import {useMemo,useState} from 'react';
import {Background,Controls,Handle,Position,ReactFlow,type Edge,type Node,type OnNodesChange,type XYPosition,type NodeProps} from '@xyflow/react';
import type {CaseRecord,Evidence,Finding} from '../model';
import {channels,classification} from '../model';
import type {ProvenanceReport,ProvenanceRelationship} from '../data/provenance';
import type {ReactNode} from 'react';
import '@xyflow/react/dist/style.css';

type Props={
  caseRecord:CaseRecord;
  evidence:Evidence[];
  findings:Finding[];
  provenance?:ProvenanceReport|null;
  onRelationship?:(id:string)=>void;
  onEvidence:(item:Evidence)=>void;
  onFinding:(item:Finding)=>void;
};

const radialPosition=(angle:number,radius:number,verticalScale:number):XYPosition=>({
  x:Math.round(Math.cos(angle)*radius),y:Math.round(Math.sin(angle)*radius*verticalScale),
});
const labels:Record<ProvenanceRelationship['kind'],string>={
  exact_copy:'Exact copy',matching_content:'Matching content',shared_metadata:'Shared metadata',shared_credentials:'Shared credentials',
};
function WebNode({data}:NodeProps<Node<{label:ReactNode}>>){
  return <><Handle type="target" position={Position.Left} isConnectable={false}/>{data.label}
    <Handle type="source" position={Position.Right} isConnectable={false}/></>;
}
const nodeTypes={web:WebNode};
const nodeWidth=154,nodeHeight=69;
const centerHandles:NonNullable<Node['handles']>=[
  {type:'target',position:Position.Left,x:nodeWidth/2,y:nodeHeight/2,width:0,height:0},
  {type:'source',position:Position.Right,x:nodeWidth/2,y:nodeHeight/2,width:0,height:0},
];
const evidenceNode=(id:string)=>'evidence:'+id;

function readPositions(key:string):Record<string,XYPosition>{
  try{ return JSON.parse(localStorage.getItem(key)??'{}')??{}; }catch{ return {}; }
}

export function CaseInvestigationGraph({caseRecord,evidence,findings,provenance,onRelationship,onEvidence,onFinding}:Props){
  const storageKey='pratyaksh-investigation-web:'+caseRecord.id;
  const [positions,setPositions]=useState(()=>readPositions(storageKey));
  const [selected,setSelected]=useState('case');
  const [focus,setFocus]=useState('');
  const [activeLink,setActiveLink]=useState('');
  const links=useMemo(()=>{
    const evidenceIds=new Set(evidence.map(item=>item.id));
    const intakeIds=new Map(provenance?.images.map(item=>[item.id,item.case_evidence_id]));
    const pairs=new Map<string,{source:string;target:string;relationships:ProvenanceRelationship[]}>();
    for(const relationship of provenance?.relationships??[]){
      const left=intakeIds.get(relationship.left_id),right=intakeIds.get(relationship.right_id);
      if(!left||!right||left===right||!evidenceIds.has(left)||!evidenceIds.has(right))continue;
      const [source,target]=[evidenceNode(left),evidenceNode(right)].sort();
      const id='comparison:'+source+'/'+target;
      const pair=pairs.get(id)??{source,target,relationships:[]};
      pair.relationships.push(relationship);pairs.set(id,pair);
    }
    return pairs;
  },[evidence,provenance]);
  const evidenceByNode=new Map(evidence.map(item=>['evidence:'+item.id,item]));
  const findingsByNode=new Map(findings.map(item=>['finding:'+item.finding_id,item]));
  const visibleFindings=useMemo(()=>findings.filter(item=>item.evidence_id===focus),[findings,focus]);
  const {nodes,edges}=useMemo(()=>{
    const nodes:Node[]=[{id:'case',type:'web',position:{x:0,y:0},data:{label:<><small>{caseRecord.id}</small><strong>{caseRecord.title}</strong></>},className:'case-graph-root'}];
    const edges:Edge[]=[];
    const ordered=[...evidence].sort((a,b)=>a.type.localeCompare(b.type)||a.id.localeCompare(b.id));
    const radius=Math.max(235,ordered.length*29);
    for(const [index,item] of ordered.entries()){
      const id=evidenceNode(item.id);
      const angle=2*Math.PI*index/ordered.length-Math.PI/2;
      nodes.push({id,type:'web',position:radialPosition(angle,radius,.74),
        ariaLabel:item.name,data:{label:<><small>{item.type}</small><strong title={item.name}>{item.name}</strong></>},className:'case-graph-evidence '+item.type});
      edges.push({id:'case/'+id,source:'case',target:id,type:'straight',selectable:false,className:'case-graph-spoke'});
    }
    for(const [id,pair] of links){
      edges.push({id,source:pair.source,target:pair.target,type:'straight',selected:id===activeLink,
        ariaLabel:[...new Set(pair.relationships.map(item=>labels[item.kind]))].join(', '),className:'case-graph-comparison'});
    }
    const focusedIndex=ordered.findIndex(item=>item.id===focus);
    if(focusedIndex>=0){
      const angle=2*Math.PI*focusedIndex/ordered.length-Math.PI/2;
      const count=visibleFindings.length;
      const arc=Math.PI*.65;
      const outerRadius=Math.max(radius+190,count*114/arc);
      visibleFindings.forEach((finding,index)=>{
        const id='finding:'+finding.finding_id;
        const offset=count===1?0:arc*(index/(count-1)-.5);
        nodes.push({id,type:'web',position:radialPosition(angle+offset,outerRadius,.8),
          data:{label:<><small>{channels.find(channel=>channel.key===finding.category)?.name}</small><strong>{classification(finding)}</strong></>},className:'case-graph-finding'});
        edges.push({id:evidenceNode(focus)+'/'+id,source:evidenceNode(focus),target:id,type:'straight',selectable:false,className:'case-graph-finding-link'});
      });
    }
    return {nodes:nodes.map(node=>({...node,width:nodeWidth,height:nodeHeight,handles:centerHandles,position:positions[node.id]??node.position,selected:node.id===selected})),edges};
  },[caseRecord.id,caseRecord.title,evidence,focus,visibleFindings,positions,selected,links,activeLink]);
  const onNodesChange:OnNodesChange=changes=>{
    const moved=changes.filter(change=>change.type==='position'&&change.position);
    if(!moved.length)return;
    setPositions(previous=>{
      const next={...previous};
      for(const change of moved)if(change.type==='position'&&change.position)next[change.id]=change.position;
      return next;
    });
  };
  const activeEvidence=evidenceByNode.get(selected);
  const activeFinding=findingsByNode.get(selected);
  const persist=(next:Record<string,XYPosition>)=>{
    try{ localStorage.setItem(storageKey,JSON.stringify(next)); }catch{/* Layout remains available for this visit. */}
  };
  const comparison=links.get(activeLink);
  return <section className="case-builder-graph">
    <div className="case-builder-section-heading"><div><h2>Investigation graph</h2><p>Select evidence to expand its findings, or select a teal link to inspect a saved comparison.</p></div>
      <div className="heading-actions"><select aria-label="Focus evidence" value={focus} onChange={event=>{
        const id=event.target.value;setActiveLink('');setFocus(id);setSelected(id?'evidence:'+id:'case');
      }}><option value="">Case overview</option>{evidence.map(item=><option value={item.id} key={item.id}>{item.name}</option>)}</select>
      <button className="button secondary" onClick={()=>{setPositions({});persist({});}}>Reset layout</button></div></div>
    <div className="case-graph-layout">
      <div className="case-graph-canvas">{evidence.length?<ReactFlow nodes={nodes} edges={edges} nodeTypes={nodeTypes} onNodesChange={onNodesChange}
        nodeOrigin={[.5,.5]} fitView fitViewOptions={{padding:.25,maxZoom:1.05}} minZoom={.1}
        nodesConnectable={false} nodesFocusable edgesFocusable={false} deleteKeyCode={null}
        onNodeDragStop={(_,node)=>persist({...positions,[node.id]:node.position})}
        onEdgeClick={(_,edge)=>{if(links.has(edge.id))setActiveLink(edge.id);}}
        onNodeClick={(_,node)=>{setActiveLink('');setSelected(node.id);const item=evidenceByNode.get(node.id);if(item)setFocus(item.id);if(node.id==='case')setFocus('');}}>
        <Background gap={22}/><Controls showInteractive={false}/>
      </ReactFlow>:<p className="case-graph-empty">Add evidence to populate the investigation web.</p>}</div>
      <aside className="panel case-graph-inspector" aria-live="polite">
        {comparison?<><small>Saved evidence comparison</small><h3>Evidence relationship</h3>
          <p>{evidenceByNode.get(comparison.source)?.name} ↔ {evidenceByNode.get(comparison.target)?.name}</p>
          <ul>{comparison.relationships.map(item=><li key={item.id}><strong>{labels[item.kind]}</strong><p>{item.explanation}</p>
            {onRelationship&&<button className="button secondary" onClick={()=>onRelationship(item.id)}>Open comparison</button>}</li>)}</ul></>:
         activeFinding?<><small>Recorded finding</small><h3>{activeFinding.method}</h3><p>{activeFinding.observation}</p><button className="button secondary" onClick={()=>onFinding(activeFinding)}>Open finding</button></>:
         activeEvidence?<><small>{activeEvidence.type} · {activeEvidence.id}</small><h3>{activeEvidence.name}</h3><p>{visibleFindings.length} recorded findings</p><button className="button secondary" onClick={()=>onEvidence(activeEvidence)}>Open evidence</button>
          <ul>{visibleFindings.map(item=><li key={item.finding_id}><button className="button subtle" onClick={()=>setSelected('finding:'+item.finding_id)}>{item.method} · {classification(item)}</button></li>)}</ul></>:
         <><small>Case</small><h3>{caseRecord.title}</h3><p>{evidence.length} evidence items · {findings.length} recorded findings</p><dl className="case-graph-key"><div><dt>Gray</dt><dd>Case membership</dd></div><div><dt>Teal</dt><dd>Saved file comparison ({links.size} pairs)</dd></div><div><dt>Dashed</dt><dd>Finding linked to evidence</dd></div></dl></>}
      </aside>
    </div>
  </section>;
}
