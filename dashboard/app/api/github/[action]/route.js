import {smart,currentScan} from '../../../../lib/smart.mjs'
import {inventory} from '../../../../lib/inventory.mjs'
import {isDeepStrictEqual} from 'node:util'
import {discover,propose} from '../../../../lib/discovery.mjs'
import {repairMode,preview} from '../../../../lib/repair.mjs'
import {NextResponse} from 'next/server'
import {randomUUID} from 'node:crypto'
import {origin,open,seal,requireOK,random,challenge,github,repositories,authorize,checkout,approve,scan} from '../../../../lib/github.mjs'
import {Blocked,migrate,hash} from '../../../../lib/sandbox.mjs'
export const runtime='nodejs'
export const maxDuration=270
const sessionName='__Host-upg',stateName='__Host-upg-state'
const options={path:'/',httpOnly:true,sameSite:'lax',secure:true}
const json=(data,status=200)=>NextResponse.json(data,{status,headers:{'Cache-Control':'private, no-store'}})
const connect=()=>NextResponse.redirect(origin+'/connect')
const busy=new Set()
const recent=new Map()
async function route(req,{params}){
 const {action}=await params
 const client=process.env.UPG_CLIENT_ID?.trim()
 const secret=process.env.UPG_CLIENT_SECRET?.trim()
 const slug=process.env.UPG_APP_SLUG?.trim()
 const configured=!!(client&&secret&&slug&&process.env.UPG_SESSION_KEY)
 const cookie=req.cookies.get(sessionName)?.value
 if(req.method==='GET'&&action==='status'&&(!configured||!cookie))return json({configured,connected:false})
 requireOK(configured,'GitHub App registration is pending.')
 requireOK(new URL(req.url).host===new URL(origin).host,'Use the production dashboard for GitHub.')
 const callback=origin+'/api/github/callback'
 if(req.method==='GET'&&action==='login'){
   const state=random(),verifier=random()
   const query=new URLSearchParams({client_id:client,redirect_uri:callback,state,code_challenge:challenge(verifier),code_challenge_method:'S256'})
   const res=NextResponse.redirect('https://github.com/login/oauth/authorize?'+query)
   res.cookies.set(stateName,await seal({state,verifier},'oauth',600),{...options,maxAge:600})
   return res
 }
 if(req.method==='GET'&&action==='callback'){
   const auth=await open(req.cookies.get(stateName)?.value,'oauth')
   const q=new URL(req.url).searchParams
   requireOK(q.get('state')===auth.state&&q.get('code'),'GitHub authorization was cancelled or expired.')
   const r=await fetch('https://github.com/login/oauth/access_token',{method:'POST',headers:{Accept:'application/json','Content-Type':'application/json'},
     body:JSON.stringify({client_id:client,client_secret:secret,code:q.get('code'),code_verifier:auth.verifier,redirect_uri:callback}),cache:'no-store',redirect:'error'})
   const data=await r.json()
   requireOK(data.access_token,'GitHub did not issue an access token. Restart sign-in.')
   const user=await github(data.access_token)('/user')
   const ttl=Math.min(3600,data.expires_in||3600)
   const res=connect()
   res.cookies.set(stateName,'',{...options,maxAge:0})
   res.cookies.set(sessionName,await seal({uid:user.id,login:user.login,token:data.access_token,sid:random()},'session',ttl),{...options,maxAge:ttl})
   return res
 }
 if(req.method==='POST'){
   requireOK(req.headers.get('origin')===origin&&req.headers.get('x-upgradence')==='review'&&req.headers.get('content-type')==='application/json','Invalid origin.')
   if(action==='logout'){
     const res=json({connected:false})
     res.cookies.set(sessionName,'',{...options,maxAge:0})
     return res
   }
 }
 const session=await open(cookie,'session')
 const gh=github(session.token)
 if(req.method==='GET'&&action==='status'){
   return json({configured,connected:true,login:session.login,repos:await repositories(gh,session.uid),install:'https://github.com/apps/'+slug+'/installations/new'})
 }
 requireOK(req.method==='POST','POST required.')
 const input=await req.json()
 if(action==='approve')return json(await approve(gh,session,input.review,input.ticket,input.confirm))
 requireOK(['inventory','scan','check','run'].includes(action),'Unsupported action.')
 const head=await authorize(gh,session.uid,input.repo)
 if(action==='inventory')return json({...inventory(await gh('/repos/'+head.repo+'/git/trees/'+head.tree+'?recursive=1')),sha:head.sha})
 if(action==='scan')return json(await smart(gh,head,input.root,input.scanSha))
 currentScan(head,input.scanSha)
 const {files,p,plan,prefix}=await checkout(gh,head,input.profile)
 const inferred=input.inferred===true
 const report=discover(files,p.root,inferred?undefined:p)
 if(inferred)requireOK(report.valid&&isDeepStrictEqual(report.candidate,p),'Inferred profile changed. Discover the app again.')
 const suggested=propose(report,p,true)
 const disclosure=preview(files.get(p.source),plan)
 const discoveryHash=hash(JSON.stringify({inferred,suggested,disclosure}))
 if(action==='check')return json({head,plan,report,suggested,disclosure,discoveryHash,gemini:!!process.env.GEMINI_API_KEY?.trim(),profileHash:hash(JSON.stringify(p))})
 requireOK(head.sha===input.sha&&input.profileHash===hash(JSON.stringify(p)),'Source or profile changed. Check compatibility again.')
 requireOK(!busy.has(session.uid)&&Date.now()-(recent.get(session.uid)||0)>60000,'Wait a minute before starting another run.')
 requireOK(input.reviewed===true&&input.discoveryHash===discoveryHash,'Review the profile and proposed probes again.')
 const mode=repairMode(input)
 if(mode==='fallback')requireOK(!!disclosure.shared,'No eligible source excerpts. Refresh compatibility.')
 busy.add(session.uid)
 recent.set(session.uid,Date.now())
 try{
   const result=await migrate(files,p,mode,head.sha,undefined,inferred)
   const originals=Object.fromEntries(Object.keys(result.files).map(f=>[f,files.get(f)]))
   const review={id:randomUUID(),head,prefix,version:plan.version,profileHash:input.profileHash,originals,...result}
   const digest=hash(JSON.stringify(review))
   return json({review,digest,ticket:review.verdict==='PASS'?await seal({digest,sid:session.sid,uid:session.uid},'review',1200):null})
 }finally{busy.delete(session.uid)}
}
async function handle(req,ctx){
 try{return await route(req,ctx)}
 catch(e){
   const message=e instanceof Blocked?e.message:e.name==='ZodError'?'Check the verification profile fields.':'Request blocked. Check the npm lockfile, scripts and supported Express call sites.'
   if(req.nextUrl.pathname.endsWith('/callback'))return NextResponse.redirect(origin+'/connect?error=oauth')
   return json({error:message},400)
 }
}
export {handle as GET,handle as POST}
