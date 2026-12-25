import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {smart,currentScan} from '../lib/smart.mjs'
import {runQueue} from '../lib/run-queue.mjs'

const head={repo:'owner/repo',sha:'a'.repeat(40),tree:'tree'}
const stock=Object.fromEntries(['package.json','package-lock.json','server.js','stock.test.js'].map(n=>[n,readFileSync(new URL('../../fixtures/stock/'+n,import.meta.url),'utf8')]))
const prefix=(folder,files)=>Object.fromEntries(Object.entries(files).map(([k,v])=>[folder+'/'+k,v]))
function backend(files,modes={}){
 const tree=Object.entries(files).map(([path,value])=>({path,mode:modes[path]||'100644',type:'blob',sha:path,size:Buffer.byteLength(value)}))
 const calls=[]
 const gh=async(path,body)=>{
   assert.equal(body,undefined)
   calls.push(path)
   if(path.endsWith('trees/tree?recursive=1'))return {tree}
   assert.ok(path.includes('/blobs/'))
   return {content:Buffer.from(files[path.split('/blobs/')[1]]).toString('base64')}
 }
 return {calls,gh}
}
test('standalone, nested, React frontend and multiple eligible apps',async()=>{
 assert.equal((await smart(backend(stock).gh,head)).auto,'.')
 const files={'ui/package.json':JSON.stringify({dependencies:{react:'19'}}),'ui/.env':'never read',...prefix('services/west/api',stock)}
 const {gh,calls}=backend(files)
 const r=await smart(gh,head)
 assert.equal(r.auto,'services/west/api')
 assert.deepEqual(r.apps.map(a=>a.status),['eligible','other'])
 assert.equal(r.apps[1].stack,'React')
 assert.equal(calls.length,new Set(calls).size)
 assert.ok(!calls.some(p=>p.includes('.env')))
 const many=await smart(backend({...files,...prefix('east',stock)}).gh,head)
 assert.equal(many.auto,null)
 assert.deepEqual(many.apps.map(a=>a.status),['eligible','eligible','other'])
})
test('review incomplete, malformed, unsupported and already migrated packages without auto-opening',async()=>{
 const manifest=JSON.parse(stock['package.json'])
 const five=JSON.parse(stock['package-lock.json'])
 five.packages[''].dependencies.express='^5.0.0'
 five.packages['node_modules/express'].version='5.3.0'
 const files={'pending/package.json':stock['package.json'],'bad/package.json':'{','old/package.json':JSON.stringify({dependencies:{express:'^5.0.0'}}),'old/package-lock.json':JSON.stringify(five),
 ...prefix('missing',{...stock,'package.json':JSON.stringify({...manifest,scripts:{start:'node server.js'}})}),
 ...prefix('nosql',{...stock,'server.js':stock['server.js'].replaceAll('STOCK_PATH','UNKNOWN')}),
 ...prefix('unsafe',{...stock,'.env':'SECRET'})}
 const {gh,calls}=backend(files)
 const result=await smart(gh,head)
 assert.equal(result.auto,null)
 assert.deepEqual(Object.fromEntries(result.apps.map(a=>[a.root,a.status])),{bad:'unsupported',missing:'review',pending:'review',old:'other',nosql:'review',unsafe:'unsupported'})
 assert.ok(!calls.some(p=>p.endsWith('/.env')))
 assert.ok(!JSON.stringify(result).includes('SECRET'))
 assert.deepEqual((await smart(backend({'main.py':'pass'}).gh,head)).apps,[])
})
test('manual paths respect revision, registry, symlink and traversal protections',async()=>{
 const {gh,calls}=backend(prefix('apps/api',stock))
 await assert.rejects(smart(gh,head,'apps/api','old'),/changed/)
 assert.throws(()=>currentScan(head,'old'),/changed/)
 for(const bad of ['..','../apps','/tmp','x/../../app','node_modules/app','a//b',null])await assert.rejects(smart(gh,head,bad),/relative/)
 assert.equal(calls.length,0)
 assert.equal((await smart(gh,head,'apps/api',head.sha)).auto,'apps/api')
 assert.equal((await smart(backend(stock,{'package.json':'120000'}).gh,head)).apps[0].status,'unsupported')
 const bad={...stock,'package-lock.json':stock['package-lock.json'].replace('registry.npmjs.org','example.org')}
 assert.equal((await smart(backend(bad).gh,head,'.')).apps[0].status,'unsupported')
})
test('the approval queue serializes independent jobs, blocks duplicates and survives rejection',async()=>{
 const enqueue=runQueue(0),events=[]
 let resume
 const a=enqueue('a',async()=>{events.push('a');await new Promise(resolve=>{resume=resolve});throw Error('failed')})
 const b=enqueue('b',async()=>{events.push('b');return 'verified B'})
 assert.throws(()=>enqueue('a',async()=>{}),/already/)
 await Promise.resolve()
 assert.deepEqual(events,['a'])
 resume()
 await assert.rejects(a,/failed/)
 assert.equal(await b,'verified B')
 assert.deepEqual(events,['a','b'])
})

test('discovery rejects credential-like commands and returns no raw command',async()=>{
 const pkg=JSON.parse(stock['package.json'])
 pkg.scripts.start='API_KEY=synthetic-placeholder node server.js'
 const result=await smart(backend({...stock,'package.json':JSON.stringify(pkg)}).gh,head)
 assert.equal(result.auto,null)
 assert.equal(result.apps[0].status,'unsupported')
 assert.ok(!JSON.stringify(result).includes('synthetic-placeholder'))
})
test('manual discovery stays available after exceeding the automatic package budget',async()=>{
 const files=Object.fromEntries(Array.from({length:13},(_,i)=>['lib'+i+'/package.json','{}']))
 const {gh}=backend({...files,...prefix('api',stock)})
 await assert.rejects(smart(gh,head),/12 npm/)
 assert.equal((await smart(gh,head,'api')).auto,'api')
 await assert.rejects(smart(async()=>({tree:[],truncated:true}),head),/Incomplete/)
})
