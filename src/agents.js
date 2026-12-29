/* PODFLOW · Maxwell · MIT · local Agent activity and verified production gallery.
   Inbound messages are data only. No AI commands run in this window. */
'use strict'
const PODFLOWFeed=(()=>{
  const native=location.origin==='https://studio.maxwell.test'&&window.chrome?.webview
  const labels={queued:'待认领',running:'进行中',done:'已完成',failed:'失败',blocked:'受阻'}
  const clock=new Intl.DateTimeFormat('zh-CN',{month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hour12:false})
  const date=x=>Number.isFinite(Date.parse(x))?clock.format(new Date(x)):'时间未知'
  const media=i=>'https://media.podflow.invalid/PODFLOW-media/'+i.sha
  const photo=(i,lazy=true)=>`<img ${lazy?'loading="lazy"':''} src="${media(i)}" alt="${esc(i.role)} · ${esc(i.id)}">`
  let lastFlow='',jobs=[],images=[],issues=[],root='',selectedId='',mode='all',received=0,problem='',lastHeartbeat=0
  let queued=''
  const active=()=>jobs.find(j=>j.id===selectedId)||jobs[0]
  function request(op='poll',extra={}){
    if(native){
      const {ref:context,...rest}=scope()
      native.postMessage({op,context,...rest,...extra})
    }
  }
  const scope=()=>PODFLOWFlow.scope(db,product(),ref())
  function sync(){
    if(!native)return
    const key=JSON.stringify(scope())
    if(lastFlow===key)return
    lastFlow=key;images=[];jobs=[];issues=[];selectedId=queued='';mode='all';problem='';received=0
    request('refresh')
  }
  function picker(){
    const values=[...db.products.map(p=>[p.id,p.id+' · '+(p.title||p.theme)]),...db.refs.map(r=>[r.id,r.id+' · '+r.name+' / 版型任务'])]
    return values.length?`<select id="PODFLOW-scope" aria-label="当前商品或版型">${opts(values,product()?.id||ref()?.id)}</select>`:''
  }
  function stamp(j){
    const delayed=j.status==='running'&&Date.now()-Date.parse(j.updated)>15*60*1000
    return `<span class="PODFLOW-state" data-status="${j.status}">${delayed?'等待更新':labels[j.status]}</span>`
  }
  function row(j){
    const on=active()===j
    return `<button class="PODFLOW-task" data-podflow="select" data-key="${esc(j.id)}" aria-pressed="${on}">
      <span class="PODFLOW-between"><span>${esc(j.agent||'未分配')}</span>${stamp(j)}</span>
      <strong>${j.variant&&j.variant!=='1/1'?'第 '+esc(j.variant)+' 张 · ':''}${esc(j.title)}</strong>
      ${j.status==='queued'?'':`<span class="PODFLOW-progress"><progress aria-label="已完成步骤" value="${j.done}" max="${j.total}"></progress>${j.done} / ${j.total}</span>`}
      <span class="PODFLOW-between"><time>${date(j.updated)}</time><span>${j.images.length} 张</span></span></button>`
  }
  function timeline(j){
    if(!j)return `<p class="PODFLOW-place">点「新建任务」，直接运行或先保存文字。</p>`
    const history=[...j.history].reverse()
    const stale=j.status==='running'&&Date.now()-Date.parse(j.updated)>15*60*1000
    return `<section class="PODFLOW-events">
      <div class="PODFLOW-between"><h3>任务记录</h3><button data-podflow="copy">${ic('copy',14)} 复制编号</button></div>
      <code>${esc(j.id)}</code>
      ${j.status==='queued'?'<p>选中任务后，可直接选择 Agent 执行。</p>':''}
      ${j.brief&&j.status!=='queued'?`<details><summary>最初的需求</summary><p>${esc(j.brief)}</p></details>`:''}
      ${stale?'<p>超过 15 分钟未收到进展，任务状态以执行者回报为准。</p>':''}
      <ol>${history.map(h=>`<li><time>${date(h.at)} · ${esc(labels[h.status]||'更新')}</time><div>${esc(h.note)}</div></li>`).join('')}</ol>
    </section>`
  }
  function galleryView(){
    const j=active(),ids=j?.images||[], current=images.filter(i=>ids.includes(i.id)||i.id===j?.printId)
    const summary=PODFLOWBatch.summary(j,jobs)
    const batchIds=new Set(summary?.all.flatMap(v=>v.images)||[])
    const order=new Map((summary?.all||[]).map(j=>[j.images?.[0],parseInt(j.variant)]))
    const batchImages=images.filter(i=>batchIds.has(i.id)).sort((a,b)=>order.get(a.id)-order.get(b.id))
    const visible=mode==='all'?images:mode==='batch'&&summary?batchImages:current
    const missing=ids.filter(id=>!images.some(i=>i.id===id))
    return `<div class="PODFLOW-between PODFLOW-albumhead"><h2>生产图片</h2>
      <div class="PODFLOW-toggle"><button data-podflow="all" aria-pressed="${mode==='all'}" class="${mode==='all'?'PODFLOW-current':''}">本流程 ${images.length}</button>
      ${summary?`<button data-podflow="batch" aria-pressed="${mode==='batch'}" class="${mode==='batch'?'PODFLOW-current':''}">本批 ${batchImages.length}</button>`:''}
      <button data-podflow="job" aria-pressed="${mode==='job'}" class="${mode==='job'?'PODFLOW-current':''}" ${j?'':'disabled'}>本任务 ${current.length}</button></div></div>
      ${missing.length?`<p class="PODFLOW-alert">清单暂缺 ${esc(missing.join(' / '))}</p>`:''}
      ${visible.length?`<div class="PODFLOW-photos">${visible.map(i=>`<button class="PODFLOW-shot" data-podflow="view" data-key="${esc(i.id)}">
        <span class="PODFLOW-film">${photo(i)}<span>${ic('zoom',18)}</span></span>
        <strong>${mode==='batch'&&order.get(i.id)?'第 '+order.get(i.id)+' 张 · ':''}${esc(i.role||i.id)}</strong><code>${esc(i.id)}</code>
        <span class="PODFLOW-info">${esc(i.review||'未记录审核状态')}</span>
      </button>`).join('')}</div>`:
      `<div class="PODFLOW-place">${ic('image',32)}<h3>${mode==='job'?'这项任务还没有关联图片':'暂时没有生产图片'}</h3><p>${mode==='job'?'有图后，执行者可以按图片编号关联到这项任务。':'当前商品有成图后，将在这里显示。'}</p></div>`}
      <footer class="PODFLOW-shelf">${ic('check',15)} ${mode==='all'?'仅含当前流程关联的图片':'只显示执行者明确关联的图片'} · 点击可查看原图和审核状态</footer>`
  }
  function page(){
    sync()
    const heading=head('Agent 进度',native?'只显示当前商品或版型的任务。切换后可查看其他商品。':'独立桌面版可追踪 Agent 任务。',native?
      `${picker()}<span id="PODFLOW-sync"></span><button data-podflow="refresh" class="PODFLOW-btn">${ic('refresh',16)}刷新</button><button data-run="production" class="PODFLOW-btn PODFLOW-primary">${ic('shirt',17)}批量生产</button><button data-podflow="new" class="PODFLOW-btn">${ic('plus',17)}新建任务</button>`:'')
    if(!native)return heading+empty('请打开 PODFLOW 桌面版','浏览器不能直接读取仓库。请使用桌面快捷方式，或在仓库中运行 npm run desktop -- -Agents。')
    return heading+PODFLOWDispatch.timeline(product())+`<div id="PODFLOW-handoff">${body()}</div>`
  }
  function body(){
    return `${PODFLOWRuns.systemBar()}${problem||issues.length?`<p class="PODFLOW-alert" role="alert">${esc(problem||issues.join(' · '))}</p>`:''}
      <div class="PODFLOW-board"><aside class="PODFLOW-panel PODFLOW-jobs">
       <div class="PODFLOW-between"><h2>任务列表</h2><span class="PODFLOW-meta">${jobs.filter(j=>j.status==='running').length} 进行中 · ${jobs.length} 项</span></div>
       <div class="PODFLOW-tasklist">${jobs.map(row).join('')}</div>${timeline(active())}
      </aside><section class="PODFLOW-panel PODFLOW-album">${PODFLOWRuns.panel(active(),images,jobs)}${galleryView()}</section></div>
      <p class="PODFLOW-origin">${esc(root||'正在读取仓库…')}</p>`
  }
  function indicators(){
    const n=jobs.filter(j=>j.status==='running').length
    const nav=$('nav [data-go="6"]')
    if(nav){nav.classList.toggle('PODFLOW-live',n>0);nav.title=n?'执行中 '+n+' 项':'Agent 进度'}
    const sync=$('#PODFLOW-sync')
    if(sync)sync.textContent=problem?'读取异常':received?'本地同步 · '+new Date(received).toLocaleTimeString('zh-CN',{hour12:false}):'正在连接…'
  }
  function update(){
    const content=$('#PODFLOW-handoff')
    if(content){
      const top=$('.PODFLOW-tasklist')?.scrollTop||0
      const focus=content.contains(document.activeElement)?document.activeElement.dataset:null
      const expanded=content.querySelector('.PODFLOW-visionReport[open]')?.dataset.job
      const old=content.querySelector('.PODFLOW-threads[open]')
      const offset=old?.querySelector('div')?.scrollTop||0
      content.innerHTML=body()
      const current=content.querySelector('.PODFLOW-threads')
      const report=content.querySelector('.PODFLOW-visionReport')
      if(expanded&&report?.dataset.job===expanded)report.open=true
      if(old&&current&&current.dataset.batch===old.dataset.batch){current.open=true;current.querySelector('div').scrollTop=offset}
      if(focus)Array.from(content.querySelectorAll('[data-podflow]')).find(x=>x.dataset.podflow===focus.podflow&&x.dataset.key===focus.key)?.focus({preventScroll:true})
      $('.PODFLOW-tasklist').scrollTop=top
    }
    indicators()
  }
  function receive({data}){
    if(data.type==='shopfiles'){PODFLOWDispatch.receive(data);return}
    if(data.type==='webdata'){PODFLOWSources.received(data).catch(error);return}
    PODFLOWRuns.feedback(data)
    if(data.type==='environment'||data.type==='runIssue'||data.type==='settled'){update();return}
    if(data.type==='queued'){
      selectedId=queued=data.id;mode='job'
      note(data.launch?'正在启动执行器。':'已存到本地，可直接选择 Agent 执行。')
      return
    }
    if(data.type==='problem'){
      problem=data.message
      update();return
    }
    if(data.type!=='snapshot')return
    const priority={running:0,blocked:1,queued:2,failed:3,done:4}
    const filter=scope()
    if(data.flow&&data.flow.replace(/^\.maxwell\//,'.podflow/')!=='.podflow/flows/'+filter.space+'/'+(filter.spu||filter.ref||'inbox'))return
    jobs=data.jobs.filter(j=>Object.hasOwn(labels,j.status)&&PODFLOWFlow.matches(j,filter)).map(j=>({...j,images:j.images||[],history:(j.history||[]).filter(Boolean)})).sort((a,b)=>priority[a.status]-priority[b.status]||Date.parse(b.updated)-Date.parse(a.updated))
    const visible=new Set(jobs.flatMap(j=>j.printId?[...j.images,j.printId]:j.images))
    images=data.images.filter(i=>visible.has(i.id)&&/^[0-9a-f]{64}$/.test(i.sha)).sort((a,b)=>Date.parse(b.created)-Date.parse(a.created))
    issues=data.issues;root=data.root;problem='';received=lastHeartbeat=Date.now()
    if(queued){selectedId=queued;queued=''}
    if(mode==='job'&&jobs.find(j=>j.id===selectedId&&j.queue?.total>1&&j.queue.state==='running')&&
        !jobs.some(j=>j.batch===selectedId&&j.status==='done'))mode='batch'
    const selected=jobs.find(j=>j.id===selectedId)
    if((selected?.queue||selected?.provider)&&$('#toast')?.textContent==='正在启动执行器。')$('#toast').hidden=true
    const running=jobs.find(j=>j.batch&&j.batch===selected?.batch&&j.status==='running')
    if(running&&selected?.status==='done'&&mode==='job')selectedId=running.id
    if(!jobs.some(j=>j.id===selectedId))selectedId=''
    update()
  }
  async function compare(id){
    const owner=jobs.find(j=>j.vision&&j.status==='done'&&j.images.includes(id))
    const source=db.refs.flatMap(r=>r.blanks.map(b=>({id:r.id+'-'+b.id,file:b.file}))).find(b=>b.id===owner?.source)
    if(!source?.file)throw Error('当前工作区缺少这张底图。')
    const hash=await crypto.subtle.digest('SHA-256',POD.bytes(source.file))
    if(Array.from(new Uint8Array(hash),n=>n.toString(16).padStart(2,'0')).join('')!==owner.sourceHash)throw Error('底图内容已变更，请核对版本。')
    const rows=jobs.filter(j=>j.batch===owner.batch&&j.sourceHash===owner.sourceHash&&j.vision&&j.status==='done'&&j.images.length)
      .sort((a,b)=>parseInt(a.variant)-parseInt(b.variant)).flatMap(j=>{
        const item=images.find(i=>i.id===j.images[0])
        return item?[{id:item.id,label:'第 '+parseInt(j.variant)+' 张',file:media(item),status:item.review,report:j.report,warning:j.warning}]:[]
      })
    pop('对照审图 · '+esc(source.id),'<div id="PODFLOW-proofMount"></div>',true)
    PODFLOWProof.mount($('#PODFLOW-proofMount'),source.file.data,rows,rows.findIndex(r=>r.id===id))
  }
  function showPhoto(id){
    const item=images.find(i=>i.id===id)
    if(!item)return
    pop(esc(item.role||item.id),`<div class="PODFLOW-detail">${photo(item,false)}<div>
      <code>${esc(item.id)}</code><p>${esc(item.review||'待核对')}</p>
      ${jobs.some(j=>j.vision&&j.status==='done'&&j.images.includes(item.id))?`<button type="button" data-podflow="compare" data-key="${esc(item.id)}" class="PODFLOW-btn PODFLOW-primary">与底图对照</button>`:''}
      ${PODFLOWRuns.visionReport(jobs.find(j=>j.vision&&j.images.includes(item.id)),true)}
      <dl><dt>商品</dt><dd>${esc(item.product)}</dd><dt>版本</dt><dd>${esc(item.revision)}</dd>
      <dt>原始尺寸</dt><dd>${esc(item.size)} px</dd><dt>生成时间</dt><dd>${date(item.created)}</dd><dt>本地路径</dt><dd>${esc(item.path)}</dd></dl>
      <button data-podflow="enlarge" class="PODFLOW-btn">${ic('zoom',17)}切换原始尺寸</button></div></div>`,true)
  }
  async function copy(){
    const j=active()
    if(!j)return
    const text=j.id
    try{await navigator.clipboard.writeText(text);note('已复制')}
    catch{pop('复制到对话',area('handoff','选中后复制',text,'',5,'readonly'));modal.querySelector('textarea').select()}
  }
  function start(){
    if(!native)return
    native.addEventListener('message',receive)
    PODFLOWRuns.init()
    sync()
    document.addEventListener('change',e=>{
      if(e.target.id!=='PODFLOW-scope')return
      const x=e.target.value,p=db.products.find(p=>p.id===x)
      selectRef(p?.ref||x);state.prod=p?.id||'';render()
    })
    setInterval(()=>{
      if(document.hidden)return
      request()
      if(Date.now()-lastHeartbeat>60000){lastHeartbeat=Date.now();update()}
    },2000)
    document.addEventListener('visibilitychange',()=>{if(!document.hidden)request()})
    document.addEventListener('click',e=>{
      const el=e.target.closest('[data-podflow]')
      if(!el)return
      const {podflow,key}=el.dataset
      if(podflow==='new')return PODFLOWRuns.compose()
      if(podflow==='refresh')return request('refresh')
      if(podflow==='copy')return void copy()
      if(podflow==='compare')return compare(key).catch(error)
      if(podflow==='view')return showPhoto(key)
      if(podflow==='enlarge')return $('.PODFLOW-detail').classList.toggle('PODFLOW-real')
      if(podflow==='select'){selectedId=key;mode='job'}
      if(podflow==='all'||podflow==='batch'||podflow==='job')mode=podflow
      update()
    })
    document.addEventListener('error',e=>{
      if(e.target.matches?.('.PODFLOW-film img,.PODFLOW-detail img')){
        const why=document.createElement('span')
        why.textContent='图片缺失或校验失败，请重新核对清单。'
        why.className='PODFLOW-alert'
        e.target.replaceWith(why)
      }
    },true)
  }
  function switchSpace(){
    lastFlow='';sync()
  }
  return {start,page,indicators,switchSpace,sync}
})()
