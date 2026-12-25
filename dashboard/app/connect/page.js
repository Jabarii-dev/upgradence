'use client'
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
 const [state,set]=useState(null),[repo,choose]=useState(''),[profile,edit]=useState(''),[checked,check]=useState(null)
 const [packet,review]=useState(null),[confirm,sign]=useState(''),[link,done]=useState(''),[busy,wait]=useState(''),[error,warn]=useState('')
 const [gemini,optIn]=useState(false)
 const [summary,summarize]=useState(null)
 const [scan,show]=useState(null),[reviewed,accept]=useState(false)
 function inspect(root){
   reset()
   task('Inspecting pinned source without running it',async()=>show(await api('scan',{repo,root})))
 }
 const [inferred,setInferred]=useState(false)
 const run=packet?.review
 async function task(label,fn){
   wait(label);warn('')
   try{await fn()}catch(e){warn(e instanceof SyntaxError?'Enter a valid JSON profile.':e.message)}finally{wait('')}
 }
 function reset(){setInferred(false);accept(false);optIn(false);review(null);check(null);sign('');done('');warn('')}
 function select(name){reset();show(null);summarize(null);choose(name);edit('')}
 useEffect(()=>{task('Checking GitHub connection',async()=>{
   const s=await api('status')
   set(s)
   if(location.search.includes('error=oauth'))warn('Authorization expired or was cancelled. Start again.')
   if(s.repos?.length)select(s.repos[0].name)
 })},[])
 useEffect(()=>{if(!busy && (checked||error))document.querySelector(error?'[role=alert]':link?'.published':run?'.report':'.verification')?.scrollIntoView({block:'start'})},[checked,run,busy,error,link])
 const input=()=>({repo,profile:JSON.parse(profile),inferred})
 const stage=link?4:packet?.ticket?3:run?2:checked?1:0
 return <Shell>
 {error&&<div role="alert">{error} <a href="/api/github/login">Reconnect</a></div>}
 {!state?.connected?<Intro state={state} busy={busy}/>:<>
 <section className="heading"><div><small className="eyebrow">Repository workspace</small><h1>New migration</h1></div>
 <button disabled={!!busy} onClick={()=>task('Disconnecting',async()=>{await api('logout',{});location.replace('/connect')})}><I n="git"/>{state.login} · Sign out</button></section>
 <ol className="steps">{['Repository','Verify','Review','Authorize'].map((t,i)=><li key={t} aria-current={stage===i?'step':undefined} className={stage>i?'done':''}><span>{stage>i?<I n="tick" size={14}/>:i+1}</span>{t}</li>)}</ol>
 <div className="flow">
 <section className="panel pad stack">
 <div className="sectionHead"><h2>Repository</h2><a href={state.install}>Manage access <I n="out" size={14}/></a></div>
 {state.repos.length===0?<><p>Install Upgradence on a public repository you own, then refresh this page.</p><div className="actions"><a className="btn primary" href={state.install}>Choose repositories on GitHub ↗</a><a href="/connect">Refresh</a></div></>:
 <fieldset disabled={!!busy} className="stack">
 <div className="repoRow"><label>GitHub repository<select value={repo} onChange={e=>select(e.target.value)}>{state.repos.map(r=><option key={r.id}>{r.name}</option>)}</select></label><a href="/connect">Refresh</a></div>
 <button onClick={()=>{reset();show(null);summarize(null);task('Checking repository paths',async()=>summarize(await api('inventory',{repo})))}}>Check repository structure</button>
 <p>Works across stacks using file names only. No file contents, execution or AI calls.</p>
 {summary&&<section className="stack findings" aria-live="polite"><strong>Repository check · {summary.sha.slice(0,8)}</strong>
 <p>{summary.detected.join(' · ')||'No recognized stack markers'}</p>
 <dl>{summary.checks.map(([label,found])=><div key={label}><dt>{label}</dt><dd>{found?'Detected':'Not detected'}</dd></div>)}</dl>
 <p>{summary.message}</p>
 {summary.count>0&&<p>{summary.count} npm locations · {summary.roots.join(', ')}{summary.count>12?' …':''}</p>}
 <small>File names provide hints only. Tests and builds have not run.</small></section>}
 <button onClick={()=>inspect()}><I n="pulse"/>Discover repository</button>
 {scan?.packages&&<><p>Multiple npm packages found. Choose the backend to inspect.</p><div className="actions">{scan.packages.map(root=><button key={root} onClick={()=>inspect(root)}>{root}</button>)}</div></>}
 {scan?.report&&<><Findings report={scan.report}/><button onClick={()=>{reset();setInferred(true);edit(json(scan.report.candidate))}}>Load inferred profile for review</button><p>Loading replaces the editor contents. Keep your curated cases for broader coverage. Complete any missing fields before checking compatibility.</p></>}
 <h3>Verification profile</h3>
 <p>Define how to start your app and which requests to verify. Use <code>.</code> for a standalone app or the backend folder for a full-stack repo. Use synthetic data only. Never include credentials.</p>
 <div className="actions"><button onClick={()=>{reset();edit(json(shop.p))}}>Shop profile</button><button onClick={()=>{reset();edit(json(reading.p))}}>Reading list</button>
 <label className="btn upload"><I n="doc"/>Load JSON<input type="file" aria-label="Load verification JSON" accept=".json" onChange={async e=>{const file=e.target.files[0];if(!file)return;reset();if(file.size>=40000)return warn('Choose a profile smaller than 40 KB.');try{edit(await file.text())}catch{warn('Unable to read the profile.')}}}/></label></div>
 <textarea aria-label="Verification profile" placeholder="Discover your app, paste JSON or select a profile above" value={profile} onChange={e=>{reset();edit(e.target.value)}} spellCheck={false}/>
 <button disabled={!profile.trim()} className="primary" onClick={()=>task('Checking repository',async()=>{reset();setInferred(inferred);check(await api('check',input()))})}>Check compatibility<I n="arrow"/></button></fieldset>}</section>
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
 {checked.gemini?<label className="share"><input type="checkbox" disabled={!!busy||!!link} checked={gemini} onChange={e=>{optIn(e.target.checked);review(null);sign('')}}/><span><strong>Allow Gemini fallback for this run</strong><br/>Only if local rules leave an eligible failure, I authorize sharing response call patterns and line numbers from <code>{checked.plan.source}</code> and limited check diagnostics with Google Gemini. No raw source, payloads, logs or database values are sent. Up to three proposals, each subject to policy and independent verification. Leave unchecked for rules only.</span></label>:<p>Gemini unavailable. Only deterministic repairs will run.</p>}
 <button className="primary" disabled={!reviewed||!!busy||!!link} onClick={()=>task(gemini?'Verifying the dependency upgrade and applicable repairs. Gemini fallback authorized if needed…':'Running isolated baseline and candidate checks…',async()=>{review(null);sign('');optIn(false);accept(false);review(await api('run',{...input(),reviewed,discoveryHash:checked.discoveryHash,consent:gemini,sha:checked.head.sha,profileHash:checked.profileHash}))})}>Run migration</button></section>}

 {run&&<Review packet={packet} profile={input().profile}/>}
 {packet?.ticket&&<section className="panel pad stack published"><h2>{link?'Draft created':'Authorize a draft pull request'}</h2>
 {link?<a href={link}>View draft on GitHub ↗</a>:<><p>After reviewing the evidence, type <strong>{repo}</strong> to authorize a new branch and draft PR against {run.head.branch}. Approval expires after 20 minutes. No merge or deployment.</p>
 <input aria-label="Confirm repository name" value={confirm} onChange={e=>sign(e.target.value)}/>
 <button className="primary" disabled={confirm!==repo||!!busy} onClick={()=>task('Publishing reviewed patch',async()=>{const response=await api('approve',{review:run,ticket:packet.ticket,confirm});done(response.url)})}>Authorize and open draft PR</button></>}</section>}
 <Requirements/>
 <p className="note">Sign out to clear the local session. <a href="https://github.com/settings/installations">Revoke GitHub access ↗</a></p>
 {busy&&<div role="status" className="working">{busy}</div>}</>}
 </Shell>
}
