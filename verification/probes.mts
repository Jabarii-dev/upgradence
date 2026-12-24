import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { createInterface } from 'node:readline'
import { createRequire } from 'node:module'
import { copyFileSync, readFileSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'

const require = createRequire(import.meta.url)
const jwt = require('jsonwebtoken')
const seed = '/tmp/seed.sqlite'
require('/shop/dist/db.js').openStore(seed).close()

function snapshot(file: string) {
  const db = new DatabaseSync(file, {readOnly:true})
  try {
    return {
      products: db.prepare('SELECT * FROM products ORDER BY id').all(),
      orders: db.prepare('SELECT * FROM orders ORDER BY id').all()
    }
  } finally { db.close() }
}

const json = (qty:number) => JSON.stringify({item:{productId:1,qty}})
const cases = [
  ['catalog','GET','/products',200],
  ['json','POST','/orders',201,json(2)],
  ['nested','POST','/orders',201,'item[productId]=1&item[qty]=2','application/x-www-form-urlencoded'],
  ['empty','POST','/orders',400],
  ['unparsed','POST','/orders',400,json(2),'text/plain'],
  ['zero','POST','/orders',400,json(0)],
  ['negative','POST','/orders',400,json(-1)],
  ['fraction','POST','/orders',400,json(1.5)],
  ['shortage','POST','/orders',409,json(9)],
  ['anonymous','POST','/orders',401,json(1),'application/json',''],
  ['foreign read','GET','/orders/1',404,undefined,undefined,'bob'],
  ['foreign cancel','DELETE','/orders/1',404,undefined,undefined,'bob'],
  ['owner read','GET','/orders/1',200],
  ['cancel','DELETE','/orders/1',204]
] as const

const results = []
for (const [index, entry] of cases.entries()) {
  const [name, method, path, expected, body, type='application/json', user='alice'] = entry
  const file = '/tmp/case-' + index + '.sqlite'
  copyFileSync(seed,file)
  const child = spawn(process.execPath,['dist/server.js'], {
    env:{PORT:'0',SHOP_DB:file},stdio:['ignore','pipe','inherit'],timeout:10000
  })
  const closed = once(child,'close')
  try {
    const lines = createInterface({input:child.stdout})[Symbol.asyncIterator]()
    const base = (await lines.next()).value?.match(/^Shop listening on (http:\/\/127\.0\.0\.1:\d+)$/)?.[1]
    if (!base) throw Error('Server failed to start')
    const headers:Record<string,string> = {}
    if (body) headers['content-type'] = type
    if (user) headers.authorization = 'Bearer ' + jwt.sign({sub:user},'upgradence-local-fixture-only',{noTimestamp:true})
    const response = await fetch(base+path,{method,headers,body,redirect:'manual',signal:AbortSignal.timeout(4000)})
    const raw = await response.text()
    const contentType = response.headers.get('content-type')
    const http = {status:response.status,contentType,location:response.headers.get('location'),
      body:contentType?.includes('application/json') ? JSON.parse(raw) : raw}
    results.push({name,request:{method,path,body,type:body?type:null,user},expected,http})
  } finally {
    child.kill('SIGTERM')
    await closed
  }
  Object.assign(results.at(-1)!,{final:snapshot(file)})
}
console.log(JSON.stringify({node:process.version,express:require('express/package.json').version,
  seed:snapshot(seed),sqlite:readFileSync(seed).toString('base64'),results}))
