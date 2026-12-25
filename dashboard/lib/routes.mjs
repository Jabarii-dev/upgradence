import {parse} from 'acorn'
import {posix} from 'node:path'

// Top-level, literal CommonJS mounts only. Never load repository code.
export function indexRoutes(modules){
  const calls=new Map(),mounts=new Map(),routers=new Map(),errors=[],parsers=[]
  for(const [file,code] of modules){
    if(file.endsWith('.ts'))continue
    let body
    try{body=parse(code,{ecmaVersion:'latest',sourceType:'module'}).body}
    catch{errors.push('Cannot parse JavaScript in '+file);continue}
    const imports=new Map(),list=[],apps=new Set()
    const express=body.some(n=>n.kind==='const'&&n.declarations.some(d=>d.id.name==='express'&&d.init?.callee?.name==='require'&&d.init.arguments[0]?.value==='express'))
    calls.set(file,list)
    for(const node of [...body,...body.flatMap(n=>n.type==='FunctionDeclaration'?n.body.body:n.expression?.right?.body?.body??[])]){
      for(const {id,init} of node.declarations??[]){
        if(express&&init?.callee?.name==='express'&&id.name)apps.add(id.name)
        if(init?.callee?.name==='require'&&id.name){
          const path=init.arguments[0]?.value
          if(typeof path==='string'&&path.startsWith('.'))imports.set(id.name,posix.join(posix.dirname(file),path))
        }
        if((init?.callee?.name==='Router'||init?.callee?.property?.name==='Router')&&id.name)routers.set(file,id.name)
      }
      const expr=node.expression
      if(expr?.type!=='CallExpression'||expr.callee.type!=='MemberExpression')continue
      const method=expr.callee.property.name,receiver=expr.callee.object.name
      const [first,second]=expr.arguments,path=first?.value
      if(method==='use'&&apps.has(receiver)&&body.includes(node)&&expr.arguments.length===1&&
        first?.callee?.object?.name==='express'&&first.callee.property?.name==='json'&&!first.callee.computed&&!expr.callee.computed){
        parsers.push({file,offset:expr.end-1,line:code.slice(0,node.start).split('\n').length})
      }
      const literal=typeof path==='string'&&/^\/[\w/:-]*$/.test(path)
      if(method==='use'&&imports.has(second?.name)){
        const name=imports.get(second.name)
        const child=modules.find(([n])=>[name,name+'.js',name+'.cjs',name+'/index.js'].includes(n))?.[0]
        if(!child||!literal||!/^\/[\w/-]*$/.test(path)||expr.arguments.length!==2)errors.push('Unsupported router mount in '+file)
        else if(mounts.has(child))errors.push('Ambiguous mount for '+child)
        else mounts.set(child,{prefix:path.replace(/\/$/,''),parent:file,receiver})
      }
      if(!['get','post','put','patch','delete','del'].includes(method))continue
      if(!literal){if(expr.arguments.length>1)errors.push('Use a literal route path in '+file);continue}
      list.push({index:node.start,end:node.end,receiver,0:code.slice(node.start,node.end),1:method,2:path})
    }
  }
  function prefixOf(file,seen=new Set()){
    if(!routers.has(file))return ''
    if(seen.has(file)||seen.size>=5||!mounts.has(file)){
      errors.push('Require one unambiguous router mount within five levels for '+file)
      return ''
    }
    seen.add(file)
    const {parent,receiver,prefix}=mounts.get(file)
    if(routers.has(parent)&&routers.get(parent)!==receiver)errors.push('Unexpected router receiver in '+parent)
    return prefixOf(parent,seen)+prefix
  }
  for(const [file,router] of routers){
    const prefix=prefixOf(file)
    if(!new RegExp('module\\.exports\\s*=\\s*'+router+'\\s*;?\\s*$').test(modules.find(([n])=>n===file)[1])){
      errors.push('Require a direct CommonJS router export for '+file)
      continue
    }
    for(const call of calls.get(file)){
      if(call.receiver!==router){errors.push('Mixed router receivers in '+file);continue}
      call[2]=prefix+(call[2]==='/'&&prefix?'':call[2])
    }
  }
  return {calls,errors,parser:parsers.length===1?parsers[0]:null}
}
