import type {Finding} from '../model';

export function PhotoScanResult({findings}: {findings: Finding[]}) {
  const image = findings.find(finding => finding.score?.positive_class === 'Deepfake');
  const face = findings.find(finding => finding.score?.positive_class === 'Face forgery');
  const imageFlagged = image?.result === 'indicators_detected';
  const faceReview = face?.location?.kind === 'region';
  const incomplete = findings.some(finding => finding.category === 'synthetic_media' &&
    ['failed', 'unsupported'].includes(finding.execution_status));

  return <div role="status">
    <p><strong>{imageFlagged ? 'AI-generation signal detected' : faceReview ? 'Face review suggested' : 'Inconclusive'}</strong></p>
    {image?.result === 'indicators_detected' && <p>
      The photo shows signs of AI generation. Image score <strong>{image.score?.value?.toFixed(3)}</strong> / 1.
    </p>}
    {faceReview && <p>
      Possible face manipulation{face?.location?.label ? ' in '+face.location.label.toLowerCase() : ''}.
      {' '}Face score <strong>{face?.score?.value?.toFixed(3)}</strong> / 1. This pilot check can also flag genuine faces.
    </p>}
    {!imageFlagged && !faceReview && <p>The scan could not determine how the photo was created or whether a face was manipulated.</p>}
    {incomplete && <p>Some checks could not run. Open Technical findings for details.</p>}
  </div>;
}
