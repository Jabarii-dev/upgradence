import test from 'node:test'
import assert from 'node:assert/strict'
import {Blocked,CheckFailed,repair,repairMode} from '../lib/repair.mjs'
import {changes} from '../lib/shared/rules.mjs'
const source='app.del("/demo", handler)'
const files=new Map([['app.js',source],['package.json','{"dependencies":{"express":"4.22.3"}}'],['package-lock.json','original']])
const p={source:'app.js',cases:[{expected:200}]}
const plan={edits:changes(source)}
const mock=(value=1)=>({observations:[{seed:[],http:{status:200},rows:[value]}],ms:5})
const valid={file:p.source,edits:plan.edits}
process.env.GEMINI_API_KEY='test'
test('AI requires an explicit mode, consent and configured key',()=>{
  assert.equal(repairMode({}),'rules')
  for(const consent of [false,'true',undefined])assert.throws(()=>repairMode({mode:'gemini',consent}),Blocked)
  assert.equal(repairMode({mode:'gemini',consent:true}),'gemini')
  delete process.env.GEMINI_API_KEY
  assert.throws(()=>repairMode({mode:'gemini',consent:true}),Blocked)
  process.env.GEMINI_API_KEY='test'
})
test('policy and SQLite failures feed retries against fresh originals',async()=>{
  let calls=0
  const evaluate=async f=>{
    calls++
    if(calls===2)throw new CheckFailed('Build failed')
    if(calls>2){
      assert.equal(f.get('package-lock.json'),'original')
      f.set('package-lock.json','updated')
      assert.match(f.get(p.source),/app.delete/)
    }
    return mock(calls===3?2:1)
  }
  const prompts=[]
  const agent=()=>({plan:async log=>{assert.equal(log,'Build failed');return {}},patch:async (_,feedback)=>{
    prompts.push(feedback)
    return prompts.length===1?{...valid,edits:[{line:1,replacement:'unapproved'}]}:valid
  }})
  const result=await repair(files,p,plan,'gemini',evaluate,agent)
  assert.equal(result.verdict,'PASS')
  assert.match(prompts[1],/Outside approved/)
  assert.match(prompts[2],/SQLite/)
  assert.equal(result.files['package-lock.json'],'updated')
  assert.equal(files.get(p.source),source)
  assert.equal(calls,4)
})
test('three wrong paths exhaust the budget without a rules fallback',async()=>{
  const r=await repair(files,p,plan,'gemini',async()=>mock(),()=>({plan:()=>({}),patch:()=>({...valid,file:'test.js'})}))
  assert.equal(r.verdict,'REJECT')
  assert.equal(r.trace.attempts.length,3)
  assert.deepEqual(r.files,{})
})
test('provider errors are sanitized and infrastructure failures stop the run',async()=>{
  await assert.rejects(repair(files,p,plan,'gemini',async()=>mock(),()=>({plan(){throw Error('private detail')}})),/^Error: Gemini could not return a valid structured response. No draft authorized./)
  await assert.rejects(repair(files,p,plan,'gemini',async()=>{throw new Blocked('VM unavailable')}),/VM unavailable/)
})
test('rules never call Gemini and a failing baseline stops before planning',async()=>{
  const noAI=()=>assert.fail('unexpected provider call')
  assert.equal((await repair(files,p,plan,'rules',async()=>mock(),noAI)).verdict,'PASS')
  await assert.rejects(repair(files,{...p,cases:[{expected:404}]},plan,'gemini',async()=>mock(),noAI),/Baseline failed/)
})
