import {useState} from 'react'
import {I} from '../workspace'

const labels={eligible:'Eligible',review:'Needs review',unsupported:'Unsupported',other:'Not applicable'}
export function Picker({scan,onOpen,onManual}){
 const [chosen,pick]=useState(scan?.auto?[scan.auto]:[])
 const [custom,type]=useState('')
 const apps=scan?.apps||[]
 const folders=scan?.folders||apps.map(a=>a.root)
 const candidates=apps.filter(a=>a.status==='eligible'||a.status==='review')
 const others=apps.filter(a=>!candidates.includes(a))
 function row(a){
   const selectable=!!a.report
   return <div className="appRow" key={a.root}>
    <div className="appTitle">{selectable?<label><input type="checkbox" checked={chosen.includes(a.root)}
      onChange={e=>pick(e.target.checked?[...chosen,a.root]:chosen.filter(r=>r!==a.root))}/><code>{a.root}</code></label>:<code>{a.root}</code>}
      <span className={'state '+a.status}>{labels[a.status]}</span></div>
    <strong>{a.stack}{a.target&&' → '+a.target}</strong>
    <p>{a.reason}</p>
   </div>
 }
 return <>
 {scan&&<section className="smart stack" aria-live="polite">
   <div className="sectionHead"><h3>{apps.filter(a=>a.status==='eligible').length} eligible · {apps.filter(a=>a.status==='review').length} for review</h3><code>{scan.sha.slice(0,8)}</code></div>
   <p>{scan.auto?'The only eligible app is open below.':candidates.length?'Choose one or more backends to review.':'No eligible Express 4 backend found.'} No tests have run.</p>
   {candidates.map(row)}
   {others.length>0&&<details open={!candidates.length}><summary>Not applicable or unsupported ({others.length})<I n="chevron"/></summary>{others.map(row)}</details>}
   {candidates.some(a=>a.report)&&<button disabled={!chosen.length} onClick={()=>onOpen(apps.filter(a=>chosen.includes(a.root)))}>Review selected apps ({chosen.length})</button>}
 </section>}
 <details><summary>Manual selection <I n="chevron"/></summary>
   <div className="stack">
   <p>Inspect a package by folder. Use . for the root. The same safety checks apply.</p>
   {folders.length>0&&<label>Discovered folders<select value={folders.includes(custom)?custom:''} onChange={e=>type(e.target.value)}><option value="">Select a folder</option>{folders.map(folder=><option key={folder}>{folder}</option>)}</select></label>}
   <label>Custom root<input value={custom} placeholder="services/api" onChange={e=>type(e.target.value)}/></label>
   <button disabled={!custom.trim()} onClick={()=>onManual(custom.trim())}>Inspect folder</button>
   </div>
 </details></>
}
