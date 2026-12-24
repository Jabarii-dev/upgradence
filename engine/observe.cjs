const { DatabaseSync } = require('node:sqlite')
const jwt = require('jsonwebtoken')
const requests=require('./requests.json')
async function observe() {
  const results=[]
  for (const [index,entry] of requests.entries()) {
    const {method,path,user,body,type}=entry.request
    const headers={}
    if(type) headers['content-type']=type
    if(user) headers.authorization='Bearer '+jwt.sign({sub:user},'upgradence-local-fixture-only',{noTimestamp:true})
    const response=await fetch('http://127.0.0.1:'+(4100+index)+path,{
      method,headers,body,redirect:'manual',signal:AbortSignal.timeout(4000)
    })
    const raw=await response.text()
    const contentType=response.headers.get('content-type')
    const http={status:response.status,contentType,location:response.headers.get('location'),
      body:contentType?.includes('application/json')?JSON.parse(raw):raw}
    const db=new DatabaseSync('/data/'+index+'.sqlite',{readOnly:true})
    const final={products:db.prepare('SELECT * FROM products ORDER BY id').all(),
      orders:db.prepare('SELECT * FROM orders ORDER BY id').all()}
    db.close()
    results.push({...entry,http,final})
  }
  console.log(JSON.stringify(results))
}
observe().catch(e=>{console.error(e.message);process.exitCode=1})
