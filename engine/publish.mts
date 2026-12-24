import historyConfig from '../profiles/shop-history.json' with {type:'json'}
import {createHash} from 'node:crypto'
import {readFileSync,writeFileSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
import assert from 'node:assert/strict'
import {resolve} from 'node:path'
import {integrity} from './fixture.mts'

const [, ,root,expected,mode,destination]=process.argv
assert.match(root,/^\.runs[/\\]benchmark-[a-f0-9-]{36}$/)
const cwd=resolve(root,'review/repo')
const evidence=resolve(root,'review/evidence')
const git=(...args:string[])=>execFileSync('git',args,{cwd,encoding:'utf8',maxBuffer:4000000})
const hash=(file:string)=>createHash('sha256').update(readFileSync(evidence+'/'+file)).digest('hex')
const read=(file:string)=>readFileSync(evidence+'/'+file,'utf8')
assert.equal(hash('SHA256SUMS'),expected,'Unexpected evidence digest')
const entries=read('SHA256SUMS').trim().split('\n')
for(const line of entries){
  const [digest,file]=line.split('  ')
  assert.match(file,/^[\w./-]+$/)
  assert(!file.includes('..'))
  assert.equal(hash(file),digest,file)
}
const {baseline,digest,commit,rows,run}=JSON.parse(read('results.json'))
integrity(baseline,digest)
assert.equal(commit,historyConfig.commit)
assert.equal(rows.find((r:any)=>r.name==='agent')?.verdict,'PASS')
assert.deepEqual(JSON.parse(read('agent/diff.json')),{verdict:'PASS',changes:[]})
const candidate=git('rev-parse','HEAD').trim()
const branch='upgradence/express-5-'+run.slice(0,8)
assert.match(branch,/^upgradence\/express-5-[a-f0-9]{8}$/)
assert.equal(git('rev-parse','HEAD^').trim(),commit)
assert.equal(git('branch','--show-current').trim(),branch)
assert.equal(git('status','--porcelain'),'')
assert.equal(git('diff','--binary',commit,candidate),read('migration.patch'))
assert(read('PR.md').includes(candidate))
assert.deepEqual(git('diff','--name-only',commit,candidate).trim().split('\n'),
 ['fixtures/shop/package-lock.json','fixtures/shop/package.json','fixtures/shop/src/app.ts'])
console.log('Verified',entries.length,'evidence files and candidate',candidate)
if(mode==='--publish'){
  assert.match(destination,/^[A-Za-z0-9-]+\/[A-Za-z0-9_-]+$/)
  const remote='https://github.com/'+destination+'.git'
  assert.equal(git('ls-remote','--get-url',remote).trim(),remote)
  assert.equal(git('ls-remote',remote,'refs/heads/main').split('\t')[0],commit,'Remote base changed')
  assert.equal(git('ls-remote',remote,'refs/heads/'+branch).trim(),'','Branch exists')
  git('push',remote,candidate+':refs/heads/'+branch)
  const body=read('PR.md')+'\n\nEvidence digest (SHA-256) '+expected+'\n\n'+read('DOSSIER.md').split('## Controlled benchmark')[1].split('## Evidence and replay')[0].replace(/\[([^\]]+)\]\([^)]+\)/g,'$1')
  const url=execFileSync('gh',['pr','create','--draft','--repo',destination,'--base','main','--head',branch,
    '--title','Migrate shop to Express 5.3.0 with behavior verification','--body-file','-'],{cwd,encoding:'utf8',input:body})
  writeFileSync(resolve(root,'review/pr-url.txt'),url,{flag:'wx'})
  console.log(url)
}else console.log('Local preview only. No remote actions.')
