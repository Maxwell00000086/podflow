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
  let jobs=[],images=[],issues=[],root='',selectedId='',mode='all',received=0,problem='',lastHeartbeat=0
  let queued='',waiting=false
  const active=()=>jobs.find(j=>j.id===selectedId)||jobs[0]
  function request(op='poll',extra={}){
    if(native)native.postMessage({op,...extra})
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
    if(!j)return `<p class="Maxwell-place">先在这里写下需求，或让 Agent 在仓库中开始任务。</p>`
    const history=[...j.history].reverse()
    const stale=j.status==='running'&&Date.now()-Date.parse(j.updated)>15*60*1000
    return `<section class="Maxwell-events">
      <div class="Maxwell-between"><h3>任务记录</h3><button data-mx="copy">${ic('copy',14)} ${j.status==='queued'?'复制交接语':'复制编号'}</button></div>
      <code>${esc(j.id)}</code>
      ${j.status==='queued'?'<p>把交接语发给已打开本仓库的 Agent，它认领后会在这里更新。</p>':''}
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
      <div class="Maxwell-toggle"><button data-mx="all" aria-pressed="${mode==='all'}" class="${mode==='all'?'Maxwell-current':''}">全部 ${images.length}</button>
      <button data-mx="job" aria-pressed="${mode==='job'}" class="${mode==='job'?'Maxwell-current':''}" ${j?'':'disabled'}>本任务 ${current.length}</button></div></div>
      ${missing.length?`<p class="Maxwell-alert">清单暂缺 ${esc(missing.join(' / '))}</p>`:''}
      ${visible.length?`<div class="Maxwell-photos">${visible.map(i=>`<button class="Maxwell-shot" data-mx="view" data-key="${esc(i.id)}">
        <span class="Maxwell-film">${photo(i)}<span>${ic('zoom',18)}</span></span>
        <strong>${esc(i.role||i.id)}</strong><code>${esc(i.id)}</code>
        <span class="Maxwell-info">${esc(i.review||'未记录审核状态')}</span>
      </button>`).join('')}</div>`:
      `<div class="Maxwell-place">${ic('image',32)}<h3>${mode==='job'?'这项任务还没有关联图片':'暂时没有生产图片'}</h3><p>${mode==='job'?'有图后，执行者可以按图片编号关联到这项任务。':'将成图与任务 CSV 核对后，运行项目的刷新图片清单脚本。'}</p></div>`}
      <footer class="Maxwell-shelf">${ic('check',15)} ${mode==='all'?'含历史底图和测试图，按生成时间排列':'只显示执行者明确关联的图片'} · 点击可查看原图和审核状态</footer>`
  }
  function page(){
    const heading=head('Agent 进度',native?'查看本地任务与生产图片，进度由 Codex 或其他 Agent 回报。':'独立桌面版可追踪 Agent 任务。',native?
      `<span id="Maxwell-sync"></span><button data-mx="refresh" class="Maxwell-btn">${ic('refresh',16)}刷新</button><button data-mx="new" class="Maxwell-btn Maxwell-primary">${ic('plus',17)}写需求</button>`:'')
    if(!native)return heading+empty('请打开 Maxwell POD Studio 桌面版','浏览器不能直接读取仓库。请使用桌面快捷方式，或在仓库中运行 npm run desktop -- -Agents。')
    return heading+`<div id="Maxwell-handoff">${body()}</div>`
  }
  function body(){
    return `${problem||issues.length?`<p class="Maxwell-alert" role="alert">${esc(problem||issues.join(' · '))}</p>`:''}
      <div class="Maxwell-board"><aside class="Maxwell-panel Maxwell-jobs">
       <div class="Maxwell-between"><h2>任务列表</h2><span class="Maxwell-meta">${jobs.filter(j=>j.status==='running').length} 进行中 · ${jobs.length} 项</span></div>
       <div class="Maxwell-tasklist">${jobs.map(row).join('')}</div>${timeline(active())}
      </aside><section class="Maxwell-panel Maxwell-album">${galleryView()}</section></div>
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
    if(data.type==='queued'){
      waiting=false;selectedId=queued=data.id;mode='job'
      if($('#Maxwell-request'))dialog.close()
      note('已保存到本地，请复制交接语给 Agent。')
      return
    }
    if(data.type==='problem'){
      problem=data.message;waiting=false
      if($('#Maxwell-request')){$('#Maxwell-submit').disabled=false;note(problem)}
      update();return
    }
    if(data.type!=='snapshot')return
    const priority={running:0,blocked:1,queued:2,failed:3,done:4}
    jobs=data.jobs.filter(j=>Object.hasOwn(labels,j.status)).map(j=>({...j,images:j.images||[],history:(j.history||[]).filter(Boolean)})).sort((a,b)=>priority[a.status]-priority[b.status]||Date.parse(b.updated)-Date.parse(a.updated))
    images=data.images.filter(i=>/^[0-9a-f]{64}$/.test(i.sha)).sort((a,b)=>Date.parse(b.created)-Date.parse(a.created))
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
  function compose(){
    pop('写给 Agent 的需求',`<form id="Maxwell-request">
      <p>需求只存到这个仓库。提交后复制交接语，发给 Codex 或其他 Agent 即可认领。</p>
      ${field('title','任务名','','例如 第 09 张白模的设计评审','required maxlength="120"')}
      ${area('brief','任务说明','','写下版型编号、需要的结果与限制。请勿填写密钥或客户隐私。',5,'required maxlength="500"')}
      <button id="Maxwell-submit" class="Maxwell-btn Maxwell-primary" type="submit">加入待认领列表</button></form>`)
    $('#Maxwell-request').onsubmit=e=>{
      e.preventDefault()
      const {title,brief}=e.target.elements
      if(!title.value.trim()||!brief.value.trim())return note('请填写任务名和说明。')
      if(waiting)return
      waiting=true;$('#Maxwell-submit').disabled=true
      request('enqueue',{title:title.value.trim(),note:brief.value.trim()})
    }
  }
  async function copy(){
    const j=active()
    if(!j)return
    const text=j.status==='queued'?`请在 Maxwell POD Studio 仓库读取 AGENTS.md，再运行 node tools/agent.cjs show ${j.id}，认领这项本地需求并在执行时回报进度。仅执行已授权的内容。`:j.id
    try{await navigator.clipboard.writeText(text);note('已复制')}
    catch{pop('复制到对话',area('handoff','选中后复制',text,'',5,'readonly'));modal.querySelector('textarea').select()}
  }
  function start(){
    if(!native)return
    native.addEventListener('message',receive)
    request('refresh')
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
      if(mx==='new')return compose()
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
  return {start,page,indicators}
})()
