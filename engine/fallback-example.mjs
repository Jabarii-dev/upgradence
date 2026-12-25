// Create an independent, local synthetic regression example without changing benchmark fixtures.
import {execFileSync} from 'node:child_process'
import {mkdirSync,mkdtempSync,readFileSync,writeFileSync} from 'node:fs'
mkdirSync('.runs',{recursive:true})
const dir=mkdtempSync('.runs/response-example-')
const lock=JSON.parse(readFileSync('fixtures/dispatch/services/api/package-lock.json'))
lock.name=lock.packages[''].name='stock-room'
const pkg={...lock.packages[''],private:true,scripts:{start:'node server.js',test:'node --test'}}
const put=(name,text)=>writeFileSync(dir+'/'+name,text)
put('package.json',JSON.stringify(pkg,null,2))
put('package-lock.json',JSON.stringify(lock,null,2))
put('server.js',`const express=require('express')
const {DatabaseSync}=require('node:sqlite')
function start(filename){
  const db=new DatabaseSync(filename)
  db.exec("CREATE TABLE stock(sku TEXT PRIMARY KEY, qty INTEGER); INSERT INTO stock VALUES ('paper',3)")
  const app=express()
  app.get('/stock',(req,res)=>res.json(db.prepare('SELECT * FROM stock ORDER BY sku').all()))
  app.get('/stock/:sku',(req,res)=>{
    const row=db.prepare('SELECT * FROM stock WHERE sku=?').get(req.params.sku)
    if(row)return res.json(row)
    return res.send(404)
  })
  app.get('/sync',(req,res)=>res.json({pending:true},202))
  app.del('/stock/:sku',(req,res)=>{
    db.prepare('DELETE FROM stock WHERE sku=?').run(req.params.sku)
    res.status(204).end()
  })
  return app
}
module.exports=start
if(require.main===module)start(process.env.STOCK_PATH).listen(Number(process.env.PORT),'127.0.0.1')
`)
put('stock.test.js',`const test=require('node:test')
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
`)
const git=(...args)=>execFileSync('git',['-C',dir,...args],{encoding:'utf8'}).trim()
git('init','-q')
git('-c','core.autocrlf=false','add','.')
git('-c','user.name=Upgradence','-c','user.email=example@example.invalid','commit','-qm','Synthetic stock API with legacy response overloads')
console.log(dir,git('rev-parse','HEAD'))
