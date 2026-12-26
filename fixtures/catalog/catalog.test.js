const test=require('node:test')
const assert=require('node:assert/strict')
test('catalog pagination distinguishes omitted and explicit limits',async t=>{
  const server=require('./server')(':memory:').listen(0,'127.0.0.1')
  t.after(()=>server.close())
  await require('node:events').once(server,'listening')
  const base='http://127.0.0.1:'+server.address().port
  const list=await fetch(base+'/catalog')
  assert.equal(list.status,200)
  assert.deepEqual(await list.json(),{paged:false,items:[{id:1,name:'Notebook'},{id:2,name:'Marker'}]})
  const page=await fetch(base+'/catalog?limit=1')
  assert.deepEqual(await page.json(),{paged:true,items:[{id:1,name:'Notebook'}]})
  assert.equal((await fetch(base+'/catalog?limit=-1')).status,400)
})
