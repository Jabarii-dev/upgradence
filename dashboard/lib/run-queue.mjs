// Keep the existing one-minute server cooldown. Each job is a separate
// user-approved request, including its own pinned revision and consent.
export function runQueue(interval=61000){
  let tail=Promise.resolve(),next=0
  const pending=new Set()
  return function enqueue(root,execute){
    if(pending.has(root))throw Error('This app is already in the queue.')
    pending.add(root)
    const current=tail.then(async()=>{
      const wait=next-Date.now()
      if(wait>0)await new Promise(resolve=>setTimeout(resolve,wait))
      next=Date.now()+interval
      return execute()
    }).finally(()=>pending.delete(root))
    tail=current.catch(()=>{})
    return current
  }
}
