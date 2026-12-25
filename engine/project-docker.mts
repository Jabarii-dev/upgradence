import {spawnSync} from 'node:child_process'
import {resolve} from 'node:path'
import {randomUUID} from 'node:crypto'
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs'
import assert from 'node:assert/strict'
import {checkRegistry,checkUpgrade,type Profile} from './compat.mts'

function docker(args:string[],timeout=180000,allow=false){
  const result=spawnSync('docker',args,{encoding:'utf8',timeout,windowsHide:true,maxBuffer:4000000})
  if(result.error)throw result.error
  if(result.status!==0&&!(allow&&[1,41,42].includes(result.status!)))throw Error((result.stderr+result.stdout).slice(-1600))
  return result
}
export const limits=['--read-only','--user','1000:1000','--cap-drop','ALL','--security-opt','no-new-privileges',
  '--cpus','2','--memory','1536m','--pids-limit','320','--tmpfs','/tmp:rw,size=192m,mode=1777','-e','HOME=/tmp']
const mount=(path:string,to:string)=>['--mount','type=bind,source='+resolve(path)+',target='+to+',readonly']
export function dependencies(dir:string){
  checkRegistry(JSON.parse(readFileSync(dir+'/package-lock.json','utf8')))
  const deps=dir+'-deps'
  mkdirSync(deps)
  for(const f of ['package.json','package-lock.json'])writeFileSync(deps+'/'+f,readFileSync(dir+'/'+f))
  const image=docker(['build','-q','-f','engine/project.Dockerfile',deps],600000).stdout.trim()
  assert.match(image,/^sha256:[0-9a-f]{64}$/)
  return image
}
export function upgrade(dir:string){
  const pkg=JSON.parse(readFileSync(dir+'/package.json','utf8'))
  pkg.dependencies.express='5.3.0'
  for(const deps of [pkg.dependencies,pkg.devDependencies])if(deps?.['@types/express'])deps['@types/express']='5.0.6'
  writeFileSync(dir+'/package.json',JSON.stringify(pkg,null,2)+'\n')
  const result=docker(['run','--rm',...limits,...mount(dir+'/package.json','/tmp/input/package.json'),
    ...mount(dir+'/package-lock.json','/tmp/input/package-lock.json'),
    'node:22-bookworm@sha256:9e8b1147e80ab337b0f2f41bfac690fea276ca07260da6131096cee403152d63',
    'sh','-ec','cd /tmp; cp input/package*.json .; npm install --package-lock-only --ignore-scripts --no-fund --no-audit --silent; cat package-lock.json'])
  const lock=JSON.parse(result.stdout)
  checkUpgrade(JSON.parse(readFileSync(dir+'/package-lock.json','utf8')),lock)
  assert.equal(lock.packages['node_modules/express'].version,'5.3.0')
  writeFileSync(dir+'/package-lock.json',result.stdout)
}
export function evaluate(image:string,dir:string,p:Profile,profileFile:string){
  const id='upg-'+randomUUID()
  const base=[...limits,'--network','none',...mount(dir,'/input')]
  const syntax=!Object.hasOwn(JSON.parse(readFileSync(dir+'/package.json','utf8')).scripts,'build')
  if(syntax)assert.match(p.entry,/^[\w][\w./-]*\.[cm]?js$/)
  const boot='mkdir /tmp/project; cd /tmp/project; cp -R /input/. .; ln -s /app/node_modules node_modules; '+(syntax?'node --check '+p.entry:'npm run build')
  const clean=(...args:string[])=>spawnSync('docker',args,{timeout:15000,windowsHide:true})
  try{
    const checks=docker(['run','--rm','--name',id+'-tests',...base,image,'sh','-ec',boot+' || exit 41; npm test || exit 42'],180000,true)
    const log=checks.stdout+checks.stderr
    writeFileSync(dir+'-tests.log',log)
    if(checks.status!==0)return {log,results:null,build:checks.status===42?'pass':'failed',tests:checks.status===42?'failed':'not reached'}
    docker(['volume','create','--driver','local','--opt','type=tmpfs','--opt','device=tmpfs','--opt','o=size=32m,uid=1000,gid=1000,mode=0700',id])
    docker(['run','-d','--name',id,...base,'-v',id+':/data',...mount('engine/worker.cjs','/worker.cjs'),image,'sh','-ec',
      boot+' && exec node /worker.cjs "$@"','worker',p.entry,p.database,String(p.cases.length)])
    const response=docker(['run','--rm','--name',id+'-observer','--network','container:'+id,...limits,
      '-v',id+':/data:ro',...mount(profileFile,'/profile.json'),...mount('engine/probe.cjs','/probe.cjs'),
      'node:22-bookworm@sha256:9e8b1147e80ab337b0f2f41bfac690fea276ca07260da6131096cee403152d63','node','/probe.cjs'])
    return {log,results:JSON.parse(response.stdout),build:'pass',tests:'pass'}
  }finally{
    clean('rm','-f',id+'-observer',id,id+'-tests')
    clean('volume','rm',id)
  }
}
