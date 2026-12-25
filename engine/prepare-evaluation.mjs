import projects from './evaluation.json' with {type:'json'}
import {execFileSync} from 'node:child_process'
import {mkdirSync,existsSync} from 'node:fs'
import {basename,resolve} from 'node:path'
import assert from 'node:assert/strict'
const git=(...args)=>execFileSync('git',args,{encoding:'utf8'}).trim()
mkdirSync('.runs/recipe-cache',{recursive:true})
for(const {name,repo,commit} of projects){
  const path=resolve(repo)
  assert.equal(path,resolve('.runs',basename(repo)))
  const bundle=resolve('engine/snapshots',basename(repo)+'.bundle')
  if(!existsSync(path))git('-c','core.autocrlf=false','clone','--no-checkout',bundle,path)
  const command=(...args)=>git('-C',path,...args)
  assert.equal(command('rev-parse','--show-toplevel').replaceAll('\\','/'),path.replaceAll('\\','/'))
  assert.equal(command('bundle','list-heads',bundle,'HEAD').split(' ')[0],commit)
  if(!existsSync(path+'/package.json')&&!existsSync(path+'/README.md')&&command('ls-files')===''){
    command('checkout','--detach',commit)
  }
  assert.equal(command('rev-parse','HEAD'),commit,name+' revision changed')
  assert.equal(command('status','--porcelain','--untracked-files=no'),'',name+' has local changes')
  console.log(name,commit)
}
