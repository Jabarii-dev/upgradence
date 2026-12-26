import {I,repo} from '../workspace'
import shop from '../../samples/shop.json'
import reading from '../../samples/reading.json'

function Diagram(){
 return <svg className="diagram" viewBox="0 0 500 350" fill="none" aria-hidden="true">
 <defs>
 <pattern id="mesh" width="48" height="24" patternUnits="userSpaceOnUse"><path d="M0 0 48 24M0 24 48 0" stroke="#59787a" strokeOpacity=".26" strokeWidth=".8"/></pattern>
 <linearGradient id="plate" x2="1" y2="1"><stop stopColor="#304547"/><stop offset="1" stopColor="#142124"/></linearGradient>
 <linearGradient id="cap" x2=".9" y2="1"><stop stopColor="#95ffda"/><stop offset="1" stopColor="#39c499"/></linearGradient>
 <radialGradient id="halo"><stop stopColor="#38dfa5" stopOpacity=".2"/><stop offset="1" stopColor="#38dfa5" stopOpacity="0"/></radialGradient>
 </defs>
 <ellipse cx="254" cy="177" rx="233" ry="180" fill="url(#halo)"/>
 <path d="M0 0H500V350H0z" fill="url(#mesh)"/>
 <g stroke="#67d6b3" strokeWidth="1.2"><path d="M25 219 140 162M346 144l90-45h48M264 286l-58 29h-73M349 210l94 47M55 78l96 48" strokeDasharray="4 4"/>
 {[[25,219],[484,99],[133,315],[443,257],[55,78]].map(([x,y])=><circle key={x} cx={x} cy={y} r="3" fill="#80efca"/>)}</g>
 {[224,171,118].map((y,i)=><g key={y} transform={'translate(254 '+y+')'} strokeLinejoin="round">
 <path d="M-125 0v14q0 5 7 9L-9 78q9 4 18 0l109-55q7-4 7-9V0" fill={i===2?'#228665':'#142023'} stroke={i===2?'#85f6cd':'#648988'}/>
 <path d="M-118-8-10-63q10-5 20 0L118-8q14 8 0 16L10 63q-10 5-20 0L-118 8q-14-8 0-16Z" fill={i===2?'url(#cap)':'url(#plate)'} stroke={i===2?'#b6ffe6':'#81aeaa'} strokeWidth="1.5"/>
 {i!==2&&<><path d="m-105 0 105-54L105 0 0 54z" stroke="#6ce8ba" strokeDasharray="4 5"/><path d="m-105 22 18 9m5 2 4 2" stroke="#77f8c8" strokeWidth="3" strokeLinecap="round"/></>}
 </g>)}
 <path d="m206 122 36 18 61-34" stroke="#113d33" strokeWidth="12" strokeLinecap="round" strokeLinejoin="round"/>
 <path d="M121 120v113m266-113v113" stroke="#9aeed4" strokeDasharray="3 6" opacity=".6"/>
 {[[45,258,'v4.22.3'],[365,44,'v5.3.0']].map(([x,y,v])=><g key={v} transform={'translate('+x+' '+y+')'}><rect width="86" height="30" rx="6" fill="#101a1e" stroke="#46615e"/><text x="43" y="20" textAnchor="middle" fill="#b0f9df" fontSize="13" fontFamily="monospace">{v}</text></g>)}
 </svg>
}
export function Requirements(){
 return <section className="panel req">
 <details><summary><I n="box"/><strong>Repository requirements</strong><span>Public · Node.js 22 · Express 4 · npm · SQLite</span><I n="chevron"/></summary>
 <div className="pad stack"><p>Choose a personal public repository you own. For React + Node, set the profile root to the standalone backend directory, such as <code>server</code>. Only the backend is verified. Shared npm workspaces and frontend-only apps are unsupported.</p>
 <p>Use Express 4 with a matching npm lockfile, an original test suite, a node start script and resettable SQLite (node:sqlite or better-sqlite3 12.6.2 or 12.11.1). Plain JavaScript without a build script gets an entry syntax check. Discovery follows literal routes and CommonJS router mounts. Review inferred settings before running.</p>
 <p>Use Smart Discovery to locate an npm package and inspect its proposed profile. Review auth, writes and reset before execution. Use up to 60 text files (500 KB each, 1.2 MB total), 800 lockfile entries and 20 synthetic HTTP probes. Fallback analysis is limited to a 32 KB source file and 40 sites.</p>
 <p><a href={repo+'-demo-shop/fork'} target="_blank" rel="noreferrer">Fork the demo shop ↗</a> to your personal account. Keep the default name, connect GitHub and install Upgradence on your fork. Select it to load its verification profile automatically.</p></div></details></section>
}
export default function Intro({state,busy}){
 return <><section className="panel welcome"><div className="pitch">
 <small className="eyebrow"><I n="branch"/>Express 4 → 5 migration</small>
 <h1>Upgrade Express<br/><em>with evidence.</em></h1>
 <p>Compare HTTP responses and SQLite data before and after the upgrade. Review every change before opening a draft pull request.</p>
 <div className="actions">{state?.configured===false?<a className="btn" href="https://upgradence-dashboard.vercel.app/connect"><I n="git"/>Hosted sign-in <I n="out" size={14}/></a>:busy?<span role="status">{busy}</span>:<a className="btn primary" href="/api/github/login"><I n="git" size={19}/>Connect GitHub</a>}
 <a className={state?.configured===false?"btn primary":"btn"} href="/examples"><I n="play" size={15}/>Try a replay</a></div>
 </div><Diagram/></section>
 <div className="sectionHead"><h2>Explore an example</h2><span>No sign-in required</span></div>
 <div className="samples">{[['shop','Shop API','TypeScript',shop],['reading','Reading list','JavaScript',reading]].map(([id,title,lang,data])=><a key={id} href={'/examples?project='+id} className={'panel sample '+id}>
 <span className="tile"><I n={id} size={23}/></span><div><h3>{title}</h3><p>{lang} · {data.p.cases.length} probes · SQLite</p></div><I n="arrow" size={20}/></a>)}</div>
 <Requirements/>
 <details className="info"><summary>How GitHub access and source sharing work <I n="chevron" size={14}/></summary>
 <p>Sign in with your own account. GitHub lists Jabarii-dev as the app developer. Install on selected repositories only. Contents and pull request write permissions enable draft creation after approval. Vercel sandboxes run your code. Use synthetic data only. Optional Gemini fallback requires consent for each run. Review masked JavaScript excerpts across detected route modules before sharing them, opaque module IDs, line numbers and limited diagnostics with Gemini.</p></details></>
}
