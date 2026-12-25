import {parse} from 'acorn'
import {generateText,Output} from 'ai'
import {createGoogleGenerativeAI} from '@ai-sdk/google'
import {z} from 'zod'
import {modelId} from './shared/agents.mjs'
import {Rejected} from './shared/policy.mjs'

// Only direct returns / statements in literal Express handlers. No eval, tools,
// model-supplied replacement text, arbitrary offsets or repository data in prompts.
export function responseSites(source){
  let body
  try{body=parse(source,{ecmaVersion:'latest',sourceType:'module',locations:true}).body}catch{return []}
  const sites=[]
  const express=body.some(n=>n.kind==='const'&&n.declarations.some(d=>d.id.name==='express'&&d.init?.callee?.name==='require'&&d.init.arguments[0]?.value==='express'))
  if(!express)return []
  for(const scope of [body,...body.filter(n=>n.type==='FunctionDeclaration').map(n=>n.body.body)]){
    const receivers=new Set()
    for(const node of scope){
      for(const d of node.kind==='const'?node.declarations:[]){
        const c=d.init?.callee
        if(d.id.name&&(c?.name==='express'||c?.object?.name==='express'&&c.property?.name==='Router'))receivers.add(d.id.name)
      }
      const route=node.expression
      if(route?.type!=='CallExpression'||!receivers.has(route.callee.object?.name)||route.callee.computed||
        !['get','put','patch','post','delete'].includes(route.callee.property?.name)||typeof route.arguments[0]?.value!=='string')continue
      const fn=route.arguments.at(-1)
      if(!['ArrowFunctionExpression','FunctionExpression'].includes(fn.type)||fn.params[1]?.type!=='Identifier')continue
      const res=fn.params[1].name
      const calls=fn.body.type==='BlockStatement'?fn.body.body.map(n=>n.type==='ReturnStatement'?n.argument:n.expression):[fn.body]
      for(const call of calls){
        if(call?.type!=='CallExpression'||call.callee.object?.name!==res||call.callee.computed||call.optional||call.callee.optional)continue
        const method=call.callee.property.name,args=call.arguments,status=args.at(-1)
        if(!['json','send'].includes(method)||status?.type!=='Literal'||!Number.isInteger(status.value)||status.value<200||status.value>599)continue
        const single=args.length===1&&method==='send'
        if(!single&&(args.length!==2||!['ObjectExpression','Identifier','ArrayExpression'].includes(args[0].type)))continue
        const replacement=single?res+'.sendStatus('+status.value+')':
          res+'.status('+status.value+').'+method+'('+source.slice(args[0].start,args[0].end)+')'
        sites.push({kind:single?'send(number)':method+'(body, status)',line:call.loc.start.line,
          action:single?'sendStatus':'chainStatus',start:call.start,end:call.end,replacement})
      }
    }
  }
  return sites
}
export function eligibility(source,file,edits){
  if(Buffer.byteLength(source)>32000||edits.length>40)return 'Source exceeds the fallback budget.'
  if(/(^|\/)(?:tests?|spec|config|fixtures?|__tests__)(\/|$)|\.(test|spec|config)\./i.test(file)||
    /(?:password|secret|api[_-]?key|access[_-]?token)\s*[:=]\s*['"]|PRIVATE KEY|gh[pousr]_[a-zA-Z0-9]{30,}|AIza[\w-]{35}/i.test(source))
    return 'Source policy excludes this file.'
  return ''
}
export function applySelection(source,sites,proposal){
  if(!Array.isArray(proposal?.edits)||!proposal.edits.length||proposal.edits.length>40)throw new Rejected('Invalid selection')
  const seen=new Set()
  for(const {id,action} of proposal.edits){
    if(!Number.isInteger(id)||!sites[id-1]||sites[id-1].action!==action||seen.has(id))throw new Rejected('Invalid repair site or operation')
    seen.add(id)
  }
  for(const id of [...seen].sort((a,b)=>b-a)){
    const s=sites[id-1]
    source=source.slice(0,s.start)+s.replacement+source.slice(s.end)
  }
  return source
}
export function provider(key,descriptors,record,deadline){
  const model=createGoogleGenerativeAI({apiKey:key})(modelId)
  const schema=z.object({edits:z.array(z.object({id:z.number().int(),action:z.enum(['sendStatus','chainStatus'])}))})
  const prompt='Migrate Express 4 to 5.3.0. Identify removed response overloads and preserve HTTP behavior. Choose sendStatus for numeric status sends or chainStatus for a body with trailing status. Return a complete selection against the listed source shapes. '+JSON.stringify(descriptors)
  async function ask(role,task){
    const start=Date.now()
    const log={role,model:modelId}
    try{
      const result=await generateText({model,output:Output.object({schema}),prompt:prompt+'\n'+task,maxRetries:0,maxOutputTokens:2048,
        abortSignal:AbortSignal.timeout(Math.max(1,Math.min(45000,deadline-start)))})
      const {inputTokens,outputTokens,totalTokens}=result.totalUsage
      Object.assign(log,{inputTokens,outputTokens,totalTokens})
      return result.output
    }catch(e){log.failed=true;log.failure=Number.isInteger(e.statusCode)?'HTTP '+e.statusCode:e.name==='AI_NoObjectGeneratedError'?'invalid structure':'provider failure';throw e}
    finally{record({...log,ms:Date.now()-start})}
  }
  return {plan:feedback=>ask('planner','Plan repairs for '+feedback),
    patch:(plan,feedback)=>ask('patch','Select a complete patch. Plan '+JSON.stringify(plan)+' Checks '+feedback)}
}
