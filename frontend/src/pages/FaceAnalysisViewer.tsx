import {translate} from '../i18n';
import {useState} from 'react';
import {faceScoreMeaning} from '../data/scoreMeaning';
import type {FaceAnalysis} from '../data/detectionScan';

export function FaceAnalysisViewer({src,analysis,modelVersion}: {src: string; analysis: FaceAnalysis; modelVersion?: string}) {
  const [selected,setSelected] = useState<number|null>(null);
  const [showBoxes,setShowBoxes] = useState(true);
  return <div className="face-analysis">
    <div className="face-analysis-controls">
      <strong>{analysis.face_count} {translate("face")}{analysis.face_count===1?'':'s'} {translate("examined")}</strong>
      <label><input type="checkbox" checked={showBoxes} onChange={event=>setShowBoxes(event.target.checked)}/>{translate("Show face boxes")}</label>
    </div>
    {analysis.model_id && <p><strong>Active face model</strong> {analysis.model_id}
      <br/><small>{analysis.model_version ?? modelVersion}</small></p>}
    {analysis.screening_policy && <p>
      Research pilot · face cutoff {analysis.screening_policy.threshold.toFixed(4)}.
      Each face is compared separately. File authenticity remains under review.
    </p>}
    <div className="face-analysis-image">
      <img src={src} alt={translate("Evidence with SBI face analysis")}/>
      {showBoxes && <svg viewBox={'0 0 '+analysis.width+' '+analysis.height} preserveAspectRatio="none" aria-label={translate("Examined face regions")}>
        {analysis.faces.map((face,index)=>{
          const [left,top,right,bottom]=face.bbox_xyxy;
          const flagged = analysis.screening_policy != null &&
            face.face_forgery_score >= analysis.screening_policy.threshold;
          return <g key={index} className={selected===index?'selected':''} data-pilot-flag={flagged}>
            <rect x={left} y={top} width={right-left} height={bottom-top} vectorEffect="non-scaling-stroke"/>
            <text x={left+3} y={top+Math.max(14,analysis.width/55)} fontSize={Math.max(12,analysis.width/60)}
              strokeWidth={Math.max(1,analysis.width/1000)} paintOrder="stroke">
              {translate("Face")} {index+1} · {flagged?'Review · ':''}{face.face_forgery_score.toFixed(3)}
            </text>
          </g>;
        })}
      </svg>}
    </div>
    {!analysis.faces.length ? <p>{translate("No face was detected. SBI produced no face score.")}</p> : <>
      <div className="face-analysis-list" aria-label={translate("Per-face SBI scores")}>
        {analysis.faces.map((face,index)=><button key={index} type="button" aria-pressed={selected===index}
          onClick={()=>setSelected(selected===index?null:index)}>
          <strong>{translate("Face")} {index+1}</strong>
          <span>{translate("SBI raw score")} {face.face_forgery_score.toFixed(3)}</span>
          <span>{faceScoreMeaning(face.face_forgery_score,analysis.screening_policy?.threshold)}</span>
        </button>)}
      </div>
      <p>{translate("A low score can miss an edited face. These scores cannot tell you what percentage of a face is AI-generated.")}</p>
    </>}
    {analysis.faces_truncated && <p role="status">{translate("Only the eight largest detected faces were examined.")}</p>}
  </div>;
}
