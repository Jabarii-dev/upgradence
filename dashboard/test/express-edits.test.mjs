import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {handlerSites,applyPatch} from '../lib/express-edits.mjs'
import {preview,CheckFailed,repair} from '../lib/repair.mjs'
import {discover,propose} from '../lib/discovery.mjs'
import {validate} from '../lib/sandbox.mjs'
import {Rejected} from '../lib/shared/policy.mjs'

const source=`const express=require('express')
const app=express()
app.use((incoming,response,next)=>{
  const sort=incoming.body.filters.sort
  next()
})
app.get('/hidden',(request,response)=>{
  if(request.query.hasOwnProperty("internal"))return response.end()
  return response.json({value:"private"},202)
})`
const sites=handlerSites(source)
const proposal=(id,replacement)=>({edits:[{id,replacement}]})
const patch=(id,text)=>applyPatch(source,sites,proposal(id,text))
const plan={source:'src/router.cjs',edits:[]}
test('preview masks identifiers, literals, paths and payloads and permits composable middleware expressions',()=>{
  assert.deepEqual(preview(source,plan).shared.map(x=>x.excerpt),['req.body.field1.field2',"req.query.hasOwnProperty('KEY1')",'res.json(PAYLOAD, 202)'])
  assert.ok(patch(1,'req.body?.field1?.field2 ?? {}').includes('incoming.body?.filters?.sort ?? {}'))
  assert.ok(patch(1,'(req.body ?? {}).field1?.field2').includes('(incoming.body ?? {}).filters?.sort'))
  assert.ok(patch(2,"Object.hasOwn(req.query, 'KEY1')").includes('Object.hasOwn(request.query, "internal")'))
  assert.ok(patch(3,'res.status(202).json(PAYLOAD)').includes('response.status(202).json({value:"private"})'))
})
test('reject statements, scope escape, swapped keys, ambient access, commands, extra files and menu selections',()=>{
  for(const code of ['process.exit()','fetch(req.body)','req.body.field2.field1','req.body.constructor','req.body.field1.field2; eval(1)','req.body.field1.field2 ?? {x:require("fs")}','req.body.field1.field2 //','req.body.field1.field2 || process.env','req.query.field1.field2','req.body.field1.field2 ?? {} /*x*/','req.body.field1.field2,req.body','req.body["field1"]'])assert.throws(()=>patch(1,code),Rejected)
  for(const code of ["Object.hasOwn(req.query,'other')","Object.hasOwn(req.params,'KEY1')","Object.hasOwn(process.env,'KEY1')"])assert.throws(()=>patch(2,code),Rejected)
  for(const code of ['res.status(201).json(PAYLOAD)','res.status(202).json({})','res.status(202).send(PAYLOAD)','res.status(202).json(PAYLOAD).end()'])assert.throws(()=>patch(3,code),Rejected)
  const edit=proposal(1,'req.body?.field1?.field2').edits[0]
  for(const edits of [[edit,edit],[{...edit,file:'test/a.js'}],[{id:3,action:'chainStatus'}]])assert.throws(()=>applyPatch(source,sites,{edits}),Rejected)
  assert.throws(()=>applyPatch(source,sites,{file:'package.json',edits:[edit]}),Rejected)
  const shadow='const Object = other\n'+source
  assert.throws(()=>applyPatch(shadow,handlerSites(shadow),proposal(2,"Object.hasOwn(req.query,'KEY1')")),Rejected)
})
test('bounded disclosure rejects secrets, configuration, tests and oversized inputs',()=>{
  for(const file of ['../app.js','test/app.js','a.config.js','a.spec.js','src/fixtures/main.js','scripts/config/main.js'])assert.ok(preview(source,{...plan,source:file}).reason)
  for(const extra of ['const api_key="hidden"', 'const token = "test"', 'x'.repeat(32001)])assert.ok(preview(source+'\n'+extra,plan).reason)
  assert.ok(preview(source+'\n'+"app.get('/',(req,res)=>res.send(404))\n".repeat(41),plan).reason)
})
test('automatic catalog profile and frozen check path support model-written request semantics with no raw logs',async()=>{
  const files=new Map(['server.js','package.json','package-lock.json','catalog.test.js'].map(name=>[name,readFileSync(new URL('../../fixtures/catalog/'+name,import.meta.url),'utf8')]))
  const r=discover(files,'.'),p=r.candidate,config=validate(p,files)
  assert.equal(propose(r,p).proposals[0].proposal.request.path,'/catalog?limit=0')
  assert.equal(config.edits.length,0)
  const key=process.env.GEMINI_API_KEY
  process.env.GEMINI_API_KEY='test'
  try{
    const result=await repair(files,p,config,'fallback',async(f,c,u)=>{
      if(u&&!f.get('server.js').includes('Object.hasOwn'))throw new CheckFailed('test','TypeError: example is not a function user data')
      return {observations:[{http:{status:200},seed:[]}],ms:1}
    },(_,shared)=>({plan:feedback=>{
      assert.equal(feedback,'Original tests failed. Error category: is not a function.')
      assert.equal(shared[0].excerpt,"req.query.hasOwnProperty('KEY1')")
      return {findings:[{id:1,issue:'no inherited method',intent:'safe membership'}]}
    },patch:()=>proposal(1,"Object.hasOwn(req.query,'KEY1')")}))
    assert.equal(result.verdict,'PASS')
    assert.match(result.files['server.js'],/Object.hasOwn\(req.query,"limit"\)/)
    assert.equal(result.trace.attempts.length,2)
    assert.ok(!JSON.stringify(result.trace).includes('user data'))
  }finally{if(key===undefined)delete process.env.GEMINI_API_KEY;else process.env.GEMINI_API_KEY=key}
})

test('nested try handlers contribute masked excerpts without crossing shadowed scopes',()=>{
 const code="const express=require('express'); const router=express.Router(); router.get('/', (req,res,next)=>{try { const {status}=req.query; return res.json({ok:true}); } catch(e){ next(e); }}); module.exports=router"
 assert.deepEqual(handlerSites(code).map(s=>s.excerpt),['req.query'])
 const shadow="const express=require('express'); const router=express.Router(); router.get('/', (req,res)=>{try { const req=other; const v=req.query; } catch(e){} }); module.exports=router"
 assert.deepEqual(handlerSites(shadow),[])
})
