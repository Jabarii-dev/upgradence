import {changes} from './rules.mts'
import {z} from 'zod'
export const planSchema=z.object({changes:z.array(z.object({line:z.number(),issue:z.string(),action:z.string()}))})
export const proposalFor=(file:string)=>z.object({file:z.literal(file),edits:z.array(z.object({line:z.number(),replacement:z.string()}))})
export const patchSchema=proposalFor('src/app.ts')
export class Rejected extends Error {}
export function apply(source:string,proposal:z.infer<typeof patchSchema>) {
  const allowed=new Map(changes(source).map(e=>[e.line,e.replacement]))
  const lines=source.split('\n'),seen=new Set<number>()
  for(const {line,replacement} of proposal.edits) {
    const text=replacement.trim()
    if(seen.has(line)||/[\r\n]/.test(replacement)||allowed.get(line)!==text)
      throw new Rejected('Outside approved syntax at line '+line+'. Use a single statement without comments.')
    seen.add(line)
    lines[line-1]=text?lines[line-1].match(/^ */)![0]+text:''
  }
  if(!seen.size) throw new Rejected('Empty patch')
  return lines.filter((s,i)=>s||!seen.has(i+1)).join('\n')
}
