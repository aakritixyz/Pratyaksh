import type {Finding} from '../model';

export function faceScoreMeaning(score: number, cutoff?: number) {
  if (cutoff !== undefined) {
    return score >= cutoff
      ? 'Pilot flag — review this face for possible manipulation. Its score crossed the development cutoff.'
      : 'Below the pilot cutoff — this check found a weaker manipulation signal in this face.';
  }
  return 'Higher scores mean stronger signs of face manipulation. A decision cutoff is unavailable for this checkpoint.';
}

export function scoreMeaning(finding: Finding) {
  if (finding.score?.value == null) return 'This check produced no model score.';
  const {value, positive_class: target} = finding.score;
  if (target === 'Face forgery') {
    const scope = 'This is the highest score across the faces checked.';
    return 'The strongest face signal is shown here. Open the face cards for the checkpoint and any pilot cutoff. ' + scope;
  }
  const direction = value < 0.5 ? 'closer to 0' : value > 0.5 ? 'closer to 1' : 'at the midpoint';
  if (target === 'Deepfake') {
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
