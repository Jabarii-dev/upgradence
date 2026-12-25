'use client'
import {useState} from 'react'
export const repo='https://github.com/Jabarii-dev/upgradence'
export const json=v=>JSON.stringify(v,null,2)
const paths={
 arrow:'M4 12h16m-6-6 6 6-6 6',out:'M6 18 18 6M7 6h11v11',down:'M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5',
 box:'m12 2 10 5.5v10L12 23 2 17.5v-10L12 2Zm0 21V12L2 7.5M12 12l10-4.5M7 5l10 5',
 branch:'M6 3v12m0 0a3 3 0 1 0 .01 0M18 9a3 3 0 1 0-.01 0M18 9q0 9-9 9',
 grid:'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
 play:'M6 4v16l14-8z',tick:'m4 12 5 5L20 6',cross:'m6 6 12 12M6 18 18 6',
 shop:'M5 7h14l2 14H3L5 7Zm4 2V6a3 3 0 1 1 6 0v3',
 reading:'M12 6Q8 3 2 4v15q6-1 10 2 4-3 10-2V4q-6-1-10 2v15',
 shield:'M12 2 3 6v5q0 7 9 11 9-4 9-11V6l-9-4ZM8 12l3 3 5-6',
 code:'m7 7-5 5 5 5M17 7l5 5-5 5M14 4l-4 16',
 pulse:'M2 12h5l3-9 4 18 3-9h5',doc:'M5 2h9l5 5v15H5zM14 2v6h5M9 12h6M9 16h5',
 chart:'M4 20V10m8 10V4m8 16v-7',clock:'M12 2a10 10 0 1 0 .01 0M12 6v6l4 2',
 chevron:'m6 9 6 6 6-6',spark:'M10 4q1 8 8 9-7 1-8 9-1-8-8-9 7-1 8-9ZM19 2v6m-3-3h6',
 git:'M9 22v-3.5c-4 1.2-4-2-6-2.5m12 6v-3.5c0-1-.2-1.6-.8-2.2 4-.5 6.8-2.1 6.8-7 0-1.5-.6-2.9-1.7-4 .2-1 .2-2-.3-3.3-1.6 0-3.3 1-4.2 1.6a14 14 0 0 0-5.6 0C8.3 3 6.6 2 5 2c-.5 1.3-.5 2.3-.3 3.3C3.6 6.4 3 7.8 3 9.3c0 4.9 2.8 6.5 6.8 7-.6.6-.8 1.2-.8 2.2'
}
export function I({n,size=17}){return <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d={paths[n]}/></svg>}
export function Shell({examples,children}){
 return <><a className="skip" href="#main">Skip to workspace</a><header><div className="wrap bar">
 <a className="brand" href="/"><svg aria-hidden="true" width="31" height="32" viewBox="0 0 32 32"><path fill="currentColor" d="M1 14 16 2l15 12v7L16 9 1 21zM1 25l15-12 15 12v7L16 20 1 32z"/></svg>Upgradence</a>
 <nav aria-label="Workspace"><a aria-current={!examples?'page':undefined} href="/connect"><I n="branch"/>New migration</a><a aria-current={examples?'page':undefined} href="/examples"><I n="grid"/>Examples</a></nav>
 <a className="source" href={repo}><I n="git"/>GitHub <I n="out" size={14}/></a></div></header>
 <main id="main" className="wrap">{children}</main>
 <footer className="wrap"><span><I n="shield"/>Verification covers configured cases only.</span><a href={repo+'/tree/main/profiles'}>Verification profiles <I n="out" size={14}/></a></footer></>
}
export function Versions({from='4.22.3',to='5.3.0'}){
 return <div className="versions">Express <code>{from}</code><I n="arrow" size={20}/><code>{to}</code></div>
}
export function Badge({value,label}){
 const ok=value==='PASS',bad=value==='REJECT'||value==='ERROR'
 return <span className={'badge '+(ok?'ok':bad?'bad':'pending')}><I size={14} n={ok?'tick':bad?'cross':'clock'}/>{label||value}</span>
}
export function Metrics({items}){return <div className="metrics">{items.map(([title,v,icon])=><div key={title}><span><I n={icon}/>{title}</span><strong>{v}</strong></div>)}</div>}
export function Download({name,data,children}){
 return <a className="btn" download={name+'.json'} href={'data:application/json;charset=utf-8,'+encodeURIComponent(json(data))}><I n="down"/>{children}</a>
}
export function Pair({a,b,diff=false}){
 const left=a.split('\n'),right=b.split('\n')
 const other=[new Set(right),new Set(left)]
 let first=0,tail=0
 while(first<Math.min(left.length,right.length)&&left[first]===right[first])first++
 while(tail<Math.min(left.length,right.length)-first&&left.at(-tail-1)===right.at(-tail-1))tail++
 return <div className={'pair '+(diff?'diff':'')}>{[left,right].map((rows,i)=><div key={i}><small>{i?'Express 5 · Candidate':'Express 4 · Baseline'}</small>
 <pre tabIndex={0}>{rows.map((s,n)=><span key={n} className={n>=first&&n<rows.length-tail&&(!diff||!other[i].has(s))?(i?'add':'remove'):''}>{s||' '}</span>)}</pre></div>)}</div>
}
function Observation({row}){
 const [field,choose]=useState('http')
 return <div className="observation"><div className="tools">{Object.entries({http:'HTTP response',seed:'SQLite seed',final:'SQLite result'}).map(([key,name])=><button key={key} aria-pressed={field===key} onClick={()=>choose(key)}>{name}</button>)}</div>
 {row.after?<Pair a={json(row.before[field])} b={json(row.after[field])}/>:<><small>Recorded Express 4 baseline</small><pre tabIndex={0}>{json(row.before[field])}</pre></>}</div>
}
export function Cases({rows,profile}){
 return <section className="panel cases" aria-label="Behavior comparison"><div className="case labels"><span>Probe</span><span>Request</span><span>Express 4</span><span>{rows[0]?.after?"Express 5":"Replay"}</span><span>Result</span></div>
 {rows.map((row,i)=>{
 const r=profile.cases[i]?.request
 return <details key={row.name}><summary className="case"><strong>{row.name}</strong><code><b className={r?.method}>{r?.method}</b> {r?.path}</code><span>{row.before.http.status}</span><span>{row.after?.http.status??"—"}</span><Badge value={row.match?'PASS':'REJECT'} label={row.match?'Match':'Changed'}/><I n="chevron" size={15}/></summary><Observation row={row}/></details>
 })}</section>
}
