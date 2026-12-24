import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {apply,proposalFor,Rejected} from './policy.mts'
import {reference} from './reference.mts'
import {compare} from '../verification/compare.mts'
import {journal,transitions} from './state.mts'
import {api} from './api.mts'
import {once} from 'node:events'
import type {AddressInfo} from 'node:net'
import {randomUUID} from 'node:crypto'
import {profile,inspect} from './compat.mts'
import {changes} from './rules.mts'

test('moving and renaming the router changes discovery without editing policy',()=>{
  const input='\n\n// header\n'+readFileSync('fixtures/reading/lib/routes.cjs','utf8').replaceAll('api.','router.')
  const edits=changes(input)
  const output=apply(input,{file:'lib/routes.cjs',edits})
  assert.match(output,/router\.delete\(/)
  assert.match(output,/\.status\(201\)\.json\(saved\)/)
  assert.match(output,/req\.body \?\? \{\}/)
  assert.deepEqual(changes(output),[])
})
test('compatibility rejects missing tests, stale locks, Express 5, traversal and duplicate probes',()=>{
  const p=profile.parse(JSON.parse(readFileSync('profiles/reading.json','utf8')))
  const files=new Map(['package.json','package-lock.json',p.source,'test/library.test.cjs'].map(f=>[f,readFileSync(p.root+'/'+f,'utf8')]))
  assert.equal(inspect(p,files).cases,8)
  for(const key of ['root','entry','source'])assert(!profile.safeParse({...p,[key]:'../outside'}).success)
  assert.throws(()=>inspect({...p,cases:[p.cases[0],p.cases[0]]},files))
  for(const f of ['package.json','package-lock.json']){
    const other=new Map(files)
    other.set(f,other.get(f)!.replaceAll('4.22.3','5.3.0'))
    assert.throws(()=>inspect(p,other))
  }
  files.delete('test/library.test.cjs')
  assert.throws(()=>inspect(p,files))
})

const source=readFileSync('fixtures/shop/src/app.ts','utf8')
const patch=await reference.patch({},'')
test('control edits preserve protected code',()=>{
  const result=apply(source,patch)
  assert.match(result,/app\.delete/)
  assert.doesNotMatch(result,/@ts-expect-error/)
  assert(result.includes('db.transaction'))
})
test('reject path changes and arbitrary instructions',()=>{
  for(const file of ['package.json','test/shop.test.ts','../src/app.ts'])
    assert(!proposalFor('src/app.ts').safeParse({...patch,file}).success)
  for(const edit of [{line:20,replacement:''},{line:19,replacement:'fetch("x")'},
    {line:50,replacement:'const item = req.body?.item\neval(x)'}])
    assert.throws(()=>apply(source,{...patch,edits:[edit]}),Rejected)
  assert.throws(()=>apply(source,{...patch,edits:[...patch.edits,...patch.edits]}),Rejected)
})
test('HTTP and SQLite failures reject independently',()=>{
  const seed={products:[{stock:8}],orders:[]}
  const original={seed,results:[{name:'sample',expected:200,request:{},http:{status:200},final:seed}]}
  for(const type of ['http','db']){
    const replay=structuredClone(original)
    if(type==='http') replay.results[0].http.status=400
    else replay.results[0].final.products[0].stock=4
    assert.equal(compare(original,replay).verdict,'REJECT')
  }
})
test('only verification can pass and only PASS enters review',()=>{
  for(const [from,next] of Object.entries(transitions)){
    assert.equal((next as readonly string[]).includes('PASS'),from==='VERIFY')
    assert.equal((next as readonly string[]).includes('REVIEW'),from==='PASS')
  }
})
test('reject three times, block the fourth and replay persisted events over HTTP',async()=>{
  const file='.runs/'+randomUUID()+'.sqlite'
  const run=journal('example',file)
  run.move('CAPTURE')
  run.move('PLAN')
  for(let n=0;n<3;n++){
    run.move('PATCH')
    run.move('VERIFY')
    run.move('REJECT')
  }
  assert.throws(()=>run.move('PATCH'),/Attempt limit/)
  run.move('BLOCKED')
  run.close()
  const {app,db}=api(file)
  const server=app.listen(0,'127.0.0.1')
  await once(server,'listening')
  try {
    const base='http://127.0.0.1:'+(server.address() as AddressInfo).port+'/runs'
    const [last]=await (await fetch(base)).json() as {attempt:number,state:string}[]
    assert.equal(last.attempt,3)
    assert.equal(last.state,'BLOCKED')
    assert.equal((await fetch(base+'/unknown')).status,404)
    const stream=await fetch(base+'/example/events',{headers:{'last-event-id':'11'},signal:AbortSignal.timeout(4000)})
    const body=await stream.text()
    assert.match(body,/BLOCKED/)
    assert.doesNotMatch(body,/REJECT/)
  } finally { server.close();db.close() }
})
