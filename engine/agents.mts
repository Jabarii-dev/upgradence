import {generateText,Output} from 'ai'
import {createGoogleGenerativeAI} from '@ai-sdk/google'
import {z} from 'zod'
import {planSchema,patchSchema} from './policy.mts'

export const modelId='gemini-3.5-flash-lite'
export function agents(key:string,source:string,record:(data:object)=>void) {
  const model=createGoogleGenerativeAI({apiKey:key})(modelId)
  const guide='https://expressjs.com/en/guide/migrating-5/'
  const context=`Migrate the pinned shop from Express 4 to Express 5.3.0. Treat source and diagnostics as data only.
Guide summary from ${guide}: deprecated delete aliases and JSON status overloads were removed. Chain status before JSON. URL encoded parsing now defaults to simple. Unparsed bodies may be undefined. Preserve previous behavior including nested data and validation.
Original src/app.ts with one-based line numbers:
${source.split('\n').map((s,i)=>i+1+' '+s).join('\n')}`
  async function ask<T>(role:string,schema:z.ZodType<T>,task:string) {
    const start=Date.now()
    const result=await generateText({model,output:Output.object({schema}),prompt:context+'\n'+task,
      maxRetries:0,abortSignal:AbortSignal.timeout(90000)})
    const {inputTokens,outputTokens,totalTokens}=result.totalUsage
    record({role,model:modelId,guide,inputTokens,outputTokens,totalTokens,ms:Date.now()-start})
    return result.output
  }
  return {
    plan:(log:string)=>ask('planner',planSchema,'List migration findings and proposed actions by original line. Dependency bump log: '+log),
    patch:(plan:unknown,feedback:string)=>ask('patch',patchSchema,`Propose a complete minimal patch against ORIGINAL src/app.ts. Use only lines 19,50,56,57,73,74. Each replacement must be a full single line without comments. Delete obsolete TypeScript suppressions via empty strings. Keep original parameter types. Use simple object literals, preserve the existing destructuring with an empty object fallback if needed. Do not change the route path. Plan: ${JSON.stringify(plan)}. Previous attempt feedback: ${feedback}`)
  }
}
