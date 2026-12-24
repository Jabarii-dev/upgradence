'use client'
import {useState} from 'react'
import shop from '../../samples/shop.json'
import reading from '../../samples/reading.json'

const repo='https://github.com/Jabarii-dev/upgradence'
const apps={shop,reading}
const tabs=['Behavior','Source changes','Evidence','Benchmark']
const json=v=>JSON.stringify(v,null,2)
export default function Dashboard(){
 const [project,select]=useState('shop'),[tab,set]=useState(0),[live,save]=useState(null),[busy,loading]=useState(false),[error,warn]=useState('')
 const sample=apps[project],isShop=project==='shop'
 const {p,id,result,edits,baseline}=sample
 const pr=repo+(isShop?'-demo-shop':'')+'/pull/1'
 const action=repo+'/actions/runs/'+id
 const passed=live?live.cases.filter(c=>c.match).length:baseline.length
 async function run(){
  loading(true);warn('');save(null);set(0)
  try{
   const r=await fetch('/api/replay?project='+project,{method:'POST'})
   if(!r.ok)throw Error('Replay unavailable. Try again or open the Docker run.')
   save(await r.json())
  }catch(e){warn(e.message)}finally{loading(false)}
 }
 return <><header><div><strong><svg width="28" height="28" viewBox="0 0 28 28" fill="none" stroke="#8cf8cc" strokeWidth="3.3"><path d="M3 14 14 4l11 10M3 23l11-10 11 10"/></svg>Upgradence</strong><span> / &nbsp; Demo projects</span><a href={repo}>GitHub ↗</a></div></header>
 <main><section className="intro"><div><small>WORKSPACE &nbsp; / &nbsp; EXPRESS</small><h1>Demo projects</h1><a href="/connect">Connect your GitHub repository →</a></div>
 <label>Project<select disabled={busy} value={project} onChange={e=>{select(e.target.value);save(null);warn('');set(0)}}><option value="shop">Shop API · TypeScript</option><option value="reading">Reading list · JavaScript</option></select></label></section>
 <article className="hero"><div><small>{isShop?'SHOP API':'READING LIST'} &nbsp; / &nbsp; {live?'LIVE REPLAY':'VERIFIED DOCKER RUN'}</small>
 <h2>Express <b>4.22.3</b> <i>→</i> <b>5.3.0</b></h2>
 <p>{busy?'Sending requests to both versions…':error||(''+passed+' of '+baseline.length+' cases matched · '+(live?live.ms+' ms · '+live.id.slice(0,8):'GitHub Actions #'+id))}</p>
 <button onClick={run} disabled={busy}>{busy?'Running…':'▶  Run live replay'}</button> <a href={pr}>Draft PR ↗</a></div>
 <div className="graph"><small>HTTP + SQLITE</small><div className="bars">{baseline.map((r,i)=><span title={r.name} key={i} className={busy?'busy':live&&!live.cases[i].match?'bad':''}/>)}</div><strong aria-live="polite">{busy?'Checking':error?'Error':live?.verdict||result.verdict}</strong></div></article>
 <p className="note">Live replay runs both prepared versions with fresh SQLite data. <a href={action}>Docker verification ↗</a> includes the build and original tests.</p>
 <nav>{tabs.map((t,i)=><button key={t} aria-pressed={tab===i} onClick={()=>set(i)}>{t}</button>)}</nav>
 {tab===0&&<article><div className="row label"><span>Probe / route</span><span>Express 4</span><span>Express 5</span><span>Result</span></div>
 {p.cases.map(({name,request},i)=>{
 const before=live?.cases[i].before||baseline[i],after=live?.cases[i].after||baseline[i]
 return <details key={name}><summary className="row"><span><strong>{name}</strong><code>{request.method} {request.path}</code></span><span>{before.http.status}</span><span>{after.http.status}</span><span className={live&&!live.cases[i].match?'fail':'ok'}>{live&&!live.cases[i].match?'Changed':'✓ Match'}</span></summary>
 <div className="pair"><div>Express 4<pre>{json(before)}</pre></div><div>Express 5<pre>{json(after)}</pre></div></div></details>})}</article>}
 {tab===1&&<article className="pad"><h3>{p.source}</h3>{edits.map(e=><div key={e.line}><code>Line {e.line}</code><pre className="minus">− {e.before}</pre>{e.after&&<pre className="plus">+ {e.after}</pre>}</div>)}<a download href={'/'+project+'.patch'}>Download full patch ↓</a></article>}
 {tab===2&&<article className="pad"><h3>Evidence and reproduction</h3>
 <p>Read-only GitHub Actions ran the deterministic migration rules on {p.root}. The local publisher handles repository writes separately.</p>
 <a href={action}>Workflow and artifacts ↗</a> · <a href={pr}>Review draft PR ↗</a> · <a href={repo+'/actions/workflows/verify.yml'}>Run workflow on GitHub ↗</a>
 <p>Maintainers can dispatch new Docker runs. To verify independently, clone the platform and run these commands with Node 22 and Docker.</p>
 <pre>npm ci --ignore-scripts{'\n'}npm run project -- profiles/{project}.json . rules</pre>
 <p>The hosted replay uses reviewed sample modules, Node SQLite and an adapter for the shop. It compares each result with the recorded Docker baseline. It does not run arbitrary repository code or call a model.</p>
 {live&&<a download={project+'-replay.json'} href={'data:application/json;charset=utf-8,'+encodeURIComponent(json(live))}>Download live results ↓</a>}
 <pre>{json(result)}</pre></article>}
 {tab===3&&<article className="pad"><h3>Shop benchmark</h3><p>Single recorded comparison on the shop only. Verification stopped at failed checks.</p>
 {['Dependency bump · tests failed · 20.62 s','Official recipe · build failed · 17.38 s','Gemini patch replay · 14/14 matched · 39.59 s'].map(t=><h4 key={t}>{t}</h4>)}
 <p>The original Gemini run used 9,358 tokens in 139.36 seconds. Proposal 1 failed edit policy. Proposal 2 passed the original tests but returned 500 on empty and unparsed requests. Proposal 3 restored both 400 responses.</p></article>}
 <footer>Evidence covers the configured cases only. &nbsp; <a href={repo+'/tree/main/profiles'}>Verification profiles ↗</a></footer>
 </main></>
}
