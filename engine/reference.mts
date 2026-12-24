import {readFileSync} from 'node:fs'
import {changes} from './rules.mts'
import historyConfig from '../profiles/shop-history.json' with {type:'json'}
export const reference={
  async plan(_log:string){return {mode:'fixture reference',changes:[]}},
  async patch(_plan:unknown,_feedback:string){
    return {file:historyConfig.source,edits:changes(readFileSync('fixtures/shop/'+historyConfig.source,'utf8'))}
  }
}
