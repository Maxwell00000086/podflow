// PODFLOW · Maxwell · MIT · one desktop batch, one pool, one independent CLI call per design.
'use strict'
const os=require('node:os')
const ceiling=128
// Estimate local headroom only. Leave two GiB for the desktop and half a GiB per image lane, including the share of the group controller.
function capacity(cpus=os.availableParallelism(),free=os.freemem()){
  return Math.max(1,Math.min(ceiling,cpus*4,Math.floor(free/2**29)-4))
}
function selection(req,total,available){
  const n=req.workers??1
  if(!Number.isInteger(n)||n<1||n>Math.min(total,ceiling))throw Error('请核对本批并发数。')
  if(n>1&&(req.provider!=='codex'||req.stage!=='design'||req.parallelConfirmed!==true))
    throw Error('请先确认并发制图及额度消耗。')
  const width=req.width??0
  if(!Number.isInteger(width)||width<0||width>8||width>total)throw Error('请核对每个会话的制图数。')
  if(width&&(req.sessionConfirmed!==true||req.parallelConfirmed!==true||req.provider!=='codex'||req.stage!=='design'||total<2))
    throw Error('请先确认创建 Codex 会话和对应的额度消耗。')
  return {width,workers:Math.min(n,available())}
}
// No polling loop. A settled task frees its own slot. A lower capacity drains excess slots.
async function dispatch(plans,limit,available,halted,start){
  let cursor=0,last,failure,problem
  const active=new Set()
  async function launch(plan){
    try{
      const result=await start(plan)
      if(result.status!=='done')failure??=result
      last=result
    }catch(e){problem??=e}
  }
  while(cursor<plans.length||active.size){
    try{
      while(!problem&&!failure&&cursor<plans.length&&active.size<limit&&active.size<available()&&!halted()){
        const task=launch(plans[cursor++]).finally(()=>active.delete(task))
        active.add(task)
      }
    }catch(e){problem??=e}
    if(!active.size)break
    await Promise.race(active)
  }
  if(problem)throw problem
  return failure||last
}
// Serialize modifications of the shared gallery. Results arriving during one refresh
// share the next pass, but every item is verified against its own file and CSV.
function registrar(prepare,refresh,verify){
  let pending=[],busy=false
  async function drain(){
    while(pending.length){
      const entries=pending.splice(0),ready=[]
      for(const item of entries){
        try{item.id=prepare(...item.args);ready.push(item)}
        catch(e){item.reject(e)}
      }
      if(!ready.length)continue
      try{
        await refresh()
        for(const item of ready){
          try{verify(item.id);item.resolve(item.id)}
          catch(e){item.reject(e)}
        }
      }catch(e){for(const item of ready)item.reject(e)}
    }
    busy=false
  }
  return (...args)=>new Promise((resolve,reject)=>{
    pending.push({args,resolve,reject})
    if(!busy){busy=true;setImmediate(drain)}
  })
}
module.exports={capacity,selection,dispatch,registrar,ceiling}
