// PODFLOW · Maxwell · MIT · a named Codex conversation can trigger its own fixed set exactly once.
// The parent receives sequence numbers, never arbitrary commands, user attachments or service credentials.
'use strict'
const cp=require('node:child_process'),os=require('node:os'),path=require('node:path'),readline=require('node:readline')
const tool='podflow_render_group'
const valid=id=>typeof id==='string'&&/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id)
function threadOptions(root,ephemeral){
  return {
    cwd:root,ephemeral,modelProvider:'openai',approvalPolicy:'never',sandbox:'read-only',environments:[],
    config:{project_doc_max_bytes:0,web_search:'disabled',agents:{enabled:false}},
    developerInstructions:'只处理当前 PODFLOW 批次。仅可调用一次 podflow_render_group，不得使用其他工具、生成图片或派生其他任务。简短汇报工具返回的统计。',
    dynamicTools:[{type:'function',name:tool,description:'一次性并行派发并等待本组已核准的商品图任务。无需参数。不可重试。',
      inputSchema:{type:'object',properties:{},additionalProperties:false},deferLoading:false}]
  }
}
function open(bin){
  if(!bin)throw Error('没有可用的 Codex CLI。')
  const options=['app-server','--stdio','--disable','hooks','--disable','apps','--disable','shell_tool','--disable','image_generation']
  const server=cp.spawn(bin.exe,[...bin.args,...options],{cwd:os.tmpdir(),windowsHide:true,stdio:['pipe','pipe','ignore']})
  const pending=new Map()
  let n=0,closed=false,notify=()=>{}
  const write=o=>{if(!closed)server.stdin.write(JSON.stringify(o)+'\n')}
  const fail=()=>{
    if(closed)return
    closed=true
    for(const p of pending.values())p.reject(Error('Codex 会话连接已关闭，未自动重试。'))
    pending.clear();notify({method:'closed'})
  }
  const rpc=(method,params)=>new Promise((resolve,reject)=>{
    if(closed)return reject(Error('Codex 会话不可用。'))
    const id=++n
    pending.set(id,{resolve,reject})
    write({id,method,params})
  })
  server.on('error',fail);server.once('close',fail);server.stdin.on('error',fail)
  readline.createInterface({input:server.stdout}).on('line',line=>{
    if(closed)return
    let msg
    try{msg=JSON.parse(line)}catch{return}
    if(msg.method)return notify(msg)
    const p=pending.get(msg.id)
    if(!p)return
    pending.delete(msg.id)
    if(msg.error)p.reject(Error('Codex 未接受 '+(msg.error.code===-32601?'此功能':'会话参数')+'，请检查 CLI 版本和登录。'))
    else p.resolve(msg.result)
  })
  function close(){
    fail();server.stdin.end()
    if(server.pid&&server.exitCode===null){
      const timer=setTimeout(()=>{
        if(server.exitCode!==null)return
        if(process.platform==='win32')cp.spawnSync(path.join(process.env.SystemRoot||'C:\\Windows','System32','taskkill.exe'),['/PID',String(server.pid),'/T','/F'],{windowsHide:true,stdio:'ignore',timeout:4000})
        else server.kill()
      },2000)
      timer.unref();server.once('close',()=>clearTimeout(timer))
    }
  }
  return {rpc,write,listen:fn=>{notify=fn},close}
}
async function initialize(channel,root,probe){
  const {write,rpc}=channel
  await rpc('initialize',{clientInfo:{name:'podflow',title:'PODFLOW',version:'0.9.0'},capabilities:{experimentalApi:true}})
  write({method:'initialized'})
  const a=await rpc('account/read',{refreshToken:false})
  if(a?.account?.type!=='chatgpt')throw Error('分组会话仅支持 Codex 的 ChatGPT 登录。')
  const t=await rpc('thread/start',threadOptions(root,probe))
  if(t?.modelProvider!=='openai')throw Error('请核对 Codex 会话服务。')
  if(!valid(t?.thread?.id)||t.thread.ephemeral!==probe)throw Error('Codex 未返回预期的独立会话。')
  return t.thread.id
}
// Test handshake uses an ephemeral thread only. No user turn and no model or image call.
async function probe(bin){
  const channel=open(bin)
  const timer=setTimeout(channel.close,15000)
  try{await initialize(channel,os.tmpdir(),true);return true}
  finally{clearTimeout(timer);channel.close()}
}
async function supervise({root,group,title,stop,submit,onThread,onFailure,channel}){
  let threadId,turnId,work,finished=false,phase='start',since=Date.now(),settle
  const completed=new Promise(resolve=>{settle=err=>{if(!finished){finished=true;resolve(err)}}})
  const monitor=setInterval(()=>{
    try{
      if(stop())settle(Error('本组已停止派发。'))
      else if(Date.now()-since>(phase==='render'?1200000:120000))settle(Error('Codex 分组会话超时。'))
    }catch(e){settle(e)}
  },400)
  const reply=(id,success,text)=>channel.write({id,result:{success,contentItems:[{type:'inputText',text}]}})
  const handle=message=>{
    const {method,params:p,id}=message
    if(method==='closed')return settle(Error('Codex 分组会话断开。'))
    if(id!=null){
      if(method!=='item/tool/call'||!threadId||p?.threadId!==threadId||!turnId||p.turnId!==turnId||
        p.namespace||p.tool!==tool||!p.arguments||typeof p.arguments!=='object'||Array.isArray(p.arguments)||Object.keys(p.arguments).length||work||finished){
        return channel.write({id,error:{code:-32600,message:'This request is outside the approved PODFLOW group.'}})
      }
      if(stop()){reply(id,false,'已停止');return settle(Error('分组已停止。'))}
      phase='render';since=Date.now()
      work=Promise.resolve().then(()=>submit(threadId)).then(report=>{
        phase='summary';since=Date.now()
        reply(id,true,JSON.stringify(report))
      },e=>{reply(id,false,'任务中断，不得重试');settle(e)})
      return
    }
    if(!threadId||p?.threadId!==threadId)return
    if(method==='turn/started'&&p.turn?.id&&!turnId)turnId=p.turn.id
    if(method==='turn/completed'&&p.turn?.id===turnId){
      if(p.turn.status!=='completed'||!work||phase!=='summary')settle(Error('分组会话未正常交接。请检查账号、额度或会话记录，未重复出图。'))
      else settle(null)
    }
    if(method==='error'&&(!p.willRetry||/429|quota|rate.?limit|usage.?limit/i.test(p.error?.message||'')))settle(Error('Codex 分组会话出错，请检查账号、额度或模型。'))
  }
  channel.listen(m=>{try{handle(m)}catch(e){settle(e)}})
  const start=async()=>{
    threadId=await initialize(channel,root,false)
    if(finished||stop())return settle(Error('分组已停止。'))
    onThread(threadId)
    const text=title+'。本组图片序号为 '+group.join('、')+'。现在只调用一次 podflow_render_group 空参数工具来并行执行这组任务。等待工具完成后只汇报统计。不得自行出图或重试。'
    const response=await channel.rpc('turn/start',{threadId,input:[{type:'text',text,text_elements:[]}],approvalPolicy:'never'})
    if(!response?.turn?.id||turnId&&response.turn.id!==turnId)throw Error('分组轮次编号不匹配。')
    turnId=response.turn.id
    await channel.rpc('thread/name/set',{threadId,name:title})
  }
  start().catch(settle)
  try{
    const error=await completed
    if(error&&threadId&&turnId)channel.rpc('turn/interrupt',{threadId,turnId}).catch(()=>{})
    if(error){onFailure?.(error);throw error}
  }finally{
    clearInterval(monitor)
    channel.close()
    // Even if a parent disconnects, drain already submitted work before releasing the batch lock.
    if(work)await work
  }
}
module.exports={probe,supervise,open}
