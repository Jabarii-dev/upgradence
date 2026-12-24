import { spawnSync } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import assert from 'node:assert/strict'

function docker(args:string[],timeout=120000,allowFailure=false) {
  const r=spawnSync('docker',args,{timeout,encoding:'utf8',maxBuffer:2000000,windowsHide:true})
  if(r.error) throw r.error
  if(r.status!==0 && !(allowFailure && r.status===1))
    throw Error('Docker '+args[0]+': '+(r.stderr+r.stdout).slice(-1200))
  return r
}
export function provision() {
  const id=docker(['build','-q','-f','engine/Dockerfile','engine/target'],600000).stdout.trim()
  assert.match(id,/^sha256:[a-f0-9]{64}$/)
  return id
}
const limits=['--read-only','--user','1000:1000','--cap-drop','ALL','--security-opt','no-new-privileges',
  '--cpus','2','--memory','768m','--pids-limit','128','--tmpfs','/tmp:rw,size=128m,mode=1777',
  '--tmpfs','/shop/dist:rw,size=16m,mode=1777','--tmpfs','/shop/node_modules/.vite:rw,size=16m,mode=1777','-e','HOME=/tmp']
function mount(from:string,to:string) {
  return ['--mount','type=bind,source='+resolve(from)+',target='+to+',readonly']
}
function source(dir:string) {
  return [...mount(dir+'/src','/shop/src'),...mount(dir+'/tsconfig.json','/shop/tsconfig.json')]
}
function cleanup(...args:string[]) {
  spawnSync('docker',args,{timeout:15000,windowsHide:true})
}
export function tests(image:string,dir:string,benchmark=false) {
  const name='tests-'+randomUUID()
  try {
    const r=docker(['run','--rm','--name',name,'--network','none',...limits,...source(dir),
      ...mount(dir+'/test','/shop/test'),image,'sh','-ec',benchmark?
        'if npm run build; then echo BUILD_OK; else echo BUILD_FAILED; npm test || true; exit 1; fi; npm test':
        'npm run build && npm test'],120000,true)
    const log=r.stdout+r.stderr
    writeFileSync(dir+'/tests.log',log)
    return {ok:r.status===0,log:log.slice(-2600)}
  } catch(e) {cleanup('rm','-f',name);throw e}
}
export function observe(image:string,dir:string,vault:string) {
  const name='shop-'+randomUUID(),volume=name+'-db',reader=name+'-observe'
  docker(['volume','create','--driver','local','--opt','type=tmpfs','--opt','device=tmpfs',
    '--opt','o=size=32m,uid=1000,gid=1000,mode=0700',volume])
  try {
    docker(['run','-d','--name',name,'--network','none',...limits,...source(dir),
      ...mount(vault+'/seed.sqlite','/seed.sqlite'),...mount('engine/serve.cjs','/shop/serve.cjs'),
      '-v',volume+':/data',image,'sh','-ec','npm run build && exec node serve.cjs'])
    const deadline=Date.now()+60000
    while (true) {
      if(docker(['inspect','-f','{{.State.Running}}',name]).stdout.trim()!=='true')
        throw Error('Server exited: '+docker(['logs',name]).stderr.slice(-500))
      const ready=docker(['exec',name,'node','-e',
        "require('node:net').connect(4113,'127.0.0.1').on('connect',()=>process.exit(0)).on('error',()=>process.exit(1))"],10000,true)
      if(ready.status===0) break
      if(Date.now()>deadline) throw Error('Server readiness timeout')
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)),0,0,500)
    }
    const result=docker(['run','--rm','--name',reader,'--network','container:'+name,...limits,
      '-v',volume+':/data:ro',...mount('engine/observe.cjs','/shop/observe.cjs'),
      ...mount(dir+'/requests.json','/shop/requests.json'),image,'node','observe.cjs'])
    return JSON.parse(result.stdout)
  } finally {
    cleanup('rm','-f',reader,name)
    cleanup('volume','rm',volume)
  }
}
