import {
  ArrowRight, Check, ChevronRight, ExternalLink, FileCheck2, FileSearch, FileText,
  Fingerprint, GitBranch, Image as ImageIcon, Network, ScanSearch, ShieldCheck, Upload,
} from 'lucide-react';
import heroReference from './assets/provenance-workspace-preview.png';
import reportPreview from './assets/provenance-report-preview.png';
import {useI18n} from './i18n';
import './landing.css';

type LandingProps={onAnalyse:()=>void;onReport:()=>void;onProvenance:()=>void};

const caseQuestions=[
  {title:'Which files are copies?',description:'Group identical bytes and compare visually similar versions within one case.'},
  {title:'Where do the images differ?',description:'Open matching regions and aligned difference overlays, with the matching evidence beside them.'},
  {title:'What supports the source claim?',description:'Inspect file-provided metadata, Content Credentials and detector signals with their limitations.'},
];

const principles=[
  ['Integrity','Establish whether the preserved bytes remain unchanged from intake to export.'],
  ['Authenticity','Separate what can be technically observed from what can be claimed about origin.'],
  ['Attribution','Connect sources only when a credential, exact match or documented comparison supports it.'],
  ['Explainability','Expose method, scope, uncertainty, artefacts and limitations beside every finding.']
];

const capabilities=[
  {n:'01',icon:ScanSearch,title:'Deepfake and synthetic media detection',text:'Optional AASIST, UniversalFakeDetect and SBI signals retain model versions, raw scores and evaluation limits.'},
  {n:'02',icon:FileSearch,title:'Authentication and tampering',text:'Read-only originals, SHA-256 verification and aligned image differences support examination.'},
  {n:'03',icon:GitBranch,title:'Provenance and source attribution',text:'Connect exact copies, possible region matches, agreeing metadata and common credential records.'},
  {n:'04',icon:Fingerprint,title:'Explainable analysis dashboard',text:'Inspect each connection through its hashes, matching points, source fields and validation results.'},
  {n:'05',icon:FileText,title:'Investigation reports',text:'Generate a PDF with file hashes, per-link evidence, source assertions, detector limits and an unsigned review block.'},
];

const pipeline=[
  {icon:Upload,title:'Ingest and integrity',code:'Preserve originals and anchor the log'},
  {icon:FileSearch,title:'Recorded metadata',code:'Extract file-provided information'},
  {icon:ImageIcon,title:'Matching and differences',code:'Find candidates and compare regions'},
  {icon:ShieldCheck,title:'Content Credentials',code:'Separate signature, binding and trust'},
  {icon:ScanSearch,title:'Supporting detectors',code:'Keep model scores and limits visible'},
  {icon:Network,title:'Connection map',code:'Open the evidence for each link'},
  {icon:FileCheck2,title:'Verifiable report',code:'Export and recompute original hashes'},
];

function Mark(){return <span className="landing-mark" aria-hidden="true"><svg viewBox="0 0 38 38" fill="none"><path d="M19 2.5 35.5 19 19 35.5 2.5 19 19 2.5Z" stroke="currentColor" strokeWidth="1.8"/><path d="M9.5 19s3.5-6 9.5-6 9.5 6 9.5 6-3.5 6-9.5 6-9.5-6-9.5-6Z" stroke="currentColor" strokeWidth="1.6"/><circle cx="19" cy="19" r="3.2" fill="currentColor"/></svg></span>}

export default function Landing({onAnalyse,onReport,onProvenance}:LandingProps){
  const {language,setLanguage,t}=useI18n();
  const go=(id:string)=>document.getElementById(id)?.scrollIntoView({behavior:'smooth'});
  return <div className="landing-page" data-language={language}>
    <main id="top">
      <header className="forensic-masthead">
        <div className="landing-container forensic-masthead-inner">
          <a className="landing-brand" href="#top" onClick={event=>{event.preventDefault();go('top')}}>
            <Mark/><span>Pratyaksh <b>|</b> <span lang="hi">प्रत्यक्ष</span></span>
          </a>
          <nav aria-label={language==='hi'?'मुख्य नेविगेशन':'Main navigation'}>
            <button onClick={()=>go('environment')}>{t('Case')}</button>
            <button onClick={()=>go('capabilities')}>{t('Capabilities')}</button>
            <button onClick={()=>go('workflow')}>{t('Pipeline')}</button>
            <button onClick={()=>go('preview')}>{t('Preview')}</button>
            <button onClick={()=>go('compliance')}>{t('Evidence handling')}</button>
          </nav>
          <div className="forensic-language">
            <button onClick={()=>setLanguage('en')} aria-label="Use English" aria-pressed={language==='en'}>EN</button>
            <button onClick={()=>setLanguage('hi')} aria-label="हिन्दी का उपयोग करें" aria-pressed={language==='hi'} lang="hi">हिन्दी</button>
          </div>
        </div>
      </header>
      <section className="forensic-hero">
        <div className="forensic-hero-art" aria-hidden="true"><img src={heroReference} alt=""/></div>
        <div className="landing-container forensic-hero-inner">
          <div className="forensic-hero-copy">
            <p className="forensic-eyebrow">{language==='hi'?'मल्टीमीडिया फोरेंसिक':'Multimedia forensics'}</p>
            <h1>{language==='hi'?'डिजिटल साक्ष्य की जाँच':'See how case media connects'}</h1>
            <p className="forensic-description">{language==='hi'
              ?'मीडिया फ़ाइलों के संबंध, बदलाव और उपलब्ध स्रोत जानकारी की जाँच करें और साक्ष्य सहित रिपोर्ट तैयार करें।'
              :'We combine file hashes, metadata, region matching and supporting detector signals so investigators can review the evidence behind each connection.'}</p>
            <div className="forensic-actions">
              <button onClick={()=>go('get-started')}>{language==='hi'?'शुरू करें':'Get started'}<ArrowRight size={16}/></button>
              <button onClick={onReport}>{t('Case reports')}</button>
            </div>
          </div>
        </div>
      </section>

      <section className="start-section" id="get-started" aria-labelledby="start-title">
        <div className="landing-container">
          <h2 id="start-title">{language==='hi'?'शुरू करें':'Get started'}</h2>
          <div className="start-steps">
            <article><FileSearch size={22}/><h3>{language==='hi'?'केस चुनें':'Choose a case'}</h3><p>{language==='hi'?'जाँच शुरू करें या मौजूदा केस खोलें।':'Create an investigation or open an existing case.'}</p></article>
            <article><Upload size={22}/><h3>{language==='hi'?'साक्ष्य जोड़ें':'Add evidence'}</h3><p>{language==='hi'?'केस में चित्र, ऑडियो या वीडियो जोड़ें।':'Preserve related images and audio files under a case ID.'}</p></article>
            <article><FileCheck2 size={22}/><h3>{language==='hi'?'निष्कर्षों की समीक्षा करें':'Review findings'}</h3><p>{language==='hi'?'निष्कर्ष और उनकी सीमाएँ देखें, फिर रिपोर्ट बनाएँ।':'Inspect available findings and their limitations, then prepare a report.'}</p></article>
          </div>
          <div className="forensic-actions"><button onClick={onProvenance}>{language==='hi'?'जाँच कार्यक्षेत्र खोलें':'Open provenance workspace'}<ArrowRight size={16}/></button></div>
        </div>
      </section>

      <section className="environment-section section-band" id="environment"><div className="landing-container">
        <div className="section-heading"><div><span className="overline">{t('CASE')}</span><h2>{t('Several files. One investigation.')}</h2></div><p>{t('An investigator receives a photo, a crop, a screenshot and an edited copy. Pratyaksh helps examine their relationships and the evidence supporting each connection.')}</p></div>
        <div className="environment-grid">{caseQuestions.map(item=><article key={item.title}><h3>{t(item.title)}</h3><p>{t(item.description)}</p></article>)}</div>
      </div></section>

      <section className="verification-section"><div className="landing-container">
        <div className="verification-intro"><span className="overline">{t('WHY VERIFICATION')}</span><h2>{t('A compelling image is not yet a forensic conclusion.')}</h2><p>{t('Pratyaksh keeps preservation, analysis and interpretation separate. Each finding must answer what was examined, how it was examined, where the supporting artefact is, and what the method cannot establish.')}</p></div>
        <div className="principle-grid">{principles.map(([title,text],i)=><article key={title}><span>{String(i+1).padStart(2,'0')}</span><h3>{t(title)}</h3><p>{t(text)}</p></article>)}</div>
      </div></section>

      <section className="capabilities-section section-band" id="capabilities"><div className="landing-container">
        <div className="section-heading"><div><span className="overline">{t('FIVE DELIVERABLES')}</span><h2>{t('Five connected forensic modules.')}</h2></div><p>{t('Independent result channels converge in one case workspace without collapsing uncertainty into a single “real or fake” label.')}</p></div>
        <div className="capability-grid">{capabilities.map(item=><article key={item.n}><item.icon size={24}/><h3>{t(item.title)}</h3><p>{t(item.text)}</p></article>)}</div>
      </div></section>

      <section className="workflow-section" id="workflow"><div className="landing-container">
        <div className="section-heading"><div><span className="overline">{t('SEVEN LAYERS')}</span><h2>{t('One evidentiary thread, end to end.')}</h2></div><p>{t('Structured identifiers and saved records carry context from intake through review and export.')}</p></div>
        <ol className="pipeline">{pipeline.map((step,i)=><li key={step.title}><span className="step-number">{String(i+1).padStart(2,'0')}</span><step.icon size={22}/><h3>{t(step.title)}</h3><code>{step.code}</code>{i<pipeline.length-1&&<ChevronRight className="pipeline-arrow"/>}</li>)}</ol>
      </div></section>

      <section className="product-preview section-band" id="preview"><div className="landing-container">
        <div className="section-heading"><div><span className="overline">{t('PRODUCT PREVIEW')}</span><h2>{t('A connection map backed by examination records.')}</h2></div><p>{t('This is an actual workspace screenshot. Selecting a connection opens its supporting hashes, metadata or matching regions.')}</p></div>
        <div className="provenance-preview-pair"><figure className="provenance-product-shot"><img src={heroReference} alt="Actual Pratyaksh connection map with matching evidence and Content Credentials validation results"/><figcaption>Actual workspace with synthetic demonstration files.</figcaption></figure><figure className="provenance-product-shot"><img src={reportPreview} alt="Actual generated PDF cover with case details, report hash and provenance log anchor"/><figcaption>Generated examination report with integrity anchors. <a href="/provenance-demo-report.pdf" target="_blank" rel="noreferrer">Open demo PDF</a></figcaption></figure></div>
        <div className="screen-index"><span>{t('CONNECTED SCREENS')}</span>{['Evidence upload + case creation','Analysis dashboard','Explainability view','Provenance graph','Report generator + export'].map(x=><button key={x} onClick={onAnalyse}>{t(x)}<ArrowRight size={12}/></button>)}</div>
      </div></section>

      <section className="compliance-section" id="compliance"><div className="landing-container compliance-grid">
        <div className="trust-copy"><span className="overline">{t('TRUST & COMPLIANCE')}</span><h2>{t('Designed for a reviewable electronic record.')}</h2><p>{t('Pratyaksh supports evidence-handling practice through preserved originals, reproducible hashes and reviewable examination records. Legal conclusions and admissibility decisions require competent review.')}</p>
          <ol><li><span>01</span><div><h3>{t('Hash every preserved item')}</h3><p>{t('Record SHA-256, receipt context and derivative relationships.')}</p></div></li><li><span>02</span><div><h3>{t('Retain an audit trail')}</h3><p>{t('Keep actor, action, target, timestamp and outcome visible.')}</p></div></li><li><span>03</span><div><h3>{t('Export reproducible records')}</h3><p>{t('Produce deterministic JSON, printable report and package manifest.')}</p></div></li></ol>
          <p className="context-note">Contextual references to I4C, CERT-In and state cyber cells indicate the operating environment only; no endorsement or affiliation is claimed.</p>
        </div>
        <aside className="readiness-card"><div><ShieldCheck size={23}/><span>EVIDENCE HANDLING</span><small>{t('REVIEW CHECKLIST')}</small></div>{['Electronic record identified','Device or source particulars recorded','SHA-256 value included','Method and version disclosed','Examined scope stated','Limitations and failures retained','Producing authority review reserved'].map(x=><p key={x}><Check size={15}/>{t(x)}</p>)}<footer>{t('Final certification and admissibility assessment remain with the producing authority and the competent court.')}</footer></aside>
      </div></section>

      <section className="cyber-strip" aria-label="National cybercrime reporting information"><div className="landing-container"><div><span>{t('REPORT FINANCIAL CYBER FRAUD')}</span><strong>{t('National helpline')} <b>1930</b></strong></div><a href="https://cybercrime.gov.in/" target="_blank" rel="noreferrer">cybercrime.gov.in <ExternalLink size={15}/></a></div></section>
    </main>

    <footer className="landing-footer"><div className="landing-container footer-grid"><div><a href="#top" className="landing-brand"><Mark/><span>Pratyaksh <b>|</b> <span lang="hi">प्रत्यक्ष</span></span></a><p>{t('Multimedia forensics for careful, traceable investigation.')}</p></div><div><span>{t('EXPLORE')}</span><button onClick={()=>go('capabilities')}>{t('Capabilities')}</button><button onClick={()=>go('workflow')}>{t('Workflow')}</button><button onClick={()=>go('compliance')}>{t('Trust & compliance')}</button></div><div><span>{t('WORKSPACE')}</span><button onClick={onAnalyse}>{t('Analyse evidence')}</button><button onClick={onReport}>{t('Sample report')}</button></div><div><span>{t('PROJECT STATUS')}</span><p>{t('Independent academic prototype. Not a Government of India product, not affiliated with any public authority, and not a substitute for qualified forensic or legal review.')}</p></div></div><div className="landing-container footer-bottom"><span>© 2026 Pratyaksh prototype</span><span>{t('No government emblems or official marks used.')}</span></div></footer>
  </div>
}
