import {Sandbox} from '@vercel/sandbox'
import harness from './shared/harness.json' with {type:'json'}
import {isDeepStrictEqual} from 'node:util'
import {createHash} from 'node:crypto'
import {profile,inspect} from './shared/compat.mjs'
import {apply} from './shared/policy.mjs'

export class Blocked extends Error {}
export const hash=s=>createHash('sha256').update(s).digest('hex')
export function validate(p,files){
  p=profile.parse(p)
  const plan=inspect(p,files)
  const pkg=JSON.parse(files.get('package.json'))
  const lock=JSON.parse(files.get('package-lock.json'))
  if(Object.keys(lock.packages).length>800||pkg.overrides||pkg.bundleDependencies)throw new Blocked('Unsupported dependency graph')
  for(const [name,item] of Object.entries(lock.packages)){
    if(!name)continue
    if(!/^node_modules\//.test(name)||!/^https:\/\/registry\.npmjs\.org\//.test(item.resolved)||!item.integrity)throw new Blocked('Only integrity-locked npm registry packages are accepted.')
  }
  for(const group of [pkg.dependencies,pkg.devDependencies,pkg.optionalDependencies])
    for(const version of Object.values(group||{}))if(!/^[~^]?\d+\.\d+\.\d+([+-][.\w-]+)?$/.test(version))throw new Blocked('Use npm registry semver dependencies.')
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
        if(!process.env.VERCEL) console.warn(label,(await r.stderr()).slice(-350))
        throw new Blocked(stage+' failed while '+label+' (exit '+r.exitCode+').')
      }
    }
    const manifests=['package.json','package-lock.json']
    const write=async names=>user.writeFiles(names.map(path=>({path,content:Buffer.from(files.get(path))})))
    step='staging the locked manifest'
    await write(manifests)
    const flags=['--ignore-scripts','--no-audit','--no-fund','--fetch-retries=1']
    if(upgrade){
      await run('resolving Express 5','npm',['install','--package-lock-only',...flags])
      const lock=(await user.readFileToBuffer({path:'package-lock.json'})).toString()
      if(JSON.parse(lock).packages['node_modules/express'].version!=='5.3.0'||lock.length>500000)throw new Blocked('Unexpected target lock.')
      files.set('package-lock.json',lock)
    }
    await run('installing locked packages','npm',['ci',...flags])
    const native=JSON.parse(files.get('package-lock.json')).packages['node_modules/better-sqlite3']
    if(native){
      if(native.version!=='12.11.1'||native.resolved!=='https://registry.npmjs.org/better-sqlite3/-/better-sqlite3-12.11.1.tgz')throw new Blocked('Unsupported SQLite binary version.')
      await vm.updateNetworkPolicy({allow:['github.com','release-assets.githubusercontent.com','objects.githubusercontent.com']})
      await run('preparing SQLite','npm',['rebuild','better-sqlite3'])
    }
    step='disabling network access'
    await vm.updateNetworkPolicy('deny-all')
    await write([...files.keys()].filter(path=>!manifests.includes(path)))
    await vm.writeFiles([{path:'profile.json',content:JSON.stringify(p)},{path:'observer.cjs',content:harness.probe}])
    await user.writeFiles([{path:'.upg-launch.cjs',content:harness.worker}])
    await run('building','npm',['run','build'])
    await run('running original tests','npm',['test'])
    await run('preparing database files','mkdir',['/tmp/state'])
    step='starting the application'
    await user.runCommand({cmd:'node',args:['.upg-launch.cjs',p.entry,p.database,String(p.cases.length)],detached:true})
    step='checking HTTP and SQLite'
    const probe=await vm.runCommand('timeout',['45','node','observer.cjs'])
    if(probe.exitCode!==0){
      if(!process.env.VERCEL)console.warn((await probe.stderr()).slice(-450))
      throw new Blocked(stage+' replay failed. Confirm the server listens on PORT and seeds the configured SQLite file.')
    }
    const output=await probe.stdout()
    if(output.length>160000)throw new Blocked('Replay results exceed the review size limit.')
    const observations=JSON.parse(output)
    if(observations.length!==p.cases.length)throw new Blocked('Incomplete replay.')
    return {observations,ms:Date.now()-start}
  }catch(e){
    if(e instanceof Blocked)throw e
    if(!process.env.VERCEL)console.warn(e.name,e.message.slice(0,220))
    throw new Blocked(stage+' blocked while '+step+'.')
  }finally{if(vm)await vm.stop().catch(()=>{})}
}
export async function migrate(files,p){
  const plan=validate(p,files)
  const next=new Map(files)
  const pkg=JSON.parse(files.get('package.json'))
  pkg.dependencies.express='5.3.0'
  for(const deps of [pkg.dependencies,pkg.devDependencies])if(deps?.['@types/express'])deps['@types/express']='5.0.6'
  next.set('package.json',JSON.stringify(pkg,null,2)+'\n')
  next.set(p.source,apply(files.get(p.source),{file:p.source,edits:plan.edits}))
  const before=await evaluate(files,p,false)
  if(before.observations.some((o,i)=>o.http.status!==p.cases[i].expected||!isDeepStrictEqual(o.seed,before.observations[0].seed)))
    throw new Blocked('Baseline failed the expected statuses or deterministic seed check.')
  const after=await evaluate(next,p,true)
  const cases=before.observations.map((a,i)=>({name:a.name,match:isDeepStrictEqual(a,after.observations[i]),before:a,after:after.observations[i]}))
  return {verdict:cases.every(c=>c.match)?'PASS':'REJECT',cases,ms:[before.ms,after.ms],files:Object.fromEntries([p.source,'package.json','package-lock.json'].map(f=>[f,next.get(f)]))}
}
