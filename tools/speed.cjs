// PODFLOW · Maxwell · MIT · Read only the visible model catalogue. No thread or turn is created.
'use strict'
const cp=require('node:child_process'),os=require('node:os'),readline=require('node:readline')
function choose(models){
  // Codex returns the picker in recommendation order. Do not infer permission from version strings.
  for(const m of models||[]){
    if(!m||m.hidden||!/^gpt-\d+(?:\.\d+)?(?:-[a-z0-9]{1,24}){0,3}$/.test(m.model)||!m.inputModalities?.includes('image'))continue
    const tiers=new Set([...(m.additionalSpeedTiers||[]),...(m.serviceTiers||[]).map(t=>t.id)])
    const speed=tiers.has('ultrafast')?'ultrafast':tiers.has('priority')||tiers.has('fast')?'fast':''
    if(!speed)continue
    return {model:m.model,speed}
  }
  return null
}
function catalogue(bin){
  if(!bin)return Promise.resolve(null)
  return new Promise(resolve=>{
    const server=cp.spawn(bin.exe,[...bin.args,'app-server','--stdio'],{cwd:os.tmpdir(),windowsHide:true,stdio:['pipe','pipe','ignore']})
    let done=false
    const timer=setTimeout(()=>finish(null),10000)
    function finish(value){
      if(done)return
      done=true;clearTimeout(timer);server.stdin.end()
      if(server.exitCode===null&&server.pid){
        const guard=setTimeout(()=>{if(server.exitCode===null)server.kill()},1200)
        guard.unref()
        server.once('close',()=>clearTimeout(guard))
      }
      resolve(value)
    }
    const send=message=>server.stdin.write(JSON.stringify(message)+'\n')
    server.once('error',()=>finish(null))
    server.once('close',()=>finish(null))
    server.stdin.on('error',()=>finish(null))
    readline.createInterface({input:server.stdout}).on('line',line=>{
      if(done)return
      try{
        const message=JSON.parse(line)
        if(message.error)return finish(null)
        if(message.id===1&&message.result){
          send({method:'initialized'})
          send({method:'model/list',id:2,params:{includeHidden:false,limit:50,modelProvider:'openai'}})
        }
        if(message.id===2)finish(choose(message.result?.data))
      }catch{finish(null)}
    })
    send({method:'initialize',id:1,params:{clientInfo:{name:'podflow',title:'PODFLOW',version:'0.15.0'}}})
  })
}
function assertSelection(req,available){
  if(req.provider!=='codex'||!['blank','design'].includes(req.stage)||req.fastConfirmed!==true)
    throw Error('请在 Codex 制图窗口确认加速档的额外额度消耗。')
  if(!available||available.model!==req.model||available.speed!==req.speed)
    throw Error('可用模型或速度档已变化。请重新检查环境并核对选项，本次未出图。')
  return {model:available.model,speed:available.speed}
}
function argumentsFor(profile){
  if(!profile)return []
  if(!/^gpt-\d+(?:\.\d+)?(?:-[a-z0-9]{1,24}){0,3}$/.test(profile.model)||!['fast','ultrafast'].includes(profile.speed))
    throw Error('Codex 模型或速度参数不正确。')
  return ['--model',profile.model,'-c','service_tier="'+profile.speed+'"']
}
module.exports={choose,catalogue,assertSelection,argumentsFor}
