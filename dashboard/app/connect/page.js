'use client'
import {Picker} from './smart'
import {runQueue} from '../../lib/run-queue.mjs'
import {Findings} from '../discovery'
import Intro,{Requirements} from './intro'
import {Review} from './review'
import {Shell,I,Versions,Badge} from '../workspace'
import {useState,useEffect} from 'react'
import shop from '../../samples/shop.json'
import reading from '../../samples/reading.json'
const json=v=>JSON.stringify(v,null,2)
async function api(action,body){
 const r=await fetch('/api/github/'+action,body?{method:'POST',headers:{'Content-Type':'application/json','X-Upgradence':'review'},body:JSON.stringify(body)}:{cache:'no-store'})
 if(!r.headers.get('content-type')?.includes('application/json'))throw Error('Request failed or timed out. Check your connection and retry.')
 const data=await r.json()
 if(!r.ok)throw Error(data.error)
 return data
}
export default function Connect(){
 const [state,set]=useState(null),[repo,choose]=useState(''),[scan,show]=useState(null)
 const [busy,wait]=useState(''),[error,warn]=useState(''),[summary,summarize]=useState(null)
 const [apps,open]=useState([]),[active,focus]=useState(''),[statuses,status]=useState(()=>new Map())
 const [batch,change]=useState(0),[enqueue]=useState(()=>runQueue())
 const locked=[...statuses.values()].some(s=>['Queued','Running','Publishing','Checking'].includes(s))
 function update(root,value){status(old=>new Map(old).set(root,value))}
 function start(items){
   change(i=>i+1);open(items);focus(items[0]?.root||'');status(new Map())
 }
 function inspect(root){
   task('Checking package manifests and migration requirements',async()=>{
     const result=await api('scan',{repo,root,scanSha:root?scan?.sha:undefined})
     const folders=root&&scan?[...new Set([...(scan.folders||scan.apps.map(a=>a.root)),root])]:undefined
     show({...result,folders});summarize(null)
     const app=result.apps.find(a=>a.root===(root??result.auto))
     start(app?.report?[app]:[])
   })
 }
 function select(name){show(null);summarize(null);choose(name);start([]);warn('')}
 async function task(label,fn){
   wait(label);warn('')
   try{await fn()}catch(e){warn(e instanceof SyntaxError?'Enter a valid JSON profile.':e.message)}finally{wait('')}
 }
 useEffect(()=>{task('Checking GitHub connection',async()=>{
   const s=await api('status')
   set(s)
   if(location.search.includes('error=oauth'))warn('Authorization expired or was cancelled. Start again.')
   if(s.repos?.length)select(s.repos[0].name)
 })},[])

 return <Shell>
 {error&&<div role="alert">{error} <a href="/api/github/login">Reconnect</a></div>}
 {!state?.connected?<Intro state={state} busy={busy}/>:<>
 <section className="heading"><div><small className="eyebrow">Repository workspace</small><h1>New migration</h1></div>
 <button disabled={!!busy||locked} onClick={()=>task('Disconnecting',async()=>{await api('logout',{});location.replace('/connect')})}><I n="git"/>{state.login} · Sign out</button></section>

 <section className="panel pad stack">
 <div className="sectionHead"><h2>Repository</h2><a href={state.install}>Manage access <I n="out" size={14}/></a></div>
 {state.repos.length===0?<><p>Install Upgradence on a public repository you own, then refresh this page.</p><div className="actions"><a className="btn primary" href={state.install}>Choose repositories on GitHub ↗</a><a href="/connect">Refresh</a></div></>:
 <fieldset disabled={!!busy||locked} className="stack">
 <div className="repoRow"><label>GitHub repository<select value={repo} onChange={e=>select(e.target.value)}>{state.repos.map(r=><option key={r.id}>{r.name}</option>)}</select></label><a href="/connect">Refresh</a></div>

 <div className="actions">
 <button className="primary" onClick={()=>inspect()}><I n="pulse"/>Smart Discovery</button>
 <button onClick={()=>task('Checking repository paths',async()=>summarize(await api('inventory',{repo})))}>Check repository structure</button>
 </div>
 <p>Smart Discovery checks npm packages and source without running code or contacting Gemini. The structure check reads file names only.</p>
 {summary&&<section className="stack findings" aria-live="polite"><strong>Repository check · {summary.sha.slice(0,8)}</strong>
 <p>{summary.detected.join(' · ')||'No recognized stack markers'}</p>
 <dl>{summary.checks.map(([label,found])=><div key={label}><dt>{label}</dt><dd>{found?'Detected':'Not detected'}</dd></div>)}</dl>
 <p>{summary.message}</p>
 {summary.count>0&&<p>{summary.count} npm locations · {summary.roots.join(', ')}{summary.count>12?' …':''}</p>}
 <small>File names provide hints only. Tests and builds have not run.</small></section>}

 <Picker key={repo+'-'+(scan?.sha||'')+'-'+(scan?.apps.map(a=>a.root).join(',')||'')} scan={scan} onOpen={start} onManual={inspect}/>
 </fieldset>}
 </section>
 {apps.length>0&&<section className="panel pad stack queue" aria-live="polite">
 <h2>Migration queue</h2>
 <p>Review and start each app separately. Approved runs execute one at a time, at least a minute apart. Keep this tab open. A new selection replaces these reviews.</p>
 <div className="actions">{apps.map(a=><button key={a.root} aria-pressed={a.root===active} onClick={()=>focus(a.root)}>{a.root} · {statuses.get(a.root)||'Review profile'}</button>)}</div>
 </section>}
 {apps.map(app=><div hidden={app.root!==active} key={batch+'-'+app.root}>
 <fieldset disabled={!!busy} className="migrationScope"><Migration app={app} repo={repo} state={state} sha={scan.sha} enqueue={enqueue} active={active===app.root} update={update}/></fieldset>
 </div>)}
 <Requirements/>
 <p className="note">Sign out to clear the local session. <a href="https://github.com/settings/installations">Revoke GitHub access ↗</a></p>
 {busy&&<div role="status" className="working">{busy}</div>}</>}
 </Shell>
}


function Migration({app,repo,state,sha,enqueue,active,update}){
 const root=app.root
 const [profile,edit]=useState(json(app.report.candidate)),[checked,check]=useState(null)
 const [packet,review]=useState(null),[confirm,sign]=useState(''),[link,done]=useState(''),[busy,wait]=useState(''),[error,warn]=useState('')
 const [gemini,optIn]=useState(false)

 const [reviewed,accept]=useState(false)
 const [inferred,setInferred]=useState(app.report.valid)
 const run=packet?.review
 async function task(label,fn){
   wait(label);warn('')
   update(root,label.startsWith('Publishing')?'Publishing':'Checking')
   try{await fn()}catch(e){update(root,'Blocked');warn(e instanceof SyntaxError?'Enter a valid JSON profile.':e.message)}finally{wait('')}
 }
 function reset(){update(root,'Review profile');setInferred(false);accept(false);optIn(false);review(null);check(null);sign('');done('');warn('')}
 const input=()=>{
   const config=JSON.parse(profile)
   if(config.root!==root)throw Error('This profile must use '+root+'. Choose another app through discovery.')
   return {repo,profile:config,inferred,scanSha:sha}
 }
 async function submit(){
   const body={...input(),reviewed,discoveryHash:checked.discoveryHash,consent:gemini,disclosure:'express-excerpts-v2',sha:checked.head.sha,profileHash:checked.profileHash}
   review(null);sign('');optIn(false);accept(false);update(root,'Queued')
   const result=await enqueue(root,()=>{
     update(root,'Running');wait('Verifying '+root+' in isolated sandboxes')
     return api('run',body)
   })
   review(result);update(root,result.review.verdict)
 }
 useEffect(()=>{
   if(active&&!busy&&(checked||error))document.querySelector('[data-active="true"] '+(error?'[role=alert]':link?'.published':run?'.report':'.verification'))?.scrollIntoView({block:'start'})
 },[checked,run,busy,error,link])
 const stage=link?4:packet?.ticket?3:run?2:checked?1:0
 return <div className="stack" data-active={active}>
  <ol className="steps">{['Repository','Verify','Review','Authorize'].map((t,i)=><li key={t} aria-current={stage===i?'step':undefined} className={stage>i?'done':''}><span>{stage>i?<I n="tick" size={14}/>:i+1}</span>{t}</li>)}</ol>
 <div className="flow">
 <section className="panel pad stack">

 <h2>{root}</h2>
 <Findings report={app.report}/>
 <fieldset disabled={!!busy} className="stack">
 <h3>Verification profile</h3>
 <p>Review the inferred entry point, reset settings and requests. Keep the selected root unchanged. Use synthetic data only. Never include credentials.</p>
 <div className="actions"><button onClick={()=>{reset();edit(json({...shop.p,root}))}}>Shop profile</button><button onClick={()=>{reset();edit(json({...reading.p,root}))}}>Reading list</button>
 <label className="btn upload"><I n="doc"/>Load JSON<input type="file" aria-label="Load verification JSON" accept=".json" onChange={async e=>{const file=e.target.files[0];if(!file)return;reset();if(file.size>=40000)return warn('Choose a profile smaller than 40 KB.');try{edit(await file.text())}catch{warn('Unable to read the profile.')}}}/></label></div>
 <textarea aria-label="Verification profile" placeholder="Discover your app, paste JSON or select a profile above" value={profile} onChange={e=>{reset();edit(e.target.value)}} spellCheck={false}/>
 <button disabled={!profile.trim()} className="primary" onClick={()=>task('Checking repository',async()=>{accept(false);optIn(false);review(null);check(null);sign('');done('');check(await api('check',input()));update(root,'Ready')})}>Check compatibility<I n="arrow"/></button></fieldset></section>
 <aside className="panel pad stack"><small className="eyebrow">Migration target</small><Versions from={checked?.plan.version||'4.x'}/>
 <p>{checked?checked.head.repo+' · '+checked.head.sha.slice(0,8):'Check compatibility to resolve your pinned version.'}</p>
 {checked&&<><Badge value="PASS" label="Compatible"/><strong>{checked.plan.edits.length} editable lines · {checked.plan.cases} probes</strong></>}
 <hr/><h3 className="line"><I n="shield"/>Review before publishing</h3><p>Only verified changes can reach draft approval. You control branch creation. No automatic merge or deployment.</p><a href={state.install}>GitHub App settings ↗</a>
 </aside></div>
 {checked&&<section className="panel pad stack verification"><h2>Verify migration</h2><p>Run <code>{checked.plan.check}</code>, original tests and HTTP / SQLite checks in isolated sandboxes. The dependency upgrade runs first. If verification fails, Upgradence tries applicable deterministic repairs. Keep this tab open for up to several minutes.</p>
 <Findings report={checked.report}/>
 <details><summary>Inspect {checked.suggested.proposals.length} proposed probes<I n="chevron"/></summary>
 <p>Generated probes supplement your {checked.plan.cases} reviewed cases. Only stable results from two isolated Express 4 captures become expectations.</p>
 {checked.suggested.proposals.map(({proposal,kind,endpoint})=><div key={proposal.name}><strong>{kind} · {endpoint}</strong><pre>{json(proposal.request)}</pre></div>)}
 {checked.suggested.rejected.map((c,i)=><p key={i}>{c.endpoint} · {c.reason}</p>)}</details>
 <label className="share"><input type="checkbox" checked={reviewed} disabled={!!busy||!!link} onChange={e=>accept(e.target.checked)}/><span>I reviewed the profile, synthetic auth, reset and proposed requests. I authorize these requests, including any writes, against disposable seeded data only.</span></label>
 {checked.plan.parser&&<p>If an empty or text POST changes to a server error, verify a fixed missing-body guard at <code>{checked.plan.parser.file} L{checked.plan.parser.line}</code>.</p>}
 {checked.gemini&&checked.disclosure?.shared&&<details><summary>Inspect {checked.disclosure.shared.length} Gemini source excerpts<I n="chevron"/></summary><pre>{json({modules:checked.disclosure.modules,excerpts:checked.disclosure.shared})}</pre></details>}
 {checked.gemini&&checked.disclosure?.shared?<label className="share"><input type="checkbox" disabled={!!busy||!!link} checked={gemini} onChange={e=>{optIn(e.target.checked);review(null);sign('')}}/><span><strong>Allow Gemini fallback for this run</strong><br/>If local repairs fail, I authorize sending the previewed JavaScript expressions and line numbers from {checked.disclosure.modules.length} reviewed route module(s), with opaque module IDs (up to 4 KiB per request) and check summaries including HTTP statuses to Google Gemini. Field names and payloads are masked. No raw logs or database values. One plan and up to three code proposals, each checked before execution and independently verified. Leave unchecked for rules only.</span></label>:<p>{checked.disclosure?.reason||'Gemini unavailable.'} Only deterministic repairs will run.</p>}
 <button className="primary" disabled={!reviewed||!!busy||!!link} onClick={()=>task('Queued for verification',submit)}>Run migration</button></section>}

 {run&&<Review packet={packet} profile={input().profile}/>}
 {packet?.ticket&&<section className="panel pad stack published"><h2>{link?'Draft created':'Authorize a draft pull request for '+root}</h2>
 {link?<a href={link}>View draft on GitHub ↗</a>:<><p>After reviewing the evidence, type <strong>{repo}</strong> to authorize a new branch and draft PR against {run.head.branch}. Approval expires after 20 minutes. No merge or deployment.</p>
 <input aria-label="Confirm repository name" value={confirm} onChange={e=>sign(e.target.value)}/>
 <button className="primary" disabled={confirm!==repo||!!busy} onClick={()=>task('Publishing reviewed patch',async()=>{const response=await api('approve',{review:run,ticket:packet.ticket,confirm});done(response.url);update(root,'Draft created')})}>Authorize and open draft PR</button></>}</section>}

 {error&&<div role="alert">{error}</div>}
 {busy&&<div role="status" className="working">{busy}</div>}
 </div>
}
