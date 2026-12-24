import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {apply,patchSchema,Rejected} from './policy.mts'
import {reference} from './reference.mts'
import {compare} from '../verification/compare.mts'
import {journal,transitions} from './state.mts'
import {api} from './api.mts'
import {once} from 'node:events'
import type {AddressInfo} from 'node:net'
import {randomUUID} from 'node:crypto'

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
    assert(!patchSchema.safeParse({...patch,file}).success)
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
