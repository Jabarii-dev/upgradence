import { isDeepStrictEqual as equal } from 'node:util'

type State = {products: Record<string,unknown>[], orders: Record<string,unknown>[]}
type Observation = { name:string, expected:number, request:object, http:{status:number}, final:State }
export type Report = {seed:State, results:Observation[]}

export function differences(before:unknown, after:unknown, path='') : object[] {
  if (equal(before,after)) return []
  if (before && after && typeof before==='object' && typeof after==='object'
      && Array.isArray(before)===Array.isArray(after)) {
    const keys = new Set([...Object.keys(before),...Object.keys(after)])
    return [...keys].flatMap(k=>differences(Reflect.get(before,k),Reflect.get(after,k),path+'/'+k))
  }
  return [{path,before,after}]
}

export function validateBaseline(report:Report) {
  const {seed,results} = report
  if (results.length !== 14 || new Set(results.map(r=>r.name)).size !== 14 ||
      seed.products.length!==2 || seed.products[0].stock!==8 || seed.orders[0].status!=='placed')
    throw Error('Unexpected fixture or incomplete probe suite')
  for (const row of results) {
    const expected = structuredClone(seed)
    if (['json','nested'].includes(row.name)) {
      expected.products[0].stock=6
      expected.orders.push({id:2,owner:'alice',product_id:1,qty:2,total_cents:1000,status:'placed'})
    } else if (row.name==='cancel') {
      expected.products[0].stock=10
      expected.orders[0].status='cancelled'
    }
    if (row.http.status!==row.expected || !equal(expected,row.final))
      throw Error('Baseline invariant failed: '+row.name+' '+JSON.stringify(differences(expected,row.final)))
  }
}

export function compare(original:Report, replay:Report) {
  const changes = differences({seed:original.seed,results:original.results},
                              {seed:replay.seed,results:replay.results})
  return {verdict:changes.length?'REJECT':'PASS',changes}
}
