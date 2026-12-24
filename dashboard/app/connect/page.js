'use client'
import './connect.css'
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
 const run=packet?.review
 async function task(label,fn){
   wait(label);warn('')
   try{await fn()}catch(e){warn(e.message)}finally{wait('')}
 }
 function reset(){review(null);check(null);sign('');done('');warn('')}
 function select(name){reset();choose(name);edit(name.endsWith('/upgradence-demo-shop')?json(shop.p):'')}
 useEffect(()=>{task('Checking GitHub connection',async()=>{
   const s=await api('status')
   set(s)
   if(location.search.includes('error=oauth'))warn('Authorization expired or was cancelled. Start again.')
   if(s.repos?.length)select(s.repos[0].name)
 })},[])
 const input=()=>({repo,profile:JSON.parse(profile)})
 const login=<a className="primary" href="/api/github/login">Connect GitHub →</a>
 return <><header><div><strong>Upgradence</strong><span>/ &nbsp; Your repositories</span><a href="/examples">Try demo projects ↗</a></div></header>
 <main className="connect"><section className="intro"><div><small>GITHUB &nbsp; / &nbsp; EXPRESS 4 → 5</small><h1>New migration</h1></div>
 {state?.connected&&<button disabled={!!busy} onClick={()=>task('Disconnecting',async()=>{await api('logout',{});location.replace('/connect')})}>Sign out · {state.login}</button>}</section>
 {!state?.connected?<article className="pad"><small>YOUR WORKSPACE</small><h3>Upgrade your Express app with evidence</h3>
 <ol><li>Sign in to GitHub and select a public repository you own.</li><li>Choose what to test. Run the original and upgraded app in isolated environments.</li><li>Compare the results and changes. Only you decide whether to open a draft PR.</li></ol>
 {state?.configured===false?'Registration pending':!busy&&login}
 <p>GitHub lists Jabarii-dev as the app developer. Use your own account. Install on selected repositories only. Contents and pull request permissions allow draft creation after your approval.</p>
 <p>Use synthetic test data only. Vercel sandboxes process your source without sending it to an AI provider.</p><a href="/examples">Explore the shop and reading-list demos instead →</a></article>:
 <><article className="pad"><small>01 / SELECT</small><h3>Repository and verification profile</h3>
 <p><a href={state.install}>Manage repository access ↗</a> · <a href="/connect">Refresh</a></p>
 {state.repos.length===0?<><p>You're signed in. Choose which public repositories Upgradence may access on GitHub. Return here and refresh after installation.</p><a className="primary" href={state.install}>Choose repositories on GitHub →</a></>:
 <fieldset disabled={!!busy}>
 <label>Repository<select value={repo} onChange={e=>select(e.target.value)}>{state.repos.map(r=><option key={r.id}>{r.name}</option>)}</select></label>
 <p>Tell us how your app starts and which requests should keep working. Upload your verification JSON or customize a template. Use . for a standalone app. Never include credentials or real customer data.</p>
 <input type="file" aria-label="Load verification JSON" accept=".json" onChange={async e=>{const file=e.target.files[0];if(file&&file.size<40000){reset();edit(await file.text())}}}/>
 <button onClick={()=>{reset();edit(json(shop.p))}}>Shop profile</button> <button onClick={()=>{reset();edit(json(reading.p))}}>Reading list</button> <a href="https://github.com/Jabarii-dev/upgradence/tree/main/profiles">Profile examples ↗</a>
 <textarea aria-label="Verification profile" value={profile} onChange={e=>{reset();edit(e.target.value)}} spellCheck={false}/>
 <button disabled={!profile.trim()} className="primary" onClick={()=>task('Checking repository',async()=>{reset();check(await api('check',input()))})}>Check compatibility</button></fieldset>}</article>
 {checked&&<article className="pad"><small>02 / VERIFY</small><h3>{repo} · {checked.head.sha.slice(0,8)}</h3>
 <p>Express {checked.plan.version} → 5.3.0 · {checked.plan.edits.length} proposed line edits · {checked.plan.cases} probes</p>
 <p>Run the original build, test command and HTTP / SQLite checks on both versions. This uses deterministic migration rules and may take several minutes. Keep this tab open.</p>
 <button className="primary" disabled={!!busy||!!link} onClick={()=>task('Running isolated baseline and candidate checks…',async()=>{review(null);sign('');review(await api('run',{...input(),sha:checked.head.sha,profileHash:checked.profileHash}))})}>Run migration</button></article>}
 {run&&<article className="pad"><small>03 / REVIEW</small><h3>{run.verdict} · {run.cases.filter(c=>c.match).length}/{run.cases.length} matched</h3>
 <p>Both builds and test commands passed. Baseline {(run.ms[0]/1000).toFixed(1)}s · Candidate {(run.ms[1]/1000).toFixed(1)}s</p>
 <a download="upgradence-evidence.json" href={'data:application/json;charset=utf-8,'+encodeURIComponent(json(run))}>Download evidence ↓</a>
 {run.cases.map(c=><details key={c.name}><summary>{c.match?'✓':'Changed'} {c.name} · HTTP {c.before.http.status} → {c.after.http.status}</summary><pre>{json(c)}</pre></details>)}
 <h3>Proposed file changes</h3>
 {Object.entries(run.files).map(([name,text])=><details key={name}><summary>{run.prefix+name}</summary><div className="pair"><div>Original<pre>{run.originals[name]}</pre></div><div>Candidate<pre>{text}</pre></div></div></details>)}
 <p>Review digest</p><code>{packet.digest}</code></article>}
 {packet?.ticket&&<article className="pad"><small>04 / AUTHORIZE</small><h3>Open a draft pull request</h3>
 {link?<a href={link}>View draft on GitHub ↗</a>:<><p>After reviewing the evidence, type <strong>{repo}</strong> to authorize a new branch and draft PR against {run.head.branch}. Approval expires after 20 minutes. No merge or deployment.</p>
 <input aria-label="Confirm repository name" value={confirm} onChange={e=>sign(e.target.value)}/>
 <button className="primary" disabled={confirm!==repo||!!busy} onClick={()=>task('Publishing reviewed patch',async()=>{const response=await api('approve',{review:run,ticket:packet.ticket,confirm});done(response.url)})}>Authorize and open draft PR</button></>}</article>}</>}
 {busy&&<p role="status">{busy}</p>}{error&&<p role="alert">{error} <a href="/api/github/login">Reconnect</a></p>}
 <footer>Only configured behavior is verified. Sign out to clear the local session. <a href="https://github.com/settings/installations">Revoke GitHub access ↗</a></footer>
 </main></>
}
