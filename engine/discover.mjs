import {execFileSync} from 'node:child_process'
import {roots,discover,propose,manifest} from '../dashboard/lib/discovery.mjs'
import {validate,Blocked} from '../dashboard/lib/sandbox.mjs'
import {TextDecoder} from 'node:util'

function inspectCheckout(repo,selected){
 const git=(...args)=>execFileSync('git',['-C',repo,...args],{maxBuffer:2_000_000,timeout:15000,stdio:['ignore','pipe','ignore']})
 const revision=git('rev-parse','--verify','HEAD^{commit}').toString().trim()
 const entries=git('ls-tree','-r','-l','-z',revision).toString().split('\0').filter(Boolean).map(line=>{
   const index=line.indexOf('\t')
   const [mode,type,oid,size]=line.slice(0,index).trim().split(/\s+/)
   return {name:line.slice(index+1),mode,type,oid,size:Number(size)}
 })
 const packages=roots(entries.map(e=>e.name))
 if(!packages.length)throw new Blocked('No paired npm manifest and lockfile found.')
 if(!selected&&packages.length>1)return {revision,packages,action:'Pass one package directory as the second argument.'}
 const root=selected??packages[0]
 if(!packages.includes(root))throw new Blocked('Select a detected package root.')
 const prefix=root==='.'?'':root+'/'
 const app=entries.filter(e=>e.name.startsWith(prefix))
 if(app.length>60||app.reduce((n,e)=>n+e.size,0)>1200000)throw new Blocked('Selected package exceeds hosted file limits.')
 const files=new Map()
 for(const entry of app){
   const path=entry.name.slice(prefix.length)
   if(entry.mode!=='100644'||entry.type!=='blob'||entry.size>500000||!/^[\w./-]+$/.test(path)||/(^|\/)(\.env|\.npmrc|\.git|\.ssh|node_modules|dist|\.upg-launch.cjs)(\/|$|\.)|\.(pem|key|sqlite)$/i.test(path))throw new Blocked('Unsupported path, file mode or size.')
   const data=git('cat-file','blob',entry.oid)
   if(data.includes(0))throw new Blocked('Binary file found.')
   files.set(path,new TextDecoder('utf8',{fatal:true,ignoreBOM:true}).decode(data))
 }
 const report=discover(files,root)
 if(!report.valid)return {revision,root,status:'needs configuration',unknowns:report.unknowns}
 validate(report.candidate,files)
 return {revision,status:'review required',report,manifest:manifest(files),suggested:propose(report,report.candidate,true)}
}
try{
 console.log(JSON.stringify(inspectCheckout(process.argv[2]||'.',process.argv[3]),null,2))
}catch(e){
 console.error(e instanceof Blocked?e.message:'Unsupported checkout. Check the Git revision, Express version, npm lockfile and scripts.')
 process.exitCode=1
}
