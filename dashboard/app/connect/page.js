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
 const [gemini,optIn]=useState(false)
 const run=packet?.review
 async function task(label,fn){
   wait(label);warn('')
   try{await fn()}catch(e){warn(e.message)}finally{wait('')}
 }
 function reset(){optIn(false);review(null);check(null);sign('');done('');warn('')}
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
 <article className="pad"><small>BEFORE YOU CONNECT</small>
 <h3>Try the demo shop or bring your own Express 4 API</h3>
 <p><strong>Supported today</strong> · Personal public repositories with Node.js 22, Express 4, npm, SQLite, a build, tests and a verification profile. This migration targets Express 5 only.</p>
 <p><a href="https://github.com/Jabarii-dev/upgradence-demo-shop/fork" target="_blank" rel="noreferrer">Fork the demo shop ↗</a> to your personal GitHub account. Keep the default name and click Create fork. Connect GitHub, install Upgradence on your fork, then select it here. The shop profile loads automatically.</p>
 <details><summary>Which other repositories work?</summary><p>Choose a public repository you own. The selected app directory needs a pinned Express 4 dependency, npm lockfile, Node 22 build, tests, a node start script and supported Express calls in one JS or TS source file. Provide a profile with synthetic HTTP cases and a seeded SQLite database using better-sqlite3 12.11.1. Check compatibility before running.</p><p>Supported patterns include app.del(), two-argument res.json(), express.urlencoded() and destructuring req.body. At least one supported pattern is required.</p><p>Choose one app directory with up to 60 text files (500 KB each, 1.2 MB total), 800 lockfile entries and 20 probes. Gemini accepts up to 32 KB of source and 40 editable lines. Frontend-only projects and other stacks are outside this migration.</p><a href="https://github.com/Jabarii-dev/upgradence/tree/main/profiles">See verification profiles ↗</a></details></article>
 {!state?.connected?<article className="pad"><small>YOUR WORKSPACE</small><h3>Upgrade your Express app with evidence</h3>
 <ol><li>Sign in to GitHub and select a public repository you own.</li><li>Choose what to test. Run the original and upgraded app in isolated environments.</li><li>Compare the results and changes. Only you decide whether to open a draft PR.</li></ol>
 {state?.configured===false?'Registration pending':!busy&&login}
 <p>GitHub lists Jabarii-dev as the app developer. Use your own account. Install on selected repositories only. Contents and pull request permissions allow draft creation after your approval.</p>
 <p>Use synthetic test data only. Rules mode keeps source out of AI providers. Gemini repair requires your consent.</p><a href="/examples">Explore the shop and reading-list demos instead →</a></article>:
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
 <p>Express {checked.plan.version} → 5.3.0 · {checked.plan.edits.length} editable lines · {checked.plan.cases} probes</p>
 <p>Verify the build, tests and HTTP / SQLite behavior in isolated sandboxes. Rules mode is the default. Keep this tab open for up to several minutes.</p>
 {checked.gemini?<label className="share"><input type="checkbox" disabled={!!busy||!!link} checked={gemini} onChange={e=>{optIn(e.target.checked);review(null);sign('')}}/><span><strong>Use Gemini autonomous repair</strong><br/>I authorize sending <code>{checked.plan.source}</code> and limited repair diagnostics to Google Gemini for this run. Use only synthetic, secret-free code. Gemini can propose up to three patches. Each must pass independent checks.</span></label>:<p>Gemini is unavailable. Rules mode is available.</p>}
 <button className="primary" disabled={!!busy||!!link} onClick={()=>task(gemini?'Checking baseline and dependency bump, then running Gemini repair and verification…':'Running isolated baseline and candidate checks…',async()=>{review(null);sign('');const mode=gemini?'gemini':'rules';optIn(false);review(await api('run',{...input(),mode,consent:gemini,sha:checked.head.sha,profileHash:checked.profileHash}))})}>{gemini?'Run Gemini repair':'Run migration'}</button></article>}
 {run&&<article className="pad"><small>03 / REVIEW</small><h3>{run.verdict} · {run.cases.length?run.cases.filter(c=>c.match).length+"/"+run.cases.length+" matched":"No verified candidate"}</h3>
 {run.cases.length>0&&<p>Both builds and test commands passed. Baseline {(run.ms[0]/1000).toFixed(1)}s · Candidate {(run.ms[1]/1000).toFixed(1)}s</p>}
 <p><strong>{run.trace.model||'Deterministic rules'}</strong> · {run.trace.attempts.length} proposal(s) · {(run.trace.elapsedMs/1000).toFixed(1)}s total</p>
 {run.trace.bump&&<p>Upgrade without repair · {run.trace.bump.diagnostic}</p>}
 {run.trace.attempts.map(a=><p key={a.number}>Attempt {a.number} · {a.verdict} {a.diagnostic}</p>)}
 {run.trace.model&&<details><summary>Gemini plan and usage</summary>{run.trace.calls.map((c,i)=><p key={i}>{c.role} · {c.totalTokens??'unreported'} tokens · {(c.ms/1000).toFixed(1)}s</p>)}<pre>{json(run.trace.plan)}</pre></details>}
 <a download="upgradence-evidence.json" href={'data:application/json;charset=utf-8,'+encodeURIComponent(json(run))}>Download evidence ↓</a>
 {run.cases.map(c=><details key={c.name}><summary>{c.match?'✓':'Changed'} {c.name} · HTTP {c.before.http.status} → {c.after.http.status}</summary><pre>{json(c)}</pre></details>)}
 {run.cases.length>0&&<h3>Proposed file changes</h3>}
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
