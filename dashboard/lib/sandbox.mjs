import semver from 'semver'
import {protect,digest,discover} from './discovery.mjs'
import {Sandbox} from '@vercel/sandbox'
import harness from './shared/harness.json' with {type:'json'}
import {Blocked,CheckFailed,repair,previewFiles} from './repair.mjs'
import {createHash} from 'node:crypto'
import {profile,inspect,checkUpgrade} from './shared/compat.mjs'


export {Blocked}
export const hash=s=>createHash('sha256').update(s).digest('hex')
export function validate(p,files){
  p=profile.parse(p)
  let plan
  try{plan=inspect(p,files)}catch(e){throw new Blocked(e.message)}
  const pkg=JSON.parse(files.get('package.json'))
  const lock=JSON.parse(files.get('package-lock.json'))
  if(Object.keys(lock.packages).length>800||pkg.overrides||pkg.bundleDependencies)throw new Blocked('Unsupported dependency graph')
  for(const [name,item] of Object.entries(lock.packages)){
    if(!name)continue
    if(!/^node_modules\//.test(name)||!/^https:\/\/registry\.npmjs\.org\//.test(item.resolved)||!item.integrity)throw new Blocked('Only integrity-locked npm registry packages are accepted.')
  }
  for(const group of [pkg.dependencies,pkg.devDependencies,pkg.optionalDependencies])
    for(const version of Object.values(group||{}))if(typeof version!=='string'||!semver.validRange(version))throw new Blocked('Use npm registry semver dependencies.')
  if(Object.keys(pkg.scripts).some(key=>/^(pre|post)(test|build|install)$/.test(key)))throw new Blocked('Lifecycle hooks outside the reviewed commands are unsupported.')
  if(!files.has(p.entry)&&![...files.keys()].some(file=>file.endsWith('/'+p.entry.split('/').at(-1).replace(/\.js$/,'.ts'))))throw new Blocked('Entry point is missing. Review the compiled start path.')
  const report=discover(files,p.root,p)
  if(report.errors.length)throw new Blocked(report.errors.join(' '))
  if(!report.routes.length||(!report.routes.some(r=>r.file===p.source)&&report.parser?.file!==p.source)||!files.has(p.entry)&&!p.entry.endsWith('.js'))throw new Blocked('Select a module with direct Express routes and a Node entry point.')
  if(!report.keys.includes(p.database)||p.tables.some(t=>!report.tables.includes(t)))throw new Blocked('Confirm SQLite environment variable and literal CREATE TABLE statements.')
  if(p.cases.some(c=>!report.routes.some(r=>r.method===c.request.method&&r.path.split('/').length===c.request.path.split('?')[0].split('/').length&&r.path.split('/').every((part,i)=>part.startsWith(':')||part===c.request.path.split('?')[0].split('/')[i]))))throw new Blocked('A case points outside detected Express routes.')
  if(p.cases.some(c=>/\.\.|%2e|%2f|%5c|^\/\//i.test(c.request.path)||c.request.body?.length>8192||c.request.user&&!p.testJwt))throw new Blocked('Unsafe path, oversized body or missing synthetic auth.')
  if([...files.values()].some(text=>/-----BEGIN [A-Z ]*PRIVATE KEY-----|gh[pousr]_[a-zA-Z0-9]{30,}|AIza[\w-]{35}|AKIA[A-Z0-9]{16}/.test(text)))throw new Blocked('Remove potential credentials from this app before running.')
  if([pkg.scripts.build,pkg.scripts.test].some(cmd=>/[\r\n;&|\x60<>$]|\b(curl|wget|npx|powershell|eval)\b/.test(cmd)))throw new Blocked('Use a simple offline build and test command.')
  if(!plan.edits.length&&report.parser?.file===p.source)plan.parser=report.parser
  plan.routeFiles=[...new Set(report.routes.map(r=>r.file))].sort()
  return plan
}
async function evaluate(files,p,upgrade){
  const stage=upgrade?'Candidate':'Baseline'
  let step='starting isolated VM',vm
  const start=Date.now()
  try{
    vm=await Sandbox.create({image:'vercel/sandbox/node:22',persistent:false,timeout:118000,resources:{vcpus:2},networkPolicy:{allow:['registry.npmjs.org']}})
    const user=await vm.createUser('candidate')
    async function run(label,cmd,args){
      step=label
      const r=await user.runCommand('timeout',['55',cmd,...args])
      if(r.exitCode!==0){
        if(!process.env.VERCEL) console.warn(label,r.exitCode)
        const Failure=upgrade&&['building','running original tests'].includes(label)&&[1,2].includes(r.exitCode)?CheckFailed:Blocked
        let sample=''
        if(Failure===CheckFailed){
          try{
            for await(const line of r.logs({signal:AbortSignal.timeout(1500)})){
              sample+=line.data.slice(0,8192-sample.length)
              if(sample.length>=8192)break
            }
          }catch{} // diagnostics are optional. Only a fixed error category leaves the host.
        }
        throw new Failure(stage+' failed while '+label+' (exit '+r.exitCode+').',sample)
      }
    }
    const manifests=['package.json','package-lock.json']
    const write=async names=>user.writeFiles(names.map(path=>({path,content:Buffer.from(files.get(path))})))
    step='staging the locked manifest'
    await write(manifests)
    const flags=['--ignore-scripts','--no-audit','--no-fund','--fetch-retries=1']
    if(upgrade&&JSON.parse(files.get('package-lock.json')).packages['node_modules/express'].version!=='5.3.0'){
      await run('resolving Express 5','npm',['install','--package-lock-only',...flags])
      const lock=(await user.readFileToBuffer({path:'package-lock.json'})).toString()
      if(JSON.parse(lock).packages['node_modules/express'].version!=='5.3.0'||lock.length>500000)throw new Blocked('Unexpected target lock.')
      try{checkUpgrade(JSON.parse(files.get('package-lock.json')),JSON.parse(lock))}catch(e){throw new Blocked(e.message)}
      files.set('package-lock.json',lock)
    }
    await run('installing locked packages','npm',['ci',...flags])
    const native=JSON.parse(files.get('package-lock.json')).packages['node_modules/better-sqlite3']
    if(native){
      await vm.updateNetworkPolicy({allow:['github.com','release-assets.githubusercontent.com','objects.githubusercontent.com']})
      await run('preparing SQLite','npm',['rebuild','better-sqlite3'])
    }
    step='disabling network access'
    await vm.updateNetworkPolicy('deny-all')
    await write([...files.keys()].filter(path=>!manifests.includes(path)))
    await vm.writeFiles([{path:'profile.json',content:JSON.stringify(p)},{path:'observer.cjs',content:harness.probe}])
    await user.writeFiles([{path:'.upg-launch.cjs',content:harness.worker}])
    if(JSON.parse(files.get('package.json')).scripts.build)await run('building','npm',['run','build'])
    else await run('building','node',['--check',p.entry])
    await run('running original tests','npm',['test'])
    await run('preparing database files','mkdir',['/tmp/state'])
    step='starting the application'
    await user.runCommand({cmd:'node',args:['.upg-launch.cjs',p.entry,p.database,String(p.cases.length)],detached:true})
    step='checking HTTP and SQLite'
    const probe=await vm.runCommand('timeout',['45','node','observer.cjs'])
    if(probe.exitCode!==0){
      if(!process.env.VERCEL)console.warn('Replay exit',probe.exitCode)
      throw new Blocked(stage+' replay failed. Confirm the server listens on PORT and seeds the configured SQLite file.')
    }
    const output=await probe.stdout()
    if(output.length>160000)throw new Blocked('Replay results exceed the review size limit.')
    const observations=JSON.parse(output)
    if(observations.length!==p.cases.length)throw new Blocked('Incomplete replay.')
    return {observations,ms:Date.now()-start}
  }catch(e){
    if(e instanceof Blocked)throw e
    if(!process.env.VERCEL)console.warn(e.name,step)
    throw new Blocked(stage+' blocked while '+step+'.')
  }finally{if(vm)await vm.stop().catch(()=>{})}
}
export async function migrate(files,p,mode='rules',revision,runner=evaluate,inferred=false){
  const started=Date.now()
  const plan=validate(p,files)
  const approved=mode==='fallback'?previewFiles(files,plan):{}
  const permitted=new Set([p.source,'package.json','package-lock.json',...(approved.modules??[]).map(m=>m.file)])
  const timings=[]
  const vault=await protect(files,p,revision,async draft=>{
    const capture=await runner(new Map(files),draft,false)
    timings.push(capture.ms)
    return capture.observations
  },true,inferred).catch(e=>{
    if(e instanceof Blocked)throw e
    if(/^Protected case failed:/.test(e.message))throw new Blocked('Baseline could not be frozen. '+e.message+' Review expected statuses and reset settings.')
    throw new Blocked('Baseline could not be frozen. Check expected statuses, repeatability and database resets.')
  })
  const frozen=vault.open()
  let targetLock
  const guarded=async (input,config,upgrade)=>{
    const original=vault.open()
    if(digest(config)!==digest(original.profile))throw new Blocked('Protected profile changed.')
    if(!upgrade)return {observations:original.observations,ms:timings.reduce((a,b)=>a+b,0)}
    const verify=()=>{
      if(input.size!==files.size||[...files].some(([name,text])=>!input.has(name)||!permitted.has(name)&&input.get(name)!==text))
        throw new Blocked('Protected repository file changed.')
    }
    verify()
    if(targetLock)input.set('package-lock.json',targetLock)
    let candidate,failure
    const snapshot=new Map([...permitted].filter(f=>f!=='package-lock.json').map(f=>[f,input.get(f)]))
    try{candidate=await runner(input,original.profile,true)}catch(e){failure=e}finally{
      if(!targetLock&&input.get('package-lock.json')!==files.get('package-lock.json'))targetLock=input.get('package-lock.json')
    }
    if(targetLock&&targetLock!==input.get('package-lock.json'))throw new Blocked('Candidate lock changed between attempts.')
    targetLock=input.get('package-lock.json')
    verify()
    vault.open()
    if([...snapshot].some(([f,text])=>input.get(f)!==text))throw new Blocked("Candidate source or manifest changed.")
    if(failure)throw failure
    return candidate
  }
  const result=await repair(files,frozen.profile,plan,mode,guarded,undefined,started+235000)
  result.trace.elapsedMs=Date.now()-started
  const {observations,profile:verified,...evidence}=vault.open()
  result.discovery={...evidence,hash:vault.hash,harness:digest(harness),timings,requests:verified.cases,baseline:observations}
  return result
}
