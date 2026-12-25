'use client'
import {useState,useEffect} from 'react'
import Matrix from './matrix'
import shop from '../../samples/shop.json'
import reading from '../../samples/reading.json'
import {Shell,I,Versions,Badge,Metrics,Download,Pair,Cases,json,repo} from '../workspace'

const apps={shop,reading}
const tabs=['Behavior','Source changes','Evidence','Benchmark']
export default function Dashboard(){
 const [project,select]=useState('shop'),[tab,set]=useState(0),[live,save]=useState(null),[busy,loading]=useState(false),[error,warn]=useState('')
 useEffect(()=>{if(new URLSearchParams(location.search).get('project')==='reading')select('reading')},[])
 const {p,id,result,edits,baseline}=apps[project]
 const pr=repo+(project==='shop'?'-demo-shop':'')+'/pull/1'
 const action=repo+'/actions/runs/'+id
 const rows=live?.cases??baseline.map(before=>({name:before.name,before,match:result.verdict==='PASS'}))
 const verdict=live?.verdict||result.verdict
 async function run(){
  loading(true);warn('');set(0)
  try{
   const r=await fetch('/api/replay?project='+project,{method:'POST'})
   if(!r.ok)throw Error('Replay unavailable. Retry or inspect the Docker verification.')
   save(await r.json())
  }catch(e){warn(e.message)}finally{loading(false)}
 }
 return <Shell examples>
 <section className="heading"><div><small className="eyebrow">Verification workspace</small><h1>Example replay</h1></div>
 <label>Project<select disabled={busy} value={project} onChange={e=>{
 const value=e.target.value;select(value);save(null);warn('');set(0);history.replaceState(null,'','/examples?project='+value)
 }}><option value="shop">Shop API · TypeScript</option><option value="reading">Reading list · JavaScript</option></select></label></section>
 <section className="panel overview">
 <div className="summary"><div className="stack"><small className="line"><I n="box"/>{p.root}</small><Versions from={result.from} to={result.to}/></div>
 <div className="actions"><a className="btn" href={pr}>Draft PR <I n="out"/></a><button className="primary" onClick={run} disabled={busy}><I n={busy?'clock':'play'}/>{busy?'Replaying…':'Run live replay'}</button></div></div>
 <Metrics items={[[live?'Replay verdict':'Docker verdict',<Badge value={verdict}/>,'shield'],['Probes matched',rows.filter(r=>r.match).length+' / '+rows.length,'pulse'],['Source edits',edits.length,'code'],live?['Replay time',live.ms+' ms','clock']:['Docker run',<a href={action}>#{id} ↗</a>,'branch']]}/>
 </section>
 <div className="note" role="status">{busy?'Running both versions with fresh SQLite data. Previous results remain visible.':live?'Live replay · '+live.id.slice(0,8)+' · Compared both prepared versions with the recorded baseline.':'Recorded Docker verification · Run a live replay to compare both versions with fresh SQLite data.'} <a href={action}>Build &amp; tests ↗</a></div>
 {error&&<div role="alert">{error}</div>}
 <nav className="tabs" aria-label="Review sections">{tabs.map((t,i)=><button key={t} aria-pressed={tab===i} onClick={()=>set(i)}><I n={['pulse','code','doc','chart'][i]}/>{t}</button>)}</nav>
 {tab===0&&<Cases key={live?.id||project} rows={rows} profile={p}/>}
 {tab===1&&<article className="panel pad stack"><div className="sectionHead"><h3>{p.source}</h3><a download href={'/'+project+'.patch'}><I n="down"/>Full patch</a></div>
 {edits.map(e=><div key={e.line}><small>Line {e.line}</small><Pair a={e.before} b={e.after||''}/></div>)}</article>}
 {tab===2&&<article className="panel pad stack"><h2>Evidence and reproduction</h2>
 <p>Read-only GitHub Actions ran the deterministic rules on {p.root}. The local publisher handles repository writes separately.</p>
 <div className="actions"><a className="btn" href={action}>Workflow artifacts ↗</a><a className="btn" href={pr}>Review draft PR ↗</a><a href={repo+'/actions/workflows/verify.yml'}>Run workflow ↗</a></div>
 <p>Maintainers can dispatch new Docker runs. To verify independently, clone the platform and run these commands with Node 22 and Docker.</p>
 <pre>npm ci --ignore-scripts{'\n'}npm run project -- profiles/{project}.json . rules</pre>
 <p>The hosted replay uses reviewed sample modules, Node SQLite and a shop adapter. It runs without calling a model or executing arbitrary repository code.</p>
 {live&&<Download name={project+'-replay'} data={live}>Download replay results</Download>}
 <small>Recorded Docker result</small><pre>{json(result)}</pre></article>}
 {tab===3&&<><Matrix/><article className="panel pad stack"><h2>Earlier shop benchmark · patch replay</h2><p>One recorded comparison on the shop only. Verification stopped at failed checks.</p>
 <table><thead><tr><th>Method</th><th>Outcome</th><th>Duration</th></tr></thead><tbody>
 {['Dependency bump','Official recipe','Gemini patch replay'].map((t,i)=><tr key={t}><td>{t}</td><td className={i===2?'ok':'bad'}>{['Tests failed','Build failed','14/14 matched'][i]}</td><td>{[20.62,17.38,39.59][i]} s</td></tr>)}</tbody></table>
 <p>The original Gemini run used 9,358 tokens in 139.36 seconds. Proposal 1 failed edit policy. Proposal 2 passed the original tests but returned 500 on empty and unparsed requests. Proposal 3 restored both 400 responses.</p></article></>}
 </Shell>
}
