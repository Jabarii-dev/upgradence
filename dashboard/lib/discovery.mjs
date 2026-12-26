import {indexRoutes} from './routes.mjs'
import {profile,inspect} from './shared/compat.mjs'
import {changes} from './shared/rules.mjs'
import {createHash} from 'node:crypto'
import {isDeepStrictEqual as same} from 'node:util'

export const digest=value=>createHash('sha256').update(typeof value==='string'?value:JSON.stringify(value)).digest('hex')
export const manifest=files=>Object.fromEntries([...files].sort(([a],[b])=>a.localeCompare(b)).map(([name,text])=>[name,digest(text)]))
export function roots(paths){
  const names=new Set(paths)
  if(names.size>4000)throw Error('Repository tree too large')
  return [...names].filter(n=>/^(?:[\w-]+\/){0,5}package\.json$/.test(n)&&!n.includes('node_modules/')&&names.has(n.replace(/package.json$/,'package-lock.json')))
    .map(n=>n.slice(0,-13)||'.').sort()
}
const testPath=/(^test\/|\.(test|spec)\.)/
const unique=list=>[...new Set(list)]
export function discover(files,root,supplied){
  const pkg=JSON.parse(files.get('package.json')),lock=JSON.parse(files.get('package-lock.json'))
  const all=[...files].sort(([a],[b])=>a.localeCompare(b))
  const modules=all.filter(([n])=>/\.(ts|c?js)$/.test(n)&&!testPath.test(n))
  const tests=all.filter(([n])=>testPath.test(n))
  const docs=all.filter(([n])=>/\.md$/i.test(n))
  const text=modules.map(([,s])=>s).join('\n')
  const commands=Object.fromEntries(['build','test','start'].map(k=>[k,pkg.scripts?.[k]]))
  const entry=commands.start?.match(/^node ([\w./-]+)$/)?.[1]
  const sources=modules.filter(([,s])=>changes(s).length).map(([n])=>n)
  const keys=unique([...text.matchAll(/process\.env\.(\w+_(?:FILE|PATH|DB))\b/g)].map(m=>m[1]))
  const tables=unique([...text.matchAll(/\bCREATE TABLE (?:IF NOT EXISTS )?(\w+)/gi)].map(m=>m[1]))
  const routes=[]
  const index=indexRoutes(modules)
  for(const [file,code] of modules){
    const calls=index.calls.get(file)??[...code.matchAll(/^\s*\w+\.(get|post|put|patch|delete|del)\(\s*['"](\/[\w/:-]*)['"]/gm)]
    for(const [i,m] of calls.entries()){
      const path=m[2],method=m[1]==='del'?'DELETE':m[1].toUpperCase()
      const body=code.slice(m.index,m.end??calls[i+1]?.index)
      const object=body.match(/const\s*\{\s*(\w+)\s*\}\s*=\s*\w+\.body/)?.[1]
      const fields=object?unique([...body.matchAll(/(\w+)\??\.(\w+)/g)].filter(x=>x[1]===object).map(x=>x[2])):[]
      const query=body.match(/\b\w+\.query\.(\w+)\b(?!\s*\()/)?.[1]
      const refs=group=>group.filter(([,s])=>path!=='/'&&s.includes(path.split('/:')[0])).map(([n])=>n)
      const nonDefaultStatus=!!m.end&&/\.status\(\s*(?!200)\d{3}|\.(?:send|json)\([^;\n]*,\s*(?!200)\d{3}\s*\)/.test(body)
      routes.push({file,method,path,nonDefaultStatus,volatile:/new Date\(|Date\.now\(|Math\.random\(|uuidv4\(/.test(body),line:code.slice(0,m.index+m[0].indexOf(m[1]+'(')).split('\n').length,object,fields,query,tests:refs(tests),docs:refs(docs)})
    }
  }
  if(!pkg.dependencies?.express)index.errors.push('Select an npm backend with Express 4 in dependencies.')
  if(!routes.length)index.errors.push('No supported literal Express routes found. Use a direct app or CommonJS router mount.')
  if(/\b(?:fetch|axios)\s*\(\s*['"]https?:\/\/(?!localhost[:/]|127\.0\.0\.1[:/])/.test(text))index.errors.push('Direct external HTTP calls are unsupported. Choose an offline application.')
  const unknowns=[...index.errors]
  const noSites=!sources.length
  if(noSites&&routes.length){
    sources.push(index.parser?.file??routes[0].file)
    unknowns.push('Check the dependency upgrade before any repairs.'+(index.parser?' A missing-body regression can trigger a reviewed JSON middleware repair.':''))
  }
  if(!Object.hasOwn(pkg.scripts??{},'build')&&entry)commands.build='node --check '+entry+' (no build script)'
  if(routes.some(r=>r.volatile))unknowns.push('Time or randomness detected. Variable responses must pass repeat capture to qualify.')
  if(sources.length!==1)unknowns.push('Choose a single editable route module.')
  if(keys.length!==1||!tables.length||!/\bINSERT\b/i.test(text))unknowns.push('Confirm the SQLite file variable, startup seed and reset.')
  if(!entry||(!files.has(entry)&&!modules.some(([n])=>n.endsWith('/'+entry.split('/').at(-1).replace(/\.js$/,'.ts')))))unknowns.push('Confirm the compiled entry point.')
  if(/jwt|authorization|passport/i.test(text))unknowns.push('Supply synthetic authentication and approved cases. No credentials inferred.')
  if(routes.some(r=>r.method!=='GET'))unknowns.push('Only explicitly approved synthetic writes may run. Destructive routes require manual cases.')
  if(/https?:\/\/(?!127\.0\.0\.1|localhost)|\b(?:axios|fetch)\s*\(/.test(text))unknowns.push('External service references require review. Runtime egress is blocked.')
  const reads=routes.filter(r=>r.method==='GET'&&!r.nonDefaultStatus&&!r.volatile&&!r.path.includes(':')&&r.tests.length&&tests.some(([,s])=>s.split(/\btest\s*\(/).some(t=>(t.includes(r.path+'"')||t.includes(r.path+"'"))&&/\.status\s*,\s*200|\.status\).toBe\(200|await fetch\(url\)\)\.json/.test(t))))
  const okStatus=tests.some(([,s])=>/\.status\s*,\s*200|\.status\).toBe\(200|await fetch\(url\)\)\.json/.test(s))
  if(okStatus)unknowns.push("Review the suggested GET status against the original tests before capture.")
  const candidate={root,source:sources.length===1?sources[0]:undefined,entry,database:keys.length===1?keys[0]:undefined,tables,
    cases:okStatus?reads.slice(0,4).map((r,i)=>({name:'read-'+(i+1),request:{method:'GET',path:r.path},expected:200})):[]}
  if(!candidate.cases.length&&!supplied)unknowns.push('Add at least one deterministic request and its expected HTTP status in the profile editor.')
  const parsed=profile.safeParse(supplied??candidate)
  let valid=false
  if(parsed.success)try{inspect(parsed.data,files);valid=!index.errors.length}catch(e){unknowns.push(e.message)}
  if(!parsed.success)unknowns.push('Complete the profile before execution.')
  const provenance=Object.fromEntries(Object.keys(candidate).map(k=>[k,supplied?'supplied':'inferred']))
  return {root,commands,excluded:[...(files.excluded??[])].sort((a,b)=>a.name.localeCompare(b.name)),parser:index.parser,locked:lock.packages?.['node_modules/express']?.version,errors:index.errors,express:pkg.dependencies?.express,lockVersion:lock.lockfileVersion,manifest:'package.json',lock:'package-lock.json',
    sources,entry,tests:tests.map(([n])=>n),docs:docs.map(([n])=>n),routes,tables,keys,unknowns,valid,provenance,
    confidence:{manifest:'direct',routes:'static literals only',reset:'requires two matching captures',auth:'manual only'},candidate}
}

// A pure read-only role. Only original route metadata and reviewed synthetic inputs are visible.
export function propose(report,p,allowWrites=false){
  const proposals=[],rejected=[]
  const requestKey=r=>JSON.stringify([r.method,r.path,r.type||'',r.body||'',r.user||''])
  const seen=new Set(p.cases.map(c=>requestKey(c.request)))
  for(const route of report.routes){
    const {path,method,object,fields,query}=route
    const endpoint=method+' '+path
    const reject=(kind,reason)=>rejected.push({endpoint,kind,reason})
    if(!['GET','POST'].includes(method)){reject('write','Manual only');continue}
    const approved=p.cases.find(c=>c.request.method===method&&c.request.path===path&&c.expected<300)
    if(method==='POST'&&!approved&&(!allowWrites||!route.tests.length)){reject('write','No approved synthetic transition');continue}
    if(!/^\/(?:[\w-]+\/)*[\w-]+(?:\/:\w+)?$/.test(path)){reject('route','Unsupported literal');continue}
    const add=(kind,props={})=>{
      const request={method,path,...(approved?.request.user?{user:approved.request.user}:{}),...props}
      const key=requestKey(request)
      if(seen.has(key))return reject(kind,'Already covered')
      if(proposals.length+p.cases.length>=20)return reject(kind,'Probe budget')
      const name='discover-'+digest(key).slice(0,10)
      if(p.cases.some(c=>c.name===name))return reject(kind,'Duplicate identifier')
      const proposal={name,request,expected:200}
      profile.parse({...p,cases:[proposal]})
      seen.add(key)
      proposals.push({endpoint,kind,proposal,evidence:{file:route.file,line:route.line,tests:route.tests,docs:route.docs,fields}})
    }
    if(method==='GET'){
      if(path.includes(':'))add('invalid parameter',{path:path.replace(/:\w+$/,'invalid')})
      else add('query boundary',{path:path+'?'+(query||'limit')+'=0'})
      continue
    }
    if(path.includes(':')){reject('write','Unresolved parameter');continue}
    if(!object&&route.tests.length){add('empty');add('unparsed text',{body:'synthetic',type:'text/plain'});continue}
    if(!object||!fields.length||fields.length>6||[object,...fields].some(k=>/constructor|prototype|__proto__|password|token|secret/i.test(k))){reject('body','Unknown or sensitive shape');continue}
    const values=fields.map(key=>[key,/id$|qty|count|amount/i.test(key)?1:'sample'])
    const form=values.map(([k,v])=>object+'['+k+']='+v).join('&')
    add('nested form',{body:form,type:'application/x-www-form-urlencoded'})
    add('unparsed text',{body:'synthetic',type:'text/plain'})
    add('empty')
    add('invalid object',{type:'application/json',body:JSON.stringify({[object]:{}})})
    add('JSON transition',{type:'application/json',body:JSON.stringify({[object]:Object.fromEntries(values)})})
    if(approved?.request.user)add('anonymous',{user:'',body:'{}',type:'application/json'})
  }
  return {proposals,rejected}
}

export async function protect(files,p,revision,observe,allowWrites=false,inferred=false){
  const report=discover(files,p.root,inferred?undefined:p)
  if(!report.valid)throw Error('Unsupported profile')
  const {proposals,rejected}=propose(report,p,allowWrites)
  const draft=profile.parse({...p,cases:[...p.cases,...proposals.map(x=>x.proposal)]})
  const first=await observe(structuredClone(draft)),second=await observe(structuredClone(draft))
  if([first,second].some(r=>r.length!==draft.cases.length))throw Error('Incomplete baseline')
  const accepted=[],cases=[],observations=[]
  for(const [i,c] of draft.cases.entries()){
    const row=first[i],auto=proposals[i-p.cases.length]
    const reason=row.name!==c.name||!same(row,second[i])?'Unstable baseline':
      !same(row.seed,first[0].seed)?'Seed mismatch':
      (c.request.method==='GET'||row.http.status>=400)&&!same(row.seed,row.final)?'Unexpected state change':
      auto&&(row.http.status>=500||row.http.location)?'Server error or redirect':
      !auto&&row.http.status!==c.expected?'Expected status mismatch':null
    if(reason){
      if(!auto)throw Error('Protected case failed: '+reason)
      rejected.push({endpoint:auto.endpoint,kind:auto.kind,reason});continue
    }
    const {proposal,...meta}=auto||{}
    accepted.push({name:c.name,origin:auto?'generated':inferred?'inferred':'manual',...meta,status:row.http.status})
    cases.push({...c,expected:row.http.status})
    observations.push(row)
  }
  const frozen=profile.parse({...p,cases})
  // Prefer the first matching handler so a literal does not double count as a parameter.
  const matches=cases.map(c=>report.routes.find(({method,path})=>c.request.method===method&&path.split('/').length===c.request.path.split('?')[0].split('/').length&&path.split('/').every((part,i)=>part.startsWith(':')||part===c.request.path.split('?')[0].split('/')[i])))
  const coverage=report.routes.map(r=>({method:r.method,path:r.path,count:matches.filter(x=>x===r).length}))
  const data={revision,manifest:manifest(files),profile:frozen,observations,report,coverage,accepted,rejected,captures:2,reset:'Fresh SQLite file and process per request. Identical seed. Reads and errors preserve state.'}
  const bytes=JSON.stringify(data),hash=digest(bytes)
  return Object.freeze({bytes,hash,open:(input=bytes)=>{
    if(digest(input)!==hash||!same(manifest(files),data.manifest))throw Error('Vault integrity violation')
    return JSON.parse(input)
  }})
}