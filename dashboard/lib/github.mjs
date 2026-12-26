import {roots,discover} from './discovery.mjs'
import {randomBytes,createHash} from 'node:crypto'
import {EncryptJWT,jwtDecrypt} from 'jose'
import {Blocked,hash,validate} from './sandbox.mjs'
import {profile,stagePath} from './shared/compat.mjs'
export const origin='https://upgradence-dashboard.vercel.app'
export const random=()=>randomBytes(32).toString('base64url')
export const challenge=s=>createHash('sha256').update(s).digest('base64url')
export function requireOK(ok,message){if(!ok)throw new Blocked(message)}
const key=()=>Buffer.from(process.env.UPG_SESSION_KEY.trim(),'base64url')
export function seal(data,audience,seconds){
  return new EncryptJWT(data).setProtectedHeader({alg:'dir',enc:'A256GCM'}).setIssuedAt().setAudience(audience)
    .setExpirationTime(Math.floor(Date.now()/1000)+seconds).encrypt(key())
}
export async function open(value,audience){
  try{return (await jwtDecrypt(value,key(),{audience,contentEncryptionAlgorithms:['A256GCM'],keyManagementAlgorithms:['dir']})).payload}
  catch{throw new Blocked('Session or review expired. Reconnect and run verification again.')}
}
export function github(token){
  return async(path,body)=>{
    const r=await fetch('https://api.github.com'+path,{headers:{Authorization:'Bearer '+token,Accept:'application/vnd.github+json',
      'Content-Type':'application/json','User-Agent':'Upgradence'},method:body?'POST':'GET',cache:'no-store',redirect:'error',
      body:body?JSON.stringify(body):undefined,signal:AbortSignal.timeout(20000)})
    requireOK(r.ok,'GitHub '+r.status+' at '+path.split('/').slice(-2).join('/')+'. Check installation permissions and access.')
    return r.json()
  }
}
export async function repositories(gh,uid){
  const {installations}=await gh('/user/installations?per_page=100')
  const choices=[]
  for(const installation of installations.filter(i=>i.account.id===uid&&!i.suspended_at)){
    for(let page=1;page<=5;page++){
      const {repositories}=await gh('/user/installations/'+installation.id+'/repositories?per_page=100&page='+page)
      for(const r of repositories)if(r.owner.id===uid&&!r.private&&!r.archived&&!r.disabled)
        choices.push({id:r.id,name:r.full_name})
      if(repositories.length<100)break
    }
  }
  return choices
}
export async function authorize(gh,uid,repo){
  requireOK(typeof repo==='string'&&/^[\w-]+\/[\w.-]+$/.test(repo),'Invalid repository.')
  const info=await gh('/repos/'+repo)
  requireOK(info.owner.id===uid&&info.full_name===repo&&!info.private&&!info.archived&&info.permissions?.push!==false,'Select your own writable public repository.')
  requireOK((await repositories(gh,uid)).some(r=>r.id===info.id),'Install the app on the selected repository.')
  const head=await gh('/repos/'+repo+'/commits/'+encodeURIComponent(info.default_branch))
  return {repo,id:info.id,branch:info.default_branch,sha:head.sha,tree:head.commit.tree.sha}
}
async function readRoot(gh,head,root){
  const path='/repos/'+head.repo+'/git/'
  const prefix=root==='.'?'':root+'/'
  const snapshot=await gh(path+'trees/'+head.tree+'?recursive=1')
  requireOK(!snapshot.truncated,'GitHub tree was truncated. Choose a smaller repository.')
  if(root===undefined){
    const packages=roots(snapshot.tree.map(e=>e.path))
    requireOK(packages.length>0,'No supported package.json and npm lockfile pair found within five folders.')
    requireOK(packages.length<=12,'Too many packages. Select an app using an explicit profile.')
    if(packages.length!==1)return {packages}
    return readRoot(gh,head,packages[0])
  }
  requireOK(root==='.'||/^[\w-]+(?:\/[\w-]+){0,5}$/.test(root),'Invalid package directory.')
  const entries=snapshot.tree.filter(e=>e.type!=='tree'&&e.path.startsWith(prefix))
  requireOK(!snapshot.truncated&&entries.length>0&&entries.length<=60&&entries.reduce((sum,e)=>sum+e.size,0)<=1200000,'Choose an application directory with 1–60 small text files (1.2 MB total).')
  const files=new Map()
  files.excluded=[]
  for(let i=0;i<entries.length;i+=6){
    await Promise.all(entries.slice(i,i+6).map(async e=>{
      const name=e.path.slice(prefix.length)
      try{if(!stagePath(name,e.mode,e.size)){files.excluded.push({name,oid:e.sha});return}}catch(e){throw new Blocked(e.message)}
      const blob=await gh(path+'blobs/'+e.sha)
      const content=Buffer.from(blob.content,'base64')
      requireOK(!content.includes(0)&&content.length===e.size,'Binary or incomplete file: '+name)
      try{files.set(name,new TextDecoder('utf8',{fatal:true,ignoreBOM:true}).decode(content))}catch{throw new Blocked('Invalid UTF-8: '+name)}
    }))
  }
  return {files,root,prefix}
}
export async function scan(gh,head,root){
  const snapshot=await readRoot(gh,head,root)
  if(snapshot.packages)return snapshot
  let report
  try{report=discover(snapshot.files,snapshot.root)}catch{throw new Blocked('Check package.json and package-lock.json for malformed JSON or unsupported fields.')}
  if(report.valid)validate(report.candidate,snapshot.files)
  return {report,sha:head.sha}
}
export async function checkout(gh,head,config){
  const p=profile.parse(config)
  const {files,prefix}=await readRoot(gh,head,p.root)
  const plan=validate(p,files)
  return {files,p,plan,prefix}
}
export async function approve(gh,session,review,ticket,confirm){
  const grant=await open(ticket,'review')
  requireOK(grant.sid===session.sid&&grant.uid===session.uid&&grant.digest===hash(JSON.stringify(review))&&review.verdict==='PASS'&&confirm===review.head.repo,'Approval does not match the reviewed migration.')
  const head=await authorize(gh,session.uid,review.head.repo)
  requireOK(head.sha===review.head.sha&&head.id===review.head.id&&head.branch===review.head.branch,'The repository changed. Run verification again.')
  const path='/repos/'+head.repo
  const branch='upgradence/express-5-'+review.id
  const tree=Object.entries(review.files).map(([file,content])=>({mode:'100644',type:'blob',path:review.prefix+file,content}))
  const changes=Object.keys(review.files).filter(name=>!['package.json','package-lock.json'].includes(name))
  const expected=review.trace?.changedFiles
  const routeFiles=new Set([...(review.discovery?.report?.routes??[]).map(r=>r.file),review.discovery?.report?.parser?.file])
  requireOK(Array.isArray(expected)&&expected.length===changes.length&&new Set(expected).size===expected.length&&changes.every(name=>expected.includes(name)&&routeFiles.has(name)&&/^(?:[\w-]+\/)*[\w.-]+\.(?:c?js|ts)$/.test(name)&&!/(^|[./_-])(?:tests?|spec|config|__tests__)([./_-]|$)/i.test(name))&&changes.length<=7&&Object.hasOwn(review.files,'package.json')&&Object.hasOwn(review.files,'package-lock.json')&&tree.every(t=>!t.path.startsWith('.github/')&&!t.path.includes('/.github/')),'Unexpected publication paths.')
  const created=await gh(path+'/git/trees',{base_tree:head.tree,tree})
  const commit=await gh(path+'/git/commits',{message:'Migrate Express to 5.3.0 with verified behavior',tree:created.sha,parents:[head.sha]})
  const ref=await gh(path+'/commits/'+encodeURIComponent(head.branch))
  requireOK(ref.sha===head.sha,'Base changed before branch creation. Run again.')
  await gh(path+'/git/refs',{ref:'refs/heads/'+branch,sha:commit.sha})
  try{
    const method=review.trace?.mode==='dependency-only'?'Dependency-only verification':review.trace?.mode==='gemini'?'Gemini ('+review.trace.model+'), '+review.trace.fallback.proposals+' proposal(s)':'Deterministic rules'
    const body='## Upgradence verification\n\nExpress '+review.version+' to 5.3.0. Both versions passed the build or JavaScript syntax check and the repository test command. All '+review.cases.length+' configured HTTP and SQLite cases matched.\n\nRepair method: '+method+'\n\nBase commit: '+head.sha+'\n\nReview SHA-256: '+grant.digest+'\n\nOnly the configured synthetic cases were checked. Review before merging.'
    const pr=await gh(path+'/pulls',{title:'Migrate Express to 5.3.0',head:branch,base:head.branch,draft:true,body})
    return {url:pr.html_url,draft:pr.draft}
  }catch{throw new Blocked('Branch '+branch+' was created. GitHub did not confirm a draft. Check the repository before retrying.')}
}
