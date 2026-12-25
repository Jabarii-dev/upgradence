import {I} from './workspace'
export function Findings({report}){
 return <div className="stack findings">
 <div className="line"><I n="box"/><strong>{report.root} · Express {report.express||'unresolved'}{report.locked&&' / locked '+report.locked}</strong></div>
 <p>Found {report.manifest} and {report.lock} v{report.lockVersion}. Detected {report.routes.length} literal routes and {report.tests.length} test {report.tests.length===1?'file':'files'}.</p>
 <p><strong>{report.valid?'Ready for profile review':'Configuration required'}</strong> · {report.commands.build||'Check build command'}</p>
 {report.excluded?.map(x=><p key={x.name}>Excluded <code>{x.name}</code> · template contents omitted from execution and model input</p>)}
 <details><summary>Inspect inferred settings<I n="chevron"/></summary>
 <dl>{Object.entries({...report.commands,entry:report.entry,source:report.sources.join(', '),database:report.keys.join(', '),tables:report.tables.join(', ')}).map(([name,v])=><div key={name}><dt>{name}</dt><dd><code>{v||'Needs configuration'}</code></dd></div>)}</dl>
 {report.routes.map((r,i)=><p key={i}><code>{r.method} {r.path}</code> · {r.file} L{r.line} · {r.tests.length} matching test files</p>)}
 <p>Configuration · {report.provenance.source==='inferred'?'Inferred draft':'User-supplied profile'}</p>
 <p>Manifest fields are direct observations. Routes and request shapes are inferred from literal code. Database reset requires two matching baseline captures.</p>
 </details>
 {report.unknowns.map(u=><p key={u} className="pending">{u}</p>)}
 </div>
}
export function Provenance({data}){
 const generated=data.accepted.filter(c=>c.origin==='generated')
 return <section className="stack findings">
 <h3 className="line"><I n="shield"/>Protected baseline</h3>
 <p>{data.accepted.length-generated.length} supplied or inferred · {generated.length} generated · {data.rejected.length} excluded · {data.captures} captures</p>
 <details><summary>Coverage and probe origins<I n="chevron"/></summary>
 {data.coverage.map((r,i)=><p key={i}><code>{r.method} {r.path}</code> · {r.count} cases</p>)}
 <hr/>
 {data.accepted.map(c=><p key={c.name}><strong>{c.kind||c.name}</strong> · {c.origin} · HTTP {c.status} {c.evidence&&<code>{c.endpoint} · {c.evidence.file} L{c.evidence.line}</code>}</p>)}
 {data.rejected.map((c,i)=><p key={i} className="pending">{c.endpoint} · {c.kind} · {c.reason}</p>)}
 </details>
 <small>Frozen evidence · SHA-256</small><code>{data.hash}</code>
 </section>
}
