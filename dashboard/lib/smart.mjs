import semver from 'semver'
import {stagePath,checkRegistry} from './shared/compat.mjs'
import {Blocked} from './sandbox.mjs'
import {requireOK,scan} from './github.mjs'

const rank={eligible:0,review:1,unsupported:2,other:3}
const validRoot=root=>typeof root==='string'&&(root==='.'||/^[\w-]+(?:\/[\w-]+){0,5}$/.test(root))&&
  !root.split('/').some(x=>/^(?:node_modules|dist|coverage)$/i.test(x))
export function currentScan(head,sha){
  if(sha!==undefined)requireOK(sha===head.sha,'Repository changed. Run Smart Discovery again before reviewing this app.')
}
export async function smart(gh,head,selected,sha){
  currentScan(head,sha)
  if(selected!==undefined)requireOK(validRoot(selected),'Enter a relative npm directory within five folders, or . for the repository root.')
  const base='/repos/'+head.repo+'/git/'
  const snapshot=await gh(base+'trees/'+head.tree+'?recursive=1')
  requireOK(!snapshot.truncated&&snapshot.tree.length<=4000,'Incomplete or oversized tree. Choose a smaller repository.')
  const entries=new Map(snapshot.tree.map(e=>[e.path,e]))
  const roots=selected===undefined?[...entries.keys()].filter(n=>/(^|\/)package\.json$/.test(n)&&!/(^|\/)(node_modules|dist|coverage|\.next|\.git)\//i.test(n)).map(n=>n.slice(0,-13)||'.').sort():[selected]
  requireOK(roots.length<=12,'More than 12 npm packages found. Inspect one root under Manual selection.')
  // One immutable tree, one fetch per blob, no write methods.
  const cache=new Map()
  const read=async url=>{
    if(url.startsWith(base+'trees/'))return snapshot
    requireOK(url.startsWith(base+'blobs/'),'Unexpected discovery request.')
    if(!cache.has(url))cache.set(url,gh(url))
    return cache.get(url)
  }
  async function json(entry){
    requireOK(entry?.type==='blob','Missing package.json in this folder.')
    try{stagePath(entry.path,entry.mode,entry.size)}catch{throw new Blocked('Unsafe or oversized manifest or lockfile.')}
    const blob=await read(base+'blobs/'+entry.sha)
    try{
      const bytes=Buffer.from(blob.content,'base64')
      if(bytes.length!==entry.size||bytes.includes(0))throw Error()
      const obj=JSON.parse(new TextDecoder('utf8',{fatal:true}).decode(bytes))
      if(!obj||Array.isArray(obj)||typeof obj!=='object')throw Error()
      return obj
    }catch{throw new Blocked('Malformed '+entry.path.split('/').at(-1)+'.')}
  }
  async function classify(root){
    let stack='npm',target=null
    const result=(status,reason,report)=>({root,status,reason,stack,target,...(report?{report}:{})})
    if(!validRoot(root))return result('unsupported','Unsupported path or nesting depth.')
    const prefix=root==='.'?'':root+'/'
    try{
      const pkg=await json(entries.get(prefix+'package.json'))
      const deps=pkg.dependencies??{}
      const range=deps.express
      stack=deps.next?'Next.js':deps.react?'React':'Node.js'
      if(pkg.scripts!==undefined&&(!pkg.scripts||typeof pkg.scripts!=='object'||Array.isArray(pkg.scripts)||Object.values(pkg.scripts).some(v=>typeof v!=='string')))return result('unsupported','Invalid package scripts. Use plain command strings.')
      if(Object.values(pkg.scripts??{}).some(v=>/password|secret|token|api[_-]?key|gh[pousr]_\w{30,}|AIza[\w-]{35}/i.test(v)))return result('unsupported','Potential credential in a package command. Remove it before inspection.')
      const lockEntry=entries.get(prefix+'package-lock.json')
      const lock=lockEntry?await json(lockEntry):null
      if(range===undefined)return result('other','No direct Express runtime dependency.')
      if(typeof range!=='string'||!range.trim()||!semver.validRange(range))return result('unsupported','Express must use an npm semver range.')
      const version=lock?.packages?.['node_modules/express']?.version
      stack=(stack==='Node.js'?'':stack+' + ')+'Express '+(semver.valid(version)||'unresolved')
      if(!lock||!semver.valid(version)){
        stack+=' ('+semver.validRange(range)+')'
        if(semver.subset(range,'5.x'))return result('other','Manifest already targets Express 5.')
        return result('review','Commit a matching npm v2 or v3 lockfile to establish the Express version.')
      }
      if(!semver.satisfies(version,range)||lock.packages['']?.dependencies?.express!==range)return result('review','Manifest and locked Express version disagree. Synchronize the npm lock.')
      if(semver.major(version)===5)return result('other','Already on Express 5.')
      if(semver.major(version)!==4)return result('unsupported','Only Express 4 is supported as a starting version.')
      if(!pkg.scripts?.start&&!pkg.scripts?.test&&!pkg.main)return result('other','No runnable application entry or test script detected.')
      target='Express 5.3.0'
      if(pkg.workspaces)return result('unsupported','Choose an independently locked backend within this workspace.')
      try{checkRegistry(lock)}catch{return result('unsupported','Unsupported lock format, package registry, integrity or native dependency.')}
      if(!pkg.scripts?.start||!pkg.scripts.test)return result('review','Provide both a node start command and a runnable original test suite.')
      const {report}=await scan(read,head,root)
      if(report.errors.length)return result('unsupported',report.errors.join(' '))
      if(!report.valid)return result('review',report.unknowns.filter(x=>/^(Confirm|Choose|Add|Require|Provide|Complete)/.test(x)).join(' ')||'Complete the verification profile.',report)
      if(report.unknowns.some(x=>x.startsWith('Supply synthetic')))return result('review','Confirm synthetic authentication and protected requests.',report)
      return result('eligible','Static preflight passed. Review the inferred requests before verification.',report)
    }catch(e){
      if(e instanceof Blocked&&/^GitHub /.test(e.message))throw e
      return result('unsupported',e instanceof Blocked?e.message:'Could not safely inspect the package. Check manifest and source syntax.')
    }
  }
  const apps=[]
  for(const root of roots)apps.push(await classify(root))
  apps.sort((a,b)=>rank[a.status]-rank[b.status])
  const eligible=apps.filter(a=>a.status==='eligible')
  return {sha:head.sha,apps,auto:eligible.length===1?eligible[0].root:null}
}
