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
  function panel(j,all,scope){
    available=scope
    active=j;images=all
    if(!j)return ''
    const timing=PODFLOWBatch.progress(j,scope)
    const origin=j.source?`<code>${esc(j.source)}</code>`:''
    const title=({fields:'商品属性',ideas:'参考发散'})[j.purpose]||labels[j.stage]||'本地需求'
    const cmd=j.status==='queued'?click('launch','选择 Agent 执行',true):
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
    if(!j.provider&&!cmd)return ''
    return `<section class="PODFLOW-result"><div class="PODFLOW-between"><h3>${title} · ${esc(j.title)}${j.variant&&j.variant!=='1/1'?' · 第 '+esc(j.variant)+' 张':''}</h3>${origin}</div>
      ${timing?`<p><b>${esc(timing)}</b></p>`:''}
      ${j.speed?`<p class="PODFLOW-chip">已请求 ${esc(profileName(j))} · 本次任务</p>`:''}<p>${esc(j.note)}</p>${text}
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
    options=inputs()
    chose={parent,id,art,spu:preset.spu||'',color:preset.color||'',mode:preset.mode,purpose:preset.purpose||'',ticket:preset.ticket||'',target:preset.target,before:preset.before,extra:preset.extra||[]}
    const items=[['','不发送图片'],...options.map(x=>[x.id,x.id+' · '+x.name])]
    pop('交给 Agent',`<form id="PODFLOW-runform">
      ${field('title','任务名',title,'例如 华夫格长袖 · 看台人浪','required maxlength="120"'+(id?' readonly':''))}
      <div class="PODFLOW-pair">${select('stage','这一步做什么',Object.entries(labels),stage)}
      ${select('source','附带素材',items,source)}</div>
      <div id="PODFLOW-inputpeek"></div>
      ${area('brief','本次要求',brief,'写下你希望完成的内容。仅处理这一步。',5,'required maxlength="8000"'+(id?' readonly':''))}
      ${PODFLOWBatch.render('PODFLOW-runQuantity',quantity)}
      <section class="PODFLOW-accelerate" id="PODFLOW-performance" hidden>
        <label><input name="boost" type="checkbox"><span><b id="PODFLOW-model"></b><small id="PODFLOW-speedHint"></small></span></label>
        <details><summary>内置制图指令</summary><p id="PODFLOW-instruction"></p></details>
      </section>
      <div id="PODFLOW-choices"></div>
      <div class="PODFLOW-row">${id||chose.purpose||chose.spu?'':click('queue','只存文字')}<span id="PODFLOW-submit" class="PODFLOW-row"></span></div>
    </form>`)
    const form=$('#PODFLOW-runform')
    form.onsubmit=e=>e.preventDefault()
    if(chose.purpose||chose.spu)form.elements.stage.disabled=true
    if(chose.extra.length||chose.spu)form.elements.source.disabled=true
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
    box.hidden=step==='plan'
    boost.disabled=box.hidden||!fast
    if(boost.disabled||boost.dataset.model!==fast?.model||boost.dataset.tier!==fast?.speed)boost.checked=false
    boost.dataset.model=fast?.model||''
    boost.dataset.tier=fast?.speed||''
    $('#PODFLOW-model').textContent=fast?'加速制图 · '+profileName(fast):env?'当前未检测到可用加速档':'正在检查 Codex 模型和速度'
    $('#PODFLOW-speedHint').textContent=fast?'提高 Codex 响应速度，会增加额度消耗。仅本次生效，图片渲染耗时可能不变。':'保留默认执行方式。登录后可重新检查环境。'
    $('#PODFLOW-instruction').textContent=PODFLOWBatch.production(step)
    const counter=$('#PODFLOW-runQuantity')
    counter.hidden=counter.disabled=step!=='design'
    let quantity=1
    if(!counter.disabled)try{quantity=PODFLOWBatch.read(counter)}catch{quantity=0}
    const art=step==='design'&&chose.art
    const imgs=[src?.file,art,...chose.extra].filter(Boolean)
    const issue=!quantity?'请输入 1 至 '+PODFLOWBatch.max+' 之间的整数。':imgs.reduce((n,f)=>n+f.data.length,0)>68*1024*1024?'附件合计请控制在 50 MB 以内。':step==='blank'&&(!src||src.b)?'请先选择服装原图。':step==='design'&&!src?.b?'请先选择对应的版型底图。':
      step==='design'&&!src.b.ok?'请先在版型底图中核对并确认这一版。':''
    const duplicate=step==='blank'&&src&&!src.b&&US.cached({...src.r,mode:chose.mode||src.r.mode})
    $('#PODFLOW-inputpeek').innerHTML=`<div class="PODFLOW-row">${imgs.map(f=>pic(f,f.name,'PODFLOW-previewInput')).join('')}
      <p>${imgs.length?esc(imgs.map(f=>f.name).join(' · ')):'只发送文字'}</p></div>
      ${issue?`<p class="PODFLOW-alert">${issue}</p>`:''}
      ${duplicate?`<label class="PODFLOW-check"><input name="redo" type="checkbox" required>已有 ${duplicate.id}。仍要再制作一张底图</label>`:''}`
    $('#PODFLOW-choices').innerHTML=`<p class="PODFLOW-tip">即将把要求和所选附件发送给对应服务。${step==='plan'?'本次仅返回文字。':step==='blank'?'只请求一张底图。':'本次出 '+quantity+' 张，各用不同构图，逐张消耗图像额度。失败或停止后不再提交后续图片。'}结果等你审核后再继续。</p>`
    $('#PODFLOW-submit').innerHTML=(env?.agents||[]).map(a=>{
      const reason=issue||(!a.ready?a.reason:step!=='plan'&&!a.images?'当前不支持出图':src&&a.id==='claude'?'当前只支持无附件文字':'')
      const button=boost.checked&&a.id==='codex'?'应用并执行 · Codex × '+quantity:(a.id==='codex'?'Codex':'Claude')+(step==='plan'?' · 执行':' · 出 '+quantity+' 张')
      return click(a.id,button,a.id==='codex',`title="${esc(reason||a.name)}" ${reason||inFlight?'disabled':''}`)
    }).join('')||click('detect','检查运行环境')
  }
  function noteEmpty(){note('请填写任务名和本次要求。')}
  function confirmSpeed(profile,quantity){
    const alert=document.createElement('dialog')
    alert.id='PODFLOW-cost'
    alert.setAttribute('aria-labelledby','PODFLOW-costTitle')
    alert.innerHTML=`<div class="PODFLOW-dlgtitle"><h2 id="PODFLOW-costTitle">确认使用加速档</h2></div>
      <div class="PODFLOW-dlgbody"><strong>${esc(profileName(profile))} · 本次 ${quantity} 张</strong>
      <p class="PODFLOW-alert">加速档会增加 Codex 额度消耗。每张图片还会消耗图像额度，实际渲染时间可能不变。</p>
      <p>仅本次生效。确认后立即将内置制图指令、本次要求和所选附件发送给 Codex，按顺序逐张执行。</p>
      <div class="PODFLOW-row"><button type="button" class="PODFLOW-btn" autofocus>取消</button>
      <button type="button" class="PODFLOW-btn PODFLOW-primary">确认并开始制图</button></div></div>`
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
    const quantity=stage==='design'&&provider!=='queue'?PODFLOWBatch.read($('#PODFLOW-runQuantity')):1
    const accelerate=provider==='codex'&&stage!=='plan'&&el.boost.checked
    let performance={}
    if(accelerate){
      const fast=env?.acceleration
      if(!fast||el.boost.dataset.model!==fast.model||el.boost.dataset.tier!==fast.speed)throw Error('请重新核对 Codex 速度选项。')
      if($('#PODFLOW-cost')||!await confirmSpeed(fast,quantity))return
      if(!f.isConnected||!dialog.open||inFlight||!el.boost.checked||fast.model!==env?.acceleration?.model||fast.speed!==env?.acceleration?.speed)return
      performance={model:fast.model,speed:fast.speed,fastConfirmed:true}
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
    else send('execute',{title,note,quantity,...performance,...meta,extra:chose.extra.map(f=>f.data),id:chose.id,source:src?.id||'',mode:chose.mode||src?.r.mode||'',provider,stage,parent:chose.parent,input:src?.file.data||'',art:stage==='design'&&chose.art?.data||''})
    if(chose.id){dialog.close();if(state.step!==6)goto(6)}
  }
  async function loadImage(item){
    const res=await fetch('https://media.podflow.invalid/PODFLOW-media/'+item.sha)
    if(!res.ok)throw Error('图片读取失败，请先检查清单。')
    const blob=await res.blob()
    return readFile(new File([blob],item.id+'.'+(blob.type==='image/jpeg'?'jpg':'png'),{type:blob.type}))
  }
  function candidates(j){
    return available.filter(v=>v.batch===j.batch&&v.status==='done'&&v.stage==='design'&&!v.duplicate&&!findAccepted(v)&&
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
    pop(base?'采用这张底图':'转入商品与规格',`${pic(file,item.role,'PODFLOW-reviewpic')}${file.w!==src.file.w||file.h!==src.file.h?`<p class="PODFLOW-alert">尺寸与底图不同 · ${size(src.file)} → ${size(file)}。请核查裁切和轮廓。</p>`:''}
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
  async function action(k){
    const j=active
    switch(k){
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
      case 'retry':return compose({parent:j.id,source:j.source,title:j.title,brief:j.brief,stage:j.stage,mode:j.mode,purpose:j.purpose,ticket:j.ticket,...draftInput(j)})
      case 'revise':return compose({parent:j.id,source:j.source,title:j.title,brief:('请修改以下方案。\n'+j.result).slice(0,7800)})
      case 'next':return compose({stage:'design',source:j.source,title:j.title,brief:j.result.slice(0,8000),parent:j.id})
      case 'stop':return send('stop',{id:j.id})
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
      if(el)action(el.dataset.run).catch(error)
    })
    send('detect')
  }
  return {enabled,systemBar,init,feedback,compose,panel}
})()
