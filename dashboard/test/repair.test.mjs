import test from 'node:test'
import assert from 'node:assert/strict'
import {Blocked,CheckFailed,repair,repairMode} from '../lib/repair.mjs'
import {changes} from '../lib/shared/rules.mjs'
import {handlerSites} from '../lib/express-edits.mjs'

const source=`const express=require('express')
const app=express()
app.del('/old',handler)
app.get('/a',(req,res)=>res.send(404))
app.get('/b',(req,res)=>res.json({private:'sample'},202))`
const files=new Map([['app.js',source],['package.json','{"dependencies":{"express":"4.22.3"}}'],['package-lock.json','original']])
const p={source:'app.js',cases:[{expected:200,request:{method:'GET'}}]}
const plan={edits:changes(source)}
const mock=(value=1)=>({observations:[{seed:[],http:{status:200},rows:[value]}],ms:5})
const valid={edits:[{id:1,replacement:'res.sendStatus(404)'},{id:2,replacement:'res.status(202).json(PAYLOAD)'}]}
const noAI=()=>assert.fail('unexpected provider call')
const failed=async(f,c,upgrade)=>mock(upgrade?2:1)
process.env.GEMINI_API_KEY='test'
test('only boolean consent opts in, obsolete manual modes fail closed',()=>{
  for(const consent of [false,'true',undefined,1])assert.equal(repairMode({consent}),'rules')
  assert.throws(()=>repairMode({consent:true}),Blocked)
  assert.equal(repairMode({consent:true,disclosure:'express-excerpts-v1'}),'fallback')
  assert.throws(()=>repairMode({mode:'gemini',consent:true}),Blocked)
})
test('dependency success and successful deterministic repair skip Gemini even with consent',async()=>{
  for(const fail of [false,true]){
    const result=await repair(files,p,plan,'fallback',async(f,c,upgrade)=>{
      if(upgrade&&fail&&f.get('app.js')===source)throw new CheckFailed('Build failed')
      return mock()
    },noAI)
    assert.equal(result.verdict,'PASS')
    assert.equal(result.trace.attempts.length,fail?2:1)
    assert.equal(result.trace.fallback.escalated,false)
    assert.equal(Object.keys(result.files).length,fail?3:2)
  }
})
test('failed rules without consent or configured API never invoke provider',async()=>{
  const a=await repair(files,p,plan,'rules',failed,noAI)
  assert.match(a.trace.fallback.reason,/consent/)
  delete process.env.GEMINI_API_KEY
  try{
    const b=await repair(files,p,plan,'fallback',failed,noAI)
    assert.match(b.trace.fallback.reason,/unavailable/)
    assert.deepEqual(b.files,{})
  }finally{process.env.GEMINI_API_KEY='test'}
})
test('test failure triggers planning with masked expressions, then SQLite feedback and independent recheck',async()=>{
  let calls=0,proposals=0
  const evaluate=async f=>{
    calls++
    if(calls===2||calls===3)throw new CheckFailed('private log or token')
    if(calls>3){
      assert.match(f.get(p.source),/app.delete/)
      assert.match(f.get(p.source),/sendStatus/)
      f.set('package-lock.json','updated')
    }
    return mock(calls===4?2:1)
  }
  const agent=(key,sites)=>{
    assert.deepEqual(sites,[{id:1,kind:'response',line:4,excerpt:'res.send(404)'},{id:2,kind:'response',line:5,excerpt:'res.json(PAYLOAD, 202)'}])
    return {plan:log=>{assert.equal(log,'Original tests failed.');return valid},patch:(_,log)=>{
      if(++proposals===1)return {edits:valid.edits.slice(0,1)}
      assert.match(log,/SQLite/)
      return valid
    }}
  }
  const result=await repair(files,p,plan,'fallback',evaluate,agent)
  assert.equal(result.verdict,'PASS')
  assert.equal(result.trace.fallback.proposals,2)
  assert.equal(result.files['package-lock.json'],'updated')
  assert.equal(files.get(p.source),source)
  assert.equal(calls,5)
})
test('duplicate failing candidates consume proposal budget without rerunning identical code',async()=>{
  const r=await repair(files,p,plan,'fallback',failed,()=>({plan:()=>valid,patch:()=>valid}))
  assert.equal(r.verdict,'REJECT')
  assert.equal(r.trace.fallback.proposals,3)
  assert.match(r.trace.fallback.reason,/exhausted/)
  assert.deepEqual(r.files,{})
})
test('baseline, invalid rule, infra, unsafe source and expired budget cannot call Gemini',async()=>{
  await assert.rejects(repair(files,{...p,cases:[{expected:404}]},plan,'fallback',failed,noAI),/Baseline failed/)
  await assert.rejects(repair(files,p,{edits:[{line:1,replacement:'evil'}]},'fallback',failed,noAI),/Outside approved/)
  await assert.rejects(repair(files,p,plan,'fallback',async(f,c,u)=>{if(u)throw new Blocked('VM unavailable');return mock()},noAI),/VM unavailable/)
  await assert.rejects(repair(files,p,plan,'fallback',failed,noAI,0),/Insufficient time/)
  const unsafe=new Map(files).set('app.js',source+"\nconst password='fake'")
  assert.match((await repair(unsafe,p,plan,'fallback',failed,noAI)).trace.fallback.reason,/policy/)
  assert.deepEqual(handlerSites("const fake='res.send(404)'"),[])
})
test('provider error and wrong-site proposals are terminal and sanitized',async()=>{
  for(const agent of [()=>({plan(){throw Error('private detail')}}),()=>({plan:()=>valid,patch:()=>({edits:[{id:9,action:'sendStatus'}]})})]){
    const r=await repair(files,p,plan,'fallback',failed,agent)
    assert.equal(r.verdict,'REJECT')
    assert.ok(!JSON.stringify(r.trace).includes('private detail'))
    assert.deepEqual(r.files,{})
  }
})
