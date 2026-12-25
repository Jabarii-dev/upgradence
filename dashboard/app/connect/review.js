import {Provenance} from '../discovery'
import {Badge,Cases,Download,Metrics,Pair,I,json} from '../workspace'
export function Review({packet,profile}){
 const {review:run,digest}=packet
 const {trace,cases}=run
 return <section className="panel report">
 <div className="summary"><h2>Verification report</h2><Download name="upgradence-evidence" data={run}>Download evidence</Download></div>
 <Metrics items={[[ 'Verdict',<Badge value={run.verdict}/>,'shield'],['Matched',cases.length?cases.filter(c=>c.match).length+' / '+cases.length:'—','pulse'],['Proposals',trace.attempts.length,'branch'],['Total time',(trace.elapsedMs/1000).toFixed(1)+' s','clock']]}/>
 <div className="pad stack">
 <p>{cases.length?'Both versions passed the build or syntax check and original tests. Baseline '+(run.ms[0]/1000).toFixed(1)+'s · Candidate '+(run.ms[1]/1000).toFixed(1)+'s':'No verified candidate. Review the attempt history before retrying.'}</p>
 <h3 className="line"><I n={trace.model?'spark':'code'}/>{trace.model||(trace.mode==='dependency-only'?'Dependency-only verification':trace.mode==='body-compatibility'?'JSON body compatibility check':'Deterministic rules')}</h3>
 {trace.bump&&<p>Upgrade without repair · {trace.bump.diagnostic}</p>}
 {trace.attempts.map(a=><div key={a.number} className="attempt"><strong>Attempt {a.number}</strong><Badge value={a.verdict}/><p>{a.diagnostic}</p>{a.diffs?.map(d=><p key={d.name}><code>{d.name}</code> · HTTP {d.before.http.status} → {d.after.http.status}</p>)}</div>)}
 {trace.model&&<details><summary>Gemini plan and usage<I n="chevron"/></summary>{trace.calls.map((c,i)=><p key={i}>{c.role} · {c.totalTokens??'unreported'} tokens · {(c.ms/1000).toFixed(1)}s</p>)}<pre>{json(trace.plan)}</pre></details>}
 {run.discovery&&<Provenance data={run.discovery}/>}
 {cases.length>0&&<><h3>Behavior comparison</h3><Cases rows={cases} profile={run.discovery?{cases:run.discovery.requests}:profile}/><h3>Proposed file changes</h3></>}
 {Object.entries(run.files).map(([name,text])=><details key={name}><summary><I n="code"/>{run.prefix+name}<I n="chevron"/></summary><Pair diff a={run.originals[name]} b={text}/></details>)}
 <small>Review digest · SHA-256</small><code>{digest}</code></div></section>
}
