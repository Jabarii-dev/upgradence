import { beforeEach, afterEach, expect, test } from 'vitest'
import { once } from 'node:events'
import type { Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { createApp, token } from '../src/app'
import { openStore } from '../src/db'

let server: Server
let db: ReturnType<typeof openStore>
let url: string
beforeEach(async () => {
  db = openStore()
  server = createApp(db).listen(0, '127.0.0.1')
  await once(server, 'listening')
  url = 'http://127.0.0.1:' + (server.address() as AddressInfo).port
})
afterEach(async () => {
  await new Promise<void>(resolve => server.close(() => resolve()))
  db.close()
})

const auth = { authorization: 'Bearer ' + token('alice') }
const stock = () => db.prepare('SELECT stock FROM products ORDER BY id').pluck().all()
test('public products reflect seeded inventory', async () => {
  const response = await fetch(url + '/products')
  expect(response.status).toBe(200)
  expect(await response.json()).toEqual([
    { id:1, name:'Notebook', price_cents:500, stock:8 },
    { id:2, name:'Pen', price_cents:125, stock:4 }
  ])
})
test('place, fetch and cancel a JSON order exactly once', async () => {
  const response = await fetch(url + '/orders', {
    method:'POST', headers:{ ...auth, 'content-type':'application/json' },
    body: JSON.stringify({ item:{ productId:2, qty:3 } })
  })
  expect(response.status).toBe(201)
  const order = { id:2, owner:'alice', product_id:2, qty:3, total_cents:375, status:'placed' }
  expect(await response.json()).toEqual(order)
  expect(stock()).toEqual([8,1])
  const read = async () => (await fetch(url + '/orders/2', {headers:auth})).json()
  expect(await read()).toEqual(order)
  const cancel = () => fetch(url + '/orders/2', {method:'DELETE', headers:auth})
  expect((await cancel()).status).toBe(204)
  expect(await read()).toEqual({...order, status:'cancelled'})
  expect((await cancel()).status).toBe(409)
  expect(stock()).toEqual([8,4])
})
test('another user cannot read or cancel the seeded order', async () => {
  const headers = { authorization:'Bearer ' + token('bob') }
  for (const method of ['GET','DELETE']) {
    expect((await fetch(url + '/orders/1', {method, headers})).status).toBe(404)
  }
  expect(stock()).toEqual([8,4])
  expect(db.prepare('SELECT status FROM orders').pluck().all()).toEqual(['placed'])
})
