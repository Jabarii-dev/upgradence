import { DatabaseSync } from 'node:sqlite'
import { mkdirSync } from 'node:fs'
export const transitions={
  START:['CAPTURE'],CAPTURE:['PLAN'],PLAN:['PATCH'],PATCH:['VERIFY','REJECT'],
  VERIFY:['PASS','REJECT'],REJECT:['PATCH'],PASS:['REVIEW'],REVIEW:[],BLOCKED:[]
} as const
type State=keyof typeof transitions
export function journal(id:string,file='.runs/runs.sqlite') {
  mkdirSync('.runs',{recursive:true})
  const db=new DatabaseSync(file)
  db.exec('CREATE TABLE IF NOT EXISTS events (seq INTEGER PRIMARY KEY, run TEXT, state TEXT, attempt INTEGER, at TEXT, elapsed_ms INTEGER, details TEXT)')
  const insert=db.prepare('INSERT INTO events(run,state,attempt,at,elapsed_ms,details) VALUES(?,?,?,?,?,?)')
  let state:State='START', attempt=0
  const start=Date.now()
  function record(data:object) {
    insert.run(id,state,attempt,new Date().toISOString(),Date.now()-start,JSON.stringify(data))
    console.log(state,attempt,JSON.stringify(data).slice(0,500))
  }
  function move(next:State,data:object={}) {
    if(next!=='BLOCKED' && !(transitions[state] as readonly string[]).includes(next)) throw Error('Invalid transition')
    if(next==='PATCH' && attempt>=3) throw Error('Attempt limit')
    if(next==='PATCH') attempt++
    state=next
    record(data)
  }
  return {move,record,close:()=>db.close()}
}
