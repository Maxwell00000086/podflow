// PODFLOW · Maxwell · MIT · isolated batch protocol and CSV regression checks.
'use strict'
const test=require('node:test')
const assert=require('node:assert/strict')
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),crypto=require('node:crypto')
const batch=require('../src/batch.js'),pod=require('../src/core.js')
const {run,store}=require('../tools/agent.cjs')
const {executeBatch}=require('../tools/runner.cjs')
test('批量数量边界与非重复创作指令',()=>{
  assert.deepEqual(batch.presets,[1,2,4,8])
  for(const v of [null,0,1.2,101,-1,'','1e3','2.','2,3'])assert.throws(()=>batch.quantity(v))
  for(const n of [1,2,4,8,5,100]){
    const plans=batch.plans('海岸 · 保持版型',String(n))
    assert.equal(plans.length,n)
    for(const k of ['name','suffix','prompt'])assert.equal(new Set(plans.map(p=>p[k])).size,n)
    assert.ok(plans.every(p=>p.prompt.includes('海岸 · 保持版型')&&p.prompt.includes('同批设计不重复')))
    assert.equal(new Set(plans.map(p=>p.prompt.split('请避开此前')[0].replace(/第 \d+ \/ \d+ 张/g,''))).size,n)
  }
})
function setup(t,legacy=false){
  const tmp=os.tmpdir(),root=fs.mkdtempSync(path.join(tmp,'PODFLOW-batch-'))
  t.after(()=>{
    assert.equal(path.dirname(root),tmp)
    assert.ok(path.basename(root).startsWith('PODFLOW-batch-'))
    fs.rmSync(root,{recursive:true,force:true})
  })
  const dir=legacy?'.maxwell':'.podflow',spu='PODFLOW-001-D001'
  const jobs=path.join(root,dir,'jobs'),index=path.join(root,dir,'flows','main',spu)
  for(const d of [jobs,index])fs.mkdirSync(d,{recursive:true})
  assert.equal(store(root),dir)
  const id='check',brief='短袖原版型，海岸冲浪'
  fs.writeFileSync(path.join(index,id+'.job'),'')
  fs.writeFileSync(path.join(jobs,id+'.json'),JSON.stringify({schema:1,id,space:'main',context:'PODFLOW-001',spu,
    title:'海岸',brief,status:'queued',agent:'',done:0,total:1,history:[],images:[]}))
  const input='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAAB'
  const req={op:'execute',id,stage:'design',provider:'codex',source:'PODFLOW-001-B001',input,quantity:4}
  const log=[],out=path.join(root,'fixture.bin')
  const provider={
    probeOne:()=>({ready:true,images:true,name:'Codex'}),
    execute:async call=>{
      log.push(call.input)
      assert.deepEqual(fs.readFileSync(call.files[0]),Buffer.from(input.split(',')[1],'base64'))
      fs.writeFileSync(out,Buffer.concat([fs.readFileSync(call.files[0]),Buffer.from('fixture '+log.length)]))
      return {thread:'fixture',result:'ok'}
    },
    generatedFile:()=>out,
    refreshList:base=>{
      const rel='04_成图/Agent/',dest=path.join(base,'06_CSV')
      const images=fs.readdirSync(path.join(base,rel)).map(f=>({id:path.parse(f).name,path:rel+f,
        sha:crypto.createHash('sha256').update(fs.readFileSync(path.join(base,rel,f))).digest('hex')}))
      fs.mkdirSync(dest,{recursive:true})
      fs.writeFileSync(path.join(dest,'PODFLOW-gallery.json'),JSON.stringify({schema:1,images}))
    }
  }
  const list=()=>run(root,['info','--space','main','--spu',spu]).jobs
  return {req,root,provider,list,log,out}
}
test('四张逐张回传，同一白模，每张有独立提示词、任务、图片与 CSV',async t=>{
  const {req,root,provider,list,log}=setup(t)
  const j=await executeBatch(root,req,provider)
  assert.equal(j.status,'done',j.note)
  assert.equal(j.variant,'4/4')
  assert.equal(list().length,4)
  assert.equal(new Set(log).size,4)
  for(const {id,images} of list()){
    const task=run(root,['show',id])
    assert.equal(task.batch,req.id)
    assert.equal(images.length,1)
    const i=Number(task.variant.split('/')[0])
    assert.equal(task.prompt,log[i-1])
    const csv=fs.readFileSync(path.join(root,'03_出图任务',images[0]+'.csv'),'utf8')
    assert.ok(csv.includes('A00'+i)&&csv.includes(task.prompt))
  }
})
test('旧工作区批次遇到相同文件即退回，停止后续任务',async t=>{
  const {req,root,provider,list,log,out}=setup(t,true)
  const execute=provider.execute
  let first
  provider.execute=async call=>{
    const response=await execute(call)
    first??=fs.readFileSync(out)
    fs.writeFileSync(out,first)
    return response
  }
  const j=await executeBatch(root,req,provider)
  assert.equal(j.status,'failed',j.note)
  assert.equal(j.duplicate,'PODFLOW-AI-check')
  assert.equal(log.length,2)
  assert.equal(list().length,2)
  assert.equal(fs.existsSync(path.join(root,'.podflow')),false)
})
test('异常数量、白模多张均在调用前拦截，生成失败后不继续扣额度',async t=>{
  const {req,root,provider,list}=setup(t)
  let calls=0
  provider.execute=async()=>{calls++;throw Error('测试中断')}
  for(const data of [{quantity:101},{quantity:0},{stage:'blank'},{stage:'plan'}])
    await assert.rejects(executeBatch(root,{...req,...data},provider))
  assert.equal(calls,0)
  const j=await executeBatch(root,{...req,quantity:8},provider)
  assert.equal(j.status,'failed')
  assert.equal(calls,1)
  assert.equal(list().length,1)
})
test('两张图片缺少直链与两个相同直链分开报告',()=>{
  const p={title:'Pacific',price:'20',rights:true,colors:'RED=Red',sizes:'S',exclude:[],
    media:['A001','A002'].map(id=>({id,ok:true,role:'主图',color:'RED',url:'',alt:'Pacific'}))}
  const problems=()=>pod.issues({refs:[]},p)
  assert.ok(problems().some(s=>s.includes('公网 HTTPS')))
  assert.ok(!problems().includes('展示图链接重复'))
  p.media.forEach(m=>m.url='https://cdn.shopify.com/s/files/1/a.webp')
  assert.ok(problems().includes('展示图链接重复'))
})

const {choose,argumentsFor}=require('../tools/speed.cjs')
const {command}=require('../tools/providers.cjs')
const fast={model:'gpt-6.3-astra',speed:'fast'}
test('Codex 仅请求账号列出的图像模型和可用速度，不修改用户配置',()=>{
  const m={model:fast.model,inputModalities:['text','image'],serviceTiers:[{id:'priority'}]}
  assert.equal(choose([{...m,hidden:true},{...m,inputModalities:['text']},{...m,serviceTiers:[]}]),null)
  assert.deepEqual(choose([m]),fast)
  assert.equal(choose([{...m,additionalSpeedTiers:['fast','ultrafast']}]).speed,'ultrafast')
  assert.throws(()=>argumentsFor({model:'--foo',speed:'fast'}))
  assert.throws(()=>command('claude','plan',[],fast))
  assert.throws(()=>command('codex','plan',[],fast))
  const args=command('codex','design',['base.png'],fast)
  assert.equal(args[args.indexOf('--model')+1],fast.model)
  assert.ok(args.includes('service_tier="fast"')&&args.includes('--ignore-user-config'))
  assert.ok(!command('codex','design',[]).includes('--model'))
})
test('未确认、权限变更或档位失效均不执行，确认后整批携带参数与内置指令',async t=>{
  const {req,root,provider,list,log}=setup(t)
  let probes=0
  const request={...req,...fast,quantity:2,fastConfirmed:true}
  provider.fastest=async()=>fast
  await assert.rejects(executeBatch(root,{...request,fastConfirmed:false},provider),/额度消耗/)
  await assert.rejects(executeBatch(root,{...request,model:'gpt-6.2-astra'},provider),/可用模型/)
  provider.fastest=async()=>null
  await assert.rejects(executeBatch(root,request,provider))
  assert.equal(log.length,0)
  provider.fastest=async()=>{probes++;return fast}
  const execute=provider.execute
  provider.execute=async call=>{
    assert.deepEqual(call.profile,fast)
    assert.ok(call.input.includes('PODFLOW 制图任务')&&call.input.includes('同批设计不重复'))
    return execute(call)
  }
  assert.equal((await executeBatch(root,request,provider)).status,'done')
  assert.equal(probes,1)
  assert.equal(list().length,2)
  for(const job of list()){
    const record=run(root,['show',job.id])
    assert.equal(record.model,fast.model)
    assert.equal(record.speed,'fast')
  }
})
test('40 张审核图分成 40 个新 SPU，保留原商品且不带出链接、授权及价格',()=>{
  const b={id:'B001',ok:true},r={id:'PODFLOW-001',blanks:[b]}
  const db={space:'main',refs:[r],products:[]}
  const p=pod.newProduct(db,r,'海岸','白模',null)
  Object.assign(p,{title:'Pacific',sizes:'S,M,L',colors:'BL=Blue',price:'25',rights:true,media:[{job:'other'}]})
  db.products.push(p)
  const entries=batch.plans('海岸',40).map(v=>({file:{name:'fixture'},job:{id:'j'+v.index,variant:v.index+'/40',source:r.id+'-'+b.id,space:'main',spu:p.id,batch:'b',stage:'design',status:'done',prompt:v.prompt,brief:'海岸'}}))
  const drafts=pod.seriesDrafts(db,r,b,entries,p)
  assert.equal(db.products.length,1)
  assert.equal(new Set(drafts.map(d=>d.id)).size,40)
  assert.equal(new Set(drafts.flatMap(d=>pod.variants(d).map(v=>v.sku))).size,120)
  for(const d of drafts){
    assert.equal(d.media.length,1)
    assert.ok(d.media[0].exact&&!d.rights&&!d.price&&!d.media[0].url)
    assert.equal(d.bid,b.id)
  }
  assert.throws(()=>pod.seriesDrafts(db,r,b,[entries[0],entries[0]],p))
  entries[0].job.space='other'
  assert.throws(()=>pod.seriesDrafts(db,r,b,entries,p))
  db.products.push(...drafts)
  assert.throws(()=>pod.seriesDrafts(db,r,b,[entries[1]],p))
})
test('仅按本次出图耗时预估余量，不混入其他任务或误报已停止批次',()=>{
  const job={batch:'series',space:'main',spu:'PODFLOW-001-D001',source:'PODFLOW-001-B001',variant:'2/40',status:'running'}
  const first={...job,variant:'1/40',status:'done',attempt:'2026-12-01T12:00:00Z',updated:'2026-12-01T12:01:20Z'}
  assert.match(batch.progress(job,[first,job,{...first,batch:'other'}]),/1 \/ 40 张 · 平均 80 秒\/张 · 剩余约 52 分钟/)
  assert.match(batch.progress(job,[first,{...job,status:'blocked'}]),/已停止/)
})
