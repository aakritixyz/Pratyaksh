import {PageHeading} from '../components/PageHeading';
import React,{useEffect,useMemo,useState} from 'react';
import {ArrowUpRight,FolderOpen,Plus,Search} from 'lucide-react';
import {CaseRecord,Evidence,Finding} from '../model';
import {CaseSort,filterAndSortCases} from '../data/caseView';
import {selectProcessingSummary} from '../selectors/processing';
import {useFormatters,useI18n} from '../i18n';
import {readSession,writeSession} from '../data/stateRestoration';
import {relativeTime} from '../data/caseEvents';

type Props={cases:CaseRecord[];evidenceFor:(caseId:string)=>Evidence[];findingsFor:(caseId:string)=>Finding[];onOpen:(caseId:string)=>void;onCreate:()=>void;onCreateSynthetic:()=>void;creatingSynthetic:boolean};
export function CaseList({cases,evidenceFor,findingsFor,onOpen,onCreate,onCreateSynthetic,creatingSynthetic}:Props){
 const{language,t}=useI18n(),{formatDate}=useFormatters(),[query,setQuery]=useState(()=>readSession('pratyaksh-case-query')||''),[status,setStatus]=useState(()=>readSession('pratyaksh-case-status')||'All');
 const[sort,setSort]=useState<CaseSort>(()=>{const value=readSession('pratyaksh-case-sort');return ['activity_asc','newest','oldest','title'].includes(value||'')?value as CaseSort:'activity_desc'});
 useEffect(()=>{writeSession('pratyaksh-case-query',query);writeSession('pratyaksh-case-status',status);writeSession('pratyaksh-case-sort',sort)},[query,status,sort]);
 const statuses=useMemo(()=>Array.from(new Set(cases.map(item=>item.status))),[cases]),visible=useMemo(()=>filterAndSortCases(cases,query,status,sort),[cases,query,status,sort]);
 return <section className="cases-page"><PageHeading eyebrow={t('nav.workspace').toUpperCase()} title={t('cases.eyebrow')} subtitle={t('cases.description')}>
 <div className="heading-actions">
  <button className="button secondary" type="button" onClick={onCreateSynthetic} disabled={creatingSynthetic}>{creatingSynthetic?'Preparing synthetic case…':'Create synthetic case'}</button>
  <button className="button primary" onClick={onCreate}><Plus size={15}/>{t('cases.newCase')}</button>
 </div></PageHeading>
 {cases.length?<><div className="case-list-tools"><label><Search size={15}/><input aria-label={t('cases.search')} placeholder={t('cases.search')} value={query} onChange={event=>setQuery(event.target.value)}/></label><select aria-label={t('cases.allStatuses')} value={status} onChange={event=>setStatus(event.target.value)}><option value="All">{t('cases.allStatuses')}</option>{statuses.map(value=><option key={value}>{value}</option>)}</select><select aria-label={t('cases.sort')} value={sort} onChange={event=>setSort(event.target.value as CaseSort)}><option value="activity_desc">{t('cases.lastActivityNewest')}</option><option value="activity_asc">{t('cases.lastActivityOldest')}</option><option value="newest">{t('cases.newestFirst')}</option><option value="oldest">{t('cases.oldestFirst')}</option><option value="title">{t('cases.titleSort')}</option></select></div><div className="case-list">{visible.map(item=>{const evidence=evidenceFor(item.id),summary=selectProcessingSummary(evidence,findingsFor(item.id)),active=summary.channels.flatMap(channel=>[channel.counts.running,channel.counts.queued]).reduce((sum,value)=>sum+value,0),failed=summary.channels.reduce((sum,channel)=>sum+channel.counts.failed,0),activity=item.lastActivityAt||item.createdAt;return <article className="case-card" key={item.id}><div className="case-card-heading"><span className="case-folder"><FolderOpen size={19}/></span><div><span className="mono">{item.id}</span><h2>{item.title}</h2></div><span className="badge neutral"><i className="badge-dot"/>{item.status}</span></div><p>{item.description||t('cases.noDescription')}</p><dl><div><dt>{t('cases.lastActivity')}</dt><dd title={activity?formatDate(activity):item.created}>{activity?relativeTime(activity,Date.now(),language):item.created}</dd></div><div><dt>{t('cases.evidenceItems')}</dt><dd>{item.evidenceCount??evidence.length}</dd></div><div><dt>{t('cases.processingStatus')}</dt><dd>{active?t('cases.active',{count:active}):failed?t('cases.failed',{count:failed}):summary.lastRunId?t('cases.completedFixtures'):t('evidenceTable.notExamined')}</dd></div></dl><button className="button secondary" onClick={()=>onOpen(item.id)}>{t('cases.openCase')}<ArrowUpRight size={14}/></button></article>})}</div>{!visible.length&&<div className="empty"><Search size={28}/><h3>{t('cases.noMatching')}</h3><p>{t('cases.tryAnotherFilter')}</p></div>}</>:<div className="empty large"><FolderOpen size={36}/><h2>{t('cases.empty')}</h2><p>{t('cases.emptyDescription')}</p><button className="button primary" onClick={onCreate}><Plus size={15}/>{t('cases.createFirst')}</button></div>}
 </section>
}
