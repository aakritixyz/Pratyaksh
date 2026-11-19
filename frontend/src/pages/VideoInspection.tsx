import {translate,useFormatters} from '../i18n';
import {useEffect, useId, useRef, useState} from 'react';
import {AlertCircle, ArrowRight, CheckCircle2, CircleHelp, FolderOpen, ScanSearch} from 'lucide-react';
import {scanLocalVideo,type VideoDetectionScan} from '../data/detectionScan';
import {videoFrameScoreMeaning} from '../data/scoreMeaning';
import './photoScanResult.css';
import './face-score-stability.css';

const videoFilters = [
  ['Overview', ['Visual Inspection']],
  ['File Analysis', ['Advanced File Info']],
  ['Camera Identification', ['Create PRNU CRP', 'PRNU Source Identification']],
  ['Compression Analysis', ['VPF', 'Macroblocks', 'Motion Vectors']],
  ['Continuity Analysis', ['Channels', 'Block Difference', 'PRNU Tampering']],
] as const;

type VideoFilter = typeof videoFilters[number][1][number];
const channels = ['RGB', 'Red', 'Green', 'Blue', 'Luma'] as const;
type Channel = typeof channels[number];
type View = {shadows: number; midtones: number; highlights: number; channel: Channel};
type Sample = {time: number; rgb: [number, number, number]};
type Bookmark = {id: string; name: string; time: number; filter: VideoFilter; view: View};
const defaultView: View = {shadows:0, midtones:128, highlights:255, channel:'RGB'};
const colors = ['#b84b56', '#398064', '#477bc0'];
const channelWeights = {Red:[1,0,0], Green:[0,1,0], Blue:[0,0,1], Luma:[.2126,.7152,.0722]};


function timecode(seconds: number) {
  const whole = Math.floor(seconds);
  const minutes = Math.floor(whole / 60);
  return minutes + ':' + String(whole % 60).padStart(2,'0');
}

export function VideoInspection({file,active,baseUrl}: {file: File | null; active: boolean; baseUrl: string}) {
  const {formatNumber}=useFormatters();
  const video = useRef<HTMLVideoElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const filterId = useId();
  const technical = useRef<HTMLDetailsElement>(null);
  const [showBoxes, setShowBoxes] = useState(true);
  const [url,setUrl] = useState('');
  const [filter,setFilter] = useState<VideoFilter>('Visual Inspection');
  const [view,setView] = useState(defaultView);
  const [applied,setApplied] = useState(defaultView);
  const [info,setInfo] = useState({width:0,height:0,duration:0});
  const [time,setTime] = useState(0);
  const [samples,setSamples] = useState<Sample[]>([]);
  const [bookmarks,setBookmarks] = useState<Bookmark[]>([]);
  const [note,setNote] = useState('');
  const [error,setError] = useState('');

  const scanController = useRef<AbortController|null>(null);
  const [scan,setScan] = useState<VideoDetectionScan|null>(null);
  const [scanError,setScanError] = useState('');
  const [scanning,setScanning] = useState(false);

  useEffect(()=>()=>scanController.current?.abort(),[]);

  async function runVideoScan() {
    if (!file || !baseUrl || scanController.current) return;
    const controller = new AbortController();
    scanController.current = controller;
    setScanning(true);
    setScanError('');
    setScan(null);
    try {
      const result = await scanLocalVideo(baseUrl,file,controller.signal);
      if (!controller.signal.aborted) setScan(result);
    } catch (error) {
      if (!controller.signal.aborted) setScanError(error instanceof Error?error.message:'The video scan failed.');
    } finally {
      if (!controller.signal.aborted) setScanning(false);
      scanController.current = null;
    }
  }

  useEffect(()=>{
    if (!file) return;
    const objectUrl = URL.createObjectURL(file);
    setUrl(objectUrl);
    return ()=>URL.revokeObjectURL(objectUrl);
  },[file]);

  useEffect(()=>{ if (!active) video.current?.pause(); },[active]);

  function recordFrame() {
    const source = video.current;
    if (!source || source.readyState < 2) return;
    setTime(source.currentTime);
    const context = canvas.current?.getContext('2d',{willReadFrequently:true});
    if (!context) return;
    context.drawImage(source,0,0,48,27);
    const pixels = context.getImageData(0,0,48,27).data;
    const rgb: Sample['rgb'] = [0,0,0];
    for (let at = 0; at < pixels.length; at += 4) {
      rgb[0] += pixels[at];
      rgb[1] += pixels[at + 1];
      rgb[2] += pixels[at + 2];
    }
    for (let i = 0; i < rgb.length; i++) rgb[i] /= pixels.length / 4;
    const bucket = Math.floor(source.currentTime * 2) / 2;
    setSamples(previous=>[...previous.filter(sample=>sample.time!==bucket), {time:bucket,rgb}]
      .slice(-480).sort((a,b)=>a.time-b.time));
  }

  function seek(seconds: number) {
    if (video.current && info.duration > 0) video.current.currentTime = Math.min(info.duration,Math.max(0,seconds));
  }

  const levels = [view.shadows / 255, view.midtones===128 ? .5 : view.midtones / 255, view.highlights / 255].join(' ');
  const weights = view.channel==='RGB' ? null : channelWeights[view.channel].join(' ') + ' 0 0';
  const x = (seconds: number) => 14 + 472 * seconds / (info.duration || 1);
  const ready = Boolean(info.width) && !error;
  const rows = [
    ['Video file',file?.name||'—'],
    ['Reported media type',file?.type||'—'],
    ['Input resolution',info.width ? info.width + ' × ' + info.height : '—'],
    ['Duration',info.duration ? timecode(info.duration) : '—'],
    ['Current position',ready ? time.toFixed(2) + ' s' : '—'],
    ['File size',file ? formatNumber(file.size) + ' bytes' : '—'],
  ];

  return <div className="detection-desktop video-inspection">
    <aside className="detection-rail">
      <h2 className="detection-pane-title">{translate("Filters")}</h2>
      <div className="detection-filter-tree" aria-label={translate("Video filters")}>
        {videoFilters.map(([group,items])=><details open key={group}>
          <summary>{translate(group)}</summary>
          {items.map(item=><button key={item} type="button" aria-pressed={filter===item} onClick={()=>setFilter(item)}>{translate(item)}</button>)}
        </details>)}
      </div>
      <h2 className="detection-pane-title">{translate("Project bookmarks")}</h2>
      <div className="detection-project">
        <div className="detection-bookmark-list">
          {bookmarks.map(bookmark=><div className="video-bookmark" key={bookmark.id}>
            <button type="button" onClick={()=>{
              setFilter(bookmark.filter); setView(bookmark.view); setApplied(bookmark.view); seek(bookmark.time);
            }}>{timecode(bookmark.time)} · {bookmark.name}</button>
            <button type="button" aria-label={'Delete '+bookmark.name} onClick={()=>setBookmarks(items=>items.filter(item=>item.id!==bookmark.id))}>×</button>
          </div>)}
        </div>
        <label className="detection-note">{translate("Bookmark note")}
          <textarea rows={2} maxLength={200} value={note} disabled={!ready} onChange={event=>setNote(event.target.value)}/>
        </label>
        <div className="detection-bookmark-actions">
          <button type="button" className="button secondary" disabled={!ready} onClick={()=>{
            setBookmarks(items=>[...items,{id:crypto.randomUUID(),name:note.trim()||filter,time:video.current?.currentTime??0,filter,view}]);
            setNote('');
          }}>{translate("Save bookmark")}</button>
        </div>
        <p>{translate("Bookmarks are kept while this clip is open.")}</p>
      </div>
    </aside>

    <section className="detection-center" aria-label={translate("Video player")}>
      <h2 className="detection-pane-title">{translate("Player / Viewer")}</h2>
      <div className="detection-stage video-stage">
        {!file ? <div className="detection-stage-empty"><FolderOpen size={30}/><strong>{translate("No video loaded")}</strong><p>{translate("Open a local video to start playback.")}</p></div> :
          <video ref={video} src={url||undefined} controls playsInline preload="metadata"
            aria-label={translate("Evidence video")} style={{filter:'url(#'+filterId+')'}}
            onLoadedMetadata={event=>{
              const source = event.currentTarget;
              setInfo({width:source.videoWidth,height:source.videoHeight,duration:Number.isFinite(source.duration)?source.duration:0});
              setError('');
            }}
            onLoadedData={recordFrame} onTimeUpdate={recordFrame} onSeeked={recordFrame}
            onError={()=>setError('This video could not be played. Try an MP4 or WebM encoded with a codec supported by your browser.')}/>}
        <canvas ref={canvas} width={48} height={27} hidden/>
        <svg className="video-filter-definition" aria-hidden="true">
          <defs><filter id={filterId} colorInterpolationFilters="sRGB">
            {weights && <feColorMatrix type="matrix" values={weights+' '+weights+' '+weights+' 0 0 0 1 0'}/>}
            <feComponentTransfer>
              <feFuncR type="table" tableValues={levels}/>
              <feFuncG type="table" tableValues={levels}/>
              <feFuncB type="table" tableValues={levels}/>
            </feComponentTransfer>
          </filter></defs>
        </svg>
      </div>
      {error && <p className="notice" role="alert">{error}</p>}
      <div className="detection-view-status"><span>{timecode(time)} / {timecode(info.duration)}</span><span>{rows[2][1]}</span></div>
      <section className="video-scan" aria-label={translate("Video detection results")}>
        <h2 className="detection-pane-title">{translate("Synthetic media scan")}</h2>
        <div className="detection-parameter-body">
          {scanning ? <p role="status">Scoring video frames and checking whether the LSTM can examine the opening sequence…</p> :
            scanError ? <p className="notice" role="alert">{scanError}</p> :
            scan ? (() => {
              const temporal = scan.temporal;
              const temporalDone = temporal?.status === 'completed';
              const flagged = temporalDone && temporal.screening_label === 'review_recommended';
              const partial = scan.samples.length < scan.sampling.requested_samples || !temporalDone;
              const status = partial ? 'Scan incomplete' : flagged ? 'Signal detected' : 'Inconclusive';
              const StatusIcon = partial || flagged ? AlertCircle : CircleHelp;
              const comparison = scan.frame_comparison;
              const original = comparison?.versions[0]?.score ?? null;
              const strongest = comparison?.versions[0];
              const boxes = comparison?.face_analysis;
              const score = (value: number) => formatNumber(value, {minimumFractionDigits: 3, maximumFractionDigits: 3});

              return <section className={'photo-scan-result' + (partial || flagged ? ' photo-scan-result--caution' : '')} aria-label="Video scan result">
                <div className="photo-scan-result__top"><span className="photo-scan-result__label">Video scan result</span>
                  <span className="photo-scan-result__chip"><StatusIcon size={15} aria-hidden="true"/>{status}</span>
                </div>
                <h3>{flagged ? 'Face sequence flagged for review' : 'Sampled frames assessed'}{partial && ' · partial scan'}</h3>
                <p>{flagged ? 'The LSTM flagged the opening face sequence. Review the marked time window.' :
                  'The frame scores show where the image detector picked up its strongest signal. A whole-video conclusion remains inconclusive.'}</p>
                <dl className="photo-scan-result__facts">
                  <div><dt>Frames scored</dt><dd>{scan.samples.length} of {scan.sampling.requested_samples}</dd></div>
                  <div><dt>Peak frame signal</dt><dd>{score(scan.aggregation.maximum_score)}</dd></div>
                  <div><dt>Face sequence</dt><dd>{temporalDone ? (temporal.screening_label ? 'Assessed' : 'Research only') : 'Not scored'}</dd></div>
                  <div><dt>Clip duration</dt><dd>{info.duration ? timecode(info.duration) : scan.video ? timecode(scan.video.duration_ms / 1000) : 'Unavailable'}</dd></div>
                </dl>
                <div className={'photo-scan-result__evidence' + (strongest ? ' has-preview' : '')}>
                  {comparison && strongest && <figure>
                    <div className="photo-scan-result__thumbnail">
                      <img src={'data:image/jpeg;base64,'+strongest.thumbnail} alt="Highest-scoring sampled frame"/>
                      {showBoxes && boxes && boxes.faces.length > 0 && <svg role="img" aria-label="Detected faces" viewBox={`0 0 ${boxes.width} ${boxes.height}`} preserveAspectRatio="none">
                        {boxes.faces.map(({bbox_xyxy: [x,y,right,bottom]}, i) => <rect key={i} x={x} y={y} width={right-x} height={bottom-y} vectorEffect="non-scaling-stroke"/>)}
                      </svg>}
                    </div>
                    {boxes && boxes.faces.length > 0 && <label><input type="checkbox" checked={showBoxes} onChange={event=>setShowBoxes(event.target.checked)}/> Show face boxes</label>}
                    <figcaption>Highest-scoring frame at {(comparison.timestamp_ms/1000).toFixed(2)} s. Boxes mark detected faces.</figcaption>
                  </figure>}
                  <div>
                    <h4>What ran</h4>
                    <ul className="photo-scan-result__checks">
                      <li><CheckCircle2 size={17} aria-hidden="true"/><span><strong>Sampled-frame AI check</strong><small>{scan.samples.length} of {scan.sampling.requested_samples} frames scored</small></span></li>
                      <li><StatusIcon size={17} aria-hidden="true"/><span><strong>LSTM face-sequence check · {temporalDone ? 'Done' : 'Not scored'}</strong>
                        <small>{temporal?.message || 'This backend did not return a temporal check.'}</small>
                        {temporal?.window && <button type="button" className="button secondary" disabled={!ready} onClick={()=>seek(temporal.window!.start_ms/1000)}>
                          Jump to LSTM window ({(temporal.window.start_ms/1000).toFixed(2)}–{(temporal.window.end_ms/1000).toFixed(2)} s)
                        </button>}
                      </span></li>
                    </ul>
                  </div>
                </div>
                <section className="face-stability">
                  <h4>Compare the peak frame after compression</h4>
                  <p>The same image detector scores the sampled frame and its altered copies.</p>
                  <div className="face-stability-grid">{(comparison?.versions ?? ['Original','JPEG','Resized'].map(label=>({label,score:null,thumbnail:''}))).map((item,index)=>
                    <article key={item.label} className={item.score === null ? 'face-stability-unscored' : undefined}>
                      <strong>{['Original','JPEG','Resized'][index] || item.label}</strong>
                      {item.thumbnail && <div className="face-stability-preview"><img src={'data:image/jpeg;base64,'+item.thumbnail} alt={item.label}/></div>}
                      {item.score === null ? <p>Not scored</p> : <><meter min={0} max={1} value={item.score} aria-label={item.label+' score'}/>
                        <p>{score(item.score)}{index > 0 && original !== null && ' · '+(item.score >= original ? '+' : '')+score(item.score-original)+' vs original'}</p></>}
                    </article>)}</div>
                  {original !== null && comparison?.versions.slice(1).some(item=>item.score !== null && item.score < original - 0.0005) &&
                    <p>The frame signal weakened in at least one copy. Use caution when reviewing re-shared material.</p>}
                </section>
                <p className="photo-scan-result__hint">Scores are model signals. The checks cover sampled imagery and, when available, a short face sequence. Audio and lip sync are outside this scan.</p>
                <button type="button" className="button secondary" onClick={()=>{
                  if (!technical.current) return;
                  technical.current.open=true;
                  technical.current.querySelector('summary')?.focus();
                  technical.current.scrollIntoView({block:'nearest'});
                }}>View technical findings <ArrowRight size={15}/></button>
                <details ref={technical}><summary>Technical findings</summary>
                  <p>Average frame score {score(scan.aggregation.mean_score)}. {scan.finding.method} · {scan.finding.method_version}</p>
              {scan.checks && <>
              <div className="notice">
                <strong>{translate("Experimental full-frame D3 check")}</strong>
                <p>{translate(scan.checks.full_frame_synthetic_video.result === 'we_couldnt_tell' ? "We couldn't tell" : scan.checks.full_frame_synthetic_video.result)}</p>
                {scan.checks.full_frame_synthetic_video.score != null && <>
                  <p><strong>{translate("Raw D3 signal")}: {formatNumber(scan.checks.full_frame_synthetic_video.score,{maximumFractionDigits:6})}</strong> · {translate("Coverage")}: {formatNumber((scan.checks.full_frame_synthetic_video.coverage??0)*100,{maximumFractionDigits:0})}% · {translate("Device")}: {scan.checks.full_frame_synthetic_video.device??'unreported'}</p>
                  {!!scan.checks.full_frame_synthetic_video.window_scores?.length && <p>{translate("Beginning / middle / end window signals")}: {scan.checks.full_frame_synthetic_video.window_scores.map(value=>formatNumber(value,{maximumFractionDigits:6})).join(' · ')}</p>}
                  <p>{translate("Lower raw D3 variation is evaluated as more synthetic-like. This unbounded research statistic is not a probability and has no enabled decision threshold.")}</p>
                </>}
                {scan.checks.full_frame_synthetic_video.reason && <p>{scan.checks.full_frame_synthetic_video.reason}</p>}
              </div>
              <details><summary>{translate("Source indicators")}</summary>
                <p>{scan.checks.source_indicators.metadata.observation}</p>
                <p>{scan.checks.source_indicators.visible_labels.observation}</p>
                <p>{translate("Source indicators are reported separately and do not prove that the video is synthetic or authentic.")}</p>
              </details>
              </>}
              <div className="detection-table-scroll"><table className="detection-scan-table">
                <thead><tr><th scope="col">{translate("Timestamp")}</th><th scope="col">{translate("Model score")}</th><th scope="col">{translate("What it means")}</th></tr></thead>
                <tbody>{scan.samples.map(sample=><tr key={sample.sample_id}>
                  <td>{ready?<button type="button" className="button secondary" onClick={()=>seek(sample.timestamp_ms/1000)}>{formatNumber(sample.timestamp_ms/1000,{maximumFractionDigits:2})} {translate("s")}</button>:
                    formatNumber(sample.timestamp_ms/1000,{maximumFractionDigits:2})+' '+translate("s")}</td>
                  <td>{formatNumber(sample.deepfake_score,{maximumFractionDigits:3})}</td><td>{translate(videoFrameScoreMeaning(sample.deepfake_score))}</td>
                </tr>)}</tbody>
              </table></div>
              {scan.sampling.rejected_samples.length > 0 && <ul>{scan.sampling.rejected_samples.map((sample,index)=>
                <li key={index}>{sample.timestamp_ms === null ? 'Unknown timestamp' : (sample.timestamp_ms / 1000).toFixed(2)+' s'} · {sample.reason.replaceAll('_',' ')}</li>)}</ul>}
                  {temporal?.score != null && <p>Opening face-sequence score {score(temporal.score)}.</p>}
                  {temporal?.validation?.accuracy != null && temporal.validation.n != null && <p>Held-out face-sequence pilot: {(100 * temporal.validation.accuracy).toFixed(1)}% correct across {temporal.validation.n} scored clips.</p>}
                  <ul>{[...scan.finding.limitations,...(temporal?.limitations || [])].map(limit=><li key={limit}>{limit}</li>)}</ul>
                </details>
              </section>;
            })() : <p>{translate("Run a video scan to see frame scores and what they mean.")}</p>}
        </div>
      </section>
      <div className="video-readouts">
        <section aria-label={translate("Plot viewer")}>
          <h2 className="detection-pane-title">{translate("Plot Viewer")}</h2>
          {samples.length ? <div className="inspection-chart">
            <svg viewBox="0 0 500 125" role="img" aria-label={translate("Mean red, green and blue levels over sampled playback")}>
              <path d="M14 8V113H486" fill="none" stroke="currentColor" opacity=".35"/>
              {colors.map((color,index)=><polyline key={color} fill="none" stroke={color} strokeWidth="2"
                points={samples.map(sample=>x(sample.time)+','+(112 - 103 * sample.rgb[index] / 255)).join(' ')}/>)}
              <line x1={x(time)} x2={x(time)} y1="8" y2="113" stroke="currentColor" strokeDasharray="3 3"/>
            </svg>
            <p>{translate("Original-frame mean RGB · Samples collected during playback and seeking")}</p>
          </div> : <p>{translate("Load and play a clip to plot frame color levels.")}</p>}
        </section>
        <section className="detection-table-scroll" aria-label={translate("Table viewer")}>
          <h2 className="detection-pane-title">{translate("Table Viewer")}</h2>
          <table><tbody>{rows.map(([label,value])=><tr key={label}><th scope="row">{label}</th><td>{value}</td></tr>)}</tbody></table>
        </section>
      </div>
    </section>

    <aside className="detection-parameters">
      <h2 className="detection-pane-title">{translate("Filter Parameters ·")} {translate(filter)}</h2>
      <div className="detection-parameter-body">
        {filter==='Visual Inspection' && (['highlights','midtones','shadows'] as const).map(key=>
          <label className="field video-level" key={key}><span>{key}</span><output>{view[key]}</output>
            <input type="range" min="0" max="255" value={view[key]} disabled={!ready}
              aria-label={key[0].toUpperCase()+key.slice(1)}
              onChange={event=>setView(previous=>({...previous,[key]:+event.target.value}))}/>
          </label>)}
        {filter==='Channels' && <label className="field">{translate("Channel")}
          <select value={view.channel} disabled={!ready} onChange={event=>setView(previous=>({...previous,channel:event.target.value as Channel}))}>
            {channels.map(channel=><option key={channel}>{channel}</option>)}
          </select>
        </label>}
        {(filter==='Visual Inspection'||filter==='Channels') && <>
          <div className="video-filter-actions">
            <button className="button secondary" type="button" disabled={!ready||view===applied} onClick={()=>setApplied(view)}>{translate("Apply")}</button>
            <button className="button secondary" type="button" disabled={!ready||view===applied} onClick={()=>setView(applied)}>{translate("Abort")}</button>
            <button className="button secondary" type="button" disabled={!ready} onClick={()=>setView(defaultView)}>{translate("Reset")}</button>
          </div>
          <p>{view===applied?'Playback view settings are applied.':'Previewing adjustments during playback.'}</p>
        </>}
        <button type="button" className="button primary full" onClick={runVideoScan}
          disabled={!file||!baseUrl||scanning||file.size>50*1024*1024}>
          <ScanSearch size={15}/>{translate(scanning?'Scanning video…':'Run video frame scan')}
        </button>
        {!baseUrl && <p>{translate("Set VITE_D1_API_BASE_URL to connect the detection backend.")}</p>}
        {file && file.size>50*1024*1024 && <p>{translate("The video scan accepts files up to 50 MiB.")}</p>}
        {filter==='Advanced File Info' && <p>{translate("See the decoded video properties in the Table Viewer.")}</p>}
        {!['Visual Inspection','Channels','Advanced File Info'].includes(filter) && <p>{translate("This analysis filter is unavailable in the current video workspace.")}</p>}
      </div>
    </aside>
  </div>;
}
