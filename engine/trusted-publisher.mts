// Local operator command only. Never run in Actions or load repository code.
import {execFileSync} from 'node:child_process'
import {mkdirSync,readFileSync,mkdtempSync} from 'node:fs'
import {resolve} from 'node:path'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
import {profile} from './compat.mts'

const [repo,run,project,local,mode,approval]=process.argv.slice(2)
assert(!process.env.GITHUB_ACTIONS)
assert.match(repo,/^[\w-]+\/[\w-]+$/)
assert.match(project,/^[\w-]+$/)
assert.match(run,/^\d+$/)
assert.match(local,/^[a-f0-9-]{36}$/)
const sha=(data:string)=>createHash('sha256').update(data).digest('hex')
const read=(path:string)=>readFileSync(path,'utf8')
const gh=(...args:string[])=>execFileSync('gh',args,{encoding:'utf8',timeout:120000})
const api=(path:string)=>JSON.parse(gh('api','repos/'+repo+'/'+path))
const job=api('actions/runs/'+run)
assert.equal(job.path,'.github/workflows/verify.yml')
assert.equal(job.event,'workflow_dispatch')
assert.equal(job.head_branch,'main')
assert.equal(job.head_repository.full_name,repo)
assert.equal(job.conclusion,'success')
assert.equal(job.display_title,'Verify '+project+' on main')
assert.equal(api('git/ref/heads/main').object.sha,job.head_sha)
const temp=mkdtempSync(resolve('.runs','review-'))
const artifact=temp+'/artifact',checkout=temp+'/checkout'
gh('run','download',run,'-R',repo,'-n','verified-'+project,'-D',artifact)
const data=(name:string)=>JSON.parse(read(artifact+'/'+name+'.json'))
const ci=data('result'),p=profile.parse(data('profile'))
assert.equal(ci.commit,job.head_sha)
assert.equal(ci.verdict,'PASS')
assert.equal(ci.mode,'rules')
assert.equal(ci.cases,p.cases.length)
assert.deepEqual(data('diff-1'),[])
assert.deepEqual(data('baseline'),data('attempt-1'))
const independent='.runs/'+local
const proof=JSON.parse(read(independent+'/result.json'))
assert.equal(proof.verdict,'PASS')
assert.equal(proof.manifestHash,ci.manifestHash)
assert.deepEqual(data('baseline'),JSON.parse(read(independent+'/baseline.json')))
assert.deepEqual(data('attempt-1'),JSON.parse(read(independent+'/attempt-'+proof.attempt+'.json')))
const prefix=(root:string)=>root==='.'?'':root+'/'
const from=prefix(JSON.parse(read(independent+'/profile.json')).root),to=prefix(p.root)
const patch=read(artifact+'/migration.patch')
assert.equal(sha(patch),ci.patchHash)
const own=read(independent+'/migration.patch')
assert.equal(sha(own),proof.patchHash)
function normalize(diff:string,base:string){
  return diff.split('\n').map(line=>/^(diff --git |--- |\+\+\+ )/.test(line)?line.replaceAll('a/'+base,'a/').replaceAll('b/'+base,'b/'):line).join('\n')
}
assert.equal(normalize(patch,to),normalize(own,from))
const remote='https://github.com/'+repo+'.git'
const branch='upgradence/'+project+'-'+run
mkdirSync(checkout)
const git=(...args:string[])=>execFileSync('git',['-c','core.autocrlf=false','-c','credential.helper=','-c','credential.helper=!gh auth git-credential',...args],{cwd:checkout,encoding:'utf8',timeout:120000})
git('init','-q')
assert.equal(git('ls-remote','--get-url',remote).trim(),remote)
git('fetch','-q','--depth=1',remote,'refs/heads/main')
assert.equal(git('rev-parse','FETCH_HEAD').trim(),ci.commit)
git('checkout','-q','-b',branch,'FETCH_HEAD')
assert.deepEqual(JSON.parse(git('show','HEAD:profiles/'+project+'.json')),p)
const manifest=data('manifest')
assert.equal(sha(JSON.stringify(manifest)),proof.manifestHash)
for(const [name,digest] of Object.entries(manifest)) assert.equal(sha(git('show','HEAD:'+to+name)),digest)
git('apply','--index','--whitespace=error',artifact+'/migration.patch')
const allowed=[p.source,'package.json','package-lock.json'].map(f=>to+f).sort()
assert.deepEqual(git('diff','--cached','--name-only').trim().split('\n'),allowed)
for(const name of allowed)assert.equal(git('show',':'+name),read(independent+'/attempt-'+proof.attempt+'/'+name.slice(to.length)))
git('diff','--cached','--check')
console.log('Verified draft',repo,branch,allowed,ci.patchHash)
if(mode==='--publish'){
  assert.equal(approval,ci.patchHash)
  const user=JSON.parse(gh('api','user'))
  git('-c','user.name='+user.login,'-c','user.email='+user.id+'+'+user.login+'@users.noreply.github.com','commit','-qm','Migrate '+project+' to Express '+ci.to)
  assert.equal(api('git/ref/heads/main').object.sha,ci.commit)
  assert.equal(git('ls-remote',remote,'refs/heads/'+branch).trim(),'')
  git('push',remote,'HEAD:refs/heads/'+branch)
  const body='## Verification\n\nMigrate '+project+' from Express '+ci.from+' to '+ci.to+'. The read-only [verification workflow]('+job.html_url+') built both versions, ran the original tests and matched all '+ci.cases+' HTTP and SQLite cases. Download verified-'+project+' from the workflow for the patch and evidence.\n\nAn independent local Docker run matched the workflow patch, seed and final observations. Both used deterministic source rules. No model was called.\n\nReview nested forms, absent bodies, response status and delete handling. Coverage is limited to the configured synthetic cases. No merge or deployment requested.\n\nPatch SHA-256: '+ci.patchHash
  console.log(gh('pr','create','--draft','--repo',repo,'--head',branch,'--base','main','--title','Verify '+project+' migration to Express '+ci.to,'--body',body))
}
