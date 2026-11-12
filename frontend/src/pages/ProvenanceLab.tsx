import {useEffect,useRef,useState} from 'react';
import {Download,FileImage,GitBranch,Hash,Loader2,Plus,Printer,Search,Upload,X} from 'lucide-react';
import {analyzeProvenance,provenanceEndpoint,provenanceRequest,provenanceReportSchema,type ProvenanceImage,type ProvenanceRelationship,type ProvenanceReport} from '../data/provenance';
import {ReactFlow,Background,Controls,Handle,Position,BaseEdge,type EdgeProps,type NodeProps} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import './provenance.css';

type LocalImage = {file:File;url:string};
type Region = [number,number,number,number];

function ImagePreview({src,name,region,mediaType}: {src:string;name:string;region?:Region;mediaType?:string}) {
  if(mediaType==='audio')return <audio controls src={src} aria-label={name}/>;
  return <div className="provenance-preview">
    <img src={src} alt={name}/>
    {region&&<span className="provenance-match-region" style={{
      left:region[0]*100+'%',top:region[1]*100+'%',
      width:(region[2]-region[0])*100+'%',height:(region[3]-region[1])*100+'%',
    }}/>}
  </div>;
}

const connectionLabels:Record<string,string> = {
  exact_copy:'Exact hash match',matching_content:'Possible region relation',
  shared_metadata:'Agreeing metadata',shared_credentials:'Shared credential record',
};
const edgeColors:Record<string,string> = {
  exact_copy:'#268277',matching_content:'#587fa2',shared_metadata:'#bd913c',shared_credentials:'#826ba5',
};
function FileNode({data}:NodeProps) {
  return <div className="provenance-flow-node">
    <Handle type="target" position={Position.Left}/>
    <strong>{String(data.imageId)}</strong><span>{String(data.filename)}</span>
    <Handle type="source" position={Position.Right}/>
  </div>;
}
const nodeTypes={file:FileNode};
function ConnectionEdge({id,sourceX,sourceY,targetX,targetY,style,data}:EdgeProps) {
  const dx=targetX-sourceX,dy=targetY-sourceY,length=Math.max(1,Math.hypot(dx,dy));
  const offset=Number(data?.offset||0);
  const path=`M ${sourceX},${sourceY} Q ${(sourceX+targetX)/2-dy/length*offset},${(sourceY+targetY)/2+dx/length*offset} ${targetX},${targetY}`;
  return <BaseEdge id={id} path={path} style={style} interactionWidth={18}/>;
}
const edgeTypes={connection:ConnectionEdge};
function RelationshipGraph({report,onSelect,selected,onFile,filter}: {
  report:ProvenanceReport;onSelect:(id:string)=>void;selected:string|null;onFile:(index:number)=>void;filter:string;
}) {
  const nodes=report.images.map((image,index)=>{
    const angle=2*Math.PI*index/report.images.length-Math.PI/2;
    return {id:image.id,type:'file',position:{x:350+300*Math.cos(angle),y:180+170*Math.sin(angle)},
      data:{imageId:image.id,filename:image.filename}};
  });
  const edges=report.relationships.filter(edge=>filter==='all'||edge.kind===filter).map(edge=>({
    id:edge.id,source:edge.left_id,target:edge.right_id,type:'connection',data:{offset:(['exact_copy','matching_content','shared_metadata','shared_credentials'].indexOf(edge.kind)-1.5)*24},
    style:{stroke:edgeColors[edge.kind],strokeWidth:selected===edge.id?3:1.4},
    label:selected===edge.id?connectionLabels[edge.kind]:undefined,
    labelStyle:{fontSize:10},selected:selected===edge.id,
  }));
  return <div className="provenance-flow" aria-label="Interactive relationship map">
    <ReactFlow nodes={nodes} edges={edges} nodeTypes={nodeTypes} edgeTypes={edgeTypes} fitView
      nodesDraggable={false} nodesConnectable={false} onEdgeClick={(_,edge)=>onSelect(edge.id)} onNodeClick={(_,node)=>onFile(report.images.findIndex(item=>item.id===node.id))}>
      <Background gap={24} color="#d3dfe7"/><Controls showInteractive={false}/>
    </ReactFlow>
  </div>;
}

export function ProvenanceLab({baseUrl,initialCaseId}: {baseUrl:string;initialCaseId?:string}) {
  const [images,setImages]=useState<LocalImage[]>([]);
  const [report,setReport]=useState<ProvenanceReport|null>(null);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const [selected,setSelected]=useState<string|null>(null);
  const [activeImage,setActiveImage]=useState(0);
  const [showRegions,setShowRegions]=useState(true);
  const [caseId,setCaseId]=useState(initialCaseId||'PROV-DEMO');
  const [caseTitle,setCaseTitle]=useState('Media relationship examination');
  const [analyst,setAnalyst]=useState('Local analyst');
  const [verification,setVerification]=useState<any>(null);
  const [audit,setAudit]=useState<any>(null);
  const [history,setHistory]=useState<{id:string;created_at:string}[]>([]);
  const [working,setWorking]=useState('');
  const [showDifference,setShowDifference]=useState(false);
  const [retainedAnchor,setRetainedAnchor]=useState('');
  const [packageAnchor,setPackageAnchor]=useState('');
  const [filter,setFilter]=useState('all');
  const [reviewText,setReviewText]=useState('');
  const [reviewScope,setReviewScope]=useState('');
  const [lastAnalysis,setLastAnalysis]=useState(()=>{try{return localStorage.getItem('pratyaksh.provenance.last')||''}catch{return ''}});
  const locked=useRef(false);
  const addInput=useRef<HTMLInputElement>(null);
  useEffect(()=>{setPackageAnchor('');if(report){setLastAnalysis(report.analysis_id);try{localStorage.setItem('pratyaksh.provenance.last',report.analysis_id)}catch{/* storage can be disabled */}}},[report]);
  const verifyInput=useRef<HTMLInputElement>(null);
  const input=useRef<HTMLInputElement>(null);
  const urls=useRef<string[]>([]);
  const request=useRef<AbortController|null>(null);
  useEffect(()=>()=>{urls.current.forEach(URL.revokeObjectURL);request.current?.abort()},[]);

  function choose(files:File[]) {
    if(busy||working)return;
    if(files.length>12){setError('Choose up to 12 images per comparison.');return}
    if(files.some(file=>!file.size||file.size>15*1024*1024)){
      setError('Each image must contain data and be at most 15 MiB.');return;
    }
    if(files.reduce((size,file)=>size+file.size,0)>60*1024*1024){
      setError('Choose a batch up to 60 MiB.');return;
    }
    if(files.some(file=>!['image/jpeg','image/png','image/webp','image/heic','image/heif','audio/wav','audio/x-wav','audio/mpeg','audio/mp3'].includes(file.type)&&!(/\.hei[cf]$/i.test(file.name)&&!file.type))){
      setError('Choose JPEG, PNG, WebP, HEIC, WAV or MP3 files.');return;
    }
    urls.current.forEach(URL.revokeObjectURL);
    const next=files.map(file=>({file,url:URL.createObjectURL(file)}));
    urls.current=next.map(item=>item.url);
    setImages(next);setReport(null);setSelected(null);setActiveImage(0);setError('');setVerification(null);setAudit(null);setShowDifference(false);setRetainedAnchor('');setReviewText('');setReviewScope('');setFilter('all');
  }

  async function analyze() {
    if(locked.current)return;
    if(!baseUrl){setError('Start the detection backend and configure its API URL.');return}
    const controller=new AbortController();
    request.current=controller;
    locked.current=true;setBusy(true);setError('');
    try {
      const result=await analyzeProvenance(baseUrl,images.map(item=>item.file),controller.signal,{caseId,title:caseTitle,analyst});
      setReport(result);setSelected(result.relationships[0]?.id??null);setVerification(null);setAudit(null);
    } catch(error) {
      if(!controller.signal.aborted)setError(error instanceof Error?error.message:'The provenance service could not be reached.');
    } finally {locked.current=false;if(!controller.signal.aborted)setBusy(false)}
  }

  async function exportReport() {
    if(!report)return;
    await action('Exporting saved report',async()=>{
      const response=await provenanceRequest(baseUrl,'/reports/'+report.analysis_id+'/export');
      const url=URL.createObjectURL(await response.blob());
      const link=document.createElement('a');link.href=url;link.download=report.analysis_id+'.json';link.click();
      setTimeout(()=>URL.revokeObjectURL(url),1000);
    });
  }

  const pair=report?.relationships.find(item=>item.id===selected);
  const left=pair&&report?.images.find(item=>item.id===pair.left_id);
  const right=pair&&report?.images.find(item=>item.id===pair.right_id);
  const source=report?.images[activeImage];
  const urlFor=(item:ProvenanceImage)=>item.format==='HEIF'
    ? provenanceEndpoint(baseUrl,'/reports/'+report!.analysis_id+'/images/'+item.id+'/preview')
    : provenanceEndpoint(baseUrl,'/reports/'+report!.analysis_id+'/images/'+item.id);
  const selectPair=(id:string)=>{setSelected(id);setShowDifference(false)};
  const titleFor=(edge:ProvenanceRelationship)=>connectionLabels[edge.kind];

  async function action(label:string,task:()=>Promise<void>) {
    if(locked.current)return;
    locked.current=true;setWorking(label);setError('');
    try {await task()} catch(error){setError(error instanceof Error?error.message:'The operation failed.')}
    finally {locked.current=false;setWorking('')}
  }
  async function generatePdf() {
    await action('Generating PDF',async()=>{
      const response=await provenanceRequest(baseUrl,'/reports/'+report!.analysis_id+'/pdf',{method:'POST'});
      const url=URL.createObjectURL(await response.blob());
      const link=document.createElement('a');link.href=url;link.download=report!.analysis_id+'.pdf';link.click();
      setTimeout(()=>URL.revokeObjectURL(url),1000);
    });
  }
  async function verify() {
    await action('Verifying originals',async()=>{
      const response=await provenanceRequest(baseUrl,'/reports/'+report!.analysis_id+'/verify?retained_anchor='+encodeURIComponent(retainedAnchor.trim()||report!.integrity.anchor_hash),{method:'POST'});
      setVerification(await response.json());
    });
  }
  async function inspectAudit() {
    await action('Reading provenance log',async()=>{
      const response=await provenanceRequest(baseUrl,'/reports/'+report!.analysis_id+'/audit');
      setAudit(await response.json());
    });
  }
  async function runSignals() {
    await action('Running supporting detectors',async()=>{
      const response=await provenanceRequest(baseUrl,'/reports/'+report!.analysis_id+'/images/'+source!.id+'/signals',{method:'POST'});
      setReport(provenanceReportSchema.parse(await response.json()));setVerification(null);setAudit(null);setRetainedAnchor('');
    });
  }
  async function verifyLocal(file:File) {
    await action('Checking supplied original',async()=>{
      const body=new FormData();body.set('file',file);
      const response=await provenanceRequest(baseUrl,'/reports/'+report!.analysis_id+'/images/'+source!.id+'/verify',{method:'POST',body});
      const result=await response.json();
      setVerification({supplied_file:result,filename:file.name});
    });
  }
  async function loadHistory() {
    await action('Loading saved analyses',async()=>{
      const response=await provenanceRequest(baseUrl,'/reports?case_id='+encodeURIComponent(caseId));
      setHistory(await response.json());
    });
  }
  async function restore(id:string) {
    await action('Opening saved analysis',async()=>{
      const response=await provenanceRequest(baseUrl,'/reports/'+id);
      const saved=provenanceReportSchema.parse(await response.json());
      urls.current.forEach(URL.revokeObjectURL);urls.current=[];
      setImages([]);setReport(saved);setSelected(saved.relationships[0]?.id??null);setActiveImage(0);
      setCaseTitle(saved.case.title);setAnalyst(saved.case.analyst);setCaseId(saved.case.id);
      setVerification(null);setAudit(null);setShowDifference(false);setRetainedAnchor('');setReviewScope('');setReviewText('');setFilter('all');
    });
  }
  async function extend(files:File[]) {
    if(!files.length||!report)return;
    await action('Adding files and recomparing',async()=>{
      const body=new FormData();files.forEach(file=>body.append('files',file));
      const response=await provenanceRequest(baseUrl,'/reports/'+report.analysis_id+'/extend',{method:'POST',body});
      const saved=provenanceReportSchema.parse(await response.json());
      urls.current.forEach(URL.revokeObjectURL);urls.current=[];setImages([]);
      setReport(saved);setSelected(saved.relationships[0]?.id??null);setShowDifference(false);
      setVerification(null);setAudit(null);setRetainedAnchor('');setReviewScope('');
    });
  }
  async function saveReview() {
    if(!report||!reviewText.trim())return;
    await action('Saving reviewer interpretation',async()=>{
      const response=await provenanceRequest(baseUrl,'/reports/'+report.analysis_id+'/notes',{method:'POST',
        headers:{'Content-Type':'application/json'},body:JSON.stringify({author:analyst,text:reviewText,scope_id:reviewScope||null})});
      setReport(provenanceReportSchema.parse(await response.json()));setReviewText('');setVerification(null);setAudit(null);setRetainedAnchor('');
    });
  }
  async function downloadBundle() {
    if(!report)return;
    await action('Preparing verified evidence package',async()=>{
      const response=await provenanceRequest(baseUrl,'/reports/'+report.analysis_id+'/bundle',{method:'POST'});
      setPackageAnchor(response.headers.get('X-Manifest-SHA256')||'');
      const url=URL.createObjectURL(await response.blob());
      const link=document.createElement('a');link.href=url;link.download=report.analysis_id+'-evidence.zip';link.click();
      setTimeout(()=>URL.revokeObjectURL(url),1000);
    });
  }
  const visibleRelationships=report?.relationships.filter(edge=>filter==='all'||edge.kind===filter)||[];
  const unconnected=report?.images.filter(image=>!report.relationships.some(edge=>(edge.kind==='exact_copy'||edge.kind==='matching_content')&&(edge.left_id===image.id||edge.right_id===image.id)))||[];
  return <div className="provenance-lab">
    <header className="provenance-heading">
      <div><div className="eyebrow">EXAMINATION</div><h1>Provenance &amp; Source Attribution</h1>
        <p>Connect the files. Examine what changed. Export the evidence behind every conclusion.</p></div>
      {report&&<div className="provenance-actions">
        <button className="button primary" disabled={busy||!!working} onClick={generatePdf}><Printer size={15}/>Generate PDF report</button>
        <button className="button secondary" disabled={busy||!!working} onClick={exportReport}><Download size={15}/>Export JSON</button>
        <button className="button secondary" disabled={busy||!!working} onClick={downloadBundle}><Download size={15}/>Evidence package</button>
      </div>}
    </header>
    <section className="panel provenance-case" aria-label="Provenance case context">
      <label>Case ID<input value={caseId} maxLength={100} disabled={busy||!!working} onChange={event=>{setCaseId(event.target.value);setHistory([])}}/></label>
      <label>Case title<input value={caseTitle} maxLength={200} disabled={busy||!!working} onChange={event=>setCaseTitle(event.target.value)}/></label>
      <label>Analyst (self-declared)<input value={analyst} maxLength={100} disabled={busy||!!working} onChange={event=>setAnalyst(event.target.value)}/></label>
      <button className="button secondary" disabled={busy||!!working||!caseId} onClick={loadHistory}>Saved analyses</button>
    </section>
    {history.length>0&&<div className="provenance-history">{history.map(item=><button className="button secondary" key={item.id} disabled={busy||!!working} onClick={()=>restore(item.id)}>{item.id.slice(0,14)} · {new Date(item.created_at).toLocaleString()}</button>)}</div>}
    {!report&&lastAnalysis&&<p className="provenance-resume"><button className="button secondary" disabled={busy||!!working} onClick={()=>restore(lastAnalysis)}>Resume last saved analysis</button></p>}
    <section className="provenance-intake panel" aria-label="Image comparison intake">
      <input ref={input} type="file" accept=".jpg,.jpeg,.png,.webp,.heic,.heif,.wav,.mp3" multiple hidden
        disabled={busy||!!working} onChange={event=>{choose(Array.from(event.target.files||[]));event.target.value=''}}/>
      <button className="provenance-drop" disabled={busy||!!working} onClick={()=>input.current?.click()}
        onDragOver={event=>event.preventDefault()}
        onDrop={event=>{event.preventDefault();choose(Array.from(event.dataTransfer.files))}}>
        <Upload size={23}/><span><strong>{report?'Start a new comparison':images.length?'Choose another media set':'Choose media files to compare'}</strong>
          <small>2–12 files · JPEG, PNG, WebP, HEIC, WAV or MP3 · 15 MiB each, 60 MiB per batch</small></span><Plus size={19}/>
      </button>
      <button className="button primary" disabled={busy||!!working||images.length<2||!caseId.trim()||!analyst.trim()} onClick={analyze}>
        {busy?<Loader2 size={16} className="spin"/>:<Search size={16}/>}
        {busy?'Comparing files…':'Analyze relationships'}
      </button>
    </section>
    {working&&<p role="status" className="provenance-progress"><Loader2 size={16} className="spin"/>{working}…</p>}
    {packageAnchor&&<section className="panel provenance-verification" role="status"><h2>Evidence package ready</h2>
      <p>Keep this manifest SHA-256 outside the package, for example in your case handover record:</p><p className="mono provenance-hash">{packageAnchor}</p>
      <p>After extracting the ZIP, run <code>python3 verify.py --expected-manifest {packageAnchor}</code>. The package includes originals, PDF, JSON, activity and the offline verifier.</p>
    </section>}
    {error&&<p role="alert" className="provenance-error">{error}</p>}
    {!report&&images.length>0&&<section className="provenance-files" aria-label="Selected images">
      {images.map((item,index)=><div className={'provenance-file '+(activeImage===index?'active':'')} key={item.url}>
        <button onClick={()=>setActiveImage(index)} aria-pressed={activeImage===index}>
          {(item.file.type.startsWith('audio/')||/\.hei[cf]$/i.test(item.file.name))?<FileImage size={30}/>:<img src={item.url} alt=""/>}<span><strong>{item.file.name}</strong><small>{(item.file.size/1024/1024).toFixed(2)} MiB</small></span>
        </button>
        <button className="icon-button" disabled={busy||!!working} aria-label={'Remove '+item.file.name}
          onClick={()=>choose(images.filter((_,position)=>position!==index).map(image=>image.file))}><X size={14}/></button>
      </div>)}
    </section>}
    {!report&&!busy&&<section className="provenance-empty panel">
      <GitBranch size={34}/><h2>{images.length?'Ready to compare':'Follow the connections between files'}</h2>
      <p>Upload the original reference and related copies together. The comparison checks exact duplicates, shared image regions and recorded source information.</p>
      <p>Source identity and editing order depend on the evidence available in the files.</p>
    </section>}
    {busy&&<div role="status" className="provenance-progress"><Loader2 size={18} className="spin"/>Computing file hashes, reading metadata and matching image features.</div>}
    {report&&<>
      <section className="provenance-summary" aria-label="Examination summary">
        <div><strong>{report.images.length}</strong><span>Preserved files</span></div>
        <div><strong>{report.exact_duplicate_groups.length}</strong><span>Exact-copy groups</span></div>
        <div><strong>{report.relationships.filter(edge=>edge.kind==='matching_content').length}</strong><span>Supported visual relations</span></div>
        <div><strong>{unconnected.length}</strong><span>Files without a visual link</span></div>
      </section>
      <div className="provenance-actions provenance-add">
        <input ref={addInput} type="file" multiple hidden accept=".jpg,.jpeg,.png,.webp,.heic,.heif,.wav,.mp3" onChange={event=>{void extend(Array.from(event.target.files||[]));event.target.value=''}}/>
        <button className="button secondary" disabled={busy||!!working||report.images.length>=12} onClick={()=>addInput.current?.click()}><Plus size={15}/>Add files to this analysis</button>
        <span className="muted small">Changes create a new saved revision. Earlier analyses remain available.</span>
      </div>
      <section className="provenance-files" aria-label="Preserved files">
        {report.images.map((item,index)=><div key={item.id} className={'provenance-file '+(activeImage===index?'active':'')}>
          <button disabled={busy||!!working} onClick={()=>setActiveImage(index)} aria-pressed={activeImage===index}>
            {item.media_type==='audio'?<FileImage size={30}/>:<img src={urlFor(item)} alt="" loading="lazy"/>}
            <span><strong>{item.id} · {item.filename}</strong><small>{(item.size_bytes/1024/1024).toFixed(2)} MiB · {item.format}</small></span>
          </button>
        </div>)}
      </section>
      <div className="provenance-report-meta"><span>{report.case.id} · {report.images.length} files · {report.compared_pairs} pairs compared · {report.relationships.length} connections</span>
        <time dateTime={report.analyzed_at}>{new Date(report.analyzed_at).toLocaleString()}</time></div>
      {!report.visual_matching_available&&<p role="status" className="notice">Visual matching is unavailable on this backend. This report includes file hashes and metadata.</p>}
      <section className="panel provenance-integrity">
        <div><strong>Preserved originals and integrity anchor</strong><p>{report.integrity.storage}</p>
          <p className="mono provenance-hash">Report SHA-256 · {report.report_sha256}</p>
          <details><summary>Verify against an externally retained anchor</summary>
            <label className="provenance-field">Log anchor copied from an exported report
              <input value={retainedAnchor} maxLength={64} onChange={event=>setRetainedAnchor(event.target.value)} placeholder="Optional SHA-256 anchor"/>
            </label>
            <p>Without a supplied anchor, verification uses the anchor in this saved analysis.</p>
          </details></div>
        <div className="provenance-actions"><button className="button secondary" disabled={busy||!!working} onClick={verify}>Verify preserved originals and log</button>
          <button className="button secondary" disabled={busy||!!working} onClick={inspectAudit}>Provenance activity</button></div>
      </section>
      {report.exact_duplicate_groups.length>0&&<p className="notice">Exact duplicate groups · {report.exact_duplicate_groups.map(group=>group.join(' = ')).join(' / ')}</p>}
      {verification&&<section className="panel provenance-verification" role="status">
        <h2>Verification result</h2>
        {verification.supplied_file?<p>{verification.filename} · {verification.supplied_file.matches?'SHA-256 matches the recorded original':'SHA-256 differs from the recorded original'}</p>:<>
          <p>Preserved originals · {verification.all_originals_match?'all hashes match':'verification failure'}</p>
          <p>Provenance chain · {verification.chain_valid&&verification.anchor_matches?'consistent with the retained report anchor':'verification failure'}</p></>}
      </section>}
      {audit&&<section className="panel provenance-audit"><h2>Provenance activity</h2>
        <p>{audit.scope}</p><p>{audit.limitations}</p>
        {audit.entries.map((entry:any)=><details key={entry.sequence}><summary>{entry.sequence} · {entry.action} · {entry.actor} · {new Date(entry.timestamp).toLocaleString()}</summary>
          <pre>{JSON.stringify(entry,null,2)}</pre></details>)}
      </section>}
      <div className="provenance-workspace">
        <section className="panel provenance-relations">
          <div className="provenance-section-heading"><h2>Relationship map</h2><span className="muted small">Connections show shared content</span></div>
          <label className="provenance-field">Show connections<select value={filter} onChange={event=>{setFilter(event.target.value);setSelected(null);setShowDifference(false)}}>
            <option value="all">All evidence types</option>{Object.entries(connectionLabels).map(([kind,label])=><option key={kind} value={kind}>{label}</option>)}
          </select></label>
          <RelationshipGraph report={report} onSelect={selectPair} selected={selected} onFile={setActiveImage} filter={filter}/>
          <p className="provenance-map-help">Click a file to inspect its source details. Click a connection to compare the supporting evidence. The map does not infer editing order.</p>
          <div className="provenance-legend"><span><i/>Matching visual content</span><span><i className="exact"/>Exact bytes</span><span><i className="metadata"/>Agreeing metadata</span><span><i className="credentials"/>Credential record</span></div>
          <div className="provenance-connections" aria-label="Connections">
            {visibleRelationships.length===0?<p>No supported connections of this type found. This does not prove files are unrelated.</p>:visibleRelationships.map(edge=>
              <button key={edge.id} className={selected===edge.id?'active':''} onClick={()=>selectPair(edge.id)} aria-pressed={selected===edge.id}>
                {edge.kind==='exact_copy'?<Hash size={17}/>:<GitBranch size={17}/>}
                <span><strong>{edge.left_id} ↔ {edge.right_id}</strong><small>{report.images.find(item=>item.id===edge.left_id)?.filename} ↔ {report.images.find(item=>item.id===edge.right_id)?.filename}</small><small>{titleFor(edge)}</small></span>
                {edge.support&&<small>{edge.support.matched_features} aligned features</small>}
              </button>)}
          </div>
        </section>
        <aside className="panel provenance-source">
          <div className="provenance-section-heading"><h2>Recorded source</h2><FileImage size={17}/></div>
          {source&&<>
            <label className="provenance-field">Examine file<select disabled={busy||!!working} value={activeImage} onChange={event=>setActiveImage(+event.target.value)}>
              {report.images.map((item,index)=><option value={index} key={item.id}>{item.id} · {item.filename}</option>)}
            </select></label>
            <ImagePreview src={urlFor(source)} name={source.filename} mediaType={source.media_type}/>
            <p>{source.source_observation}</p>
            <p className="muted small">{source.metadata_status}</p>
            {source.metadata_flags.map(flag=><p className="notice" key={flag}>{flag}</p>)}
            <button className="button secondary" disabled={busy||!!working} onClick={()=>verifyInput.current?.click()}>Verify a local original</button>
            <input ref={verifyInput} type="file" hidden onChange={event=>{if(event.target.files?.[0])void verifyLocal(event.target.files[0]);event.target.value=''}}/>
            <dl><dt>File</dt><dd>{source.media_type==='image'?source.width+' × '+source.height+' · ':''}{source.format}</dd>
              {Object.entries(source.metadata).map(([key,value])=><div key={key}><dt>{key}</dt><dd>{value}</dd></div>)}
              <dt>SHA-256</dt><dd className="mono provenance-hash">{source.sha256}</dd>
            </dl>
            <div className="provenance-credentials"><strong>Content Credentials</strong><p>{source.content_credentials.observation}</p>
              <p>Signature · {source.content_credentials.signature||'unknown'}</p>
              <p>File binding · {source.content_credentials.content_binding||'unknown'}</p>
              <p>Signer trust · {source.content_credentials.signer_trust||'unknown'}</p>
              {(['signer','tools','actions','validation_status'] as const).map(key=>source.content_credentials[key]&&<details key={key}><summary>{key.replace('_',' ')}</summary><pre>{JSON.stringify(source.content_credentials[key],null,2)}</pre></details>)}
            </div>
            <section className="provenance-signals"><h3>Supporting detector signals</h3>
              <button className="button secondary" disabled={busy||!!working} onClick={runSignals}>Run supporting detectors</button>
              {source.detector_signals.length===0&&<p>No detector signals requested for this file.</p>}
              {source.detector_signals.map((signal:any)=><details key={signal.finding_id}><summary>{signal.method} · score {signal.score?.value?.toFixed(3)??'unavailable'}</summary>
                <p>{signal.method_version}</p><p>{signal.observation}</p>
                {signal.limitations.map((limit:string)=><p key={limit}>{limit}</p>)}</details>)}
            </section>
          </>}
        </aside>
      </div>
      {pair&&left&&right&&<section className="panel provenance-comparison">
        <div className="provenance-section-heading"><h2>{titleFor(pair)}</h2>
          {pair.support&&<label><input type="checkbox" checked={showRegions} onChange={event=>setShowRegions(event.target.checked)}/>Show matching feature regions</label>}
        </div>
        <p>{pair.explanation}</p>
        {pair.metadata_fields&&<div className="provenance-link-evidence">{Object.entries(pair.metadata_fields).map(([key,value])=><p key={key}>{key} agrees · {value}</p>)}</div>}
        {pair.manifest_labels&&<div className="provenance-link-evidence">{pair.manifest_labels.map(value=><p className="mono" key={value}>{value}</p>)}</div>}
        {pair.kind==='exact_copy'&&<div className="provenance-link-evidence"><p className="mono">Both SHA-256 values · {left.sha256}</p></div>}
        {pair.support&&<div className="provenance-link-evidence">
          <p>{pair.support.candidate_search} · dHash distance {pair.support.hash_distance}</p>
          <button className="button secondary" onClick={()=>setShowDifference(value=>!value)}>{showDifference?'Hide':'Show'} aligned difference overlay</button>
          {showDifference&&<figure><img className="provenance-difference" src={provenanceEndpoint(baseUrl,'/reports/'+report.analysis_id+'/relationships/'+pair.id+'/difference')} alt="Aligned image with residual pixel differences highlighted in red"/>
            <figcaption>Red marks residual differences in the aligned overlap. Compression, lighting and alignment can also produce these differences.</figcaption></figure>}
        </div>}
        <div className="provenance-compare-images">
          <figure><ImagePreview src={urlFor(left)} name={left.filename} mediaType={left.media_type} region={showRegions?pair.support?.left_region:undefined}/>
            <figcaption>{left.id} · {left.filename}</figcaption></figure>
          <figure><ImagePreview src={urlFor(right)} name={right.filename} mediaType={right.media_type} region={showRegions?pair.support?.right_region:undefined}/>
            <figcaption>{right.id} · {right.filename}</figcaption></figure>
        </div>
        {pair.support&&<p className="muted small">Boxes bound the aligned features. They show shared regions and do not locate an edit. Geometric agreement {(pair.support.geometric_inlier_ratio*100).toFixed(0)}% of candidate feature matches.</p>}
      </section>}
      <section className="panel provenance-review">
        <h2>Reviewer interpretations</h2>
        <p>Record your reasoning separately from machine observations. Notes are attributed to a self-declared reviewer and retained in immutable analysis revisions.</p>
        <label>Review scope<select value={reviewScope} onChange={event=>setReviewScope(event.target.value)} disabled={busy||!!working}>
          <option value="">Whole analysis</option>{report.images.map(item=><option key={item.id} value={item.id}>{item.id} · {item.filename}</option>)}
          {report.relationships.map(edge=><option key={edge.id} value={edge.id}>{edge.left_id} ↔ {edge.right_id} · {titleFor(edge)}</option>)}
        </select></label>
        <label>Interpretation<textarea value={reviewText} maxLength={4000} rows={4} disabled={busy||!!working} onChange={event=>setReviewText(event.target.value)} placeholder="Describe the evidence, your interpretation and any uncertainty."/></label>
        <button className="button secondary" disabled={!!working||!reviewText.trim()||!analyst.trim()} onClick={saveReview}>Save review as new revision</button>
        {report.review_notes.map((note,index)=><article key={index}><strong>{note.author} · {new Date(note.timestamp).toLocaleString()}</strong><p>Scope: {note.scope_id||'Whole analysis'} · Analysis: {note.analysis_id}</p><p className="provenance-note-text">{note.text}</p></article>)}
      </section>
      {unconnected.length>0&&<section className="panel provenance-unconnected"><h2>Files without a supported visual link</h2>
        <p>{unconnected.map(item=>item.id+' · '+item.filename).join('; ')}</p><p>No visual match was established within this set. Heavy edits, low texture or different content can explain this; it is not a verdict of authenticity or unrelatedness. Audio similarity is not evaluated.</p>
      </section>}
      <section className="panel provenance-report-scope"><h2>Report scope</h2>
        <p className="mono">{report.analysis_id}</p>
        <p>{report.integrity.limitations}</p>
        <ul>{report.limitations.map(limit=><li key={limit}>{limit}</li>)}</ul>
        <details><summary>Methods and versions</summary><pre>{JSON.stringify(report.methods,null,2)}</pre></details>
      </section>
    </>}
  </div>;
}
