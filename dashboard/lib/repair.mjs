import {isDeepStrictEqual as equal} from 'node:util'
import {modelId} from './shared/agents.mjs'
import {apply,Rejected} from './shared/policy.mjs'
import {provider} from './fallback.mjs'
import {eligibility,handlerSites,excerpts,applyPatch} from './express-edits.mjs'

export function preview(source,plan){
  if(plan.edits.length)source=apply(source,{file:plan.source,edits:plan.edits})
  const reason=eligibility(source,plan.source,plan.edits)
  if(reason)return {reason}
  const sites=handlerSites(source)
  const shared=excerpts(sites)
  if(!sites.length)return {reason:'No supported handler expressions in this module.'}
  if(sites.length+plan.edits.length>40||Buffer.byteLength(JSON.stringify(shared))>4096)return {reason:'Handler excerpts exceed the sharing budget.'}
  return {shared}
}

export class Blocked extends Error {}
export class CheckFailed extends Blocked {
  constructor(message,excerpt=''){
    super(message)
    this.category=['is not a function','Cannot read properties of undefined','Cannot destructure','read only property','SyntaxError','TypeError','AssertionError','ERR_ASSERTION'].find(s=>excerpt.includes(s))
  }
}
export function repairMode(input){
  if(input.mode!==undefined||input.consent===true&&input.disclosure!=='express-excerpts-v1')throw new Blocked('Refresh the dashboard to review fallback consent.')
  return input.consent===true?'fallback':'rules'
}
function compare(before,after){
  if(after.observations.length!==before.observations.length)throw new Blocked('Incomplete verification.')
  return before.observations.map((a,i)=>({name:a.name,match:equal(a,after.observations[i]),before:a,after:after.observations[i]}))
}
function differences(cases){
  return cases.flatMap(({match,before,after},i)=>match?[]:[
    'Probe '+(i+1)+' changed '+(!equal(before.http,after.http)?'HTTP '+[before,after].map(x=>Number.isInteger(x.http.status)&&x.http.status>=100&&x.http.status<=599?x.http.status:'unknown').join(' to '):'SQLite')
  ]).join('. ')
}
export async function repair(files,p,plan,mode,evaluate,makeAgents=provider,deadline=Date.now()+235000){
  const started=Date.now(),source=files.get(p.source)
  const pkg=JSON.parse(files.get('package.json'))
  pkg.dependencies.express='5.3.0'
  for(const deps of [pkg.dependencies,pkg.devDependencies])if(deps?.['@types/express'])deps['@types/express']='5.0.6'
  const base=new Map(files).set('package.json',JSON.stringify(pkg,null,2)+'\n')
  const before=await evaluate(new Map(files),p,false)
  if(before.observations.length!==p.cases.length||before.observations.some((o,i)=>o.http.status!==p.cases[i].expected||!equal(o.seed,before.observations[0].seed)))
    throw new Blocked('Baseline failed the expected statuses or deterministic seed check.')
  const fallback={consent:mode==='fallback',escalated:false,proposals:0}
  const trace={mode:'dependency-only',baselineMs:before.ms,attempts:[],calls:[],fallback}
  let cases=[],last,ms=0,feedback='',candidate=source
  const finish=(verdict,reason)=>{
    fallback.reason=reason
    trace.elapsedMs=Date.now()-started
    return {verdict,cases,ms:[before.ms,ms],trace,files:verdict==='PASS'?
      Object.fromEntries([...(candidate!==source?[p.source]:[]),'package.json','package-lock.json'].map(f=>[f,last.get(f)])):{}}
  }
  const enough=()=>Date.now()+20000<deadline
  async function verify(stage,code,edits=[]){
    if(!enough())throw new Blocked('Insufficient time for independent verification.')
    trace.mode=stage
    const attempt={number:trace.attempts.length+1,stage,edits}
    trace.attempts.push(attempt)
    const start=Date.now()
    candidate=code
    last=new Map(base).set(p.source,code)
    cases=[]
    try{
      const after=await evaluate(last,p,true)
      cases=compare(before,after)
      feedback=differences(cases)
      if(feedback)attempt.diffs=cases.filter(c=>!c.match)
    }catch(e){
      if(!(e instanceof CheckFailed))throw e
      feedback=/build/i.test(e.message)?'Candidate build failed.':'Original tests failed.'
      if(e.category)feedback+=' Error category: '+e.category+'.'
    }
    ms=Date.now()-start
    Object.assign(attempt,{verdict:feedback?'REJECT':'PASS',diagnostic:feedback,ms})
    return !feedback
  }
  if(await verify('dependency-only',source))return finish('PASS','Dependency upgrade verified.')
  if(plan.edits.length){
    const patched=apply(source,{file:p.source,edits:plan.edits})
    if(await verify('rules',patched,plan.edits))return finish('PASS','Deterministic repair verified.')
  }else if(plan.parser&&cases.some(({before,after},i)=>{
    const r=p.cases[i].request
    return r.method==='POST'&&(!r.body||r.type==='text/plain')&&before.http.status<500&&after.http.status===500
  })){
    const {offset,line}=plan.parser
    if(source[offset]!==')')throw new Blocked('JSON parser location changed.')
    const guard=', (req, _res, next) => { if (req.body === undefined) req.body = {}; next(); }'
    if(await verify('body-compatibility',source.slice(0,offset)+guard+source.slice(offset),[{line,insert:guard}]))
      return finish('PASS','Missing-body guard verified.')
  }
  if(!fallback.consent)return finish('REJECT','No per-run consent.')
  const key=process.env.GEMINI_API_KEY?.trim()
  if(!key)return finish('REJECT','Gemini API key unavailable.')
  const reason=eligibility(candidate,p.source,plan.edits)
  if(reason)return finish('REJECT',reason)
  const original=candidate
  const sites=handlerSites(original)
  const {shared:descriptors,reason:unsupported}=preview(source,{...plan,source:p.source})
  if(unsupported||!equal(descriptors,excerpts(sites)))return finish('REJECT',unsupported||'Reviewed excerpts changed.')
  if(!enough())return finish('REJECT','Fallback time budget exhausted.')
  fallback.sharedSites=descriptors
  const agent=makeAgents(key,descriptors,call=>trace.calls.push(call),deadline-20000)
  trace.model=modelId
  fallback.escalated=true
  fallback.trigger=feedback
  const ask=async fn=>{
    try{return await fn()}catch(e){
      fallback.error=e.statusCode===429?'Gemini quota reached.':e.statusCode===503?'Gemini temporarily unavailable (HTTP 503).':'Gemini request failed or returned invalid output.'
      return null
    }
  }
  trace.plan=await ask(()=>agent.plan(feedback))
  if(!trace.plan)return finish('REJECT',fallback.error)
  const seen=new Set()
  let prior=[]
  for(let n=1;n<=3;n++){
    if(!enough())return finish('REJECT','Fallback time budget exhausted.')
    const proposal=await ask(()=>agent.patch(trace.plan,feedback+(prior.length?' Prior rejected expressions: '+JSON.stringify(prior):'')))
    if(!proposal)return finish('REJECT',fallback.error)
    fallback.proposals++
    let patched
    try{patched=applyPatch(original,sites,proposal)}catch(e){
      if(!(e instanceof Rejected))throw e
      return finish('REJECT','Proposal violated handler expression policy. No code executed or further requests made.')
    }
    prior=proposal.edits
    if(seen.has(patched)){
      feedback='Duplicate patch. Write a different safe expression. '+fallback.trigger
      trace.attempts.push({number:trace.attempts.length+1,stage:'gemini',verdict:'SKIPPED',diagnostic:feedback,ms:0})
      continue
    }
    seen.add(patched)
    if(!enough())return finish('REJECT','Fallback time budget exhausted.')
    if(await verify('gemini',patched,proposal.edits))return finish('PASS','Gemini repair independently verified.')
  }
  return finish('REJECT','Three-proposal budget exhausted.')
}
