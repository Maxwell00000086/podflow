/* Maxwell · local Agent activity and verified production gallery.
   Inbound messages are data only. No AI commands run in this window. */
'use strict'
const MaxwellFeed=(()=>{
  const native=location.origin==='https://studio.maxwell.test'&&window.chrome?.webview
  const labels={queued:'待认领',running:'进行中',done:'已完成',failed:'失败',blocked:'受阻'}
  const clock=new Intl.DateTimeFormat('zh-CN',{month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hour12:false})
  const date=x=>Number.isFinite(Date.parse(x))?clock.format(new Date(x)):'时间未知'
  const media=i=>'https://media.maxwell.invalid/Maxwell-media/'+i.sha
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
  const scope=()=>MaxwellFlow.scope(db,product(),ref())
  function sync(){
    if(!native)return
    const key=JSON.stringify(scope())
    if(lastFlow===key)return
    lastFlow=key;images=[];jobs=[];issues=[];selectedId=queued='';mode='all';problem='';received=0
    request('refresh')
  }
  function picker(){
    const values=[...db.products.map(p=>[p.id,p.id+' · '+(p.title||p.theme)]),...db.refs.map(r=>[r.id,r.id+' · '+r.name+' / 版型任务'])]
    return values.length?`<select id="Maxwell-scope" aria-label="当前商品或版型">${opts(values,product()?.id||ref()?.id)}</select>`:''
  }
  function stamp(j){
    const delayed=j.status==='running'&&Date.now()-Date.parse(j.updated)>15*60*1000
    return `<span class="Maxwell-state" data-status="${j.status}">${delayed?'等待更新':labels[j.status]}</span>`
  }
  function row(j){
    const on=active()===j
    return `<button class="Maxwell-task" data-mx="select" data-key="${esc(j.id)}" aria-pressed="${on}">
      <span class="Maxwell-between"><span>${esc(j.agent||'未分配')}</span>${stamp(j)}</span>
      <strong>${esc(j.title)}</strong>
      ${j.status==='queued'?'':`<span class="Maxwell-progress"><progress aria-label="已完成步骤" value="${j.done}" max="${j.total}"></progress>${j.done} / ${j.total}</span>`}
      <span class="Maxwell-between"><time>${date(j.updated)}</time><span>${j.images.length} 张</span></span></button>`
  }
  function timeline(j){
    if(!j)return `<p class="Maxwell-place">点「新建任务」，直接运行或先保存文字。</p>`
    const history=[...j.history].reverse()
    const stale=j.status==='running'&&Date.now()-Date.parse(j.updated)>15*60*1000
    return `<section class="Maxwell-events">
      <div class="Maxwell-between"><h3>任务记录</h3><button data-mx="copy">${ic('copy',14)} 复制编号</button></div>
      <code>${esc(j.id)}</code>
      ${j.status==='queued'?'<p>选中任务后，可直接选择 Agent 执行。</p>':''}
      ${j.brief&&j.status!=='queued'?`<details><summary>最初的需求</summary><p>${esc(j.brief)}</p></details>`:''}
      ${stale?'<p>超过 15 分钟未收到进展，任务状态以执行者回报为准。</p>':''}
      <ol>${history.map(h=>`<li><time>${date(h.at)} · ${esc(labels[h.status]||'更新')}</time><div>${esc(h.note)}</div></li>`).join('')}</ol>
    </section>`
  }
  function galleryView(){
    const j=active(),ids=j?.images||[], current=images.filter(i=>ids.includes(i.id))
    const visible=mode==='all'?images:current
    const missing=ids.filter(id=>!images.some(i=>i.id===id))
    return `<div class="Maxwell-between Maxwell-albumhead"><h2>生产图片</h2>
      <div class="Maxwell-toggle"><button data-mx="all" aria-pressed="${mode==='all'}" class="${mode==='all'?'Maxwell-current':''}">本流程 ${images.length}</button>
      <button data-mx="job" aria-pressed="${mode==='job'}" class="${mode==='job'?'Maxwell-current':''}" ${j?'':'disabled'}>本任务 ${current.length}</button></div></div>
      ${missing.length?`<p class="Maxwell-alert">清单暂缺 ${esc(missing.join(' / '))}</p>`:''}
      ${visible.length?`<div class="Maxwell-photos">${visible.map(i=>`<button class="Maxwell-shot" data-mx="view" data-key="${esc(i.id)}">
        <span class="Maxwell-film">${photo(i)}<span>${ic('zoom',18)}</span></span>
        <strong>${esc(i.role||i.id)}</strong><code>${esc(i.id)}</code>
        <span class="Maxwell-info">${esc(i.review||'未记录审核状态')}</span>
      </button>`).join('')}</div>`:
      `<div class="Maxwell-place">${ic('image',32)}<h3>${mode==='job'?'这项任务还没有关联图片':'暂时没有生产图片'}</h3><p>${mode==='job'?'有图后，执行者可以按图片编号关联到这项任务。':'当前商品有成图后，将在这里显示。'}</p></div>`}
      <footer class="Maxwell-shelf">${ic('check',15)} ${mode==='all'?'仅含当前流程关联的图片':'只显示执行者明确关联的图片'} · 点击可查看原图和审核状态</footer>`
  }
  function page(){
    sync()
    const heading=head('Agent 进度',native?'只显示当前商品或版型的任务。切换后可查看其他商品。':'独立桌面版可追踪 Agent 任务。',native?
      `${picker()}<span id="Maxwell-sync"></span><button data-mx="refresh" class="Maxwell-btn">${ic('refresh',16)}刷新</button><button data-mx="new" class="Maxwell-btn Maxwell-primary">${ic('plus',17)}新建任务</button>`:'')
    if(!native)return heading+empty('请打开 Maxwell POD Studio 桌面版','浏览器不能直接读取仓库。请使用桌面快捷方式，或在仓库中运行 npm run desktop -- -Agents。')
    return heading+MaxwellDispatch.timeline(product())+`<div id="Maxwell-handoff">${body()}</div>`
  }
  function body(){
    return `${MaxwellRuns.systemBar()}${problem||issues.length?`<p class="Maxwell-alert" role="alert">${esc(problem||issues.join(' · '))}</p>`:''}
      <div class="Maxwell-board"><aside class="Maxwell-panel Maxwell-jobs">
       <div class="Maxwell-between"><h2>任务列表</h2><span class="Maxwell-meta">${jobs.filter(j=>j.status==='running').length} 进行中 · ${jobs.length} 项</span></div>
       <div class="Maxwell-tasklist">${jobs.map(row).join('')}</div>${timeline(active())}
      </aside><section class="Maxwell-panel Maxwell-album">${MaxwellRuns.panel(active(),images)}${galleryView()}</section></div>
      <p class="Maxwell-origin">${esc(root||'正在读取仓库…')}</p>`
  }
  function indicators(){
    const n=jobs.filter(j=>j.status==='running').length
    const nav=$('nav [data-go="6"]')
    if(nav){nav.classList.toggle('Maxwell-live',n>0);nav.title=n?'执行中 '+n+' 项':'Agent 进度'}
    const sync=$('#Maxwell-sync')
    if(sync)sync.textContent=problem?'读取异常':received?'本地同步 · '+new Date(received).toLocaleTimeString('zh-CN',{hour12:false}):'正在连接…'
  }
  function update(){
    const content=$('#Maxwell-handoff')
    if(content){
      const top=$('.Maxwell-tasklist')?.scrollTop||0
      const focus=content.contains(document.activeElement)?document.activeElement.dataset:null
      content.innerHTML=body()
      if(focus)Array.from(content.querySelectorAll('[data-mx]')).find(x=>x.dataset.mx===focus.mx&&x.dataset.key===focus.key)?.focus({preventScroll:true})
      $('.Maxwell-tasklist').scrollTop=top
    }
    indicators()
  }
  function receive({data}){
    if(data.type==='shopfiles'){MaxwellDispatch.receive(data);return}
    if(data.type==='webdata'){MaxwellSources.received(data).catch(error);return}
    MaxwellRuns.feedback(data)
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
    if(data.flow&&data.flow!=='.maxwell/flows/'+filter.space+'/'+(filter.spu||filter.ref||'inbox'))return
    jobs=data.jobs.filter(j=>Object.hasOwn(labels,j.status)&&MaxwellFlow.matches(j,filter)).map(j=>({...j,images:j.images||[],history:(j.history||[]).filter(Boolean)})).sort((a,b)=>priority[a.status]-priority[b.status]||Date.parse(b.updated)-Date.parse(a.updated))
    const visible=new Set(jobs.flatMap(j=>j.images))
    images=data.images.filter(i=>visible.has(i.id)&&/^[0-9a-f]{64}$/.test(i.sha)).sort((a,b)=>Date.parse(b.created)-Date.parse(a.created))
    issues=data.issues;root=data.root;problem='';received=lastHeartbeat=Date.now()
    if(queued){selectedId=queued;queued=''}
    if(!jobs.some(j=>j.id===selectedId))selectedId=''
    update()
  }
  function showPhoto(id){
    const item=images.find(i=>i.id===id)
    if(!item)return
    pop(esc(item.role||item.id),`<div class="Maxwell-detail">${photo(item,false)}<div>
      <code>${esc(item.id)}</code><p>${esc(item.review||'待核对')}</p>
      <dl><dt>商品</dt><dd>${esc(item.product)}</dd><dt>版本</dt><dd>${esc(item.revision)}</dd>
      <dt>原始尺寸</dt><dd>${esc(item.size)} px</dd><dt>生成时间</dt><dd>${date(item.created)}</dd><dt>本地路径</dt><dd>${esc(item.path)}</dd></dl>
      <button data-mx="enlarge" class="Maxwell-btn">${ic('zoom',17)}切换原始尺寸</button></div></div>`,true)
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
    MaxwellRuns.init()
    sync()
    document.addEventListener('change',e=>{
      if(e.target.id!=='Maxwell-scope')return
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
      const el=e.target.closest('[data-mx]')
      if(!el)return
      const {mx,key}=el.dataset
      if(mx==='new')return MaxwellRuns.compose()
      if(mx==='refresh')return request('refresh')
      if(mx==='copy')return void copy()
      if(mx==='view')return showPhoto(key)
      if(mx==='enlarge')return $('.Maxwell-detail').classList.toggle('Maxwell-real')
      if(mx==='select'){selectedId=key;mode='job'}
      if(mx==='all'||mx==='job')mode=mx
      update()
    })
    document.addEventListener('error',e=>{
      if(e.target.matches?.('.Maxwell-film img,.Maxwell-detail img')){
        const why=document.createElement('span')
        why.textContent='图片缺失或校验失败，请重新核对清单。'
        why.className='Maxwell-alert'
        e.target.replaceWith(why)
      }
    },true)
  }
  function switchSpace(){
    lastFlow='';sync()
  }
  return {start,page,indicators,switchSpace,sync}
})()
