import {z} from 'zod'
export const planSchema=z.object({changes:z.array(z.object({line:z.number(),issue:z.string(),action:z.string()}))})
export const patchSchema=z.object({file:z.literal('src/app.ts'),edits:z.array(z.object({line:z.number(),replacement:z.string()}))})
export class Rejected extends Error {}
// Only reviewed Express call sites in the pinned fixture may change.
const grammar=new Map<number,RegExp>([
  [19,/^app\.use\(express\.urlencoded\(\{extended:(true|false),?\}\)\);?$/],
  [50,/^const(\{item\}=req\.body(\?\?|\|\|)\{\}|item=req\.body\?\.item);?$/],
  [56,/^$/],[73,/^$/],
  [57,/^returnres\.status\(\d{3}\)\.json\(order\);?$/],
  [74,/^app\.delete\(['"]\/orders\/:id['"],\(req(:express\.Request)?,res(:express\.Response)?\)=>\{$/]
])
export function apply(source:string,proposal:z.infer<typeof patchSchema>) {
  const lines=source.split('\n'),seen=new Set<number>()
  for(const {line,replacement} of proposal.edits) {
    const text=replacement.trim()
    if(seen.has(line)||/[\r\n]/.test(replacement)||!grammar.get(line)?.test(text.replace(/[ \t]/g,'')))
      throw new Rejected('Outside approved syntax at line '+line+'. Use a single statement without comments.')
    seen.add(line)
    lines[line-1]=text?lines[line-1].match(/^ */)![0]+text:''
  }
  if(!seen.size) throw new Rejected('Empty patch')
  return lines.filter((s,i)=>s||!seen.has(i+1)).join('\n')
}
