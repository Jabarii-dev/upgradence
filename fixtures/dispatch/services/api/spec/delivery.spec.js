const assert = require('node:assert/strict')
const {once} = require('node:events')
async function check() {
  const server = require('../http/gateway')(':memory:').listen(0,'127.0.0.1')
  try {
    await once(server,'listening')
    const url = 'http://127.0.0.1:'+server.address().port+'/v1/parcels'
    const result = await fetch(url,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({parcel:{zone:'east'}})})
    assert.equal(result.status,201)
    assert.deepEqual(await result.json(),{id:2,zone:'east'})
    const list = await fetch(url+'?zone=east')
    assert.equal(list.status,200)
    assert.deepEqual(await list.json(),[{id:2,zone:'east'}])
  } finally {server.close()}
}
check().catch(e=>{console.error(e);process.exitCode=1})
