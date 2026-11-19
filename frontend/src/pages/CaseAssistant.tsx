import {useEffect,useRef,useState} from 'react';
import {MessageCircle,Send,X} from 'lucide-react';

const faq = [
  ['How do I automate a case?', 'Choose New case, enter a title and select media files or a ZIP. Pratyaksh preserves the files, runs supported checks, compares eligible evidence and saves a report. Open Intake and analysis to follow progress.'],
  ['What does an AI signal mean?', 'The detector found patterns associated with generated or edited media. Check which part of the file it examined and whether the scan finished. A score alone cannot establish authenticity.'],
  ['Why is a scan inconclusive?', 'The recorded checks could not support a clear conclusion. Open Explainable AI to see what ran, which evidence it examined and any limitations.'],
  ['What do the graph links mean?', 'The investigation graph connects the case, files and findings. Select a comparison link to inspect the recorded relationship. A shared region alone cannot establish who made either file or which came first.'],
  ['What does a matching hash tell me?', 'Matching SHA-256 hashes support that two files contain identical bytes. A match to the intake hash helps verify that the preserved copy has stayed intact.'],
  ['Where is my report?', 'Open Reports in Case Builder and select the saved report. The automation panel also links to the PDF once report generation finishes.'],
] as const;

type Source={evidence_ids:string[];observation:string};
type Turn={question:string;answer:string;sources?:Source[];error?:boolean};

export function WorkspaceChat({caseId,baseUrl}:{caseId:string;baseUrl?:string}){
  const [open,setOpen]=useState(false);
  const launcher=useRef<HTMLButtonElement>(null);
  const closer=useRef<HTMLButtonElement>(null);
  const end=useRef<HTMLDivElement>(null);
  function close(){setOpen(false);launcher.current?.focus();}
  useEffect(()=>{if(open)closer.current?.focus();},[open]);
  const [question,setQuestion]=useState('');
  const [turns,setTurns]=useState<Turn[]>([]);
  const [busy,setBusy]=useState(false);
  const active=useRef<AbortController|null>(null);
  useEffect(()=>()=>active.current?.abort(),[]);
  useEffect(()=>{if(open && turns.length)end.current?.scrollIntoView({block:'nearest'});},[turns,open]);
  async function ask(value:string){
    const q=value.trim();
    if(!q || active.current)return;
    const local=faq.find(([label])=>label.toLowerCase()===q.toLowerCase());
    setQuestion('');
    if(local){setTurns(items=>[...items,{question:q,answer:local[1]}]);return;}
    if(!baseUrl)return;
    const controller=new AbortController();
    active.current=controller;setBusy(true);
    try{
      const response=await fetch(baseUrl.replace(/\/$/,'')+'/api/cases/'+encodeURIComponent(caseId)+'/chat',{
        method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({question:q}),
        signal:AbortSignal.any([controller.signal,AbortSignal.timeout(55000)])});
      const data=await response.json().catch(()=>null);
      if(!response.ok||typeof data?.answer!=='string')throw new Error(typeof data?.detail==='string'?data.detail:'Case assistant unavailable. The FAQs are still available.');
      setTurns(items=>[...items,{question:q,answer:data.answer,sources:data.sources}]);
    }catch(error){
      if(!controller.signal.aborted)setTurns(items=>[...items,{question:q,answer:error instanceof Error?error.message:'Could not reach the assistant.',error:true}]);
    }finally{active.current=null;if(!controller.signal.aborted)setBusy(false);}
  }
  return <div className="workspace-chat" onKeyDown={e=>{if(open&&e.key==='Escape'){e.stopPropagation();close();}}}>
    {open&&<section id="workspace-chat-panel" role="dialog" aria-labelledby="workspace-chat-title" className="panel case-chat">
    <header><h2 id="workspace-chat-title"><MessageCircle size={20}/> Pratyaksh chat</h2>
    <button ref={closer} className="icon-button" aria-label="Close chat" onClick={close}><X size={18}/></button></header>
    <div className="case-chat-scroll">
    <div className="case-chat-faq">{faq.map(([label])=><button className="button secondary" key={label} disabled={busy} onClick={()=>void ask(label)}>{label}</button>)}</div>
    <div aria-live="polite">{turns.map((turn,i)=><article key={i}><strong>{turn.question}</strong><p>{turn.answer}</p>
      {!!turn.sources?.length&&<details><summary>Supporting records ({turn.sources.length})</summary><ul>{turn.sources.map((s,j)=><li key={j}>{s.evidence_ids.join(', ')} · {s.observation}</li>)}</ul></details>}
      {turn.error&&<button className="button secondary" disabled={busy} onClick={()=>void ask(turn.question)}>Retry question</button>}</article>)}
      {busy&&<p role="status">Checking saved case records…</p>}<div ref={end}/></div></div>
    {baseUrl?<form onSubmit={e=>{e.preventDefault();void ask(question);}}>
      <label className="field">Ask about {caseId}<textarea maxLength={800} required value={question} onChange={e=>setQuestion(e.target.value)} placeholder="Which findings need a closer look?"/></label>
      <small>Custom questions send your question and saved case observations to the configured AI provider. FAQ answers work offline.</small>
      <button className="button primary" disabled={busy||!question.trim()}><Send size={15}/> Send</button></form>:
      <p>Open a connected case to ask about its findings.</p>}
  </section>}
    <button className="chat-launcher" ref={launcher} aria-expanded={open} aria-controls={open?'workspace-chat-panel':undefined}
      aria-label={open?'Minimize chat':'Open chat'} onClick={()=>open?close():setOpen(true)}><MessageCircle size={21}/> Chat</button>
  </div>;
}
