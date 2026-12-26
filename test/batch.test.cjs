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
  for(const v of [null,0,1.2,301,-1,'','1e3','2.','2,3'])assert.throws(()=>batch.quantity(v))
  for(const n of [1,2,4,8,5,100,300]){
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
  for(const data of [{quantity:301},{quantity:0},{stage:'blank'},{stage:'plan'}])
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

// PODFLOW · Maxwell · deterministic local sessions. Complete out of order, never call an external service.
const pool=require('../tools/queue.cjs')
function simulation(t,{total=100,workers=8,width=4}={}){
  const f=setup(t),{provider,root,req,log}=f
  const stats={open:0,peak:0,groups:[],threads:0,parallel:0,refresh:0,locked:false,finished:[]}
  const wait=ms=>new Promise(r=>setTimeout(r,ms))
  Object.assign(req,{quantity:total,workers,width,sessionConfirmed:true,parallelConfirmed:true})
  provider.capacity=()=>workers
  provider.session=async({onThread,submit,group})=>{
    const id=crypto.randomUUID()
    stats.groups.push([id,group])
    stats.parallel=Math.max(stats.parallel,++stats.threads)
    onThread(id)
    try{await submit(id)}finally{stats.threads--}
  }
  provider.execute=async call=>{
    const index=Number(call.input.match(/第 (\d+) \/ /)[1])
    log.push(index)
    stats.peak=Math.max(stats.peak,++stats.open)
    try{
      if(f.before)await f.before(index,call)
      await wait(index%4===1?35:3)
      const thread=crypto.randomUUID()
      const bytes=Buffer.concat([fs.readFileSync(call.files[0]),Buffer.from('fixture-'+(f.duplicate||index))])
      fs.writeFileSync(path.join(root,thread),bytes)
      stats.finished.push(index)
      return {thread,result:'fixture-'+index}
    }finally{stats.open--}
  }
  provider.generatedFile=id=>path.join(root,id)
  const refresh=provider.refreshList
  provider.refreshList=async base=>{
    assert.equal(stats.locked,false)
    stats.locked=true
    stats.refresh++
    try{await wait(2);refresh(base)}finally{stats.locked=false}
  }
  const queue=()=>JSON.parse(fs.readFileSync(path.join(root,'.podflow','runs',req.id,'queue.json')))
  const control=op=>executeBatch(root,{op,id:req.id,round:queue().round},provider)
  const resume=()=>({...req,op:'continueBatch',round:queue().round,resumeConfirmed:true,remaining:total-log.length,
    workers:Math.min(workers,total-log.length),width:Math.min(width,total-log.length)})
  return Object.assign(f,{stats,queue,control,resume})
}
test('100 张分成 25 个主会话，每组 4 个并发任务，乱序返回仍能核对 100 份 CSV 与主会话',async t=>{
  const {req,root,provider,stats,list,log,queue}=simulation(t)
  assert.equal((await executeBatch(root,req,provider)).status,'done')
  const jobs=list()
  assert.equal(jobs.length,100)
  assert.equal(stats.groups.length,25)
  assert.equal(new Set(stats.groups.map(a=>a[0])).size,25)
  assert.ok(stats.groups.every(a=>a[1].length===4))
  assert.equal(stats.peak,8)
  assert.equal(stats.parallel,2)
  assert.equal(stats.open,0)
  assert.equal(new Set(log).size,100)
  assert.notDeepEqual(log,stats.finished)
  assert.ok(stats.refresh<=100)
  assert.equal(queue().state,'finished')
  const actual=[]
  for(const j of jobs){
    const task=run(root,['show',j.id])
    actual.push(task)
    const n=parseInt(task.variant)
    assert.equal(task.session,stats.groups[Math.floor((n-1)/4)][0])
    assert.ok(task.prompt.includes('第 '+n+' / 100 张'))
    assert.equal(task.result,'fixture-'+n)
    const [image]=task.images
    assert.ok(fs.readFileSync(path.join(root,'04_成图','Agent',image+'.png')).toString().endsWith('fixture-'+n))
    assert.ok(fs.readFileSync(path.join(root,'03_出图任务',image+'.csv'),'utf8').includes(task.prompt))
    if(task.id===req.id)task.queue=queue()
  }
  actual.push({...actual[0],spu:'other'})
  const s=batch.summary(actual[0],actual)
  assert.equal(s.done,100)
  assert.equal(s.pending+s.failed+s.running,0)
  await assert.rejects(executeBatch(root,req,provider),/重复提交/)
  assert.equal(log.length,100)
})
test('并发必须用户确认，容量上限、末组和旧客户端行为均受控',async t=>{
  const {req,root,provider,log}=simulation(t)
  for(const change of [{width:9},{workers:0},{workers:101},{workers:1.5},{parallelConfirmed:false},{sessionConfirmed:false},{provider:'claude'}])
    await assert.rejects(executeBatch(root,{...req,...change},provider))
  assert.equal(log.length,0)
  assert.equal(pool.capacity(1,0),1)
  assert.equal(pool.capacity(128,256*2**30),128)
  assert.equal(pool.capacity(32,6*2**30),8)
  assert.equal(batch.distribution(100,'sessions',4,0,128).parallel,25)
  assert.equal(batch.distribution(100,'sessions',4,0,8).workers,8)
  assert.equal(batch.distribution(2,'sessions',4,0,8).width,2)
  assert.equal(batch.distribution(100,'pool',4,2,8).workers,2)
  assert.equal(batch.groups(batch.plans('海洋',19),4).at(-1).length,3)
  assert.equal(batch.groups(batch.plans('海洋',300),4).length,75)
})
test('暂停后让已发任务收尾，确认续跑只交付未派发序号，拒绝错版、误点与过期请求',async t=>{
  const f=simulation(t,{total:13,workers:4,width:4})
  const {req,root,provider,log,control,queue,resume,list}=f
  f.before=async index=>{
    if(index===4){
      await assert.rejects(executeBatch(root,req,provider),/已有 Agent/)
      await control('pause')
    }
  }
  await executeBatch(root,req,provider)
  assert.equal(queue().state,'paused')
  assert.equal(log.length,4)
  assert.ok(list().every(x=>x.status==='done'))
  const again=resume()
  for(const change of [{resumeConfirmed:false},{remaining:3},{quantity:10},{art:req.input},{source:'PODFLOW-001-B002'}])
    await assert.rejects(executeBatch(root,{...again,...change},provider))
  assert.equal(log.length,4)
  await executeBatch(root,again,provider)
  await assert.rejects(executeBatch(root,again,provider),/重复提交/)
  assert.equal(queue().state,'finished')
  assert.equal(log.length,13)
  assert.equal(new Set(log).size,13)
  assert.equal(list().length,13)
  assert.equal(queue().sessions,3)
})
test('停止会通知所有运行中任务，不补位，续跑跳过已提交的失败编号',async t=>{
  const f=simulation(t,{total:8,workers:3,width:0})
  const {req,root,provider,log,queue,control,resume,list}=f
  f.before=async index=>{if(index===3)await control('stop')}
  await executeBatch(root,req,provider)
  assert.equal(queue().state,'stopped')
  assert.equal(log.length,3)
  assert.ok(list().every(j=>j.status==='failed'))
  const again=resume()
  await executeBatch(root,again,provider)
  assert.deepEqual(log,[1,2,3,4,5,6,7,8])
  assert.equal(list().filter(j=>j.status==='done').length,5)
})
test('限流报错停止派发，在途成功结果仍登记，续跑可降低并发',async t=>{
  const f=simulation(t,{total:7,workers:3,width:0})
  const {req,root,provider,log,queue,resume,list}=f
  f.before=async i=>{if(i===3)throw Error('服务暂时受限')}
  await executeBatch(root,req,provider)
  assert.equal(queue().state,'failed')
  assert.equal(log.length,3)
  assert.equal(list().filter(j=>j.status==='done').length,2)
  await executeBatch(root,{...resume(),workers:1},provider)
  assert.equal(queue().workers,1)
  assert.equal(list().filter(j=>j.status==='done').length,6)
  assert.equal(log.length,7)
})
test('多条并发返回同一图片只保留一个合格项，跨轮次仍能识别重复',async t=>{
  const f=simulation(t,{total:8,workers:4,width:0})
  f.duplicate='same'
  const {req,root,provider,log,list,resume}=f
  await executeBatch(root,req,provider)
  assert.equal(list().filter(j=>j.status==='done').length,1)
  const start=log.length
  await executeBatch(root,{...resume(),workers:1},provider)
  assert.equal(log.length,start+1)
  assert.equal(list().filter(j=>j.status==='done').length,1)
  assert.equal(list().filter(j=>j.duplicate).length,log.length-1)
})
test('清单写入失败后可以重新登记已有图片，无额外制图',async t=>{
  const f=simulation(t,{total:5,workers:2,width:0})
  const {req,root,provider,log,list}=f
  const refresh=provider.refreshList
  provider.refreshList=async()=>{throw Error('清单受阻')}
  await executeBatch(root,req,provider)
  assert.equal(log.length,2)
  assert.ok(list().every(j=>j.status==='blocked'))
  provider.refreshList=refresh
  for(const j of list())await executeBatch(root,{op:'recover',id:j.id},provider)
  assert.ok(list().every(j=>j.status==='done'&&j.images.length===1))
  assert.equal(log.length,2)
})

test('模拟高容量设备单轮并行 25 个主会话、100 个制图任务，不超过确认数',async t=>{
  const {req,root,provider,stats,log,list}=simulation(t,{workers:100})
  await executeBatch(root,req,provider)
  assert.equal(stats.parallel,25)
  assert.equal(stats.peak,100)
  assert.equal(new Set(log).size,100)
  assert.ok(list().every(j=>j.status==='done'))
})
test('主会话没派出任何任务时保留整批，改成直跑后可以继续原序号',async t=>{
  const f=simulation(t,{total:5,workers:4,width:4})
  const {root,provider,req,queue,resume,log}=f
  provider.session=async()=>{throw Error('分组不可用')}
  await assert.rejects(executeBatch(root,req,provider),/分组不可用/)
  assert.equal(log.length,0)
  assert.equal(queue().state,'failed')
  await executeBatch(root,{...resume(),width:0},provider)
  assert.deepEqual(log,[1,2,3,4,5])
})

test('派发前检查构图差异，不能只靠修改序号或排除项冒充新稿',()=>{
  const plans=batch.plans('同一球场',100)
  assert.equal(batch.preflight(plans).length,100)
  const copy={...plans[1],prompt:plans[0].prompt.replace('第 1 /','第 2 /')+'\n请避开此前已安排的构图与细节组合，尤其是 任意。'}
  assert.throws(()=>batch.preflight([plans[0],copy,...plans.slice(2)]),/指令重复/)
  assert.throws(()=>batch.preflight(plans.slice(1)),/错位/)
  assert.match(batch.promptFor({stage:'design',brief:plans[99].prompt},true),/缝合腋窝/)
})
test('100 张先出四张并等待审图，取消或未核对不会发出余下 96 张',async t=>{
  const {root,provider,req,log,queue,list,resume}=simulation(t)
  await executeBatch(root,{...req,pilot:4},provider)
  assert.equal(queue().state,'review')
  assert.equal(queue().sessions,1)
  assert.equal(queue().budget,8)
  assert.equal(queue().workers,4)
  assert.deepEqual(batch.resumeSetup(queue(),96),{mode:'sessions',per:4,limit:'2'})
  assert.deepEqual(batch.resumeSetup({width:0,workers:2},67),{mode:'pool',per:4,limit:'2'})
  assert.deepEqual(batch.resumeSetup({width:4,budget:4},3),{mode:'sessions',per:3,limit:'1'})
  assert.equal(queue().review,true)
  assert.equal(list().length,4)
  const next=resume()
  assert.equal(next.remaining,96)
  await assert.rejects(executeBatch(root,next,provider),/核对首组/)
  assert.equal(log.length,4)
  await executeBatch(root,{...next,reviewConfirmed:true},provider)
  assert.equal(queue().sessions,24)
  assert.equal(queue().state,'finished')
  assert.equal(log.length,100)
  assert.equal(new Set(log).size,100)
})
test('主会话出图前失败时仍保留首组限制，不能无确认放行全批',async t=>{
  const f=simulation(t,{total:12,workers:4,width:4})
  const {provider,root,req,log,queue,resume}=f
  provider.session=async()=>{throw Error('会话未就绪')}
  await assert.rejects(executeBatch(root,{...req,pilot:4},provider))
  const again={...resume(),width:0}
  await assert.rejects(executeBatch(root,again,provider),/首组审图/)
  assert.equal(log.length,0)
  await executeBatch(root,{...again,pilot:4},provider)
  assert.equal(log.length,4)
  assert.equal(queue().review,true)
})
const quality=require('../tools/quality.cjs')
const frame=(n,w=900,h=1200)=>({w,h,sketch:Buffer.alloc(24*24*3,n).toString('base64')})
test('相近画面、画幅拉伸、与原图近似均提示，颜色明显变化不误退',()=>{
  const prior=new Map([['test',frame(100).sketch]])
  const check=image=>quality.assess({image,reference:frame(15)},prior)
  assert.match(check(frame(101)),/疑似/)
  assert.match(check(frame(121,1200,900)),/拉伸/)
  assert.match(check(frame(16)),/底图过于接近/)
  assert.equal(check(frame(220,1800,2400)),'')
  assert.throws(()=>check({w:900,h:1200,sketch:'AAA'}),/采样不完整/)
})
test('文件不同但视觉相似时暂停，保留候选与警示 CSV，续跑沿用前一轮样本',async t=>{
  const {provider,root,req,queue,resume,log,list}=simulation(t,{total:6,workers:1,width:0})
  provider.inspect=async()=>({image:frame(140+log.length%2),reference:frame(20)})
  await executeBatch(root,req,provider)
  assert.equal(log.length,2)
  assert.equal(queue().state,'review')
  const job=run(root,['show',list().find(j=>j.variant==='2/6').id])
  assert.match(job.warning,/疑似/)
  assert.match(fs.readFileSync(path.join(root,'03_出图任务',job.images[0]+'.csv'),'utf8'),/异常，待复核/)
  await assert.rejects(executeBatch(root,resume(),provider))
  await executeBatch(root,{...resume(),reviewConfirmed:true},provider)
  assert.equal(log.length,3)
  assert.equal(queue().review,true)
})
test('卡死且不响应停止的执行器会超时，迟到的结果与事件不能恢复旧任务',async t=>{
  const {root,provider,req,queue,resume,log,list}=simulation(t,{total:3,workers:1,width:0})
  let late,aborted=false
  const execute=provider.execute
  provider.testDeadlineMs=60
  provider.execute=async args=>{
    log.push(1)
    args.signal.addEventListener('abort',()=>{aborted=true})
    return new Promise(resolve=>{late=()=>{args.onEvent({started:true});resolve({result:'late',thread:'late'})}})
  }
  await executeBatch(root,req,provider)
  assert.ok(aborted)
  assert.equal(log.length,1)
  assert.equal(queue().state,'failed')
  assert.match(queue().note,/超时/)
  late()
  await new Promise(r=>setImmediate(r))
  assert.equal(list()[0].status,'failed')
  assert.equal(list()[0].images.length,0)
  delete provider.testDeadlineMs
  provider.execute=execute
  await executeBatch(root,resume(),provider)
  assert.deepEqual(log,[1,2,3])
  assert.equal(list().filter(j=>j.status==='done').length,2)
})
test('执行器原样退回白模时判为失败，不能重复登记空白结果',async t=>{
  const {req,root,provider,list,log}=setup(t)
  provider.execute=async call=>{
    log.push(call.input)
    return {thread:call.files[0],result:'ok'}
  }
  provider.generatedFile=file=>file
  const job=await executeBatch(root,req,provider)
  assert.equal(job.status,'failed')
  assert.match(job.note,/与输入完全相同/)
  assert.equal(list().length,1)
  await assert.rejects(executeBatch(root,{op:'recover',id:req.id},provider),/只允许恢复/)
  assert.equal(log.length,1)
})

const vision=require('../tools/vision.cjs')
function withVision(f,inspect){
  const exec=f.provider.execute
  Object.assign(f.req,{vision:true,visionConfirmed:true})
  f.provider.execute=async args=>{
    if(args.kind!=='vision')return exec(args)
    const schema=JSON.parse(fs.readFileSync(path.join(args.cwd,'review.schema.json'),'utf8'))
    const rows=Object.fromEntries(schema.required.map(id=>[id,{visible:'主图 '+id,fix:'无需修改',
      ...Object.fromEntries(Object.keys(vision.criteria).map(k=>[k,{grade:'ok',evidence:'检查 '+id}]))}]))
    inspect(args,rows)
    return {thread:crypto.randomUUID(),result:JSON.stringify(rows)}
  }
  return f
}
test('独立视觉审核绑定白模和实际候选，乱序返回按序号核对，疑似粘连暂停后续派发',async t=>{
  let count=0
  const f=withVision(simulation(t,{total:8,workers:4,width:4}),(args,rows)=>{
    count++
    assert.equal(args.files.length,5)
    assert.deepEqual(fs.readFileSync(args.files[0]),Buffer.from(f.req.input.split(',')[1],'base64'))
    for(let i=1;i<=4;i++)assert.ok(fs.readFileSync(args.files[i]).toString().endsWith('fixture-'+i))
    rows.v003.sleeves={grade:'reject',evidence:'右侧腋下印花连到前片'}
  })
  const {root,req,provider,log,list,queue,resume}=f
  await assert.rejects(executeBatch(root,{...req,visionConfirmed:false},provider),/独立视觉审核/)
  await executeBatch(root,req,provider)
  assert.equal(count,1)
  assert.equal(queue().review,true)
  assert.equal(queue().state,'review')
  assert.equal(log.length,4)
  for(const row of list()){
    const j=run(root,['show',row.id])
    assert.notEqual(j.drawThread,j.reviewThread)
    assert.equal(j.vision,row.variant==='3/8'?'reject':'ok')
    assert.match(j.report,new RegExp('主图 v00'+parseInt(row.variant)))
    assert.ok(fs.readFileSync(path.join(root,'03_出图任务',j.images[0]+'.csv'),'utf8').includes(j.report))
  }
  await assert.rejects(executeBatch(root,resume(),provider),/核对首组/)
})
test('独立视觉审核无效时不放行，不自动生图或重试',async t=>{
  const {root,req,provider,log,list,queue}=withVision(simulation(t,{total:6,workers:4,width:0}),(_args,rows)=>delete rows.v004)
  await executeBatch(root,req,provider)
  assert.equal(queue().review,true)
  assert.equal(log.length,4)
  for(const {id} of list()){
    const job=run(root,['show',id])
    assert.equal(job.status,'done')
    assert.equal(job.vision,'error')
    assert.ok(job.images.length===1)
  }
  const args=require('../tools/providers.cjs').command('codex','vision',['blank.png','proof.png'])
  assert.ok(args.includes('--output-schema')&&args.includes('image_generation')&&args.includes('--no-subagents'))
  assert.deepEqual(args.slice(1,5),['-i','blank.png','-i','proof.png'])
})
