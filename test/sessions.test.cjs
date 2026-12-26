// PODFLOW · Maxwell · MIT · offline contract checks for the Codex App Server boundary.
'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const {supervise}=require('../tools/sessions.cjs')
const {event}=require('../tools/providers.cjs')
function fixture(tweak={}){
  const threadId='18dfb713-f741-4c07-a720-caf5ca39607d',turnId='turn-1'
  const title='PODFLOW · check · 1/2/3/4'
  const methods=[],answers=[]
  let notify,closed=false,calls=0
  const item=(id,extra={})=>notify({id,method:'item/tool/call',params:{threadId,turnId,tool:'podflow_render_group',arguments:{},...extra}})
  const finish=()=>notify({method:'turn/completed',params:{threadId,turn:{id:turnId,status:'completed'}}})
  const channel={
    listen:fn=>{notify=fn},
    write:reply=>{
      if(reply.method==='initialized')return
      answers.push(reply)
      if(reply.result?.success)setImmediate(finish)
    },
    rpc:async(method,params)=>{
      methods.push(method)
      if(method==='initialize'){assert.equal(params.capabilities.experimentalApi,true);return {}}
      if(method==='account/read')return {account:{type:tweak.auth||'chatgpt'}}
      if(method==='thread/start'){
        assert.equal(params.ephemeral,false)
        assert.equal(params.dynamicTools.length,1)
        assert.equal(params.dynamicTools[0].name,'podflow_render_group')
        assert.equal(params.sandbox,'read-only')
        assert.deepEqual(params.environments,[])
        return {thread:{id:threadId,ephemeral:false},modelProvider:'openai'}
      }
      if(method==='turn/start'){
        assert.equal(params.threadId,threadId)
        assert.match(params.input[0].text,/1、2、3、4/)
        return {turn:{id:turnId}}
      }
      if(method==='thread/name/set'){
        assert.equal(params.name,title)
        setImmediate(()=>{
          if(tweak.skip)return finish()
          item('a',{turnId:'other'})
          item('b',{threadId:'other'})
          item('c',{arguments:{count:999}})
          item('d',{tool:'unrelated'})
          item('e')
          item('f')
          if(tweak.disconnect)notify({method:'closed'})
        })
      }
    },
    close:()=>{closed=true}
  }
  const args={channel,group:[1,2,3,4],root:process.cwd(),title,stop:()=>false,
    onThread:id=>assert.equal(id,threadId),
    submit:async id=>{
      assert.equal(id,threadId)
      await new Promise(r=>setTimeout(r,15));calls++
      return {done:4,failed:0,unsent:0}
    }}
  return {args,methods,answers,calls:()=>calls,closed:()=>closed}
}
test('仅同一会话和轮次的空参数请求可派发，模型重复调用和篡改张数均被拒绝',async()=>{
  const f=fixture()
  await supervise(f.args)
  assert.equal(f.calls(),1)
  assert.equal(f.answers.filter(r=>r.error).length,5)
  assert.equal(f.answers.find(r=>r.result?.success).id,'e')
  assert.equal(f.closed(),true)
})
test('主会话未调用指定工具时不会把文字结果当作已派发',async()=>{
  const f=fixture({skip:true})
  await assert.rejects(supervise(f.args),/未正常交接/)
  assert.equal(f.calls(),0)
})
test('主会话中断仍等待已提交任务结束，防止过早解锁',async()=>{
  const f=fixture({disconnect:true})
  await assert.rejects(supervise(f.args),/断开/)
  assert.equal(f.calls(),1)
  assert.equal(f.closed(),true)
})
test('非 ChatGPT 登录在提交任何制图或调度消息之前中止',async()=>{
  const f=fixture({auth:'apiKey'})
  await assert.rejects(supervise(f.args),/ChatGPT/)
  assert.ok(!f.methods.includes('turn/start'))
  assert.equal(f.calls(),0)
  assert.deepEqual(event('{"type":"error","message":"429 rate limit"}'),{limited:true})
})
