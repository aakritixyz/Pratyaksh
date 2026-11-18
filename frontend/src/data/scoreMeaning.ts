import type {Finding} from '../model';

const segdeepVersion = 'pratyaksh-segdeep-20261117';
const segdeepCutoff = 0.6000718352860323;

const pilotCutoffs: Record<string, number> = {
  'pratyaksh-two-blocks-20261111-232032': 0.03699474409222603,
  'pratyaksh-still-images-backbone-20261112': 0.5533131957054138,
};

// A pilot cutoff is a review trigger, not a validated authenticity verdict.
export function faceNeedsReview(finding: Finding): boolean {
  if (finding.category !== 'synthetic_media' || finding.execution_status !== 'completed'
      || finding.score?.positive_class !== 'Face forgery' || finding.score.value == null) return false;
  const cutoff = finding.method_version === segdeepVersion ? segdeepCutoff : pilotCutoffs[finding.method_version];
  return cutoff !== undefined && finding.score.value >= cutoff;
}

export function faceScoreMeaning(score: number, modelVersion?: string) {
  if (modelVersion === segdeepVersion) {
    return score >= segdeepCutoff
      ? 'Face-swap signal detected. Review this face.'
      : 'No strong face-swap signal. A swap can still be missed.';
  }
  const cutoff = modelVersion ? pilotCutoffs[modelVersion] : undefined;
  if (cutoff !== undefined) {
    return score >= cutoff
      ? 'Above the pilot cutoff. This face is worth reviewing for a possible swap.'
      : 'Below the pilot cutoff. The model found little sign of a face swap.';
  }
  return 'Higher scores mean the model saw stronger signs of a face swap. This model has no live cutoff.';
}

export function scoreMeaning(finding: Finding) {
  if (finding.score?.value == null) return 'This check produced no model score.';
  const {value, positive_class: target} = finding.score;
  if (target === 'Face forgery') {
    const scope = 'This is the highest score across the faces checked.';
    if (finding.method_version === segdeepVersion) {
      return value >= segdeepCutoff
        ? 'Face-swap signal detected in at least one face. Review the highlighted face.'
        : 'No strong face-swap signal in the faces checked. A swap can still be missed.';
    }
    const cutoff = pilotCutoffs[finding.method_version];
    if (cutoff === undefined) {
      return faceScoreMeaning(value) + ' ' + scope;
    }
    const comparison = value >= cutoff
      ? 'At least one face crossed the pilot cutoff and is worth reviewing.'
      : 'None of the faces crossed the pilot cutoff.';
    return comparison + ' ' + scope;
  }
  const direction = value < 0.5 ? 'closer to 0' : value > 0.5 ? 'closer to 1' : 'at the midpoint';
  if (target === 'Deepfake') {
    if (finding.result === 'indicators_detected') return 'This check crossed its review cutoff for AI-generation signals. The score is not a percentage of AI content.';
    if (finding.result === 'no_indicators_detected') return 'This check did not cross its review cutoff. An AI-generated image can still be missed.';
    return 'This score is ' + direction + '. Higher scores mean the model saw stronger signs that the overall image was AI-generated.';
  }
  if (target === 'Spoofed speech') {
    return 'This score is ' + direction + '. Higher scores mean the model saw stronger signs of synthetic or spoofed speech.';
  }
  return finding.score.interpretation;
}

export function videoFrameScoreMeaning(score: number) {
  const direction = score < 0.5 ? 'closer to 0' : score > 0.5 ? 'closer to 1' : 'at the midpoint';
  return 'The score is '+direction+'. Higher scores indicate a stronger AI-image signal in the sampled frame.';
}
