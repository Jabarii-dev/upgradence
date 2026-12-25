import results from '../../samples/evaluation.json'
import {Badge,I,json} from '../workspace'
import {Findings,Provenance} from '../discovery'

const duration=ms=>(ms/1000).toFixed(2)+' s'
export default function Matrix(){
 return <section className="panel pad stack comparison">
 <small className="eyebrow"><I n="chart"/>Recorded Docker evaluation</small>
 <h2>Three repositories · one verification policy</h2>
 <p>All three examples are first-party synthetic apps. Parcel desk was authored for this comparison and had no existing profile. Each row uses the same pinned revision, original tests, target lock and frozen HTTP and SQLite expectations across methods. Live example replay is separate.</p>
 <small className="scrollHint">Scroll across for probes, verdict and time →</small>
 <div className="scroll" tabIndex={0}><table><thead><tr><th>Repository</th><th>Method</th><th>Build</th><th>Tests</th><th>Probes</th><th>Verdict</th><th>Wall time</th></tr></thead>
 <tbody>{results.map(r=>r.cells.map((c,i)=><tr key={r.commit+c.method}>
 {i===0&&<th rowSpan={r.cells.length}>{r.name}<br/><code>{r.commit.slice(0,8)}</code></th>}
 <td>{c.method}</td><td>{c.build}</td><td>{c.tests}</td><td>{c.probes}</td><td><Badge value={c.verdict}/></td><td>{duration(c.ms)}</td></tr>))}</tbody></table></div>
 <p>Times include each method’s work and verification after shared setup. Setup includes two baseline captures and dependency provisioning. A failed build or test stops replay. Gemini ran live during this evaluation. Model pricing was unavailable.</p>
 {results.map(r=><details key={r.commit}>
 <summary>{r.name} · {r.accepted.filter(c=>c.origin==='generated').length} generated probes<I n="chevron"/></summary>
 <div className="stack">
 {r.previous&&<p className="pending">An earlier evaluation stopped at {r.previous.cells.find(c=>c.verdict==='ERROR')?.reason}. The full comparison ran again with identical baseline, harness and target-lock hashes. The dossier retains both results.</p>}
 <p>{r.profile} · Setup {duration(r.setupMs)} · Express {r.from} → {r.to} · Tamper test {r.tamper}</p>
 <Findings report={r.discovery}/><Provenance data={r}/>
 {r.cells.map(c=><section className="stack" key={c.method}>
 <h3>{c.method} · {c.verdict}</h3>
 <p>Including shared setup · {duration(c.wallWithSetupMs)}</p>
 <p>{c.security}{c.reason&&' · '+c.reason}{c.model&&' · '+c.model+' · '+c.attempts.length+(c.attempts.length===1?' proposal · ':' proposals · ')+c.calls.reduce((sum,call)=>sum+(call.totalTokens??0),0)+' reported tokens'}{c.recipe&&' · '+c.recipe.cli+' · recipe '+c.recipe.versions[0].split('/')[1].split('--')[0]}</p>
 {c.attempts.map(a=><p key={a.n}>Attempt {a.n} · {a.verdict} {a.reason}</p>)}
 {c.diffs?.map(d=><div key={d.name}><strong>{r.accepted.find(a=>a.name===d.name)?.kind||d.name} · {d.origin}</strong>
 <p>{d.http?'HTTP '+d.http.join(' → '):'HTTP matched'} · {d.db.length?'SQLite changed ('+d.db.join(', ')+')':'SQLite matched'}</p>
 {d.example&&<details><summary>Inspect request and observations<I n="chevron"/></summary><pre>{json(d.example)}</pre></details>}</div>)}
 </section>)}
 <p>Separate deterministic control · {r.control?.verdict} · {r.control?.probes} matched</p>
 <a className="btn" href={'/evaluation/'+r.commit+'.json'} download><I n="down"/>Download repository dossier</a>
 </div></details>)}
 <details><summary>Reproduce on Node 22 and Docker<I n="chevron"/></summary>
 <p>Use the source checkout and synthetic snapshots. The evaluation contacts Gemini and consumes quota. Set GEMINI_API_KEY in the ignored root .env only after reviewing the source.</p>
 <pre>{'npm ci --ignore-scripts\nnpm ci --prefix dashboard --ignore-scripts\nnode engine/prepare-evaluation.mjs\ndocker build -t upg-recipe-cache:2.2.1 -f engine/eval-recipe.Dockerfile .runs/recipe-cache\nnpm run evaluate:three'}</pre></details>
 </section>
}
