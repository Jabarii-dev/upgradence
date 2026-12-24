const {DatabaseSync}=require('node:sqlite')
const {createHmac}=require('node:crypto')
const {setTimeout:delay}=require('node:timers/promises')
const {createConnection}=require('node:net')
const config=require('/profile.json')
function jwt(user){
  const encode=value=>Buffer.from(JSON.stringify(value)).toString('base64url')
  const base=encode({alg:'HS256',typ:'JWT'})+'.'+encode({sub:user})
  return base+'.'+createHmac('sha256',config.testJwt).update(base).digest('base64url')
}
function state(i){
  const db=new DatabaseSync('/data/'+i+'.sqlite',{readOnly:true})
  try{return Object.fromEntries(config.tables.map(t=>[t,db.prepare('SELECT * FROM "' +t+ '" ORDER BY rowid').all()]))}
  finally{db.close()}
}
async function main(){
  const results=[]
  for(const [i,{name,request}] of config.cases.entries()){
    const port=4100+i
    for(let n=0;n<300;n++){
      const ok=await new Promise(resolve=>{
        const socket=createConnection(port,'127.0.0.1',()=>{socket.destroy();resolve(true)})
        socket.once('error',()=>resolve(false))
      })
      if(ok)break
      await delay(200)
    }
    const seed=state(i)
    const {type,method,path,body,user}=request
    const headers={}
    if(type)headers['content-type']=type
    if(user)headers.authorization='Bearer '+jwt(user)
    const response=await fetch('http://127.0.0.1:'+port+path,{method,headers,body,redirect:'manual',signal:AbortSignal.timeout(5000)})
    const contentType=response.headers.get('content-type')
    const raw=await response.text()
    const http={status:response.status,contentType,location:response.headers.get('location'),
      body:contentType?.includes('application/json')?JSON.parse(raw):raw}
    results.push({name,seed,http,final:state(i)})
  }
  console.log(JSON.stringify(results))
}
main().catch(e=>{console.error(e);process.exitCode=1})
