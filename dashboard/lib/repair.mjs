import {isDeepStrictEqual as equal} from 'node:util'
import {agents,modelId} from './shared/agents.mjs'
import {apply,Rejected,proposalFor} from './shared/policy.mjs'

export class Blocked extends Error {}
export class CheckFailed extends Blocked {}
export function repairMode(input){
  if(input.mode===undefined||input.mode==='rules')return 'rules'
  if(input.mode!=='gemini'||input.consent!==true)throw new Blocked('Confirm source sharing before starting Gemini.')
  if(!process.env.GEMINI_API_KEY?.trim())throw new Blocked('Gemini is unavailable. Choose rules or try later.')
  return 'gemini'
}
function compare(before,after){
  return before.observations.map((a,i)=>({name:a.name,match:equal(a,after.observations[i]),before:a,after:after.observations[i]}))
}
// Never include untrusted command output, case names, payloads or database values in feedback.
function differences(cases){
  return cases.flatMap(({match,before,after},i)=>match?[]:[
    'Probe '+(i+1)+' changed '+(!equal(before.http,after.http)?'HTTP':'SQLite')
  ]).join('. ')
}
export async function repair(files,p,plan,mode,evaluate,makeAgents=agents){
  const started=Date.now(),deadline=started+245000
  const source=files.get(p.source)
  if(!plan.edits.length)mode='dependency-only'
  if(mode==='gemini'&&(Buffer.byteLength(source)>32000||plan.edits.length>40))
    throw new Blocked('Gemini supports up to 32 KB of source and 40 editable lines.')
  const pkg=JSON.parse(files.get('package.json'))
  pkg.dependencies.express='5.3.0'
  for(const deps of [pkg.dependencies,pkg.devDependencies])if(deps?.['@types/express'])deps['@types/express']='5.0.6'
  const base=new Map(files).set('package.json',JSON.stringify(pkg,null,2)+'\n')
  const before=await evaluate(new Map(files),p,false)
  if(before.observations.some((o,i)=>o.http.status!==p.cases[i].expected||!equal(o.seed,before.observations[0].seed)))
    throw new Blocked('Baseline failed the expected statuses or deterministic seed check.')
  const trace={mode,attempts:[],calls:[]}
  let agent,feedback=''
  const finish=(verdict,cases=[],next=new Map(),ms=0)=>({
    verdict,cases,ms:[before.ms,ms],trace:{...trace,elapsedMs:Date.now()-started},
    files:next.size?Object.fromEntries([...(next.get(p.source)!==source?[p.source]:[]),'package.json','package-lock.json'].map(f=>[f,next.get(f)])):{}
  })
  if(mode==='dependency-only'){
    // No model input or arbitrary edits. A single static Express JSON parser
    // may gain one fixed post-parser guard after a demonstrated regression.
    for(let n=1;n<=2;n++){
      const next=new Map(base), start=Date.now()
      const attempt={number:n,edits:[]}
      trace.attempts.push(attempt)
      if(n===2){
        const {offset,line}=plan.parser
        if(source[offset]!==')')throw new Blocked('JSON parser location changed.')
        const guard=', (req, _res, next) => { if (req.body === undefined) req.body = {}; next(); }'
        next.set(p.source,source.slice(0,offset)+guard+source.slice(offset))
        attempt.edits.push({line,insert:guard})
        trace.mode='body-compatibility'
      }
      let after
      try{after=await evaluate(next,p,true)}catch(e){
        if(!(e instanceof CheckFailed))throw e
        Object.assign(attempt,{verdict:'REJECT',diagnostic:e.message,ms:Date.now()-start})
        return finish('REJECT')
      }
      const cases=compare(before,after)
      const diagnostic=differences(cases)
      Object.assign(attempt,{verdict:diagnostic?'REJECT':'PASS',diagnostic,ms:Date.now()-start})
      if(!diagnostic||n===2||!plan.parser||!cases.some(({before,after},i)=>{
        const r=p.cases[i].request
        return r.method==='POST'&&(!r.body||r.type==='text/plain')&&before.http.status<500&&after.http.status===500
      }))return finish(attempt.verdict,cases,next,after.ms)
      attempt.diffs=cases.filter(c=>!c.match)
      if(Date.now()+20000>=deadline)throw new Blocked('Insufficient time to verify the body guard.')
    }
  }
  if(mode==='gemini'){
    trace.model=modelId
    const start=Date.now()
    try{
      const bump=await evaluate(new Map(base),p,true)
      feedback=differences(compare(before,bump))||'Configured checks passed on the dependency bump.'
    }catch(e){
      if(!(e instanceof CheckFailed))throw e
      feedback=e.message
    }
    trace.bump={diagnostic:feedback,ms:Date.now()-start}
    agent=makeAgents(process.env.GEMINI_API_KEY.trim(),source,call=>trace.calls.push(call),p.source,deadline)
  }
  async function ask(fn){
    if(Date.now()>=deadline)throw new Blocked('Migration time limit reached. No draft authorized.')
    try{return await fn()}catch(e){
      throw new Blocked(e.statusCode===429?'Gemini quota reached. Try later.':'Gemini could not return a valid structured response. No draft authorized.')
    }
  }
  if(agent)trace.plan=await ask(()=>agent.plan(feedback))
  for(let n=1;n<=(agent?3:1);n++){
    const start=Date.now(),next=new Map(base)
    const attempt={number:n}
    trace.attempts.push(attempt)
    try{
      const proposal=agent?await ask(()=>agent.patch(trace.plan,feedback)):{file:p.source,edits:plan.edits}
      const parsed=proposalFor(p.source).safeParse(proposal)
      if(!parsed.success)throw new Rejected('Invalid patch format or source path.')
      if(plan.edits.length)next.set(p.source,apply(source,parsed.data))
      attempt.edits=parsed.data.edits
      if(Date.now()+20000>=deadline)throw new Blocked('Insufficient verification time. No draft authorized.')
      const after=await evaluate(next,p,true)
      const cases=compare(before,after)
      feedback=differences(cases)
      attempt.ms=Date.now()-start
      attempt.verdict=feedback?'REJECT':'PASS'
      if(feedback)attempt.diagnostic=feedback
      if(!feedback||!agent||n===3)return finish(attempt.verdict,cases,next,after.ms)
    }catch(e){
      if(!(e instanceof Rejected||e instanceof CheckFailed))throw e
      feedback=e.message
      Object.assign(attempt,{verdict:'REJECT',diagnostic:feedback,ms:Date.now()-start})
    }
  }
  return finish('REJECT')
}
