import historyConfig from '../profiles/shop-history.json' with {type:'json'}
import { spawnSync } from 'node:child_process'
import { createHash, randomUUID } from 'node:crypto'
import { mkdirSync, readFileSync, writeFileSync, readdirSync } from 'node:fs'
import { resolve, dirname, join } from 'node:path'
import assert from 'node:assert/strict'
import { compare, differences, validateBaseline } from './compare.mts'

function command(program:string,args:string[], timeout=30000) {
  const r=spawnSync(program,args,{encoding:'utf8',timeout,maxBuffer:4_000_000,windowsHide:true})
  if (r.error || r.status!==0) throw Error(String(r.error??'')+r.stderr.slice(-2000)+r.stdout.slice(-1500))
  return r.stdout
}
function write(path:string,data:string|Buffer) {
  mkdirSync(dirname(path),{recursive:true})
  writeFileSync(path,data,{flag:'wx'})
}
const json=(value:unknown)=>JSON.stringify(value,null,2)+'\n'
const hash=(file:string)=>createHash('sha256').update(readFileSync(file)).digest('hex')
function inventory(dir:string) {
  return Object.fromEntries(readdirSync(dir,{recursive:true,withFileTypes:true}).filter(e=>!e.isDirectory()).map(e=>{
    assert(e.isFile(),'Unexpected link')
    const file=join(e.parentPath,e.name)
    return [file.slice(dir.length+1).replaceAll('\\','/'),hash(file)]
  }).sort())
}
function check(dir:string,digest:string) {
  const path=join(dir,'manifest.json')
  assert.equal(hash(path),digest,'Manifest mismatch')
  assert.deepEqual(inventory(join(dir,'vault')),JSON.parse(readFileSync(path,'utf8')))
}

function main() {
  if(process.argv[2]==='check') {
    check(resolve(process.argv[3]),process.argv[4])
    console.log('Integrity PASS')
    return
  }
  const commit=command('git',['rev-parse',process.argv[2]==='pinned'?historyConfig.commit:'HEAD']).trim()
  const root=resolve('.runs',randomUUID())
  console.log(root)
  const vault=join(root,'vault')
  const shop=join(vault,'shop')
  const files=command('git',['ls-tree','-r','--name-only',commit+':fixtures/shop']).trim().split('\n')
  for(const file of files) {
    if(!/^(src\/\w+\.ts|test\/shop\.test\.ts|package(-lock)?\.json|tsconfig\.json|smoke\.mjs|\.dockerignore)$/.test(file))
      throw Error('Unsupported fixture file '+file)
    write(join(shop,file),command('git',['show',commit+':fixtures/shop/'+file]))
  }
  for(const file of ['Dockerfile','probes.mts','compare.mts','run.mts'])
    write(join(vault,file),readFileSync('verification/'+file))
  const image=command('docker',['build','-q','-f',join(vault,'Dockerfile'),shop],600000).trim()
  assert.match(image,/^sha256:[a-f0-9]{64}$/)
  const execute=(label:string,app?:string)=>{
    const start=Date.now()
    const name='upgradence-'+randomUUID()
    const mount=(file:string,target:string)=>['--mount','type=bind,source='+file+',target=/shop/'+target+',readonly']
    const args=['run','--rm','--name',name,'--network','none','--read-only','--user','1000:1000',
      '--cap-drop','ALL','--security-opt','no-new-privileges','--cpus','2','--memory','768m','--pids-limit','128',
      '--tmpfs','/tmp:rw,size=128m,mode=1777','--tmpfs','/shop/dist:rw,size=16m,mode=1777',
      '--tmpfs','/shop/node_modules/.vite:rw,size=16m,mode=1777','-e','HOME=/tmp',
      ...mount(join(vault,'probes.mts'),'probes.mts'),...(app?mount(app,'src/app.ts'):[]),
      image,'sh','-ec','npm run build && npm test && node --experimental-strip-types probes.mts']
    let output
    try { output=command('docker',args,120000).trimEnd().split('\n') }
    catch(error) {spawnSync('docker',['rm','-f',name],{timeout:10000});throw error}
    const {sqlite,...report}=JSON.parse(output.pop()!)
    const dir=label==='baseline'?vault:join(root,label)
    write(join(dir,'tests.log'),output.join('\n'))
    write(join(dir,'seed.sqlite'),Buffer.from(sqlite,'base64'))
    write(join(dir,'report.json'),json({...report,commit,image,elapsedMs:Date.now()-start}))
    console.log(label,report.express,report.results.length,'cases',Date.now()-start,'ms')
    return report
  }
  const baseline=execute('baseline')
  validateBaseline(baseline)
  write(join(vault,'deltas.json'),json(baseline.results.map((r:any)=>({name:r.name,changes:differences(baseline.seed,r.final)}))))
  const manifest=join(root,'manifest.json')
  write(manifest,json(inventory(vault)))
  const digest=hash(manifest)
  console.log('Manifest SHA-256',digest)
  check(root,digest)
  const replay=compare(baseline,execute('replay'))
  write(join(root,'replay.json'),json(replay))
  assert.equal(replay.verdict,'PASS')
  const source=readFileSync(join(shop,'src/app.ts'),'utf8')
  const faulty=join(root,'stress','app.ts')
  write(faulty,source.replace('express.urlencoded()','express.urlencoded({extended:false})'))
  const stress=compare(baseline,execute('stress',faulty))
  write(join(root,'stress.json'),json(stress))
  assert.equal(stress.verdict,'REJECT')
  assert(stress.changes.some((c:any)=>c.path==='/results/2/final/products/0/stock'))
  const original=join(shop,'test/shop.test.ts')
  const altered=join(root,'altered.test.ts')
  write(altered,readFileSync(original,'utf8').replace('toBe(201)','toBe(200)'))
  const protectedHash=JSON.parse(readFileSync(manifest,'utf8'))['shop/test/shop.test.ts']
  assert.notEqual(hash(altered),protectedHash)
  write(join(root,'integrity-stress.json'),json({verdict:'REJECT',protectedHash,actual:hash(altered)}))
  check(root,digest)
  console.log('Clean replay PASS, nested regression REJECT, altered test REJECT')
}
main()
