import test from 'node:test'
import assert from 'node:assert/strict'
import {approve,authorize,open,seal,random,challenge,repositories} from '../lib/github.mjs'
import {hash} from '../lib/sandbox.mjs'
process.env.UPG_SESSION_KEY=random()
const session={sid:random(),uid:17}
const repo='alice/demo'
const details={owner:{id:17},full_name:repo,private:false,default_branch:'main',id:3,permissions:{push:true}}
const head={repo,id:3,branch:'main',sha:'a'.repeat(40),tree:'b'.repeat(40)}
const review={id:'test',head,prefix:'',files:{'app.js':'test','package.json':'{}','package-lock.json':'{}'},cases:[],verdict:'PASS'}
const ticket=await seal({...session,digest:hash(JSON.stringify(review))},'review',600)
function mock(writes=[],sha=head.sha){
 return async (path,body)=>{
   if(body){
     writes.push({path,body})
     return {sha:'c'.repeat(40),draft:body.draft,html_url:'https://github.com/alice/demo/pull/1'}
   }
   if(path.startsWith('/user/installations?'))return {installations:[{account:{id:17},id:1},{account:{id:99},id:2}]}
   if(path.startsWith('/user/installations/1/'))return {repositories:[details,{...details,private:true},{...details,archived:true}]}
   if(path==='/repos/'+repo)return details
   if(path.endsWith('/commits/main'))return {sha,commit:{tree:{sha:head.tree}}}
   throw Error('Unexpected route')
 }
}
test('only installations for this user and owned public repositories qualify',async()=>{
 assert.deepEqual(await repositories(mock(),17),[{id:3,name:repo}])
 await assert.rejects(authorize(mock(),99,repo))
})
test('OAuth state, session and approval tickets are purpose bound and expire',async()=>{
 await assert.rejects(open(ticket,'session'))
 await assert.rejects(open(await seal(session,'review',-1),'review'))
 assert.equal(challenge('dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk'),'E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM')
})
test('fail closed on changed evidence, mismatched owner, session, confirmation or stale base',async()=>{
 const writes=[]
 for(const [who,report,name] of [[session,{...review,files:{}},repo],[session,{...review,verdict:'REJECT'},repo],[{...session,uid:99},review,repo],[{...session,sid:'x'},review,repo],[session,review,'']])
   await assert.rejects(approve(mock(writes),who,report,ticket,name))
 await assert.rejects(approve(mock(writes,'changed'),session,review,ticket,repo))
 assert.equal(writes.length,0)
})
test('authorized publication creates a branch and draft without modifying main',async()=>{
 const writes=[]
 const result=await approve(mock(writes),session,review,ticket,repo)
 assert(result.draft)
 assert.equal(writes.length,4)
 assert.equal(writes[2].body.ref,'refs/heads/upgradence/express-5-test')
 assert.equal(writes[3].body.base,'main')
 assert.equal(writes[3].body.draft,true)
})
