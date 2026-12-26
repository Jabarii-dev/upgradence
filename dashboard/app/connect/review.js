import {Provenance} from '../discovery'
import {Badge,Cases,Download,Metrics,Pair,I,json} from '../workspace'
export function Review({packet,profile}){
 const {review:run,digest}=packet
 const {trace,cases}=run
 const names={'dependency-only':'Dependency upgrade',rules:'Deterministic repair','body-compatibility':'JSON body guard',gemini:'Gemini proposal'}
 const fallback=trace.fallback
 return <section className="panel report">
 <div className="summary"><h2>Verification report</h2><Download name="upgradence-evidence" data={run}>Download evidence</Download></div>
 <Metrics items={[[ 'Verdict',<Badge value={run.verdict}/>,'shield'],['Matched',cases.length?cases.filter(c=>c.match).length+' / '+cases.length:'—','pulse'],['Gemini proposals',fallback.proposals,'branch'],['Total time',(trace.elapsedMs/1000).toFixed(1)+' s','clock']]}/>
 <div className="pad stack">
 <p>{cases.length?'Both versions passed the build or syntax check and original tests. Baseline '+(run.ms[0]/1000).toFixed(1)+'s · Candidate '+(run.ms[1]/1000).toFixed(1)+'s':'No verified candidate. Review the attempt history before retrying.'}</p>
 <h3 className="line"><I n={trace.model?'spark':'code'}/>Independent verification</h3>
 <p>Baseline · {(trace.baselineMs/1000).toFixed(1)} s · original tests and two captures passed</p>
 {trace.attempts.map(a=><div key={a.number} className="attempt"><strong>{a.number} · {names[a.stage]} · {(a.ms/1000).toFixed(1)} s</strong><Badge value={a.verdict}/><p>{a.diagnostic}</p>{a.diffs?.map(d=><p key={d.name}><code>{d.name}</code> · HTTP {d.before.http.status} → {d.after.http.status}</p>)}</div>)}
 <h3>Gemini fallback · {fallback.escalated?'Invoked':'Skipped'}</h3>
 <p>{fallback.consent?'Authorized for this run':'Consent off'} · {fallback.reason}</p>
 {fallback.trigger&&<p>Trigger · {fallback.trigger}</p>}
 {trace.model&&<p><code>{trace.model}</code> · {fallback.proposals} / 3 proposals</p>}
 {trace.model&&<details><summary>Gemini plan and usage<I n="chevron"/></summary>{trace.calls.map((c,i)=><p key={i}>{c.role} · {c.totalTokens??'unreported'} tokens ({c.inputTokens??'—'} in / {c.outputTokens??'—'} out) {c.failed?'· failed':''} · {(c.ms/1000).toFixed(1)}s {c.failure||''}</p>)}<pre>{json({modules:fallback.modules,excerpts:fallback.sharedSites,plan:trace.plan,verifiedAttempts:trace.attempts.filter(a=>a.stage==='gemini'&&a.edits).map(a=>({verdict:a.verdict,edits:a.edits}))})}</pre></details>}
 {run.discovery&&<Provenance data={run.discovery}/>}
 {cases.length>0&&<><h3>Behavior comparison</h3><Cases rows={cases} profile={run.discovery?{cases:run.discovery.requests}:profile}/><h3>Proposed file changes</h3></>}
 {Object.entries(run.files).map(([name,text])=><details key={name}><summary><I n="code"/>{run.prefix+name}<I n="chevron"/></summary><Pair diff a={run.originals[name]} b={text}/></details>)}
 <small>Review digest · SHA-256</small><code>{digest}</code></div></section>
}
