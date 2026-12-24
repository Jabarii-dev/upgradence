import { spawn } from 'node:child_process'
import assert from 'node:assert/strict'
import { createInterface } from 'node:readline'

const child = spawn(process.execPath, ['dist/server.js', '--demo-token'], {
  env: { ...process.env, PORT:'0', SHOP_DB:':memory:' },
  stdio: ['ignore','pipe','inherit'], timeout: 15000
})
try {
  const lines = createInterface({ input: child.stdout })[Symbol.asyncIterator]()
  const authorization = 'Bearer ' + (await lines.next()).value
  const base = (await lines.next()).value.split(' ').at(-1)
  assert.match(base, /^http:\/\/127\.0\.0\.1:\d+$/)
  const post = (options = {}) => fetch(base + '/orders', {
    method: 'POST', headers: { authorization, ...options.headers }, body: options.body
  })
  assert.equal((await post()).status, 400)
  assert.equal((await post({ headers:{'content-type':'text/plain'}, body:'raw' })).status, 400)
  const response = await post({ body: new URLSearchParams({'item[productId]':'1','item[qty]':'2'}) })
  assert.equal(response.status, 201)
  assert.equal((await response.json()).total_cents, 1000)
  assert.equal((await (await fetch(base + '/products')).json())[0].stock, 6)
  console.log('Express 4 smoke passed. Empty and text 400, nested form 201, stock 8 -> 6.')
} finally {
  child.kill()
}
