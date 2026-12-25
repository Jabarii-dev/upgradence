import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {stagePath,checkUpgrade} from '../lib/shared/compat.mjs'
import {discover,roots} from '../lib/discovery.mjs'
import {scan} from '../lib/github.mjs'
import {validate,migrate} from '../lib/sandbox.mjs'

function backend(range='^4.18.0'){
  const lock=JSON.parse(readFileSync(new URL('../../fixtures/dispatch/services/api/package-lock.json',import.meta.url)))
  lock.packages[''].dependencies.express=range
  const pkg={dependencies:{express:range},scripts:{start:'node lib/main.js',test:'node --test'}}
  return new Map([
    ['package.json',JSON.stringify(pkg)],['package-lock.json',JSON.stringify(lock)],
    ['lib/main.js',[
      "const express=require('express'), app=express()",
      "const group=require('./areas')",
      "app.use(express.json())",
      "app.use('/v3',group)",
      "const path=process.env.DATA_FILE, sql='CREATE TABLE results (id INTEGER)'",
      "app.listen(process.env.PORT)"
    ].join('\n')],
    ['lib/areas.js',"const router=require('express').Router(), sub=require('../items')\nrouter.use('/stock',sub)\nmodule.exports=router"],
    ['items.js',"const router=require('express').Router()\nrouter.get('/',show)\nrouter.post('/',save)\nmodule.exports=router"],
    ['test/http.js',"request('GET','/v3/stock'); assert.equal(res.status,200)"]
  ])
}
const report=f=>discover(f,'back/other/service')
test('nested mounts, arbitrary roots and syntax fallback with real semver satisfaction',()=>{
  assert.deepEqual(roots(['ui/package.json','back/other/service/package.json','back/other/service/package-lock.json']),['back/other/service'])
  for(const range of ['4.x','~4.22.0','>=4.18 <5','^4.20.1','4.22.3']){
    const f=backend(range),r=report(f)
    assert.equal(r.valid,true)
    assert.equal(r.routes[0].path,'/v3/stock')
    const plan=validate(r.candidate,f)
    assert.equal(plan.version,'4.22.3')
    assert.equal(plan.check,'node --check lib/main.js')
    assert.equal(plan.parser.file,'lib/main.js')
  }
  for(const range of ['^5.0.0','4.20.1','latest','file:./evil'])assert.equal(report(backend(range)).valid,false)
})
test('only exact non-executable env example is skipped, without fetching content',async()=>{
  const files=backend()
  const tree=[...files].map(([path,s])=>({path,sha:path,type:'blob',mode:'100644',size:Buffer.byteLength(s)}))
  tree.push({path:'.env.example',sha:'template',type:'blob',mode:'100644',size:40})
  const gh=async url=>{
    if(url.includes('/trees/'))return {tree}
    assert.ok(!url.endsWith('/template'))
    return {content:Buffer.from(files.get(url.split('/blobs/')[1])).toString('base64')}
  }
  assert.deepEqual((await scan(gh,{repo:'x/y',tree:'tree'})).report.excluded,[{name:'.env.example',oid:'template'}])
  for(const name of ['.env','.env.prod','.env.example.js','.npmrc','dir/.env.local','../escape','dist/file','secret.pem','cache.db'])
    assert.throws(()=>stagePath(name,'100644',3))
  assert.throws(()=>stagePath('.env.example','120000',30))
  files.set('items.js','\0')
  await assert.rejects(scan(gh,{repo:'x/y',tree:'tree'}),/items.js/)
})
test('reject dynamic mounts, external calls, missing tests and registry manipulation',()=>{
  const f=backend()
  assert.equal(report(new Map(f).set('lib/main.js',f.get('lib/main.js').replace("'/v3'",'mount'))).valid,false)
  assert.equal(report(new Map(f).set('lib/main.js',f.get('lib/main.js')+"\nfetch('https://example.org')")).valid,false)
  const lock=JSON.parse(f.get('package-lock.json'))
  lock.packages['node_modules/express'].resolved='https://registry.npmjs.org/other/-/other-4.22.3.tgz'
  assert.equal(report(new Map(f).set('package-lock.json',JSON.stringify(lock))).valid,false)
  f.delete('test/http.js')
  assert.equal(report(f).valid,false)
})
test('unchanged non-target dependency integrity is mandatory',()=>{
  const lock=JSON.parse(backend().get('package-lock.json')),after=structuredClone(lock)
  const express=after.packages['node_modules/express']
  express.version='5.3.0'
  express.resolved=express.resolved.replace('4.22.3','5.3.0')
  after.packages['node_modules/accepts'].integrity='sha512-AAAA'
  assert.throws(()=>checkUpgrade(lock,after),/Integrity changed/)
})
test('no-site verification emits only manifests unless replay proves a missing-body regression',async()=>{
  for(const fault of [false,true]){
    const files=backend(),p=report(files).candidate
    const result=await migrate(files,p,'rules','test',async(input,config,upgrade)=>{
      const guarded=input.get(p.source).includes('req.body === undefined')
      return {ms:1,observations:config.cases.map(c=>({name:c.name,seed:{},final:{},http:{status:c.request.method==='GET'?200:upgrade&&fault&&!guarded?500:400}}))}
    },true)
    assert.equal(result.verdict,'PASS')
    assert.equal(result.trace.attempts.length,fault?2:1)
    assert.equal(Object.keys(result.files).length,fault?3:2)
    assert.equal(result.trace.calls.length,0)
  }
})
