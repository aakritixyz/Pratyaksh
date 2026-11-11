import type {DetectionScan} from '../../data/detectionScan';
import {useState, type ReactNode} from 'react';
import {FileText, Play, ShieldCheck} from 'lucide-react';
import {classification, tone, type Channel, type Evidence, type Finding} from '../../model';
import './detection.css';

const layers = [
  {id:'pixel', title:'Pixel analysis', channels:['synthetic_media']},
  {id:'voice', title:'Voice analysis', channels:['synthetic_media']},
  {id:'forensic', title:'Forensic analysis', channels:['tampering','integrity','provenance']},
  {id:'summary', title:'Report summary', channels:[]},
] as const;

type Props = {
  evidence: Evidence;
  findings: Finding[];
  onReport: () => void;
  onRun: () => void;
  onVerify?: () => void;
  verifying: boolean;
  scanning: boolean;
  scan?: DetectionScan;
  scanError?: string;
  onAttachSample?: () => void;
  renderFindings: (findings: Finding[], channels: readonly Channel[]) => ReactNode;
};

function findingsFor(layer: typeof layers[number]['id'], evidence: Evidence, findings: Finding[]) {
  if (layer === 'forensic') return findings.filter(finding => finding.category !== 'synthetic_media');
  if (layer === 'summary') return findings;
  const synthesis = findings.filter(finding => finding.category === 'synthetic_media');
  if (evidence.type === 'audio') return layer === 'voice' ? synthesis : [];
  if (evidence.type === 'image') return layer === 'pixel' ? synthesis : [];
  return synthesis.filter(finding => {
    const method = finding.method.toLowerCase();
    if (/audio|voice|speech|aasist/.test(method)) return layer === 'voice';
    return layer === 'pixel';
  });
}

export function DetectionWorkspace({evidence, findings, onReport, onRun, onVerify, verifying, onAttachSample, renderFindings, scanning, scan, scanError}: Props) {
  const [active, setActive] = useState<typeof layers[number]['id']>(evidence.type === 'audio' ? 'voice' : 'pixel');
  const layer = layers.find(item => item.id === active)!;
  const results = findingsFor(active, evidence, findings);
  return <>
    <aside className="detection-file" aria-label="File and analysis details">
      <div className="detection-heading"><h2>Evidence details</h2>
        <span className="badge">{evidence.fixture?'Sample evidence':findings.length?'Findings available':'Awaiting analysis'}</span>
      </div>
      <dl className="detection-properties">
        <div><dt>Evidence ID</dt><dd className="mono">{evidence.id}</dd></div>
        <div><dt>File name</dt><dd>{evidence.name}</dd></div>
        <div><dt>Media type</dt><dd>{evidence.mime || evidence.type}</dd></div>
        <div><dt>Size</dt><dd>{evidence.size}</dd></div>
        <div><dt>Received</dt><dd>{evidence.received}</dd></div>
        <div><dt>SHA-256</dt><dd className="mono">{evidence.hash || 'Unavailable'}</dd></div>
      </dl>
      <div className="detection-actions">
        <button className="button primary" onClick={onRun} disabled={scanning||evidence.type==='video'||evidence.fixture||!evidence.source}><Play size={14}/>{scanning?'Running checks…':'Request analysis'}</button>
        <button className="button secondary" onClick={onReport}><FileText size={14}/>Open case reports</button>
        {onVerify && <button className="button secondary" disabled={verifying} onClick={onVerify}><ShieldCheck size={14}/>Verify stored SHA-256</button>}
        {onAttachSample && <button className="button secondary" onClick={onAttachSample}>Attach sample finding</button>}
      </div>
      {scanError&&<p role="alert">{scanError}</p>}
      {scan&&<div className="notice" role="status"><div><strong>{scan.summary.result === 'inconclusive' ? 'Inconclusive' : 'Unavailable'} · {scan.summary.completed_checks}/{scan.summary.total_checks} checks completed</strong><p>{scan.summary.reason}</p></div></div>}
      {evidence.verification && <p role="status">Stored file check: {evidence.verification.status}</p>}
    </aside>
    <section className="detection-results" aria-label="Analysis results">
      <div className="detection-tabs" aria-label="Analysis views">
        {layers.map(item=><button key={item.id} aria-pressed={active===item.id} onClick={()=>setActive(item.id)}>{item.title}</button>)}
      </div>
      {active === 'summary' ? <div className="detection-summary">
        <h2>Findings for this evidence</h2>
        {results.length ? <ul>{results.map(finding=><li key={finding.finding_id}>
          <div><strong>{finding.method}</strong><p>{finding.observation}</p></div>
          <span className={'badge '+tone(finding)}>{classification(finding)}</span>
        </li>)}</ul> : <p>No findings are available for this evidence.</p>}
        <button className="button secondary" onClick={onReport}><FileText size={14}/>Prepare report</button>
      </div> : results.length ? renderFindings(results, layer.channels) : <div className="detection-summary">
        <h2>{layer.title}</h2><p>No results are available for this layer.</p>
      </div>}
    </section>
  </>;
}
