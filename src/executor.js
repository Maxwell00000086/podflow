/* PODFLOW · Maxwell · MIT · human review between every creative step. */
'use strict'
const PODFLOWRuns=(()=>{
  const native=location.origin==='https://studio.maxwell.test'&&window.chrome?.webview
  const send=(op,props={})=>native?.postMessage({op,...props})
  const labels={plan:'文字方案',blank:'版型底图',design:'主题商品图'}
  const click=(k,t,primary=false,attr='')=>`<button type="button" data-run="${k}" class="PODFLOW-btn ${primary?'PODFLOW-primary':''}" ${attr}>${t}</button>`
  let env,active,images=[],inFlight=false,lastError='',chose,options
  const enabled=()=>!!native
  const speedName=v=>v==='ultrafast'?'Ultrafast':'Fast'
  const profileName=p=>p.model.replace(/^gpt-/,'GPT-').replace(/-astra$/,' Astra').replace(/-sol$/,' Sol')+' · '+speedName(p.speed)
  function inputs(){
    return db.refs.flatMap(r=>[{id:r.id,name:r.name+' / 原图',file:r.original,r},
      ...r.blanks.map(b=>({id:r.id+'-'+b.id,name:r.name+' / '+b.mode+(b.ok?'':' · 待确认'),file:b.file,r,b}))])
  }
  function systemBar(){
    const agents=env?.agents||[]
    return `<div class="PODFLOW-runtime"><div>
      ${agents.length?agents.map(a=>`<span class="PODFLOW-conn" data-ready="${a.ready}" title="${esc(a.version||a.reason)}"><i></i><b>${esc(a.name)}</b> ${a.ready?(a.images?'文字与图片':'仅文字'):esc(a.reason)}</span>`).join(''):'正在检查本机 Agent…'}
      </div><button data-run="detect">${ic('refresh',15)} 检查环境</button></div>
      ${lastError?`<p class="PODFLOW-alert" role="alert">${esc(lastError)}</p>`:''}`
  }
  let available=[]
  function trialSize(form,n,d){
    if(n<2)return 0
    if(chose.resume)return chose.resume.q.review?0:Math.min(chose.resume.q.pilot||0,n-1)
    const choice=form.elements.trial.value
    if(choice==='direct')return 0
    if(choice==='one')return 1
    if(n<=4)return 0
    return Math.min(4,d.width||4)
  }
  function planned(brief,n,d,pilot){
    const s=chose.resume
    const used=new Set(s?.all.map(v=>parseInt(v.variant))||[])
    const all=PODFLOWBatch.preflight(PODFLOWBatch.plans(brief,s?.q.total||n)).filter(x=>!used.has(x.index))
    if(all.length!==n)throw Error('剩余任务已变化，请刷新进度。')
    const list=pilot?all.slice(0,pilot):all
    const rest=all.slice(list.length)
    const chunk=d.width?[...PODFLOWBatch.groups(list,d.width),...(rest.length>1?PODFLOWBatch.groups(rest,d.width):[])]:[]
    return {all,list,chunk}
  }
  const verdicts={pending:'等待视觉审核',ok:'建议通过',check:'待复核',reject:'建议退回',error:'审核未完成'}
  const flagged=j=>!!j.warning||!!j.vision&&j.vision!=='ok'
  function visionReport(job,open=false){
    if(!job?.vision||!Object.hasOwn(verdicts,job.vision))return ''
    const title='独立视觉审核 · '+verdicts[job.vision]
    if(!job.report)return `<p class="PODFLOW-tip">${title}。未取得审核结论，暂不参与批量分款。</p>`
    return `<details class="PODFLOW-visionReport" data-verdict="${esc(job.vision)}" data-job="${esc(job.id)}" ${open?'open':''}>
      <summary>${title}</summary><div>${job.report.split('\n').map(line=>`<p>${esc(line)}</p>`).join('')}</div>
      <small>Codex 独立会话 · 采纳前请对照底图确认</small></details>`
  }
  function reviewPanel(s){
    if(!s?.q.review)return ''
    const original=inputs().find(x=>x.id===s.q.source)
    const items=s.all.filter(j=>j.round===s.q.round&&j.status==='done')
      .filter(j=>s.q.pilot||flagged(j)).sort((a,b)=>parseInt(a.variant)-parseInt(b.variant))
    const figures=items.map(j=>{
      const image=images.find(t=>t.id===j.images[0])
      if(!image)throw Error('缺少首组候选，请先检查图片清单。')
      return `<figure><img loading="lazy" src="https://media.podflow.invalid/PODFLOW-media/${image.sha}" alt="候选 ${esc(j.variant)}">
        <figcaption>第 ${esc(j.variant)} 张 · ${esc(image.size)}${j.warning?`<p class="PODFLOW-alert">${esc(j.warning)}</p>`:''}</figcaption>${visionReport(j)}</figure>`
    }).join('')
    return `<section class="PODFLOW-audit">
      <h3>核对底图与候选图</h3>
      <p>先看两侧腋下到腰线的分界，再看领口、袖口、褶皱、文字和图案差异。真人和外套还要核对发丝、手、内搭、抽绳、兜口和拉链。发现失真请关闭窗口，调整要求后单独试图。</p>
      <div class="PODFLOW-compareGrid"><figure>${pic(original.file,'确认底图')}<figcaption>确认底图</figcaption></figure>${figures}</div>
      <label class="PODFLOW-check"><input type="checkbox" name="reviewed" required>我已核对本轮结果，允许继续派发余量。候选仍需单独选用。</label>
    </section>`
  }
  function planPicker(el,preview){
    const {all,list,chunk}=preview
    const select=el.querySelector('select'),pre=el.querySelector('pre')
    select.innerHTML=opts([...chunk.map((g,i)=>['g'+i,'主会话 '+(i+1)+' · 第 '+g.map(x=>x.index).join('、')+' 张'+(list.includes(g[0])?'':'（审图后预排）')]),
      ...all.map((p,i)=>[String(i),'第 '+p.index+' 张 · '+p.name+(i>=list.length?'（审图后）':'')])],'0')
    select.onchange=()=>{
      const key=select.value
      if(key[0]==='g'){
        const indices=chunk[Number(key.slice(1))].map(p=>p.index)
        pre.textContent=PODFLOWBatch.parentPrompt('PODFLOW · '+(chose.id||'批次编号待分配')+' · '+indices.join('/'),indices)
      }else pre.textContent=PODFLOWBatch.promptFor({stage:'design',mapping:preview.mapping,brief:all[Number(key)].prompt},!!chose.art)
      pre.scrollTop=0
    }
    select.onchange()
  }
  function settings(form,n){
    const el=form.elements,mode=n<2?'serial':el.strategy.value
    return PODFLOWBatch.distribution(n,mode,Number(el.perSession.value),Number(el.parallel.value),env?.capacity)
  }
  function explain(d,n,pilot=0){
    if(d.width&&pilot&&pilot<d.width){
      const rest=n-pilot
      const more=rest===1?'另发 1 张':Math.ceil(rest/d.width)+' 个主会话，每组最多 '+d.width+' 张'
      return '先开 1 个主会话出 '+pilot+' 张 · 审图后预排 '+more+' · 同时最多 '+Math.min(d.workers,Math.max(pilot,rest))+' 张'
    }
    if(d.width){
      const tail=n%d.width
      return d.count+' 个 Codex 主会话 × 每组 '+d.width+' 张'+(tail?'（末组 '+tail+' 张）':'')+' · 同时最多 '+d.parallel+' 组、'+d.workers+' 张'
    }
    return d.workers>1?'独立任务 · 同时最多 '+d.workers+' 张，完成一张补一张':'顺序执行 · 每次 1 张'
  }
  function strategy(form,step,n){
    const box=$('#PODFLOW-dispatch'),el=form.elements
    box.hidden=step!=='design'
    if(box.hidden)return
    const resume=chose.resume
    $('#PODFLOW-hundred').hidden=!!resume||el.mapping.value==='local'
    const many=n>1
    el.strategy.disabled=!many
    const grouped=many&&el.strategy.value==='sessions'
    el.perSession.closest('label').hidden=!grouped
    el.parallel.closest('label').hidden=!many||el.strategy.value==='serial'
    const chosen=el.parallel.value
    const d=settings(form,n||1)
    el.parallel.innerHTML=opts([['','自动 · 最多 '+d.max+(grouped?' 组':' 张')],...Array.from({length:d.max},(_,i)=>[String(i+1),(i+1)+(grouped?' 组':' 张')])],+chosen>d.max?'':chosen)
    el.trial.closest('label').hidden=!many||!!resume
    const pilot=trialSize(form,n,d)
    $('#PODFLOW-overview').textContent=explain(settings(form,n||1),n||1,pilot)
    $('#PODFLOW-pilotHint').textContent=pilot?'先提交 '+pilot+' 张，其余 '+(n-pilot)+' 张等你审图后再派发。':many?'确认后按所选并发数持续派发。':''
    $('#PODFLOW-limits').textContent=(grouped?'主会话在本地 Codex 留下记录，另计调度额度。':'')+
      (many?'本机估算可同时处理 '+(env?.capacity||1)+' 张。账号限额以服务返回为准。':'选择多张后可开启并行。')
  }
  function dashboard(s){
    const {q,done,running,pending,failed,busy,eta}=s
    const title=({running:'派发中',review:'等待审图',paused:'已暂停',stopped:'已停止',finished:'已结束',failed:'已中断',interrupted:'执行器已退出'})[q.state]||'待核对'
    const info=q.width?'本轮已开 '+q.sessions+' 个主会话 · 每组最多 '+q.width+' 张 · 同时最多 '+q.parallel+' 组':'独立任务 · 同时最多 '+q.workers+' 张'
    const threads=(q.threads||[]).filter(t=>t&&/^[a-f0-9-]{36}$/i.test(t.id))
    const buttons=busy?(pending?click('pause','暂停派发'):'')+click('stop','停止本批'):
      pending?click('continue',(q.review?'审图后继续 · ':'继续未派发的 ')+pending+' 张',true):''
    const flags=s.all.filter(j=>flagged(j)&&j.status==='done'&&(!busy||j.vision!=='pending')).sort((a,b)=>parseInt(a.variant)-parseInt(b.variant))
    const audited=s.all.filter(j=>j.status==='done'&&j.vision)
    const checked=audited.filter(j=>j.vision==='ok').length
    return `<div class="PODFLOW-monitor">
      <div class="PODFLOW-between"><b>${title} · ${done} / ${q.total} 张已完成</b><span>${eta?(q.pilot?'首组':'本轮')+'预计还需约 '+eta+' 分钟':''}</span></div>
      <progress max="${q.total}" value="${done}" aria-label="本批完成图片"></progress>
      <div class="PODFLOW-statline">${[['已完成',done],['执行中',running],['未派发',pending],['需核对',failed+flags.length]].map(([label,n])=>`<div><b>${n}</b>${label}</div>`).join('')}</div>
      <small>${esc(info)}</small>${q.note?`<p>${esc(q.note)}</p>`:''}
      ${audited.length?`<small>独立视觉审核 · 建议通过 ${checked} · 需核对 ${audited.filter(j=>!['ok','pending'].includes(j.vision)).length} · 等待审核 ${audited.filter(j=>j.vision==='pending').length}</small>`:''}
      ${flags.length?`<div class="PODFLOW-alert">需单独复核 · 第 ${esc(flags.map(j=>parseInt(j.variant)).join('、'))} 张。已排除在批量分款之外。</div>`:''}
      ${threads.length?`<details class="PODFLOW-threads" data-batch="${esc(q.round)}"><summary>主会话记录 · ${threads.length}</summary><div>${threads.map(t=>{
        const items=s.all.filter(j=>j.session===t.id)
        const n=items.filter(j=>j.status==='done').length
        return `<button type="button" data-run="openSession" data-session="${esc(t.id)}" title="${esc(t.id)}"><span>第 ${esc(t.items)} 张 · 完成 ${n}</span><b>打开 Codex ↗</b></button>`
      }).join('')}</div></details>`:''}
      ${buttons?`<div class="PODFLOW-row">${buttons}</div>`:''}</div>`
  }
  function resume(s){
    const {owner:j,q,pending}=s
    if(s.busy||!pending)throw Error('当前没有可继续的序号。')
    const src=inputs().find(x=>x.id===q.source)
    const p=j.spu&&db.products.find(x=>x.id===j.spu)
    if(!src?.b?.ok||j.spu&&(!p||p.ref+'-'+p.bid!==q.source)||q.art&&!p?.art)throw Error('请先恢复本批所用的商品、底图和图案。')
    return compose({id:j.id,stage:'design',resume:s,title:j.title,brief:j.brief,source:q.source,spu:j.spu,
      quantity:pending,art:q.art?p.art:null,parent:j.parent,color:j.color})
  }
  function mappingReport(j){
    if(!j.mapping||!j.shape)return ''
    const base=inputs().find(x=>x.id===j.source)
    const plate=images.find(i=>i.id===j.printId)
    const shape=JSON.parse(j.shape)
    const curves=[shape.collar,shape.hem,...[shape.left,shape.right].flatMap(side=>[side.seam,side.body,[side.cuffInner,side.cuffOuter]])]
    const points=line=>line.map(v=>Number(v.x)+','+Number(v.y)).join(' ')
    const zones=shape.layers?.zones||[]
    const lines=curves.map(line=>'<polyline points="'+points(line)+'"/>').join('')+zones.map(z=>{
      const track=['cord','zip'].includes(z.role)
      const tag=track?'polyline':'polygon'
      const role=['hood','pocket','rib'].includes(z.role)?'cloth':'guard'
      const width=track?' stroke-width="'+Math.min(100,Math.max(3,Number(z.width)))+'"':''
      return '<'+tag+' class="PODFLOW-zone-'+role+'" points="'+points(z.points)+'"'+width+'/>'
    }).join('')
    const legend=zones.length?'绿线 · 衣身和袖片　蓝线 · 帽、兜和罗纹　橙色 · 前景保护参考':'分区参考线 · 领口、袖窿、袖口与下摆'
    const details=base?`<figure><div>${pic(base.file,'版型基准')}<svg viewBox="0 0 1000 1000" preserveAspectRatio="none" aria-label="衣片边界">${lines}</svg></div><figcaption>${legend}</figcaption></figure>`:''
    return `<details class="PODFLOW-pattern">
      <summary>${j.cacheHit==='true'?'已复用分区':'已自动分区'} · ${shape.sleeve==='long'?'长袖':'短袖'} · 查看衣片和印花</summary>
      <div>${details}${plate?`<figure><img src="https://media.podflow.invalid/PODFLOW-media/${esc(plate.sha)}" alt="平面印花"><figcaption>${click('getPrint','保存原画')} ${click('mapAgain','复用印花')}</figcaption></figure>`:''}</div>
      <small>${esc(shape.reason)}　${esc(j.geometry.slice(0,22))}</small></details>`
  }
  function panel(j,all,scope){
    available=scope
    active=j;images=all
    if(!j)return ''
    const summary=PODFLOWBatch.summary(j,scope)
    const timing=summary?'':PODFLOWBatch.progress(j,scope)
    const origin=j.source?`<code>${esc(j.source)}</code>`:''
    const title=({fields:'商品属性',ideas:'参考发散'})[j.purpose]||labels[j.stage]||(summary?'主题商品图':'本地需求')
    const scanning=j.queue?.state==='running'&&j.status==='queued'&&!!j.queue.mapping
    const cmd=scanning?click('stop','停止分区'):summary&&['queued','running'].includes(j.status)?'':j.status==='queued'?click('launch','选择 Agent 执行',true):
      j.provider&&j.status==='running'?click('stop',j.variant&&j.variant!=='1/1'?'停止本批':'停止执行'):
      j.provider&&j.status==='blocked'?click('recover','重新登记已有图',true):
      j.provider&&j.status==='failed'?click('retry','查看并重试'):''
    const text=j.result?`<details ${j.stage==='plan'?'open':''}><summary>查看回复</summary><pre>${esc(j.result)}</pre></details>`:''
    const done=j.status==='done'&&j.provider
    const output=j.images.length&&images.some(i=>i.id===j.images[0])
    const associated=findAccepted(j)
    let actions=''
    if(done&&j.stage==='plan')actions=click('revise','修改方案')+click('next','用方案制作商品图',true)
    if(done&&j.purpose==='fields')actions=click('reviewfields','审核商品属性',true)
    if(done&&j.purpose==='ideas')actions=click('reviewideas','选择设计方向',true)
    if(done&&j.stage!=='plan'&&output)actions=associated?click('open','已采纳 · 打开'+(j.stage==='blank'?'主题设计':'商品与规格'),true):
      click('retry','调整后重做')+click('approve',j.stage==='blank'?'核对并采用底图':'核对并转入商品',true)
    if(j.batch&&j.stage==='design'&&j.variant!=='1/1'){
      const n=candidates(j).length
      if(n)actions+=click('series','本批分款 · '+n+' 张')
    }
    if(!j.provider&&!cmd&&!summary&&!scanning)return ''
    return `<section class="PODFLOW-result"><div class="PODFLOW-between"><h3>${title} · ${esc(j.title)}${j.variant&&j.variant!=='1/1'?' · 第 '+esc(j.variant)+' 张':''}</h3>${origin}</div>
      ${summary?dashboard(summary):''}
      ${done&&output&&j.vision?`<button class="PODFLOW-btn" type="button" data-podflow="compare" data-key="${esc(j.images[0])}">与底图对照</button>`:''}
      ${scanning?`<p>${esc(j.queue.note)}</p>`:''}
      ${mappingReport(j)}
      ${visionReport(j)}
      ${j.session?`<p>Codex 主会话 · <code>${esc(j.session)}</code> ${click('openSession','打开会话 ↗',false,'data-session="'+esc(j.session)+'"')}</p>`:''}
      ${timing?`<p><b>${esc(timing)}</b></p>`:''}
      ${j.speed?`<p class="PODFLOW-chip">已请求 ${esc(profileName(j))} · 本次任务</p>`:''}${j.status==='queued'&&summary?'':`<p>${esc(j.note)}</p>`}${text}
      ${j.stage==='design'&&output?'<p>采用前放大检查双臂、腋下阴影、袖口和衣身边界。出现粘连、文字错误或漏染，请调整后重做。</p>':''}
      ${j.parent?`<p>上一步 · ${esc(j.parent)}</p>`:''}
      ${cmd||actions?`<div class="PODFLOW-row">${cmd}${actions}</div>`:''}</section>`
  }
  function findAccepted(j){
    if(j.stage==='blank')return db.refs.find(r=>r.blanks.some(b=>b.job===j.id))
    return db.products.find(p=>p.media.some(m=>m.job===j.id))
  }
  function compose(preset={}){
    const {stage='plan',source='',title='',brief='',parent='',id='',art=null}=preset
    const quantity=preset.quantity||1
    const saved=PODFLOWBatch.resumeSetup(preset.resume?.q,quantity)
    options=inputs()
    chose={parent,id,art,resume:preset.resume,spu:preset.spu||'',color:preset.color||'',mode:preset.mode,purpose:preset.purpose||'',ticket:preset.ticket||'',target:preset.target,before:preset.before,extra:preset.extra||[]}
    const items=[['','不发送图片'],...options.map(x=>[x.id,x.id+' · '+x.name])]
    pop(chose.resume?'继续本批 · 只发未派发的 '+quantity+' 张':'交给 Agent',`<form id="PODFLOW-runform">
      ${reviewPanel(chose.resume)}
      ${field('title','任务名',title,'例如 华夫格长袖 · 看台人浪','required maxlength="120"'+(id?' readonly':''))}
      <div class="PODFLOW-pair">${select('stage','这一步做什么',Object.entries(labels),stage)}
      ${select('source','附带素材',items,source)}</div>
      <div id="PODFLOW-inputpeek"></div>
      ${area('brief','本次要求',brief,'写下你希望完成的内容。仅处理这一步。',5,'required maxlength="8000"'+(id?' readonly':''))}
      <section id="PODFLOW-mapper" class="PODFLOW-mapper" hidden>
        ${select('mapping','成图方式',[['print','自动分片 · AI 只画印花'],['local','自动分片 · 使用已有印花'],['','整衣生成 · 复杂场景']],chose.resume?chose.resume.q.mapping||'':preset.mapping??'print')}
        <p id="PODFLOW-mapTip"></p>
        <label hidden>选择平面印花（PNG 或 JPEG）<input type="file" accept="image/png,image/jpeg" name="flat" /></label>
      </section>
      ${PODFLOWBatch.render('PODFLOW-runQuantity',quantity)}
      <section id="PODFLOW-dispatch" class="PODFLOW-dispatch" hidden>
        <div class="PODFLOW-between"><b>派发方式</b><button id="PODFLOW-hundred" type="button">100 张 · 25 × 4</button></div>
        <div class="PODFLOW-modes">
          ${select('strategy','执行模式',[['serial','顺序执行'],['pool','多 Agent 并行'],['sessions','Codex 分组会话']],saved.mode)}
          ${select('perSession','每个会话',Array.from({length:8},(_,i)=>[String(i+1),(i+1)+' 张']),String(saved.per))}
          ${select('parallel','同时运行',[['','自动']],'')}
        </div>
        <strong id="PODFLOW-overview" aria-live="polite"></strong>
        ${select('trial','首组审图',[['auto','大批量先审图（推荐）'],['one','先出 1 张'],['direct','直接执行整批']],'auto')}
        <b id="PODFLOW-pilotHint"></b><small id="PODFLOW-limits"></small>
        <label class="PODFLOW-visionOpt"><input name="vision" type="checkbox" ${!chose.resume||chose.resume.q.vision?'checked':''}>
          <span><b>独立视觉审核 · Codex</b><small>用单独会话对照白模和最多 4 张候选，检查版型、袖身、面料、光影、印花、文字与同组差异。另计模型额度，不重复生图。</small></span></label>
      </section>
      <section class="PODFLOW-accelerate" id="PODFLOW-performance" hidden>
        <label><input name="boost" type="checkbox"><span><b id="PODFLOW-model"></b><small id="PODFLOW-speedHint"></small></span></label>
        <details><summary>内置制图指令</summary><p id="PODFLOW-instruction"></p></details>
      </section>
      <div id="PODFLOW-choices"></div>
      <div class="PODFLOW-row">${id||chose.purpose||chose.spu?'':click('queue','只存文字')}<span id="PODFLOW-submit" class="PODFLOW-row"></span></div>
    </form>`)
    const form=$('#PODFLOW-runform')
    form.onsubmit=e=>e.preventDefault()
    if(chose.purpose||chose.spu||chose.resume)form.elements.stage.disabled=true
    if(chose.extra.length||chose.spu||chose.resume)form.elements.source.disabled=true
    const e=form.elements
    if(saved.limit)e.parallel.append(new Option(saved.limit,saved.limit,true,true))
    $('#PODFLOW-hundred').onclick=()=>{
      const q=$('#PODFLOW-runQuantity')
      q.querySelector('[value="自定义"]').checked=true
      q.querySelector('input[type=number]').value=100
      e.strategy.value='sessions';e.perSession.value='4';e.parallel.value='';e.trial.value='auto'
      choices()
    }
    e.mapping.disabled=!!chose.resume
    e.mapping.onchange=choices
    e.vision.onchange=choices
    e.flat.onchange=async()=>{
      try{chose.flat=await readFile(e.flat.files[0])}catch(err){chose.flat=null;note(err.message)}
      choices()
    }
    e.strategy.onchange=e.perSession.onchange=()=>{e.parallel.value='';choices()}
    e.parallel.onchange=e.trial.onchange=choices
    $('#PODFLOW-runQuantity').oninput=choices
    form.elements.source.onchange=choices
    form.elements.boost.onchange=choices
    form.elements.stage.onchange=choices
    choices()
  }
  function choices(){
    const form=$('#PODFLOW-runform')
    if(!form)return
    const step=form.elements.stage.value,src=options.find(x=>x.id===form.elements.source.value)
    const box=$('#PODFLOW-performance'),boost=form.elements.boost,fast=env?.acceleration
    const mapping=step==='design'?form.elements.mapping.value:'',local=mapping==='local'
    $('#PODFLOW-mapper').hidden=step!=='design'
    form.elements.flat.parentElement.hidden=!local
    $('#PODFLOW-mapTip').textContent=mapping?'适合双袖可见的浅色白模，包括真人、连帽和拉链款。首次用 Codex 定位衣片与遮挡，后续自动复用。请核对发丝、手、抽绳、袋口和门襟。'+(local?'只贴合一张已有平面图，分区已缓存时无需重新制图。':'每款只生成一张满版平面印花，本地保留白模光影。'):'适合多层服装或大范围交叉遮挡，由模型编辑整件衣服。'
    box.hidden=step==='plan'||local
    boost.disabled=box.hidden||!fast
    if(boost.disabled||boost.dataset.model!==fast?.model||boost.dataset.tier!==fast?.speed)boost.checked=false
    boost.dataset.model=fast?.model||''
    boost.dataset.tier=fast?.speed||''
    $('#PODFLOW-model').textContent=fast?'加速制图 · '+profileName(fast):env?'当前未检测到可用加速档':'正在检查 Codex 模型和速度'
    $('#PODFLOW-speedHint').textContent=fast?'提高 Codex 响应速度，会增加额度消耗。仅本次生效，图片渲染耗时可能不变。':'保留默认执行方式。登录后可重新检查环境。'
    $('#PODFLOW-instruction').textContent=mapping?PODFLOWBatch.promptFor({mapping,brief:''},!!chose.art):PODFLOWBatch.production(step)
    const counter=$('#PODFLOW-runQuantity')
    counter.hidden=counter.disabled=step!=='design'||!!chose.resume||local
    let quantity=1
    if(!counter.disabled)try{quantity=PODFLOWBatch.read(counter)}catch{quantity=0}
    if(chose.resume)quantity=chose.resume.pending
    strategy(form,step,quantity)
    const art=local?chose.flat||chose.art:step==='design'&&chose.art
    const imgs=[src?.file,art,...chose.extra].filter(Boolean)
    const issue=local&&!art?'请先选择一张平面印花。':mapping&&[src?.file,art].some(f=>f?.data?.startsWith('data:image/webp'))?'分片映射请使用 PNG 或 JPEG。':!quantity?'请输入 1 至 '+PODFLOWBatch.max+' 之间的整数。':imgs.reduce((n,f)=>n+f.data.length,0)>68*1024*1024?'附件合计请控制在 50 MB 以内。':step==='blank'&&(!src||src.b)?'请先选择服装原图。':step==='design'&&!src?.b?'请先选择对应的版型底图。':
      step==='design'&&!src.b.ok?'请先在版型底图中核对并确认这一版。':''
    const duplicate=step==='blank'&&src&&!src.b&&US.cached({...src.r,mode:chose.mode||src.r.mode})
    $('#PODFLOW-inputpeek').innerHTML=`<div class="PODFLOW-row">${imgs.map(f=>pic(f,f.name,'PODFLOW-previewInput')).join('')}
      <p>${imgs.length?esc(imgs.map(f=>f.name).join(' · ')):'只发送文字'}</p></div>
      ${issue?`<p class="PODFLOW-alert">${issue}</p>`:''}
      ${duplicate?`<label class="PODFLOW-check"><input name="redo" type="checkbox" required>已有 ${duplicate.id}。仍要再制作一张底图</label>`:''}`
    $('#PODFLOW-choices').innerHTML=`<p class="PODFLOW-tip">${local?'本地贴图。新白模需要视觉定位，勾选审核将另发白模和成图。':step==='plan'?'本次仅返回文字。':step==='blank'?'只请求一张底图。':'本次出 '+quantity+' 张，各用不同构图，逐张消耗图像额度。失败或停止后不再派发新任务。'}结果等你审核后再继续。</p>`
    $('#PODFLOW-submit').innerHTML=(env?.agents||[]).filter(a=>step==='plan'||a.id==='codex').map(a=>{
      const reason=issue||(local&&!form.elements.vision.checked?'':!a.ready?a.reason:step!=='plan'&&!local&&!a.images?'当前不支持出图':src&&a.id==='claude'?'当前只支持无附件文字':'')
      const button=local?'应用已有印花':boost.checked&&a.id==='codex'?'应用并执行 · Codex × '+quantity:(a.id==='codex'?'Codex':'Claude')+(step==='plan'?' · 执行':' · 出 '+quantity+' 张')
      return click(a.id,button,a.id==='codex',`title="${esc(reason||a.name)}" ${reason||inFlight?'disabled':''}`)
    }).join('')||click('detect','检查运行环境')
  }
  function noteEmpty(){note('请填写任务名和本次要求。')}
  function confirmSpeed(profile,quantity,d,resuming,preview,pilot,vision){
    const alert=document.createElement('dialog')
    alert.id='PODFLOW-cost'
    alert.setAttribute('aria-labelledby','PODFLOW-costTitle')
    alert.innerHTML=`<div class="PODFLOW-dlgtitle"><h2 id="PODFLOW-costTitle">${resuming?'确认继续派发':profile?'确认使用加速档':d.width?'确认新建 Codex 会话':quantity===1?'确认制图':'确认批量制图'}</h2></div>
      <div class="PODFLOW-dlgbody"><strong>${profile?esc(profileName(profile)):'Codex'} · 本次 ${quantity} 张</strong>
      <b>${esc(explain(d,quantity,pilot))}</b>
      ${pilot?`<div class="PODFLOW-trial">先出 ${pilot} 张 · 余下 ${quantity-pilot} 张暂停等审。${d.width?'本轮启动 '+Math.ceil(pilot/d.width)+' 个主会话。':''}</div>`:''}
      ${preview?`<details class="PODFLOW-briefs"><summary>查看派发前的提示词 · ${preview.all.length} 张已检查构图指令</summary>
        <select aria-label="查看主会话和单张任务的提示词"></select><pre></pre><small>独立任务共用已确认底图。不同指令仍可能产生相似图片。</small></details>`:''}
      ${preview?.mapping?'<p class="PODFLOW-trial">白模首次识别会发送给独立的只读 Codex 会话并消耗模型额度。同一工作区用相同文件自动复用分区。'+(preview.mapping==='local'?'已有印花直接在本机映射，不请求新图。':'每个制图会话只生成平面印花，由本机完成贴图。')+'</p>':''}
      ${vision?'<p class="PODFLOW-trial">已启用独立视觉审核。每轮按最多 4 张候选分组，另发底图、候选图和设计要求给只读 Codex 会话，额外消耗模型额度。异常时暂停补位，保留原图。</p>':''}
      <p class="PODFLOW-alert">${profile?'加速档会增加 Codex 额度消耗。':''}${preview?.mapping==='local'?'本次不消耗生图额度。':'每张图使用独立制图任务，消耗图像与模型额度。并发会加快额度消耗，可能触发限流，停止无法撤回已发请求。'}</p>
      ${d.width?'<p>将通过 Codex App Server 新建具名主会话，保留本地会话记录。每组还需一次模型调度，会额外消耗额度。分组功能为实验性，实际并发受设备与服务限制。</p>':''}
      <p>${resuming?'仅继续原批次尚未派发的编号。已派发、失败和已完成的编号均跳过。':''}${preview?.mapping==='local'?'保留原印花，不会调用制图模型。':'确认后发送本次制图指令与所选附件。'}遇错停止补位，已发任务可能继续完成。</p>
      <div class="PODFLOW-row"><button type="button" class="PODFLOW-btn" autofocus>取消</button>
      <button type="button" class="PODFLOW-btn PODFLOW-primary">${pilot?'确认先出 '+pilot+' 张':'确认并开始制图'}</button></div></div>`
    if(preview)planPicker(alert.querySelector('.PODFLOW-briefs'),preview)
    document.body.append(alert)
    return new Promise(resolve=>{
      const [cancel,start]=alert.querySelectorAll('button')
      cancel.onclick=()=>alert.close('cancel')
      start.onclick=()=>alert.close('start')
      alert.onclose=()=>{const yes=alert.returnValue==='start';alert.remove();resolve(yes)}
      alert.showModal()
    })
  }
  async function submit(provider){
    const f=$('#PODFLOW-runform')
    if(!f||inFlight)return
    const el=f.elements,stage=el.stage.value,src=options.find(x=>x.id===el.source.value)
    const title=el.title.value.trim(),note=el.brief.value.trim()
    if(!title||!note)return noteEmpty()
    if(provider!=='queue'&&!f.reportValidity())return
    const quantity=chose.resume?.pending||(stage==='design'&&el.mapping.value!=='local'&&provider!=='queue'?PODFLOWBatch.read($('#PODFLOW-runQuantity')):1)
    const d=settings(f,quantity)
    const pilot=trialSize(f,quantity,d)
    const mapping=stage==='design'&&provider==='codex'?el.mapping.value:''
    const art=mapping==='local'?chose.flat||chose.art:chose.art
    const preview=stage==='design'&&provider==='codex'?{...planned(note,quantity,d,pilot),mapping}:null
    const vision=!!preview&&el.vision.checked
    const accelerate=provider==='codex'&&stage!=='plan'&&el.boost.checked
    let performance={}
    if(accelerate){
      const fast=env?.acceleration
      if(!fast||el.boost.dataset.model!==fast.model||el.boost.dataset.tier!==fast.speed)throw Error('请重新核对 Codex 速度选项。')
      performance={model:fast.model,speed:fast.speed,fastConfirmed:true}
    }
    if(preview||accelerate||quantity>1||chose.resume){
      if($('#PODFLOW-cost')||!await confirmSpeed(accelerate?performance:null,quantity,d,!!chose.resume,preview,pilot,vision))return
      if(!f.isConnected||!dialog.open||inFlight||accelerate&&(!el.boost.checked||performance.model!==env?.acceleration?.model||performance.speed!==env?.acceleration?.speed))return
      Object.assign(performance,{mapping,mapConfirmed:!!mapping,vision,visionConfirmed:vision,pilot,reviewConfirmed:el.reviewed?.checked===true,width:d.width,workers:d.workers,parallelConfirmed:true,sessionConfirmed:!!d.width})
    }
    lastError='';inFlight=true;choices()
    if(!chose.id&&!chose.spu&&!chose.target){
      if(src&&state.ref!==src.r.id)selectRef(src.r.id)
      if(stage==='blank'||chose.purpose==='ideas')state.prod=''
    }
    const current=product()
    const taskSpu=chose.spu||chose.target?.id||(stage==='design'&&src?.b?.id!==current?.bid?'':current?.id||'')
    if(!taskSpu)state.prod=''
    PODFLOWFeed.sync()
    const meta={context:state.ref||'',spu:taskSpu,color:chose.color,purpose:chose.purpose,ticket:chose.ticket,space:db.space}
    if(chose.target){
      chose.target.request={ticket:chose.ticket,before:chose.before}
      save()
    }
    if(provider==='queue')send('enqueue',{title,note,...meta})
    else if(chose.resume)send('continueBatch',{id:chose.id,round:chose.resume.q.round,quantity:chose.resume.q.total,remaining:quantity,resumeConfirmed:true,
      ...performance,provider,stage,source:src.id,input:src.file.data,art:chose.art?.data||'',parent:chose.parent})
    else send('execute',{title,note,quantity,...performance,...meta,extra:chose.extra.map(f=>f.data),id:chose.id,source:src?.id||'',mode:chose.mode||src?.r.mode||'',provider,stage,parent:chose.parent,input:src?.file.data||'',art:stage==='design'&&art?.data||''})
    if(chose.id){dialog.close();if(state.step!==6)goto(6)}
  }
  async function loadImage(item){
    const res=await fetch('https://media.podflow.invalid/PODFLOW-media/'+item.sha)
    if(!res.ok)throw Error('图片读取失败，请先检查清单。')
    const blob=await res.blob()
    return readFile(new File([blob],item.id+'.'+(blob.type==='image/jpeg'?'jpg':'png'),{type:blob.type}))
  }
  function candidates(j){
    return available.filter(v=>v.batch===j.batch&&v.status==='done'&&v.stage==='design'&&!v.duplicate&&!flagged(v)&&!findAccepted(v)&&
      v.source===j.source&&v.spu===j.spu&&images.some(i=>i.id===v.images[0]))
      .sort((a,b)=>parseInt(a.variant)-parseInt(b.variant))
  }
  async function split(j){
    const owner=db,src=inputs().find(x=>x.id===j.source)
    if(!src?.b?.ok||locked||inMemory)throw Error('请核对本机保存状态和已确认白模。')
    const parent=j.spu&&db.products.find(p=>p.id===j.spu)
    if(j.spu&&!parent)throw Error('缺少原商品，未分款。')
    const group=candidates(j).map(job=>({job,item:images.find(i=>i.id===job.images[0])}))
    if(!group.length)throw Error('本批没有待选商品图。')
    const bytes=new Uint8Array(await crypto.subtle.digest('SHA-256',POD.bytes(src.file)))
    const hash=Array.from(bytes,n=>n.toString(16).padStart(2,'0')).join('')
    if(db!==owner||group.some(x=>x.job.sourceHash!==hash))throw Error('白模已改变，请检查当前工作区。')
    pop('本批分款',`<p>每张选中的图建一个新 SPU 并作为主图。沿用已有尺码、对应颜色与标题，标题追加序号。售价、授权和图片链接待核对。原商品保留。</p>
      <div class="PODFLOW-row"><button id="PODFLOW-checkSeries" class="PODFLOW-btn">全选 / 清空</button><button class="PODFLOW-btn PODFLOW-primary" id="PODFLOW-createSeries" disabled>请选择成图</button></div>
      <div class="PODFLOW-series">${group.map(({job,item},i)=>`<label><img loading="lazy" src="https://media.podflow.invalid/PODFLOW-media/${item.sha}" alt="候选图 ${i+1}"><span><input type="checkbox" value="${i}">第 ${esc(job.variant)} 张 · ${esc(item.size)}</span></label>`).join('')}</div>`,true)
    const checks=Array.from(modal.querySelectorAll('.PODFLOW-series input'))
    const create=$('#PODFLOW-createSeries'),all=$('#PODFLOW-checkSeries')
    const count=()=>{
      const n=checks.filter(c=>c.checked).length
      create.disabled=!n;create.textContent=n?'核对通过，创建 '+n+' 款':'请选择成图'
    }
    for(const c of checks)c.onchange=count
    all.onclick=()=>{const select=!checks.every(c=>c.checked);for(const c of checks)c.checked=select;count()}
    create.onclick=async()=>{
      const selected=checks.filter(c=>c.checked).map(c=>group[+c.value])
      create.disabled=all.disabled=true
      try{
        const entries=[]
        for(const {job,item} of selected){
          if(!dialog.open||!create.isConnected||db!==owner)return
          create.textContent='读取图片 '+(entries.length+1)+' / '+selected.length
          entries.push({job,file:await loadImage(item)})
        }
        if(!dialog.open||!create.isConnected||db!==owner||locked||inMemory)return
        const drafts=POD.seriesDrafts(db,src.r,src.b,entries,parent).map(PODFLOWMarket.prepare)
        db.products.push(...drafts)
        selectRef(src.r.id);state.prod=drafts[0].id;state.checked=new Set(drafts.map(p=>p.id))
        save();dialog.close();goto(4);note('已新建 '+drafts.length+' 款，批量导出已选中这些商品。')
      }catch(e){error(e)}finally{all.disabled=false;count()}
    }
  }
  async function accept(j,item){
    if(!item||findAccepted(j))return
    const src=inputs().find(x=>x.id===j.source)
    if(!src)throw Error('这个工作区缺少对应版型，请先恢复原工作区。')
    if(locked||inMemory)throw Error('当前无法保存，请先备份并恢复本地工作区。')
    const hash=await crypto.subtle.digest('SHA-256',POD.bytes(src.file))
    if(Array.from(new Uint8Array(hash),n=>n.toString(16).padStart(2,'0')).join('')!==j.sourceHash)throw Error('当前版型内容发生变化，请检查素材编号。')
    const file=await loadImage(item)
    const base=j.stage==='blank'
    const bound=j.spu&&db.products.find(p=>p.id===j.spu&&p.ref===src.r.id&&p.bid===src.b?.id)
    if(j.spu&&!bound)throw Error('原商品或底图已经变化，请回到原工作区。')
    if(!base&&!src.b?.ok)throw Error('请先核实所用底图。')
    pop(base?'采用这张底图':'转入商品与规格',`${visionReport(j,true)}${flagged(j)?`<p class="PODFLOW-alert">${esc(j.warning||'这张图还需要人工复核')}。请单独对照底图，失真或重复时关闭此窗口。</p>${pic(src.file,'原底图','PODFLOW-reviewpic')}`:''}${pic(file,item.role,'PODFLOW-reviewpic')}${file.w!==src.file.w||file.h!==src.file.h?`<p class="PODFLOW-alert">尺寸与底图不同 · ${size(src.file)} → ${size(file)}。请核查裁切和轮廓。</p>`:''}
      <p>${base?'采用后会保留旧底图，并使用这一版继续主题设计。':bound?'将这张图作为 '+esc(bound.id)+' 的候选图，保留原属性与已选商品图。':'为这张图新建商品草稿，随后填写颜色、尺码和价格。不会自动发布。'}</p>
      <button class="PODFLOW-btn PODFLOW-primary" id="PODFLOW-approve">我已核对，确认采用</button>`)
    $('#PODFLOW-approve').onclick=()=>{
      if(findAccepted(j))return
      const r=src.r
      selectRef(r.id)
      const props={file,job:j.id,tool:j.agent+' CLI',prompt:j.prompt||j.brief,exact:true,time:j.updated}
      if(base){
        const b={...props,id:'B'+POD.id(r.blanks.length+1),mode:j.mode||r.mode,ok:true,keep:r.keep,tint:r.tint}
        r.blanks.push(b)
        db.products.filter(p=>p.ref===r.id&&!p.bid).forEach(p=>p.bid=b.id)
        session();USpace.pick=b.id
      }else{
        const p=bound||POD.newProduct(db,r,j.title,j.brief,null)
        p.bid=src.b.id
        p.media.push({...props,id:'A'+POD.id(p.media.length+1),role:'主图',color:j.color||'',url:'',alt:'',place:'',ok:false})
        p.rights=false
        if(!bound)db.products.push(p)
        state.prod=p.id;state.checked.add(p.id)
      }
      save();dialog.close();goto(base?3:4)
      note(base?'底图已采用，可继续主题设计。':'已存入商品草稿。请核对主图颜色并选用。')
    }
  }
  function feedback(data){
    if(data.type==='environment'){env=data;lastError='';choices()}
    if(data.type==='runIssue'||data.type==='problem'){lastError=data.message;inFlight=false;choices();note(data.message)}
    if(data.type==='settled'||data.type==='queued'){inFlight=false;lastError=''}
    if(data.type==='queued'){
      if($('#PODFLOW-runform'))dialog.close()
      if(state.step!==6)goto(6)
    }
  }
  function draftInput(j){
    if(!j.spu||j.stage!=='design')return {}
    const p=db.products.find(x=>x.id===j.spu)
    if(!p)throw Error('未找到对应商品，请回到原工作区。')
    return {spu:p.id,source:p.ref+'-'+p.bid,art:p.art,stage:'design',color:j.color}
  }
  async function action(k,sessionId){
    const j=active
    switch(k){
      case 'openSession':return send('openSession',{id:sessionId})
      case 'detect':return send('detect')
      case 'queue':case 'codex':case 'claude':return submit(k)
      case 'base':return compose({stage:'blank',source:ref().id,title:ref().name+' · '+ref().mode,mode:ref().mode,brief:POD.blankPrompt(ref())})
      case 'fromDraft':{
        const p=product(),base=pinned(p)
        if(!base?.ok)throw Error('请先确认底图。')
        const options=POD.options(p.colors)
        const quantity=PODFLOWBatch.read($('#PODFLOW-freeQuantity'))
        const plan=c=>compose({quantity,title:(p.theme+' · '+p.id).slice(0,120),spu:p.id,color:c?.code,source:p.ref+'-'+p.bid,stage:'design',brief:POD.designPrompt(ref(),p,base,c?.label),art:p.art})
        if(options.length<2)return plan(options[0])
        pop('选择本次制作的颜色',`<p>使用 ${esc(p.id)} 的 ${p.bid} 底图，一次只制作一个颜色。</p>${options.map((c,i)=>`<button class="PODFLOW-btn" data-draftcolor="${i}">${esc(c.label)}</button>`).join('')}`)
        for(const button of modal.querySelectorAll('[data-draftcolor]'))button.onclick=()=>plan(options[Number(button.dataset.draftcolor)])
        return
      }
      case 'design':{
        const s=session(),b=picked()
        if(!b?.ok)throw Error('请先核对确认底图。')
        const group=US.resolve(s.c,s.csv)[s.index]
        if(!group)throw Error('请先核对本条变量。')
        const c={...s.c,idea:group.idea,notes:group.notes}
        const quantity=PODFLOWBatch.read($('#PODFLOW-quantity'))
        const p=saveDesign()
        return compose({quantity,stage:'design',spu:p.id,source:ref().id+'-'+b.id,title:US.find(c.id).title+' · '+ref().name,brief:US.full(c,group.lines,ref(),b,!!s.art),art:s.art})
      }
      case 'reviewfields':return PODFLOWSources.review(j)
      case 'reviewideas':return PODFLOWSources.ideas(j)
      case 'launch':return compose({title:j.title,brief:j.brief||j.note,id:j.id,purpose:j.purpose,ticket:j.ticket,...draftInput(j)})
      case 'mapAgain':{
        const asset=images.find(i=>i.id===j.printId)
        if(!asset)throw Error('未找到本次印花记录。')
        return compose({mapping:'local',title:j.title+' · 复用',brief:j.brief,source:j.source,parent:j.id,art:await loadImage(asset),stage:'design'})
      }
      case 'getPrint':{
        const asset=images.find(i=>i.id===j.printId)
        if(!asset)throw Error('未找到本次印花记录。')
        const file=await loadImage(asset)
        return download(file.name,POD.bytes(file),'image/'+POD.ext(file))
      }
      case 'retry':return compose({mapping:j.mapping,parent:j.id,source:j.source,title:j.title,brief:j.brief,stage:j.stage,mode:j.mode,purpose:j.purpose,ticket:j.ticket,...draftInput(j)})
      case 'revise':return compose({parent:j.id,source:j.source,title:j.title,brief:('请修改以下方案。\n'+j.result).slice(0,7800)})
      case 'next':return compose({stage:'design',source:j.source,title:j.title,brief:j.result.slice(0,8000),parent:j.id})
      case 'continue':return resume(PODFLOWBatch.summary(j,available))
      case 'pause':case 'stop':{
        const s=PODFLOWBatch.summary(j,available)
        return send(k,{id:s?.owner.id||j.id,round:s?.q.round||j.queue?.round||j.round})
      }
      case 'recover':return send('recover',{id:j.id})
      case 'series':return split(j)
      case 'approve':return accept(j,images.find(i=>i.id===j.images[0]))
      case 'open':{
        const a=findAccepted(j)
        if(j.stage==='blank'){selectRef(a.id);session();USpace.pick=a.blanks.find(b=>b.job===j.id).id;goto(3)}
        else{selectRef(a.ref);state.prod=a.id;goto(4)}
        return
      }
    }
  }
  function init(){
    if(!native)return
    document.addEventListener('click',e=>{
      const el=e.target.closest('[data-run]')
      if(el)action(el.dataset.run,el.dataset.session).catch(error)
    })
    send('detect')
  }
  return {enabled,systemBar,init,feedback,compose,panel,visionReport}
})()
