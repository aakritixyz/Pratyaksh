import {z} from 'zod';
import {useState, type ReactNode} from 'react';
import {AlertCircle, ArrowRight, CheckCircle2, CircleHelp, CircleMinus} from 'lucide-react';
import type {Finding} from '../model';
import type {FaceAnalysis} from '../data/detectionScan';
import {faceNeedsReview} from '../data/scoreMeaning';
import './photoScanResult.css';

const sensitivitySchema = z.object({
  kind: z.literal('crop_occlusion_v1'),
  regions: z.array(z.object({region: z.string(), masked_score: z.number(), change: z.number()})).length(4),
});

function checkName(finding: Finding, faceId?: string) {
  if (finding.method === 'File inspection') return 'File and metadata check';
  if ((faceId && finding.finding_id === faceId) || /SBI|SegDeep|face.forgery/i.test(finding.method) ||
      finding.score?.positive_class === 'Face forgery') return 'Face check';
  if (finding.category === 'synthetic_media') return 'Whole-image AI check';
  return finding.method;
}

export function PhotoScanResult({findings, preview, faces, dimensions, format, size, onTechnical, children}: {
  findings: Finding[];
  preview?: string;
  faces?: FaceAnalysis;
  dimensions?: string;
  format?: string;
  size?: string;
  onTechnical?: () => void;
  children?: ReactNode;
}) {
  const [showBoxes, setShowBoxes] = useState(true);
  const checks = findings.filter(finding => finding.category === 'synthetic_media' || finding.category === 'tampering');
  const synthetic = checks.filter(finding => finding.category === 'synthetic_media');
  const noFace = (finding: Finding) => ['completed', 'not_applicable'].includes(finding.execution_status) && checkName(finding, faces?.finding_id) === 'Face check' &&
    (/No face was detected/i.test(finding.observation) || (faces && finding.finding_id === faces.finding_id && faces.face_count === 0));
  const completed = checks.filter(finding => finding.execution_status === 'completed' && !noFace(finding));
  const detectorResults = completed.filter(finding => finding.category === 'synthetic_media');
  const imageFlagged = detectorResults.some(finding => finding.score?.positive_class === 'Deepfake' && finding.result === 'indicators_detected');
  const faceFlagged = detectorResults.some(finding => finding.score?.positive_class === 'Face forgery' && finding.result === 'indicators_detected');
  const faceReview = detectorResults.some(faceNeedsReview);
  const flagged = imageFlagged || faceFlagged || faceReview;
  const partial = completed.length < checks.length;
  const clear = synthetic.length > 0 && synthetic.every(finding => completed.includes(finding) && finding.result === 'no_indicators_detected');
  const status = partial ? 'Scan incomplete' : flagged ? 'Signal detected' : clear ? 'No signal found' : 'Inconclusive';
  const Icon = partial ? AlertCircle : flagged ? AlertCircle : clear ? CheckCircle2 : CircleHelp;
  const title = checks.length === 0 ? 'No image assessment available'
    : imageFlagged && (faceFlagged || faceReview) ? 'AI-generation and face-editing signals detected'
    : imageFlagged ? 'AI-generation signal detected'
    : faceFlagged || faceReview ? 'Possible face editing: review needed'
    : clear ? 'No strong AI or face-editing signals'
    : checks.some(finding => ['queued', 'running'].includes(finding.execution_status)) ? 'Checking this image…'
    : partial ? 'The scan could not complete'
    : 'We could not tell from this image';
  const coverage = completed.length + ' of ' + checks.length;
  const caution = partial || flagged;
  const band = flagged ? 'Elevated signal' : clear ? 'Below review cutoff' : 'Undetermined';
  const sensitivity = sensitivitySchema.safeParse(detectorResults.find(finding => finding.score?.positive_class === 'Deepfake')?.details);
  const fileFacts = [dimensions, format, size].filter(Boolean).join(' · ');
  const summary = checks.length === 0 ? 'Run a scan to check this image.'
    : imageFlagged && (faceFlagged || faceReview)
    ? 'The image and face checks both raised signals worth reviewing.'
    : imageFlagged ? 'The whole-image check picked up patterns associated with AI-generated images.'
    : faceFlagged || faceReview ? 'The face check flagged a possible edit. The score cannot confirm a swap.'
    : clear ? 'The completed detector checks returned no strong signal. Some generated or edited images can be missed.'
    : partial ? 'Review the checklist to see what ran and what still needs attention.'
    : 'The available detector results leave the image’s origin uncertain.';

  return <section className={'photo-scan-result' + (caution ? ' photo-scan-result--caution' : '')} aria-label="Image scan result">
    <div className="photo-scan-result__top"><span className="photo-scan-result__label">Image scan result</span><span className="photo-scan-result__chip"><Icon size={15} aria-hidden="true"/>{status}</span></div>
    <h3>{title}{flagged && partial && ' · partial scan'}</h3>
    <p>{summary}</p>
    <dl className="photo-scan-result__facts">
      <div><dt>Score band</dt><dd>{band}</dd></div>
      <div><dt>Checks completed</dt><dd>{coverage}</dd></div>
      <div><dt>Reliability</dt><dd>{partial ? 'Limited coverage' : 'Unverified for this file'}</dd></div>
      <div><dt>File</dt><dd>{fileFacts || 'Details unavailable'}</dd></div>
    </dl>
    <div className={'photo-scan-result__evidence' + (preview ? ' has-preview' : '')}>
      {preview && <figure>
        <div className="photo-scan-result__thumbnail">
          <img src={preview} alt="Scanned evidence"/>
          {showBoxes && faces && faces.face_count > 0 && <svg aria-label="Detected faces" role="img" viewBox={`0 0 ${faces.width} ${faces.height}`} preserveAspectRatio="none">
            {faces.faces.map(({bbox_xyxy: [x,y,right,bottom]}, index) => <rect key={index} x={x} y={y} width={right-x} height={bottom-y} vectorEffect="non-scaling-stroke"/>)}
          </svg>}
        </div>
        {faces && faces.face_count > 0 && <label><input type="checkbox" checked={showBoxes} onChange={event => setShowBoxes(event.target.checked)}/> Show face boxes</label>}
        <figcaption>{faces && faces.face_count > 0 ? 'Boxes mark detected faces.' : 'Whole-image scan preview.'}</figcaption>
      </figure>}
      <div>
        <h4>{coverage} checks completed</h4>
        <ul className="photo-scan-result__checks">
          {checks.map(finding => {
            const done = completed.includes(finding);
            const skipped = noFace(finding) || finding.execution_status === 'not_applicable';
            const running = finding.execution_status === 'running' || finding.execution_status === 'queued';
            const CheckIcon = done ? CheckCircle2 : skipped ? CircleMinus : AlertCircle;
            const state = done ? 'Done' : running ? 'Pending' : skipped ? 'Not run'
              : finding.execution_status === 'failed' ? 'Failed' : 'Unavailable';
            return <li key={finding.finding_id}><CheckIcon size={17} aria-hidden="true"/><span>
              <strong>{checkName(finding, faces?.finding_id)}</strong> <span>· {state}</span>
              {!done && !running && <small>{noFace(finding) ? 'No face detected' : finding.error?.message || finding.observation}</small>}
            </span></li>;
          })}
        </ul>
      </div>
    </div>
    {sensitivity.success && <details>
      <summary>What influenced the image score?</summary>
      <p>We covered one quarter of the central crop at a time and ran the same detector again. A drop shows that the visible detail in that quarter supported the original score. This test cannot locate an edit.</p>
      <table><thead><tr><th>Area covered</th><th>New score</th><th>Change</th></tr></thead>
        <tbody>{sensitivity.data.regions.map(region => <tr key={region.region}><td>{region.region}</td><td>{region.masked_score.toFixed(3)}</td><td>{region.change > 0 ? '+' : ''}{region.change.toFixed(3)}</td></tr>)}</tbody>
      </table>
    </details>}
    {children}
    <p className="photo-scan-result__hint">Scores are model signals, not percentages of AI content. Validation is limited to the evaluated benchmarks.</p>
    {onTechnical && <button className="button secondary" type="button" onClick={onTechnical}>View technical findings <ArrowRight size={15}/></button>}
  </section>;
}
