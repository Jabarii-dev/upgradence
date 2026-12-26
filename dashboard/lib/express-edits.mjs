import {parse} from 'acorn'
import {Rejected} from './shared/policy.mjs'
import {z} from 'zod'

const options={ecmaVersion:'latest',sourceType:'module',locations:true}
const routes=new Set(['get','post','put','patch','delete','use'])
const groups=new Set(['query','params','body'])
const deny=/^(?:__\w+|constructor|prototype|password|token|secret|authorization|cookie|apiKey|process|eval|require|fetch)$/i
const identifier=n=>n?.type==='Identifier'&&/^[a-zA-Z_]\w*$/.test(n.name)&&!deny.test(n.name)
const member=(n,name)=>n?.type==='MemberExpression'&&!n.computed&&!n.optional&&n.object.type==='Identifier'&&n.object.name===name
const key=n=>n?.type==='Literal'&&typeof n.value==='string'&&/^[a-zA-Z_][\w-]{0,40}$/.test(n.value)&&!deny.test(n.value)
const refuse=()=>{throw new Rejected('Expression outside the approved handler grammar.')}
export const patchSchema=z.strictObject({edits:z.array(z.strictObject({id:z.number().int(),replacement:z.string().min(1).max(240)})).min(1).max(12)})
export const diagnosis=z.strictObject({findings:z.array(z.strictObject({id:z.number().int(),issue:z.string().min(1).max(240),intent:z.string().min(1).max(240)})).min(1).max(12)})

// Never serialize nodes or source slices directly. Restore opaque bindings locally.
function requestSite(n,req){
  const own=n.type==='CallExpression'&&!n.optional&&n.callee.type==='MemberExpression'&&!n.callee.computed&&!n.callee.optional&&
    n.callee.property.name==='hasOwnProperty'&&n.arguments.length===1&&key(n.arguments[0])
  const target=own?n.callee.object:n
  const fields=[]
  let root=target
  while(!member(root,req)&&root.type==='MemberExpression'&&!root.computed&&!root.optional&&identifier(root.property)&&fields.length<3){
    fields.unshift(root.property.name)
    root=root.object
  }
  if(!member(root,req)||!groups.has(root.property.name))return
  const group=root.property.name
  const base='req.'+group+fields.map((_,i)=>'.field'+(i+1)).join('')
  return {kind:'request',req,group,fields,
    key:own?n.arguments[0].value:null,excerpt:own?base+".hasOwnProperty('KEY1')":base}
}
function responseSite(n,res,source){
  if(n.type!=='CallExpression'||n.optional||!member(n.callee,res))return
  const method=n.callee.property.name,args=n.arguments,status=args.at(-1)
  if(!['json','send'].includes(method)||status?.type!=='Literal'||!Number.isInteger(status.value)||status.value<200||status.value>599)return
  const single=args.length===1&&method==='send'
  if(!single&&(args.length!==2||!['ObjectExpression','Identifier','ArrayExpression'].includes(args[0].type)))return
  return {kind:'response',res,method,status:status.value,payload:single?null:source.slice(args[0].start,args[0].end),
    excerpt:'res.'+method+'('+(single?'':'PAYLOAD, ')+status.value+')'}
}
export function handlerSites(source){
  let body
  try{body=parse(source,options).body}catch{return []}
  const sites=[]
  const express=body.some(n=>n.kind==='const'&&n.declarations.some(d=>d.id.name==='express'&&d.init?.callee?.name==='require'&&d.init.arguments[0]?.value==='express'))
  if(!express)return []
  for(const scope of [body,...body.filter(n=>n.type==='FunctionDeclaration').map(n=>n.body.body)]){
    const receivers=new Set()
    for(const node of scope){
      for(const d of node.kind==='const'?node.declarations:[]){
        const c=d.init?.callee
        if(identifier(d.id)&&(c?.name==='express'||member(c,'express')&&c.property.name==='Router'))receivers.add(d.id.name)
      }
      const route=node.expression
      if(route?.type!=='CallExpression'||route.optional||!receivers.has(route.callee.object?.name)||route.callee.computed||route.callee.optional||
        !routes.has(route.callee.property?.name)||route.callee.property.name!=='use'&&typeof route.arguments[0]?.value!=='string')continue
      const fn=route.arguments.at(-1)
      if(!['ArrowFunctionExpression','FunctionExpression'].includes(fn?.type)||!identifier(fn.params[0])||!identifier(fn.params[1])||fn.params.length>3)continue
      const [req,res]=fn.params.map(p=>p.name)
      const add=(n,allowResponse=false)=>{
        if(!n)return
        const site=requestSite(n,req)||(allowResponse&&responseSite(n,res,source))
        if(site)sites.push({...site,line:n.loc.start.line,start:n.start,end:n.end})
      }
      // Inspect statements in common try/if/block handlers without crossing
      // a nested function or a scope that binds the request/response names.
      const shadows=n=>{
        if(!n||typeof n!=='object')return false
        if(Array.isArray(n))return n.some(shadows)
        const binding=n.type==='VariableDeclarator'?n.id:
          ['FunctionDeclaration','ClassDeclaration'].includes(n.type)?n.id:
          n.type==='CatchClause'?n.param:null
        const hasName=b=>b&&typeof b==='object'&&(b.type==='Identifier'&&[req,res].includes(b.name)||Object.values(b).some(v=>typeof v==='object'&&hasName(v)))
        if(binding&&hasName(binding))return true
        if(['ArrowFunctionExpression','FunctionExpression','FunctionDeclaration','ClassExpression','ClassDeclaration'].includes(n.type))return false
        return Object.entries(n).some(([k,v])=>k!=='loc'&&typeof v==='object'&&shadows(v))
      }
      function visit(s){
        if(!s)return
        if(s.type==='BlockStatement'){
          if(!shadows(s))for(const item of s.body)visit(item)
          return
        }
        if(s.type==='VariableDeclaration'&&s.kind==='const')for(const d of s.declarations)add(d.init)
        if(s.type==='IfStatement'){
          add(s.test)
          visit(s.consequent)
          visit(s.alternate)
        }
        if(s.type==='TryStatement')visit(s.block) // catch/finally remain excluded
        if(s.type==='ReturnStatement'||s.type==='ExpressionStatement')add(s.argument??s.expression,true)
      }
      if(fn.body.type!=='BlockStatement')add(fn.body,true)
      else if(!shadows(fn.body))for(const s of fn.body.body)visit(s)
    }
  }
  return sites
}
export const excerpts=sites=>sites.map(({line,kind,excerpt},i)=>({id:i+1,line,kind,excerpt}))
export function eligibility(source,file,edits){
  if(Buffer.byteLength(source)>32000||edits.length>40)return 'Source exceeds the fallback budget.'
  if(!/^(?:[\w-]+\/)*[\w.-]+\.c?js$/.test(file)||/(^|[./_-])(?:tests?|spec|config|fixtures?|__tests__)([./_-]|$)/i.test(file)||
    /(?:password|secret|api[_-]?key|access[_-]?token|authorization|credential|passwd|token)["']?\s*[:=]\s*['"\x60]|PRIVATE KEY|gh[pousr]_[a-zA-Z0-9]{30,}|AIza[\w-]{35}|AKIA[A-Z0-9]{16}|\b(?:eval|Function|fetch)\s*\(|child_process/i.test(source))
    return 'Source policy excludes this file.'
  return ''
}

// Validate complete expression trees. No statements, arbitrary identifiers, dynamic
// keys, mutation, spread, comments or new payloads. Request access cannot expand.
function requestEdit(node,s,source){
  let roots=0,fields=0,keys=0
  function visit(n,depth=0){
    if(depth>7||!n)refuse()
    const sub=x=>visit(x,depth+1)
    if(member(n,'req')&&n.property.name===s.group){roots++;return}
    if(n.type==='ChainExpression')return sub(n.expression)
    if(n.type==='MemberExpression'&&!n.computed&&n.property.name==='field'+(s.fields.length-fields)&&fields<s.fields.length){fields++;return sub(n.object)}
    if(n.type==='CallExpression'&&!n.optional&&member(n.callee,'Object')&&n.callee.property.name==='hasOwn'&&n.arguments.length===2&&
      s.key&&!fields&&n.arguments[1].value==='KEY1'&&n.arguments[1].type==='Literal'&&!/\bObject\b|\\u/.test(source)){
      keys++;return sub(n.arguments[0])
    }
    if(n.type==='LogicalExpression'&&['??','||'].includes(n.operator)&&n.right.type==='ObjectExpression'&&!n.right.properties.length)return sub(n.left)
    refuse()
  }
  visit(node)
  if(roots!==1||fields!==s.fields.length||keys!==Number(!!s.key))refuse()
}
function expression(code,s,source){
  if(!/^[A-Za-z0-9_ .?|'",(){}]+$/.test(code))refuse()
  const wrapped='('+code+')'
  const ast=parse(wrapped,options).body
  if(ast.length!==1||ast[0].type!=='ExpressionStatement')refuse()
  const n=ast[0].expression
  if(s.kind==='request'){
    requestEdit(n,s,source)
    return wrapped.replace(/\breq\b|\.field([123])\b|(['"])KEY1\2/g,(token,index)=>token==='req'?s.req:index?'.'+s.fields[index-1]:JSON.stringify(s.key))
  }
  if(!code.startsWith('res.')||n.type!=='CallExpression'||n.optional||n.callee.type!=='MemberExpression'||n.callee.computed||n.callee.optional||n.arguments.length!==1)refuse()
  const status=a=>a?.type==='Literal'&&a.value===s.status
  if(s.payload===null){
    if(!member(n.callee,'res')||n.callee.property.name!=='sendStatus'||!status(n.arguments[0]))refuse()
  }else{
    const chain=n.callee.object
    if(chain.type!=='CallExpression'||chain.optional||!member(chain.callee,'res')||chain.callee.property.name!=='status'||chain.arguments.length!==1||
      !status(chain.arguments[0])||n.callee.property.name!==s.method||n.arguments[0].type!=='Identifier'||n.arguments[0].name!=='PAYLOAD')refuse()
  }
  return code.replace(/\bres\b/,()=>s.res).replace(/\bPAYLOAD\b/,()=>s.payload)
}
export function applyPatch(source,sites,proposal){
  const parsed=patchSchema.safeParse(proposal)
  if(!parsed.success)refuse()
  const seen=new Set(),changes=[]
  try{
    for(const {id,replacement} of parsed.data.edits){
      const site=sites[id-1]
      if(!site||seen.has(site.start))refuse()
      seen.add(site.start)
      const text=expression(replacement,site,source)
      if(text===source.slice(site.start,site.end))refuse()
      changes.push({...site,text})
    }
    for(const c of changes.sort((a,b)=>b.start-a.start))source=source.slice(0,c.start)+c.text+source.slice(c.end)
    parse(source,options)
    return source
  }catch{refuse()}
}
