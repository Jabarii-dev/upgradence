const test=require('node:test')
const assert=require('node:assert/strict')
test('stock and pending synchronization',async t=>{
  const server=require('./server')(':memory:').listen(0,'127.0.0.1')
  t.after(()=>server.close())
  await require('node:events').once(server,'listening')
  const base='http://127.0.0.1:'+server.address().port
  const list=await fetch(base+'/stock')
  assert.equal(list.status,200)
  assert.deepEqual(await list.json(),[{sku:'paper',qty:3}])
  const sync=await fetch(base+'/sync')
  assert.equal(sync.status,202)
  assert.deepEqual(await sync.json(),{pending:true})
})
