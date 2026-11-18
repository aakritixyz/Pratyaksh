import type {Finding} from '../model';
import './photoScanResult.css';
import {faceNeedsReview} from '../data/scoreMeaning';

export function PhotoScanResult({findings}: {findings: Finding[]}) {
  const checks = findings.filter(finding => finding.category === 'synthetic_media');
  const completed = checks.filter(finding => finding.execution_status === 'completed');
  const imageFlagged = completed.some(finding => finding.score?.positive_class === 'Deepfake' && finding.result === 'indicators_detected');
  const faceFlagged = completed.some(finding => finding.score?.positive_class === 'Face forgery' && finding.result === 'indicators_detected');
  const flagged = imageFlagged || faceFlagged;
  const faceReview = completed.some(faceNeedsReview);
  const allClear = checks.length > 0 && checks.every(finding => finding.execution_status === 'completed' && finding.result === 'no_indicators_detected');
  const pending = checks.some(finding => ['queued', 'running'].includes(finding.execution_status));
  const missing = checks.some(finding => finding.execution_status !== 'completed');
  const title = flagged ? 'Signs of AI generation or face editing found'
    : faceReview ? 'Possible face editing: review needed'
    : allClear ? 'No strong AI or face-editing signs found'
    : pending ? 'Checking this image…'
    : completed.length ? 'We could not tell from this image'
    : 'No image assessment available';

  return <div className={`photo-scan-result ${flagged || faceReview ? 'photo-scan-result--flagged' : allClear ? 'photo-scan-result--clear' : ''}`} role="status">
    <span className="photo-scan-result__label">Image scan result</span>
    <h3>{title}</h3>
    {flagged ? <p>{imageFlagged && faceFlagged
      ? 'Both the overall image check and the face check found signals worth reviewing.'
      : imageFlagged ? 'The overall image check found patterns associated with AI-generated pictures.'
      : 'The face check found patterns associated with an edited or swapped face.'} This is a model assessment, not proof.</p>
      : faceReview ? <p>The face check crossed its experimental review cutoff. This suggests possible face editing, but it cannot confirm a swap or tell whether the whole picture was AI-generated. Review the highlighted face.</p>
      : allClear ? <p>The completed checks did not flag this image. This does not prove it is genuine; some generated or edited images can be missed.</p>
      : pending ? <p>The result will appear when the checks finish.</p>
      : completed.length ? <p>The available checks do not support a clear answer. Do not treat this result as confirmation that the image is real or fake.</p>
      : <p>{checks.length ? 'The checks could not produce a usable assessment. Try again or inspect the technical findings.' : 'Run a scan to check this image.'}</p>}
    {flagged && missing && <p>Some checks are incomplete or unavailable.</p>}
    <p className="photo-scan-result__hint">Technical findings below show the individual scores, methods and limits.</p>
  </div>;
}
