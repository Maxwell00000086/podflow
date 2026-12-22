// PODFLOW · Maxwell · MIT · protocol tests. No account, image creation or network calls.
'use strict'
const test=require('node:test')
const assert=require('node:assert/strict')
const fs=require('node:fs'),path=require('node:path'),os=require('node:os')
const {run}=require('../tools/agent.cjs')
const {command,event}=require('../tools/providers.cjs')
const {executeJob,generatedFile}=require('../tools/runner.cjs')
function init(t){
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'PODFLOW 测试 '))
  t.after(()=>fs.rmSync(root,{recursive:true,force:true}))
  const folder=path.join(root,'.podflow','jobs')
  fs.mkdirSync(folder,{recursive:true})
  const id='check',brief='只做一步 "Hello" & | <img>'
  const j={schema:1,id,title:'Example',brief,status:'queued',agent:'',done:0,total:1,history:[],images:[]}
  fs.writeFileSync(path.join(folder,id+'.json'),JSON.stringify(j))
  const get=()=>run(root,['show',id])
  const req={op:'execute',id,stage:'plan',provider:'codex'}
  const provider={probeOne:()=>({ready:true,images:true,name:'Codex'}),execute:async({onEvent,input})=>{
    assert.ok(input.includes(brief));onEvent({thread:'test'});onEvent({started:true})
    assert.equal(get().done,2)
    return {result:'这是一份文字方案'}
  }}
  return {root,req,provider,get}
}
test('CLI 参数固定，文字禁止生成图片，不传递执行脚本',()=>{
  const args=command('codex','plan',[])
  for(const v of ['read-only','--disable','image_generation','--json','--ephemeral','--no-subagents','-'])assert.ok(args.includes(v))
  assert.ok(!command('codex','design',['base.png']).includes('image_generation'))
  assert.ok(command('claude','plan',[]).includes('--no-session-persistence'))
  assert.throws(()=>command('claude','design',['photo']))
  assert.throws(()=>command('anything','plan',[]))
})
test('事件流只返回可展示的最终消息与状态',()=>{
  assert.equal(event('invalid'),undefined)
  assert.equal(event('{"type":"item.completed","item":{"type":"reasoning","text":"private"}}'),undefined)
  assert.deepEqual(event('{"type":"result","result":"ok"}'),{complete:true,result:'ok'})
  assert.deepEqual(event('{"type":"turn.failed"}'),{failed:true})
})
test('真实进度到文字审核，结束后不能通过同一 ID 再次消耗额度',async t=>{
  const {root,req,get,provider}=init(t)
  await executeJob(root,req,provider)
  assert.equal(get().status,'done');assert.equal(get().result,'这是一份文字方案')
  assert.deepEqual(get().history.map(h=>h.done),[0,1,2,3])
  await assert.rejects(executeJob(root,req,provider))
})
test('未登录、缺底图或禁用图像均保留未执行状态',async t=>{
  const {root,req,get,provider}=init(t)
  await assert.rejects(executeJob(root,{...req,stage:'design'},provider))
  provider.probeOne=()=>({ready:false,reason:'离线'})
  await assert.rejects(executeJob(root,req,provider),/离线/)
  assert.equal(get().status,'queued')
})
test('停止单次执行，保留可见状态，不重试',async t=>{
  const {root,req,get,provider}=init(t)
  let calls=0
  provider.execute=async({stopped})=>{
    calls++;await executeJob(root,{op:'stop',id:req.id},provider)
    assert.ok(stopped());return {result:'not accepted'}
  }
  await executeJob(root,req,provider)
  assert.equal(calls,1);assert.equal(get().status,'failed')
  assert.equal(get().result,undefined)
})
test('本机 Agent 不接受任意附件或跨会话的输出引用',async t=>{
  const {root,req,provider,get}=init(t)
  await assert.rejects(executeJob(root,{...req,source:'MX-001',input:'file:///private'},provider))
  assert.equal(get().status,'queued')
  assert.throws(()=>generatedFile('../outside',0,root))
  const key='01234567-0123-0123-0123-0123456789ab'
  const dir=path.join(root,'generated_images',key)
  fs.mkdirSync(dir,{recursive:true})
  fs.writeFileSync(path.join(dir,'old.png'),'fixture')
  assert.throws(()=>generatedFile(key,Date.now()+90000,root))
  fs.writeFileSync(path.join(dir,'other.png'),'fixture')
  assert.throws(()=>generatedFile(key,0,root))
})
test('执行事故不显示成功，未结束任务互斥',async t=>{
  const {root,req,get,provider}=init(t)
  provider.execute=async()=>{
    await assert.rejects(executeJob(root,req,provider),/已有 Agent/)
    throw Error('模拟失败')
  }
  await executeJob(root,req,provider)
  assert.equal(get().status,'failed')
  assert.equal(get().note,'模拟失败')
})
test('集合只支持限定数量的图片做文字发散，返回后清理本次临时文件',async t=>{
  const {root,req,get,provider}=init(t)
  const input='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAAB'
  const request={...req,input,source:'MX-002',extra:[input,input]}
  await assert.rejects(executeJob(root,{...request,extra:Array(6).fill(input)},provider))
  await assert.rejects(executeJob(root,{...request,provider:'claude'},provider))
  let photos
  const submit=provider.execute
  provider.execute=async x=>{photos=x.files.slice();assert.ok(photos.every(f=>fs.existsSync(f)));return submit(x)}
  await executeJob(root,request,provider)
  assert.equal(photos.length,3)
  assert.ok(photos.every(f=>!fs.existsSync(f)))
  assert.equal(get().status,'done')
})
