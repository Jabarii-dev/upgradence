import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {discover} from '../lib/discovery.mjs'
import {validate} from '../lib/sandbox.mjs'
import {fallbackBundle,previewFiles,applyMultiPatch,repair,CheckFailed} from '../lib/repair.mjs'
import {Rejected} from '../lib/shared/policy.mjs'
const names=['package.json','package-lock.json','server.js','routes/catalog.js','routes/inventory.js','catalog.test.js']
const fixture=()=>new Map(names.map(name=>[name,readFileSync(new URL('../../fixtures/modular-catalog/'+name,import.meta.url),'utf8')]))
function setup(){
 const files=fixture(),report=discover(files,'.')
 assert.ok(report.valid,report.unknowns.join('; '))
 const p=report.candidate,plan=validate(p,files)
 const bundle=fallbackBundle(files,plan)
 const sites=bundle.shared.filter(x=>x.excerpt.includes('hasOwnProperty'))
 assert.equal(sites.length,2)
 return {files,p,plan,bundle,sites}
}
test('modular discovery previews globally distinct masked expressions in two route files',()=>{
 const {files,p,plan,bundle,sites}=setup()
 assert.equal(p.source,'server.js')
 assert.equal(new Set(sites.map(s=>s.id)).size,2)
 assert.equal(new Set(sites.map(s=>s.module)).size,2)
 assert.deepEqual(previewFiles(files,plan).modules.map(m=>m.file),['routes/catalog.js','routes/inventory.js'])
 assert.ok(!JSON.stringify(bundle.shared).includes('routes/'))
 assert.ok(!JSON.stringify(bundle.shared).includes('limit'))
 assert.ok(!JSON.stringify(bundle.shared).includes('item'))
})
test('multi-file expression proposals are atomic and reject unknown IDs, extra paths and unsafe code',()=>{
 const {bundle,sites}=setup()
 const good={edits:sites.map(s=>({id:s.id,replacement:"Object.hasOwn(req.query,'KEY1')"}))}
 const changed=applyMultiPatch(bundle,good)
 assert.deepEqual([...changed.keys()],['routes/catalog.js','routes/inventory.js'])
 assert.match(changed.get('routes/catalog.js'),/Object.hasOwn\(req.query,"limit"\)/)
 assert.match(changed.get('routes/inventory.js'),/Object.hasOwn\(req.query,"item"\)/)
 const first=good.edits[0]
 for(const invalid of [
  {edits:[first,{id:999,replacement:first.replacement}]},
  {edits:[first,{...good.edits[1],file:'catalog.test.js'}]},
  {edits:[first,{...good.edits[1],replacement:'process.exit()'}]},
  {edits:[first,first]}
 ])assert.throws(()=>applyMultiPatch(bundle,invalid),Rejected)
 assert.match(bundle.originals.get('routes/catalog.js'),/hasOwnProperty/)
})
test('one genuine-style proposal can repair multiple modules while original test files stay untouched',async()=>{
 const {files,p,plan,sites}=setup()
 const prior=process.env.GEMINI_API_KEY
 process.env.GEMINI_API_KEY='test'
 try{
  const result=await repair(files,p,plan,'fallback',async(f,c,upgraded)=>{
   assert.equal(f.get('catalog.test.js'),files.get('catalog.test.js'))
   if(upgraded&&!['routes/catalog.js','routes/inventory.js'].every(n=>f.get(n).includes('Object.hasOwn')))throw new CheckFailed('tests failed','is not a function')
   return {observations:c.cases.map(x=>({http:{status:x.expected},seed:[]})),ms:1}
  },(_,shared)=>({plan:()=>({findings:sites.map(x=>({id:x.id,issue:'query own-key semantics',intent:'use Object.hasOwn'}))}),patch:()=>({edits:sites.map(x=>({id:x.id,replacement:"Object.hasOwn(req.query,'KEY1')"}))})}))
  assert.equal(result.verdict,'PASS')
  assert.deepEqual(result.trace.changedFiles,['routes/catalog.js','routes/inventory.js'])
  assert.equal(result.trace.fallback.proposals,1)
  assert.equal(Object.keys(result.files).length,4)
 }finally{if(prior===undefined)delete process.env.GEMINI_API_KEY;else process.env.GEMINI_API_KEY=prior}
})
test('invalid cross-file repair is rejected before any candidate execution',async()=>{
 const {files,p,plan,sites}=setup()
 const prior=process.env.GEMINI_API_KEY
 process.env.GEMINI_API_KEY='test'
 let attempts=0
 try{
  const result=await repair(files,p,plan,'fallback',async(f,c,upgraded)=>{
   if(upgraded){attempts++;throw new CheckFailed('original tests failed')}
   return {observations:c.cases.map(x=>({http:{status:x.expected},seed:[]})),ms:1}
  },()=>({plan:()=>({findings:[{id:sites[0].id,issue:'query',intent:'repair'}]}),patch:()=>({edits:[{id:sites[0].id,replacement:"Object.hasOwn(req.query,'KEY1')"},{id:sites[1].id,replacement:'process.exit()'}]})}))
  assert.equal(result.verdict,'REJECT')
  assert.equal(attempts,1)
  assert.deepEqual(result.files,{})
  assert.match(result.trace.fallback.reason,/policy/)
 }finally{if(prior===undefined)delete process.env.GEMINI_API_KEY;else process.env.GEMINI_API_KEY=prior}
})
