import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readdirSync,readFileSync} from 'node:fs'
import {roots,discover,propose,protect} from '../lib/discovery.mjs'
import {scan} from '../lib/github.mjs'
import {validate,migrate} from '../lib/sandbox.mjs'
function load(folder){
 const dir=new URL('../../fixtures/'+folder+'/',import.meta.url)
 const files=new Map()
 function visit(path){
   for(const file of readdirSync(new URL(path||'.',dir),{withFileTypes:true})){
     if(['dist','node_modules','.git'].includes(file.name))continue
     const key=path+file.name
     if(file.isDirectory())visit(key+'/')
     else if(/\.(?:ts|c?js|json|md)$/.test(key))files.set(key,readFileSync(new URL(key,dir),'utf8'))
   }
 }
 visit('')
 return files
}
const third=load('dispatch/services/api')
const p=discover(third,'.').candidate
const observe=async cfg=>cfg.cases.map(c=>({name:c.name,seed:{},final:{},http:{status:200}}))
for(const dir of ['shop','reading','dispatch/services/api'])test('onboard '+dir+' through the GitHub tree adapter',async()=>{
 const files=load(dir)
 const tree=[...files].map(([name,s])=>({type:'blob',mode:'100644',path:dir+'/'+name,sha:name,size:Buffer.byteLength(s)}))
 const gh=async url=>url.includes('/trees/')?{tree}:{content:Buffer.from(files.get(url.split('/blobs/')[1])).toString('base64')}
 const {report:r}=await scan(gh,{repo:'test/api',tree:'abc'},undefined)
 assert.equal(r.root,dir)
 assert.ok(r.valid)
 assert.equal(r.provenance.source,'inferred')
 assert.ok(r.routes.length>=2)
 assert.ok(r.tables.length)
 assert.ok(r.tests.length)
 assert.ok(r.commands.build)
 assert.equal(validate(r.candidate,files).version,'4.22.3')
})
test('multiple apps and missing seed configuration are never silently resolved',()=>{
 assert.deepEqual(roots(['a/package.json','b/package.json','a/package-lock.json','b/package-lock.json']),['a','b'])
 const absent=new Map(third).set(p.source,third.get(p.source).replaceAll('PARCEL_PATH','UNKNOWN'))
 assert.equal(discover(absent,'.').valid,false)
 assert.throws(()=>validate(p,absent))
 assert.throws(()=>validate({...p,cases:[{...p.cases[0],request:{method:'POST',path:'/external'}}]},third))
 assert.throws(()=>validate(p,new Map(third).set('package.json',third.get('package.json').replace('node --check','curl https://example.org && node --check'))))
})
test('unapproved POSTs excluded, inferred fields and requests follow renamed services',()=>{
 const renamed=new Map(third)
 for(const [file,s] of renamed)renamed.set(file,s.replaceAll('parcels','assets').replaceAll('parcel','asset').replaceAll('zone','sector'))
 const r=discover(renamed,'.')
 assert.ok(propose(r,r.candidate).proposals.every(c=>c.proposal.request.method==='GET'))
 const generated=propose(r,r.candidate,true)
 assert.ok(generated.proposals.some(c=>c.proposal.request.body==='asset[sector]=sample'))
})
test('filter flaky evidence, reject vault and original-test tampering',async()=>{
 let n=0
 const files=new Map(third)
 const vault=await protect(files,p,'revision',async cfg=>{
   const rows=await observe(cfg)
   if(n++)rows.at(-1).http.status=400
   return rows
 },true,true)
 const altered=vault.open()
 assert.ok(altered.rejected.some(c=>c.reason==='Unstable baseline'))
 altered.profile.cases[1].request.path='/tamper'
 assert.throws(()=>vault.open(JSON.stringify(altered)),/integrity/)
 files.set('spec/delivery.spec.js','')
 assert.throws(()=>vault.open(),/integrity/)
})
test('review flow replays frozen inputs and rejects generated-only SQLite drift',async()=>{
 const calls=[]
 const result=await migrate(third,p,'rules','revision',async(files,config,upgrade)=>{
   calls.push(config.cases.map(c=>c.request))
   const rows=await observe(config)
   if(upgrade)rows[1].final={unexpected:1}
   return {observations:rows,ms:1}
 })
 assert.equal(calls.length,4)
 assert.deepEqual(calls[2],calls[3])
 assert.deepEqual(calls[0],calls[2])
 assert.equal(result.verdict,'REJECT')
 assert.equal(result.cases[0].match,true)
 assert.equal(result.cases[1].match,false)
 assert.equal(result.discovery.accepted[1].origin,'generated')
})
test('manual baseline instability aborts before candidate creation',async()=>{
 let n=0
 await assert.rejects(migrate(third,p,'rules','revision',async(files,cfg,upgrade)=>{
   assert.equal(upgrade,false)
   const rows=await observe(cfg)
   rows[0].final={n:n++}
   return {observations:rows,ms:1}
 }),/could not be frozen/)
 assert.equal(n,2)
})
