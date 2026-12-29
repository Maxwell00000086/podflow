// PODFLOW · Maxwell · MIT · a desktop click starts one bounded step. No scheduled retries.
'use strict'
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),crypto=require('node:crypto'),cp=require('node:child_process')
const {run,check,validId,filesAt,verified}=require('./agent.cjs')
const system=require('./providers.cjs'),vision=require('./vision.cjs'),browser=require('./web-draw.cjs')
const sha=b=>crypto.createHash('sha256').update(b).digest('hex')
const batch=require('../src/batch.js'),quality=require('./quality.cjs')
const pool=require('./queue.cjs'),guard=Symbol('PODFLOW batch lock')
const here=require('./runtime.cjs').root
function location(root,...parts){return filesAt(root,[require('./agent.cjs').store(root),...parts])}
function mark(root,id){return location(root,'jobs',validId(id)+'.stop')}
function format(bytes){
  if(bytes.subarray(0,8).toString('hex')==='89504e470d0a1a0a')return 'png'
  if(bytes.subarray(0,3).toString('hex')==='ffd8ff')return 'jpg'
  if(bytes.subarray(0,4).toString()==='RIFF'&&bytes.subarray(8,12).toString()==='WEBP')return 'webp'
  throw Error('图片格式无效。')
}
function inputFile(data,dir,name){
  check(typeof data==='string'&&/^data:image\/(png|jpeg|webp);base64,/.test(data)&&data.length<36*1024*1024,'附件不正确')
  const bytes=Buffer.from(data.slice(data.indexOf(',')+1),'base64')
  check(bytes.length>12&&bytes.length<=25*1024*1024,'单张附件须小于等于 25 MB')
  const file=path.join(dir,name+'.'+format(bytes))
  fs.writeFileSync(file,bytes,{flag:'wx'})
  return file
}
const {promptFor}=batch
const panels=require('./panel-map.cjs')
function recordPlate(root,job,started){
  const id='PODFLOW-PRINT-'+validId(job.id),file=location(root,'runs',job.id,'plate.bin')
  const data=fs.readFileSync(file),ext=format(data)
  check(id===job.printId&&sha(data)===job.printHash&&ext!=='webp','印花文件不匹配，已停止登记。')
  const rel='04_成图/Agent/'+id+'.'+ext
  const record=candidateCSV(job,id,rel,started,true)
  writeOnce(filesAt(root,rel.split('/')),data)
  writeOnce(filesAt(root,['03_出图任务',id+'.csv']),record)
}
function generatedFile(thread,since,home=process.env.CODEX_HOME||path.join(os.homedir(),'.codex')){
  check(/^[a-f0-9-]{32,40}$/i.test(thread),'服务未返回有效会话编号。')
  const folder=filesAt(home,['generated_images',thread])
  const items=fs.existsSync(folder)?fs.readdirSync(folder).filter(f=>/\.(png|jpg|jpeg)$/i.test(f)).map(f=>filesAt(folder,[f])).filter(f=>{
    const stat=fs.statSync(f)
    return stat.isFile()&&stat.size<=25*1024*1024&&stat.mtimeMs>=since-2000
  }):[]
  check(items.length===1,'未在本次会话找到唯一新图，未自动重试。请先检查 Codex 的本地生成记录。')
  return items[0]
}
const csv=rows=>'\uFEFF'+rows.map(row=>row.map(v=>'"'+String(v??'').replaceAll('"','""')+'"').join(',')).join('\r\n')+'\r\n'
function writeOnce(file,data){
  if(fs.existsSync(file)){check(sha(fs.readFileSync(file))===sha(data),'同编号文件内容不同，已保留原件。');return}
  fs.writeFileSync(file,data,{flag:'wx'})
}
function candidateCSV(job,id,rel,started,plate=false){
  const rows=[['图片编号','商品型号','用途','版本','技能','提示词','参考图','生成工具','生成时间','目标比例','图片路径','审核状态','评审意见'],
    [id,job.spu||job.source.split('-').slice(0,2).join('-'),job.stage==='blank'?'底图候选':'主题候选',job.variant?'A'+job.variant.split('/')[0].padStart(3,'0'):'A001','PODFLOW Agent',job.prompt,job.source,job.speed?'Codex CLI · 请求 '+job.model+' / '+job.speed:'Codex CLI',started,'沿用原图',rel,job.duplicate?'同批重复，已退回':job.warning?'异常，待复核':'候选，待审核',job.duplicate?'重复文件 '+job.duplicate:job.warning||'已记录发送给 Codex 的实际指令，未核实图像工具内部改写。']]

  if(job.provider==='web'){
    rows[1][7]='ChatGPT 网页'
    if(!job.duplicate&&!job.warning)rows[1][12]='本次网页任务的实际指令。下载后已隔离核对。'
  }
  if(job.parent&&job.artHash)rows[1][6]+=' + 参考样品 '+job.parent+' · SHA256 '+job.artHash
  if(job.mapping){
    const r=rows[1]
    r[2]=plate?'平面印花':'分片映射候选'
    r[4]=plate?'PODFLOW · 印花原画':'PODFLOW · 通用衣片映射'
    if(plate){
      r[6]=job.mapping==='local'?'用户提供的平面印花':'主题要求'+(job.artHash?' · 参考图 SHA256 '+job.artHash:'')+(job.parent?' · 来源 '+job.parent:'')
      if(job.mapping==='local')r[7]='本地导入'
      r[9]='印花原幅'; r[11]='映射素材';r[12]='印花文件 SHA256 '+job.printHash
    }else{
      r[6]=job.source+' + '+job.printId
      r[7]='PODFLOW · Maxwell · 本地映射'
      r[5]='映射参数 '+job.geometry+'。印花记录 '+job.printId+'。原坐标采样，按领口、衣身和左右袖独立贴合。'+(job.shape&&JSON.parse(job.shape).layers?.zones?.length?'已应用前景保护和衣片分层，请复核遮挡交界。':'')
      r[12]=job.warning||'已保留白模原始画幅，请核对衣片分区。'
    }
  }
  if(!plate&&job.vision&&!job.duplicate){
    rows[1][11]=job.warning?'异常，待复核':vision.labels[job.vision]+(job.vision==='ok'?'，待人工确认':'')
    rows[1][12]=[job.warning,'独立视觉审核 · '+vision.labels[job.vision],job.report].filter(Boolean).join('\n')
  }
  return csv(rows)
}
function prepare(root,job,file,started){
  const bytes=fs.readFileSync(file),ext=format(bytes)
  check(['png','jpg'].includes(ext)&&bytes.length<=25*1024*1024,'返回的图片不适合自动登记。')
  check(sha(bytes)!==job.sourceHash,'返回内容与输入完全相同，未登记为新图。')
  const id='PODFLOW-AI-'+validId(job.id), rel='04_成图/Agent/'+id+'.'+ext
  for(const d of [['04_成图','Agent'],['03_出图任务']])fs.mkdirSync(filesAt(root,d),{recursive:true})
  const dest=filesAt(root,rel.split('/')),sheet=filesAt(root,['03_出图任务',id+'.csv'])
  if(job.mapping)recordPlate(root,job,started)
  writeOnce(dest,bytes)
  writeOnce(sheet,candidateCSV(job,id,rel,started))
  return id
}
async function register(root,job,file,started,refresh=refreshList){
  const id=prepare(root,job,file,started)
  await refresh(root)
  verified(root,id)
  return id
}
function refreshList(root){
  const bin=system.find('pwsh')
  check(bin,'未找到 PowerShell 7。')
  return new Promise((resolve,reject)=>{
    cp.execFile(bin.exe,['-NoProfile','-NonInteractive','-File',path.join(root,'工具','刷新图片清单.ps1')],{cwd:root,windowsHide:true,timeout:180000},
      e=>e?reject(Error('候选文件与记录已保存，图片清单刷新未通过。请核对后点击重新登记，无需再次出图。')):resolve())
  })
}
function exclusive(root,id){
  require('./runtime.cjs').idle(root)
  const folder=location(root,'runs')
  fs.mkdirSync(folder,{recursive:true})
  const lock=location(root,'runs','active.lock')
  if(fs.existsSync(lock)){
    const held=JSON.parse(fs.readFileSync(lock,'utf8'))
    let alive=true
    try{process.kill(held.pid,0)}catch(e){if(e.code==='ESRCH')alive=false}
    check(!alive,'已有 Agent 在运行。请等待完成或先停止它。')
    fs.unlinkSync(lock)
  }
  fs.writeFileSync(lock,JSON.stringify({id,pid:process.pid}),{flag:'wx'})
  return ()=>fs.unlinkSync(lock)
}
function safeMessage(e){return e.code?'工作目录或文件不可用，请检查权限和依赖。':String(e.message||'任务失败').slice(0,390)}
function saveCandidate(root,id,file){
  const folder=location(root,'runs',validId(id))
  fs.mkdirSync(folder,{recursive:true})
  const dest=location(root,'runs',id,'candidate.bin')
  writeOnce(dest,fs.readFileSync(file))
  return dest
}
// PODFLOW · Maxwell · Each candidate owns its own input, job ID, record and approval.
function nextJob(root,source,id){
  const {space,spu,context,title,color,brief}=source
  const key=spu||context||'inbox'
  check(/^(main|[0-9a-f-]{36})$/.test(space)&&/^(inbox|(?:PODFLOW|MX)-\d+(-D\d+)?)$/.test(key),'批次缺少工作区或商品。')
  const index=location(root,'flows',space,key)
  fs.mkdirSync(index,{recursive:true})
  const now=new Date().toISOString()
  const j={id,schema:1,batch:source.id,space,spu,context,title,color,brief,status:'queued',agent:'',done:0,total:1,created:now,updated:now,images:[],history:[]}
  const target=location(root,'jobs',validId(id)+'.json')
  fs.writeFileSync(target,JSON.stringify(j),{flag:'wx'})
  fs.writeFileSync(filesAt(index,[id+'.job']),'',{flag:'wx'})
}
function queueFile(root,id){return location(root,'runs',validId(id),'queue.json')}
function control(root,id,round,kind){return location(root,'runs',validId(id),validId(round)+'.'+kind)}
function readQueue(root,id){
  const file=queueFile(root,id)
  if(!fs.existsSync(file))return null
  const q=JSON.parse(fs.readFileSync(file,'utf8'))
  check(q.id===id&&q.schema===1&&validId(q.round),'批次记录无效。')
  return q
}
function saveQueue(root,q){
  const target=queueFile(root,q.id)
  fs.mkdirSync(path.dirname(target),{recursive:true})
  const tmp=target+'.'+crypto.randomUUID()+'.tmp'
  fs.writeFileSync(tmp,JSON.stringify(q),{flag:'wx'})
  fs.renameSync(tmp,target)
}
function controlJob(root,req){
  const j=run(root,['show',validId(req.id)]),id=j.batch||j.id
  const q=readQueue(root,id)
  if(!q){
    check(req.op==='stop'&&j.status==='running'&&j.provider,'当前没有可停止的自动任务')
    fs.writeFileSync(mark(root,j.id),'stop')
    return
  }
  check(q.state==='running'&&req.round===q.round,'此轮已经结束或已更换，请刷新进度。')
  fs.writeFileSync(control(root,id,q.round,req.op),req.op)
}
function recipe(source,plans,req){
  const hash=data=>{
    check(typeof data==='string'&&/^data:image\/(png|jpeg|webp);base64,/.test(data)&&data.length<36*1024*1024,'请检查底图与图案附件。')
    const bytes=Buffer.from(data.slice(data.indexOf(',')+1),'base64')
    check(bytes.length>12&&bytes.length<=25*1024*1024,'单张附件须小于等于 25 MB')
    format(bytes)
    return sha(bytes)
  }
  const art=req.art?hash(req.art):''
  const key=sha(JSON.stringify([source.space,source.spu,source.context,source.color,req.source,hash(req.input),art,plans.map(v=>v.prompt),...(req.mapping?[req.mapping,panels.version]:[]),...(req.seeds?.length?[req.seeds]:[])]))
  return {key,art}
}
// PODFLOW · Maxwell · resolve exact local references in the active flow before any paid work.
function seriesReferences(root,source,req,resume,seen,sketches){
  const rows=req.seeds
  if(!rows?.length)return []
  check(!req.art&&req.mapping!=='local'&&source.space&&source.context,'请使用已确认的样品与底图，不得另附图案。')
  const scope={...source,source:req.source}
  const baseHash=sha(Buffer.from(req.input.split(',')[1],'base64'))
  const folder=location(root,'flows',source.space,source.spu||source.context)
  const history=[]
  for(const name of fs.readdirSync(folder)){
    if(!/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,62}\.job$/.test(name))continue
    const id=name.slice(0,-4)
    if(id===source.id)continue
    const q=readQueue(root,id)
    if(q?.seeds?.length&&q.source===req.source)history.push({queue:q})
  }
  return rows.map(row=>{
    const id=validId(row.id)
    check(id!==source.id&&fs.existsSync(filesAt(folder,[id+'.job'])),'样品不在当前流程。')
    const j=run(root,['show',id])
    check(batch.eligible(j,scope)&&j.sourceHash===baseHash,'样品已退回、未完成或与当前白模不符。')
    if(!resume)check(row.offset===batch.nextOffset(id,history),'该样品已有更新的生产计划，请刷新后重新选样。')
    const proof=verified(root,j.images[0])
    const art=j.printId?verified(root,'PODFLOW-PRINT-'+id):proof
    check(!j.printId||j.printId===art.id&&j.printHash===art.sha,'平面印花与原记录不符。')
    check(art.sha===row.sha&&art.sha!==baseHash,'参考样品已变化，请重新选样。')
    const file=filesAt(root,art.path.split('/'))
    check(fs.statSync(file).size<=(req.provider==='codex'?25:20)*1024*1024,'样品超过当前渠道的附件上限。')
    seen.set(proof.sha,proof.id)
    if(j.sketch)sketches.set(proof.id,j.sketch)
    return {id,sha:row.sha,file}
  })
}
function referenceInput(ref){
  const bytes=fs.readFileSync(ref.file)
  check(sha(bytes)===ref.sha,'派发前发现样品已变化，未提交本张。')
  return 'data:image/'+format(bytes).replace('jpg','jpeg')+';base64,'+bytes.toString('base64')
}
function remainingPlans(root,source,plans,previous,seen,sketches){
  const pending=[]
  for(const plan of plans){
    const id=plan.index===1?source.id:source.id+plan.suffix
    if(!fs.existsSync(location(root,'jobs',validId(id)+'.json'))){pending.push(plan);continue}
    const j=run(root,['show',id])
    check(j.space===source.space&&j.spu===source.spu&&j.context===source.context&&j.brief===source.brief,'该编号已被其他设计使用。')
    if(j.status==='queued'&&!j.provider){
      check(id===source.id||previous&&j.batch===source.id,'候选编号已占用。')
      pending.push(plan);continue
    }
    check(previous&&j.batch===source.id&&j.variant===plan.index+'/'+plans.length&&j.recipe===previous.recipe,'任务记录不属于本批，请勿重复提交。')
    // A stale coordinator cannot attest to an interrupted model call. Never spend again on that index.
    const file=location(root,'runs',id,'candidate.bin')
    if(j.status==='running'){
      run(root,[fs.existsSync(file)?'block':'fail',id,'--agent',j.agent,'--note','上一轮意外中断，此编号不会自动重发。请核对已有候选。'])
    }
    if(j.status==='done'){
      const item=verified(root,j.images[0])
      seen.set(item.sha.toLowerCase(),item.id)
      if(j.sketch)sketches.set(item.id,j.sketch)
    }else if(fs.existsSync(file)&&!j.duplicate){
      seen.set(sha(fs.readFileSync(file)),'PODFLOW-AI-'+id)
    }
  }
  return pending
}
// PODFLOW · Maxwell · audit only registered candidates from this round. A failed review cannot trigger regeneration.
async function auditGroup(root,q,req,provider,stopped,ready,refresh){
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'PODFLOW-audit-'))
  let base,answer
  try{
    base=inputFile(req.input,dir,'base')
    const digest=sha(fs.readFileSync(base))
    const items=ready.map(({id,index,direction})=>{
      const job=run(root,['show',id])
      check(job.batch===q.id&&job.round===q.round&&job.vision==='pending'&&job.status==='done'&&
        job.sourceHash===digest&&job.variant===index+'/'+q.total,'审核任务与本轮底图或序号不符。')
      const image=verified(root,job.images[0])
      check(image.id==='PODFLOW-AI-'+job.id,'审核图片与任务不符。')
      return {index,direction,job,image,file:filesAt(root,image.path.split('/'))}
    })
    try{
      answer=await vision.review({base,brief:items[0].job.brief,items,provider,stopped})
      check(answer.thread&&items.every(x=>x.job.drawThread!==answer.thread&&x.job.scanThread!==answer.thread),'请使用独立审核会话。')
    }catch(e){
      const report=stopped()?'已停止。保留候选，等待人工核对。':'视觉审核未完成，保留原图。'+(e instanceof SyntaxError?'返回格式无效。':safeMessage(e))
      answer={rows:items.map(()=>({verdict:'error',report})),thread:'',prompt:''}
    }
    const reviewTime=new Date().toISOString()
    const archive={schema:1,round:q.round,source:q.source,sourceHash:digest,reviewTime,thread:answer.thread,prompt:answer.prompt,
      candidates:items.map(({index,image},i)=>({index,id:image.id,sha:image.sha,...answer.rows[i]}))}
    writeOnce(location(root,'runs',q.id,q.round+'-review-'+items[0].index+'.json'),JSON.stringify(archive,null,2)+'\n')
    const flags=[]
    for(const [i,{job,image,index}] of items.entries()){
      check(verified(root,image.id).sha===image.sha,'审核期间文件改变，请重新核对。')
      const {verdict,report}=answer.rows[i]
      const sheet=filesAt(root,['03_出图任务',image.id+'.csv'])
      const original=candidateCSV(job,image.id,image.path,job.attempt)
      check(fs.readFileSync(sheet,'utf8')===original,'候选 CSV 已变更，保留手工记录与独立审核报告。')
      const note='视觉审核 · '+vision.labels[verdict]+(job.warning?' · '+job.warning:verdict==='ok'?'，请人工确认后选用。':'，请查看报告。')
      const record={imageId:image.id,vision:verdict,report,reviewThread:answer.thread,reviewTime}
      const tmp=sheet+'.'+crypto.randomUUID()+'.tmp'
      fs.writeFileSync(tmp,candidateCSV({...job,...record},image.id,image.path,job.attempt),{flag:'wx'})
      fs.renameSync(tmp,sheet)
      run(root,['audit',job.id,'--agent',job.agent,'--note',note],record)
      if(verdict!=='ok')flags.push(index)
    }
    await refresh(root)
    for(const {image} of items)verified(root,image.id)
    return flags
  }finally{
    if(base&&fs.existsSync(base))fs.unlinkSync(base)
    if(!fs.readdirSync(dir).length)fs.rmdirSync(dir)
  }
}
async function executeBatch(root,req,provider=system){
  if(req.webHost==='chrome'&&['web','mixed'].includes(req.provider)&&['execute','continueBatch'].includes(req.op)){
    const chrome=require('./chrome.cjs')
    check(chrome.available(),'请先准备 Chrome 扩展并保留连接页。')
    const link=chrome.create(chrome.secret())
    try{return await runBatch(root,req,{...provider,web:link})}
    finally{link.stop()}
  }
  return runBatch(root,req,provider)
}
async function runBatch(root,req,provider){
  if(req.op==='stop'||req.op==='pause')return controlJob(root,req)
  const resume=req.op==='continueBatch'
  const web=req.provider==='web'||req.provider==='mixed'
  if(web&&['execute','continueBatch'].includes(req.op))browser.authorize(req)
  let profile=null
  if((req.op==='execute'||resume)&&(req.model||req.speed||req.fastConfirmed)){
    profile=require('./speed.cjs').assertSelection(req,await provider.fastest())
  }
  if(!resume&&(req.op!=='execute'||req.stage!=='design')){
    check((!req.quantity||req.quantity===1)&&(!req.workers||req.workers===1)&&!req.width,'只有商品设计支持多张。')
    return executeJob(root,req,provider,null,profile)
  }
  check((req.provider==='codex'||web)&&req.stage==='design'&&req.input&&/^(MX|PODFLOW)-\d+-B\d+$/.test(req.source)&&!req.extra?.length,'请确认生图渠道及商品底图。')
  const id=validId(req.id),unlock=exclusive(root,id)
  try{
    const source=run(root,['show',id]),previous=readQueue(root,id)
    if(req.parent)validId(req.parent)
    check(!source.purpose&&(resume?req.resumeConfirmed===true&&previous&&previous.round===req.round:
      source.status==='queued'&&!previous&&!source.batch),'请核对批次状态及续跑确认，不可重复提交。')
    const mapping=req.mapping||''
    check(!resume||req.provider===(previous.channel||'codex')&&(!web||(req.webHost||'embedded')===(previous.webHost||'embedded')),'续跑需沿用原生图渠道，避免跨渠道重发。')
    check(!mapping||(['print','local'].includes(mapping)&&req.mapConfirmed===true),'请确认本次白模分区与印花映射。')
    check(!resume||mapping===(previous.mapping||''),'不能在续跑时切换映射方式。')
    check(mapping!=='local'||(req.quantity===1&&req.art&&!profile),'本地映射每次使用一张已有平面图，请关闭制图加速。')
    if(req.seeds!=null)check(Array.isArray(req.seeds)&&req.seeds.length>0&&req.seeds.length<=batch.max,'样品数量不正确。')
    const seeds=req.seeds?.map(({id,sha,offset,aim})=>({id,sha,offset,aim}))
    if(resume)check(JSON.stringify(seeds||[])===JSON.stringify(previous.seeds||[]),'续跑不能替换样品、方向或序号。')
    req={...req,seeds}
    const plans=batch.preflight(batch.productionPlans(source.brief,req.quantity??1,seeds))
    if(previous?.review)check(req.reviewConfirmed===true,'请先核对首组图片或异常候选，再确认继续。')
    check(!req.vision||req.visionConfirmed===true,'请确认本次独立视觉审核及模型消耗。')
    const pilot=req.pilot??0
    check(Number.isInteger(pilot)&&pilot>=0&&pilot<=8&&pilot<plans.length,'请检查首组审图张数。')
    if(plans.length>1)check(source.space&&source.id.length<=58,'请在当前工作区新建图片任务。')
    const {key,art}=recipe(source,plans,req)
    if(mapping&&req.art)check(art!==sha(Buffer.from(req.input.split(',')[1],'base64')),'印花与白模是同一个文件，请更换印花。')
    if(resume)check(previous.recipe===key&&previous.total===plans.length,'底图、图案、构图或商品已变化，未续跑。')
    const codexDraw=req.provider!=='web'&&mapping!=='local'
    const info=codexDraw||req.vision?provider.probeOne('codex'):null
    check(!info||info.ready&&(!codexDraw||info.images),info?.reason||'请检查 Codex 功能和独立审核设置。')
    const seen=new Map(),sketches=new Map()
    const references=seriesReferences(root,source,req,resume,seen,sketches)
    const pending=remainingPlans(root,source,plans,previous,seen,sketches)
    check(pending.length&&(!resume||req.remaining===pending.length),'未派发数量已变化，请刷新后重新核对。')
    if(resume)check(pilot===(previous.pilot&&!previous.review?Math.min(previous.pilot,pending.length-1):0),'请重新核对首组审图设置。')
    const scheduled=pilot?pending.slice(0,pilot):pending
    const available=provider.capacity||pool.capacity
    const {workers:budget,width}=pool.selection(req,pending.length,available)
    const webCount=scheduled.filter(p=>batch.lane(req.provider,p.index)==='web').length
    if(webCount)await (provider.web||browser).preflight()
    const parallel=width?Math.min(Math.ceil(scheduled.length/width),Math.max(1,Math.floor(budget/width))):Math.min(budget,scheduled.length)
    const workers=Math.min(scheduled.length,width?Math.min(budget,parallel*width):budget)
    const round=crypto.randomUUID()
    const q={schema:1,id,round,recipe:key,art,mapping,channel:req.provider,webHost:web?req.webHost||'embedded':'',webCount,source:req.source,total:plans.length,budget,workers,width,parallel,pilot,vision:!!req.vision,review:false,
      seeds,pid:process.pid,state:'running',sessions:0,threads:[],note:''}
    saveQueue(root,q)
    // One writer owns both perceptual checks and the gallery. Simultaneous results cannot miss a match.
    let warning=''
    const registerOne=pool.registrar(async(job,file,at,base)=>{
      if(!job.duplicate&&provider.inspect){
        try{
          const sample=await provider.inspect(file,base)
          job.warning=quality.assess(sample,sketches)
          job.sketch=sample.image.sketch
          sketches.set('PODFLOW-AI-'+job.id,job.sketch)
        }catch{job.warning='本地画面检查未完成，请核对画幅、图案和版型'}
        if(job.warning){
          warning=warning||job.warning
          suspend()
        }
      }
      return prepare(root,job,file,at)
    },()=> (provider.refreshList||refreshList)(root),image=>verified(root,image))
    const stopped=()=>fs.existsSync(control(root,id,round,'stop'))
    const paused=()=>fs.existsSync(control(root,id,round,'pause'))
    let halt=false,issue,last
    const halted=()=>halt||stopped()||paused()
    const suspend=reason=>{halt=true;issue??=reason}
    let model
    const awaiting=[]
    async function draw(plan,session=''){
      const jobId=plan.index===1?id:id+plan.suffix
      try{
        if(plan.index>1&&!fs.existsSync(location(root,'jobs',jobId+'.json')))nextJob(root,source,jobId)
        const lane=batch.lane(req.provider,plan.index)
        const group={model,plan,seen,batchId:id,info:lane==='web'?browser.identity:info||{name:'Codex'},round,workers,session,recipe:key,registerOne,stopped,suspend,guard}
        const ref=references[plan.seed]
        const attachment=ref?{parent:ref.id,art:referenceInput(ref)}:{}
        const result=await executeJob(root,{...req,...attachment,provider:lane,op:'execute',id:jobId},provider,group,profile)
        if(result.status!=='done')suspend(result)
        else if((pilot||warning)&&!q.review){q.review=true;saveQueue(root,q)}
        if(q.vision&&result.status==='done'){
          // Keep resume gated until the reviewer has committed all recommendations.
          if(!q.review){q.review=true;saveQueue(root,q)}
          awaiting.push({id:jobId,index:plan.index,direction:plan.prompt.slice(source.brief.trim().length)})
        }
        last=result
        return result
      }catch(e){suspend(e);throw e}
    }
    async function produce(wave){
      if(!width)await pool.dispatch(wave,workers,available,halted,plan=>draw(plan))
      else{
        const groups=batch.groups(wave,width)
        const runGroup=async plans=>{
          const numbers=plans.map(p=>p.index)
          const title='PODFLOW · '+id+' · '+numbers.join('/')
          let submitted=false,thread=''
          try{
            const args={root,title,group:numbers,onFailure:suspend,stop:()=>stopped()||(!submitted&&halted()),
              onThread:value=>{
                check(!q.threads.some(x=>x.id===value),'Codex 返回了重复会话，未派发。')
                thread=value;q.sessions++;q.threads.push({id:thread,items:numbers.join('、')});saveQueue(root,q)
              },
              submit:async value=>{
                check(!submitted&&thread&&thread===value,'会话编号不符或重复派发。')
                submitted=true
                let done=0,failed=0
                await pool.dispatch(plans,Math.min(width,workers),available,halted,async plan=>{
                  const result=await draw(plan,thread)
                  if(result.status==='done')done++;else failed++
                  return result
                })
                return {done,failed,unsent:plans.length-done-failed}
              }}
            if(provider.session)await provider.session(args)
            else{
              const sessions=require('./sessions.cjs')
              await sessions.supervise({...args,channel:sessions.open(system.find('codex'))})
            }
            check(submitted,'主会话未派发，不会自动重试。')
            return {status:'done'}
          }catch(e){suspend(e);throw e}
        }
        await pool.dispatch(groups,parallel,()=>Math.max(1,Math.floor(available()/width)),halted,runGroup)
      }
    }
    try{
      if(mapping){
        q.note='正在读取白模分区。首次使用会调用只读视觉识别。'
        saveQueue(root,q)
        const scan=fs.mkdtempSync(path.join(os.tmpdir(),'PODFLOW-blank-'))
        let base
        try{
          base=inputFile(req.input,scan,'base')
          model=await panels.acquire(root,base,provider,stopped,source.space)
          q.geometry=model.key
          q.note=model.reused?'已复用本地衣片参数。':'已建立白模分区，开始映射流程。'
          saveQueue(root,q)
        }catch(e){
          if(source.status==='queued'){
            run(root,['claim',id,'--agent','Codex','--total','4','--note','白模分区检查'],{stage:req.stage,provider:req.provider,source:req.source,mapping})
            run(root,['fail',id,'--agent','Codex','--note',safeMessage(e)])
          }
          throw e
        }finally{
          if(base)fs.unlinkSync(base)
          if(!fs.readdirSync(scan).length)fs.rmdirSync(scan)
        }
      }
      const unit=width||1
      // Finish downloads, close owned windows and audit this wave before opening more pages.
      const size=web?workers:q.vision?Math.max(unit,Math.floor(Math.max(4,workers)/unit)*unit):scheduled.length
      for(let start=0;start<scheduled.length&&!halted();start+=size){
        if(!model)q.note=''
        saveQueue(root,q)
        try{await produce(scheduled.slice(start,start+size))}catch(e){suspend(e)}
        awaiting.sort((a,b)=>a.index-b.index)
        while(awaiting.length){
          const group=awaiting.splice(0,4)
          q.note='独立视觉审核中 · 第 '+group.map(t=>t.index).join('、')+' 张'
          saveQueue(root,q)
          const flags=await auditGroup(root,q,req,provider,stopped,group,provider.refreshList||refreshList)
          if(flags.length){
            warning=warning||'视觉审核发现待核对项，请查看每张的审核报告。'
            q.review=true;suspend();saveQueue(root,q)
          }
        }
        if(q.vision&&!pilot&&!warning&&!issue&&q.review){q.review=false;saveQueue(root,q)}
      }
    }catch(e){suspend(e)}
    q.state=stopped()?'stopped':paused()?'paused':issue?'failed':q.review?'review':halt?'failed':'finished'
    q.note=q.state==='stopped'?'已停止，已发出的请求仍可能消耗额度。':q.state==='paused'?'已暂停派发，在途任务已结束。':
      issue instanceof Error?safeMessage(issue):issue?.note||warning||(q.review?'首组已完成。检查图案差异、版型与袖身边界后再继续。':q.vision?'本轮制图和视觉审核已结束。候选仍需人工确认。':'本轮派发已结束。')
    saveQueue(root,q)
    if(issue instanceof Error&&q.state==='failed')throw issue
    return issue||last
  }finally{unlock()}
}
async function executeJob(root,req,provider=system,group=null,profile=null){
  const id=validId(req.id),get=()=>run(root,['show',id]),j=get()
  const rel=(act,...args)=>[act,id,'--agent',j.agent,...args]
  if(req.op==='stop'||req.op==='pause')return controlJob(root,req)
  const unlock=group?.guard===guard?()=>{}:exclusive(root,id)
  let claimed=false,work
  try{
    if(req.op==='recover'){
      check(j.status==='blocked'&&['web','codex'].includes(j.provider)&&j.stage!=='plan','只允许恢复已生成的候选图')
      const image=await register(root,j,location(root,'runs',id,'candidate.bin'),j.attempt,provider.refreshList)
      run(root,rel('resume'))
      if(j.duplicate)return run(root,rel('fail','--image',image,'--note','候选图与本批已有文件相同，已退回。'))
      return run(root,rel('finish','--image',image,'--note','候选图已补登记，等待审核。'))
    }
    const {stage}=req,source=req.source||'',parent=req.parent||''
    check(req.op==='execute'&&j.status==='queued'&&['plan','blank','design'].includes(stage),'需求已处理，或步骤无效。')
    check(['codex','claude','web'].includes(req.provider),'执行者不可用。')
    const web=req.provider==='web'
    if(web)browser.authorize(req)
    if(parent)validId(parent)
    check(typeof source==='string'&&(!source||/^(?:MX|PODFLOW)-\d+(-[BD]\d+)?$/.test(source)),'版型编号无效。')
    const isPic=stage!=='plan'
    check(!isPic||source&&req.input,'请先选择输入图片。')
    check(Boolean(source)===Boolean(req.input)&&(!req.art||stage==='design'),'请核对附件和任务类型。')
    const extra=req.extra||[]
    check(Array.isArray(extra)&&(!extra.length||stage==='plan'&&req.provider==='codex'&&source&&extra.length<=5),'集合只支持 Codex 文字方案，每次最多 6 张。')
    check(!j.purpose||stage==='plan','参考发散和商品属性只接受文字方案。')
    const info=group?.info||(web?browser.identity:provider.probeOne(req.provider))
    const model=group?.model,local=model&&req.mapping==='local'
    check(!req.mapping||model,'分片映射须通过批次入口执行。')
    check(info.ready||local,info.reason)
    check(!(req.provider==='claude'&&req.input),'Claude 当前仅支持无附件文字方案。')
    check(!isPic||info.images||local,'未就绪，请检查图像功能及 PowerShell 7。')
    if(web&&!group)await (provider.web||browser).preflight()
    work=fs.mkdtempSync(path.join(os.tmpdir(),'PODFLOW-step-'))
    const files=[]
    if(req.input)files.push(inputFile(req.input,work,'base'))
    if(req.art)files.push(inputFile(req.art,work,'motif'))
    extra.forEach((data,i)=>files.push(inputFile(data,work,"ref"+i)))
    const sourceHash=files.length?sha(fs.readFileSync(files[0])):''
    const attempt=new Date().toISOString(),started=Date.now()
    Object.assign(j,{stage,source,parent,provider:req.provider,sourceHash,attempt,mode:req.mode==='保留原色'?'保留原色':'中性白坯',agent:info.name})
    if(req.seeds?.length)j.artHash=sha(fs.readFileSync(files[1]))
    if(model){
      check(model.key===panels.version+'-'+sourceHash,'白模在制图前已变更。')
      Object.assign(j,{mapping:req.mapping,geometry:model.key,cacheHit:String(model.reused),scanThread:model.info.thread,
        shape:JSON.stringify(model.info.shape),printId:'PODFLOW-PRINT-'+id,artHash:req.art?sha(fs.readFileSync(files[1])):''})
    }
    if(profile)Object.assign(j,profile)
    if(group&&req.vision)j.vision='pending'
    if(group){
      j.batch=group.batchId;j.variant=group.plan.index+'/'+group.plan.total
      Object.assign(j,{round:group.round,workers:String(group.workers),recipe:group.recipe,session:group.session})
    }
    j.prompt=promptFor(group?{...j,brief:group.plan.prompt}:j,!!req.art)
    run(root,rel('claim','--total',isPic?'4':'3','--note',model?(model.reused?'已复用白模分区。':'已建立白模分区。'):'环境已就绪，正在启动 '+info.name),j)
    claimed=true
    let step=0
    function log(n,note){
      if(n<=step)return
      run(root,rel('progress','--done',String(n),'--note',note));step=n
    }
    const stopped=group?.stopped||(()=>fs.existsSync(mark(root,id)))
    check(!stopped(),'已按要求停止。')
    const response=local?{thread:'',result:'已使用本地印花。'}:await pool.supervised(web?(provider.web||browser):provider,{kind:stage,provider:req.provider,profile,
      ...(web?{autoDownload:req.autoDownload===true,variant:j.variant||'1/1'}:{}),
      files:model?files.slice(1):files,input:j.prompt,cwd:work,stopped,
      timeout:provider.testDeadlineMs||(isPic?900000:300000),onEvent:e=>{
        if(e.failed||e.limited)group?.suspend()
        if(e.thread)log(1,web?'已打开独立网页，正在准备附件。':'已建立独立会话。')
        if(e.started)log(2,web?'网页已提交，等待成图。':isPic?'Codex 正在处理所选图片。':'正在编写文字方案。')
        if(web&&e.receiving)run(root,rel('progress','--done','2','--note','本张原图已下载，正在核对文件、尺寸和输入附件。'))
        if(web&&e.waiting)run(root,rel('progress','--done','2','--note','请在本张 ChatGPT 网页中点击图片的下载按钮，下载后会自动接回。'))
        if(e.drawing&&isPic)log(2,'图像工具正在处理。')
      }},group?.suspend)
    check(!stopped(),'已按要求停止。')
    const result=response.result.slice(0,12000)
    if(!isPic){
      check(result,'没有收到可展示的文字结果。')
      return run(root,rel('finish','--note','文字已返回，请审阅后选择下一步。'),{result})
    }
    j.drawThread=response.thread
    let output=local?files[1]:web?path.join(work,'web-result.bin'):provider.generatedFile?provider.generatedFile(response.thread,started):generatedFile(response.thread,started)
    if(web)browser.verify(output,files)
    if(req.seeds?.length)check(sha(fs.readFileSync(output))!==j.artHash,'返回了参考样品原件，已暂停扩款。')
    if(model){
      log(2,'平面印花已就绪，正在按白模明暗和袖缝分片映射。')
      const plate=fs.readFileSync(output)
      check(plate.length<=25*1024*1024&&format(plate)!=='webp'&&sha(plate)!==sourceHash,'请使用独立 PNG 或 JPEG 印花。')
      const dir=location(root,'runs',id)
      fs.mkdirSync(dir,{recursive:true})
      const saved=location(root,'runs',id,'plate.bin')
      writeOnce(saved,plate)
      j.printHash=sha(plate)
      run(root,rel('progress','--done','2','--note','已保存平面印花，正在合成衣身、领口与双袖。'),{printHash:j.printHash,drawThread:j.drawThread})
      try{output=await panels.apply(model,saved,path.join(work,'mapped.png'))}
      catch(e){
        // A completed plate must remain available even when this preview fails.
        for(const d of [['04_成图','Agent'],['03_出图任务']])fs.mkdirSync(filesAt(root,d),{recursive:true})
        recordPlate(root,j,attempt)
        await (provider.refreshList||refreshList)(root)
        throw Error('原画已保存，可用「复用印花」重新贴图。'+safeMessage(e))
      }
      check(!stopped(),'已停止，原始印花保留在本次任务中。')
    }
    const candidate=saveCandidate(root,id,output)
    log(3,'已收到候选图，正在登记实际指令并核对图片清单。')
    const digest=sha(fs.readFileSync(candidate))
    check(digest!==sourceHash,'返回内容与输入完全相同，已退回。此编号不会自动重发。')
    if(group?.seen.has(digest)){
      j.duplicate=group.seen.get(digest)
      group.suspend()
    }else if(group)group.seen.set(digest,'PODFLOW-AI-'+id)
    let image
    try{image=await (group?group.registerOne(j,candidate,attempt,files[0]):register(root,j,candidate,attempt,provider.refreshList))}
    catch(e){return run(root,rel('block','--note',safeMessage(e)),{result,duplicate:j.duplicate,warning:j.warning,sketch:j.sketch,drawThread:j.drawThread})}
    if(j.duplicate)return run(root,rel('fail','--image',image,'--note','与 '+j.duplicate+' 完全相同，已退回并停止本批。'),{duplicate:j.duplicate})
    return run(root,rel('finish','--image',image,'--note',j.warning||(j.vision?'已登记候选，等待独立视觉审核。':'收到 1 张候选图，等待人工审核。')),{result,warning:j.warning,sketch:j.sketch,drawThread:j.drawThread})
  }catch(e){
    if(claimed)return run(root,rel('fail','--note',safeMessage(e)))
    throw e
  }finally{
    unlock()
    if(work)for(const name of fs.readdirSync(work)){
      if(/^(mapped|base|motif|ref[0-4])\.(jpg|png|webp)$|^web-result\.bin(\.crdownload)?$/.test(name))fs.unlinkSync(path.join(work,name))
    }
    if(work&&!fs.readdirSync(work).length)fs.rmdirSync(work)
  }
}
module.exports={executeJob,executeBatch,generatedFile,register,format,promptFor}
if(require.main===module){
  const respond=o=>process.stdout.write(JSON.stringify(o))
  ;(async()=>{
    const req=JSON.parse(fs.readFileSync(0,'utf8').replace(/^\uFEFF/,''))
    if(req.op==='shopfiles')return respond(await require('./shopify.cjs').request(req))
    // PODFLOW · keep the store credential out of every Agent child process.
    delete process.env.PODFLOW_SHOPIFY_READ_TOKEN
    delete process.env.PODFLOW_SHOPIFY_STORE
    delete process.env.MAXWELL_SHOPIFY_STORE
    delete process.env.MAXWELL_SHOPIFY_READ_TOKEN
    if(req.op==='webref'||req.op==='webimage')return respond(await require('./reference.cjs').request(req))
    if(req.op==='chromePrepare'){
      const dir=require('./chrome.cjs').prepare()
      return respond({type:'chromeReady',dir})
    }
    if(req.op==='chromeCheck'||req.op==='chromeLoginCheck')return respond(await require('./chrome.cjs').status(req.op==='chromeLoginCheck'))
    if(req.op==='detect')return respond({type:'environment',...await system.environment(),web:browser.available(),chrome:require('./chrome.cjs').available()})
    // A quiet model is normal. Only absence of a runner pulse signals an unresponsive event loop.
    let pulse
    if(['execute','continueBatch','recover'].includes(req.op)){
      const beat=()=>process.stderr.write('PODFLOW-pulse\n')
      process.stderr.on('error',()=>clearInterval(pulse))
      pulse=setInterval(beat,10000)
      pulse.unref()
      beat()
    }
    try{await executeBatch(here,req)}
    finally{clearInterval(pulse)}
    respond({type:'settled',id:req.id})
  })().catch(e=>{respond({type:'runIssue',message:safeMessage(e)});process.exitCode=1})
}
