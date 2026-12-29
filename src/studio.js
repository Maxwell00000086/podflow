/* PODFLOW · Maxwell · MIT · single-user local workspace */
'use strict'
const $=sel=>document.querySelector(sel)
const esc=v=>String(v??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;')
const paths={
  progress:'M3 4h18v13H3zM8 21h8M12 17v4M6 11h3l2-4 3 7 2-4h2',
  refresh:'M20 4v6h-6M4 20v-6h6M5 9a8 8 0 0 1 14-2l1 3M4 14l1 3a8 8 0 0 0 14-2',
  grid:'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
  shirt:'M8 3a4 4 0 0 0 8 0l6 3-2 5-3-1v11H7V10l-3 1-2-5z',
  star:'M10 4Q10 12 2 12Q10 12 10 21Q10 12 18 12Q10 12 10 4ZM18 2v6M15 5h6M20 16v4M18 18h4',
  box:'m3 7 9-5 9 5v10l-9 5-9-5zM3 7l9 5 9-5M12 12v10M7.5 4.5l9 5',
  down:'M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5',
  save:'M5 19A5 5 0 0 1 5 9a7 7 0 0 1 13.6 0A5 5 0 0 1 19 19ZM9 13l2 2 4-4',
  book:'M12 6C10 4 6 4 2 4v15q7-1 10 1 3-2 10-1V4q-7 0-10 2v14',
  plus:'M12 5v14M5 12h14',
  search:'M17 10a7 7 0 1 0-14 0 7 7 0 1 0 14 0Zm-2 5 6 6',
  check:'m4 12 5 5L20 6',
  arrow:'M4 12h16m-6-6 6 6-6 6',
  x:'M5 5l14 14M5 19 19 5',
  zoom:'M4 9V4h5m6 0h5v5M4 15v5h5m6 0h5v-5',
  focus:'M8 3H3v5m13-5h5v5M3 16v5h5m8 0h5v-5M8 8h8v8H8z',
  edit:'m15 5 4 4m-2-6 4 4L8 20l-5 1 1-5z',
  up:'M12 16V3m-5 5 5-5 5 5M4 15v5h16v-5',
  copy:'M9 9h12v12H9zM5 15H3V3h12v2',
  image:'M3 4h18v16H3zM3 17l6-6 4 4 3-3 5 5M16 8h1',
  alert:'M12 3 2 21h20ZM12 9v5m0 3v.3',
  left:'m14 5-7 7 7 7',
  right:'m10 5 7 7-7 7'
}
const ic=(key,n=18)=>`<svg width="${n}" height="${n}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${paths[key]}"/></svg>`
const kinds=['单品','模特','上身拼图']
const roles=['主图','背面','细节','上身','印花稿']
const categories=['全部素材','单品','模特','上身拼图','低清']
const label={'单品':'单品展示','模特':'模特上身','上身拼图':'正背拼图','低清':'低分辨率'}
const baseSet=JSON.parse($('#seed').textContent)
const state={step:1,ref:'',prod:'',filter:categories[0],search:'',mark:true,compare:false,checked:new Set(),draft:'',brief:'',art:null}
const main=$('#main'), dialog=$('#dialog'), modal=$('#modal')
let db,storage,revision=0,inMemory=false,saveTimer,toastTimer,locked=false
const ref=()=>db.refs.find(x=>x.id===state.ref)
const product=()=>db.products.find(x=>x.id===state.prod)
const active=()=>ref()?.blanks.at(-1)
const pinned=p=>db.refs.find(r=>r.id===p.ref)?.blanks.find(b=>b.id===p.bid)
const colors=p=>{try{return POD.options(p.colors)}catch{return []}}
const specs=p=>{try{return POD.variants(p)}catch{return []}}
dialog.addEventListener('close',()=>{if(!dialog.open&&dialog.contains($('#toast')))document.body.append($('#toast'))})
function note(text){
  const holder=dialog.open?dialog:document.body
  if($('#toast').parentElement!==holder)holder.append($('#toast'))
  $('#toast').textContent=text;$('#toast').hidden=false
  clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('#toast').hidden=true,3600)
}
function error(e){console.warn(e);note(e.message||String(e))}
function status(text){
  $('#save').innerHTML=ic('save')+'<span>'+esc(text)+'</span>'
  $('#save').classList.toggle('PODFLOW-warn',inMemory||locked)
}
function fresh(){
  return {v:1,refs:structuredClone(baseSet),products:[]}
}
async function init(){
  $('#help').innerHTML=ic('book')+'<span>工作流</span>'
  status('本地工作区')
  try{
    const op=indexedDB.open('maxwell-pod-v1-'+location.pathname,1)
    op.onupgradeneeded=()=>op.result.createObjectStore('projects')
    storage=await new Promise((ok,no)=>{op.onsuccess=()=>ok(op.result);op.onerror=()=>no(op.error)})
    const read=storage.transaction('projects').objectStore('projects').get('current')
    const saved=await new Promise((ok,no)=>{read.onsuccess=()=>ok(read.result);read.onerror=()=>no(read.error)})
    db=saved?.db||fresh();revision=saved?.rev||0
    if(saved)status('已存本机')
  }catch{db=fresh();inMemory=true;status('临时模式');note('浏览器未开放本地存储，离开前请导出备份。')}
  PODFLOWSpaces.prepare(db)
  for(const r of db.refs)r.reserved=baseSet.find(x=>x.id===r.id)?.reserved||r.reserved||[]
  selectRef(db.refs.find(r=>r.id==='MX-009')?.id||db.refs[0]?.id)
  db.products.forEach(p=>state.checked.add(p.id))
  PODFLOWFeed.start()
  if(location.hash==='#agents')state.step=6
  render()
  await PODFLOWUpdates.init()
  if(location.hash==='#themes'&&db.refs.length)goto(3)
  if(location.hash==='#review'&&ref()?.blanks.length&&!localStorage.getItem('maxwell-previewed')){
    compareAll()
    localStorage.setItem('maxwell-previewed','1')
  }
}
function save(){
  for(const p of db.products){
    if(p.sheet&&p.sheet!==PODFLOWFlow.current(p)){
      delete p.sheet;delete p.live;delete p.imported
    }
  }
  if(inMemory||locked)return
  clearTimeout(saveTimer);status('保存中')
  saveTimer=setTimeout(flush,250)
}
function flush(){
  if(!saveTimer||inMemory||locked)return
  clearTimeout(saveTimer);saveTimer=0
  const tx=storage.transaction('projects','readwrite')
  const os=tx.objectStore('projects'),req=os.get('current')
  req.onsuccess=()=>{
    if((req.result?.rev||0)!==revision){locked=true;tx.abort();return}
    os.put({db,rev:revision+1},'current')
  }
  tx.oncomplete=()=>{revision++;status('已存本机')}
  tx.onabort=()=>{
    inMemory=true;status('请备份')
    note(locked?'另一个窗口写入了数据。当前修改仅在本页，请备份。':'本地存储失败，请立即下载备份。')
  }
}
document.addEventListener('visibilitychange',()=>{if(document.hidden)flush()})
window.addEventListener('pagehide',flush)
function selectRef(id){
  state.ref=id;state.compare=false
  state.prod=db.products.filter(p=>p.ref===id).at(-1)?.id||''
}
function goto(step){
  if(!db.refs.length&&[2,3].includes(step)){note('请先导入服装素材。');return}
  if(step===4&&!product()&&db.products.length){
    state.prod=db.products.at(-1).id;state.ref=product().ref
  }
  state.step=step;render();window.scrollTo(0,0)
}
const btn=(a,t,i='',cls='',attr='')=>`<button class="PODFLOW-btn ${cls}" data-action="${a}" ${attr}>${i?ic(i,17):''}${t}</button>`
const act=(a,t,i,attr='')=>`<button class="PODFLOW-icon" title="${esc(t)}" aria-label="${esc(t)}" data-action="${a}" ${attr}>${ic(i)}</button>`
const pic=(file,alt='',cls='')=>`<img class="${cls}" alt="${esc(alt)}" src="${file.data}" draggable="false">`
const size=file=>file.w+' × '+file.h
const opts=(values,val)=>values.map(x=>{const [v,t]=Array.isArray(x)?x:[x,x];return `<option value="${esc(v)}" ${v===val?'selected':''}>${esc(t)}</option>`}).join('')
const field=(k,t,v,ph='',attr='')=>`<label class="PODFLOW-field">${t}<input name="${k}" value="${esc(v)}" placeholder="${esc(ph)}" ${attr}></label>`
const area=(k,t,v,ph='',rows=3,attr='')=>`<label class="PODFLOW-field">${t}<textarea name="${k}" rows="${rows}" placeholder="${esc(ph)}" ${attr}>${esc(v)}</textarea></label>`
const select=(k,t,items,v,attr='')=>`<label class="PODFLOW-field">${t}<select name="${k}" ${attr}>${opts(items,v)}</select></label>`
const head=(title,sub,actions='')=>`<div class="PODFLOW-heading"><div><h1>${title}</h1><p>${sub}</p></div><div class="PODFLOW-row PODFLOW-actions">${actions}</div></div>`
const empty=(title,copy,action='')=>`<div class="PODFLOW-empty">${ic('shirt',44)}<h2>${title}</h2><p>${copy}</p>${action}</div>`
const next=(n,t)=>`<button class="PODFLOW-btn PODFLOW-primary" data-go="${n}">${t}${ic('arrow')}</button>`
const chooseRef=()=>`<select aria-label="切换素材" name="chooseRef">${opts(db.refs.map(r=>[r.id,r.id+'  /  '+r.name]),state.ref)}</select>`
const chooseProduct=()=>`<select aria-label="切换商品" name="chooseProduct">${opts(db.products.map(p=>[p.id,p.id+'  /  '+p.theme]),state.prod)}</select>`
function render(){
  PODFLOWFeed.sync()
  PODFLOWSpaces.navigation()
  main.innerHTML=[gallery,blank,design,goods,batch,PODFLOWFeed.page,PODFLOWSources.page][state.step-1]()
  PODFLOWFeed.indicators()
  if(state.step===2)draw()
  if(state.step===3&&$('#proof'))refreshProof()
}
function pop(title,body,wide=false){
  dialog.className=wide?'PODFLOW-wide':''
  modal.innerHTML=`<div class="PODFLOW-dlgtitle"><h2>${title}</h2>${act('close','关闭','x')}</div><div class="PODFLOW-dlgbody">${body}</div>`
  if(!dialog.open)dialog.showModal()
  dialog.scrollTop=0
}
function byKind(r,k){return k===categories[0]||r.kind===k||(k==='低清'&&POD.low(r))}
function matches(){
  const q=state.search.toLowerCase().trim()
  return db.refs.filter(r=>byKind(r,state.filter)&&(r.id+' '+r.name+' '+r.original.name).toLowerCase().includes(q))
}
function tiles(){
  return matches().map(r=>`<button class="PODFLOW-tile ${state.ref===r.id?'PODFLOW-selected':''}" data-ref="${r.id}" aria-pressed="${state.ref===r.id}">
    <span class="PODFLOW-thumb">${pic(r.original,r.name)}${r.id===state.ref?'<b>'+ic('check',16)+'</b>':''}${POD.low(r)?'<i>低清</i>':r.blanks.some(b=>b.ok)?'<i class="PODFLOW-done">已有底图</i>':''}</span>
    <span class="PODFLOW-caption"><strong>${esc(r.name)}</strong><span>${r.id} <em>·</em> ${size(r.original)}</span></span>
    </button>`).join('')||empty('没有匹配的素材','尝试其他编号、分类或服装名称。',btn('reset','查看全部'))
}
function markers(r){
  return r.rects.map(([x,y,w,h],i)=>`<span class="PODFLOW-zone" style="left:${x}%;top:${y}%;width:${w}%;height:${h}%"><i>${i+1}</i></span>`).join('')
}
function target(r,edit=false){
  return `<div class="PODFLOW-target ${edit?'PODFLOW-edit':''}">${pic(r.original,r.name)}<div class="PODFLOW-marks" ${!edit&&!state.mark?'hidden':''}>${markers(r)}</div></div>`
}
function inspector(){
  const r=ref()
  if(!r)return ''
  return `<section class="PODFLOW-panel PODFLOW-inspect">
    <div class="PODFLOW-between"><div class="PODFLOW-eyebrow"><span class="PODFLOW-dot"></span>素材详情</div><div class="PODFLOW-row">${act('editRef','编辑素材说明','edit')}${act('zoom','放大原图','zoom')}</div></div>
    <div class="PODFLOW-largepic">${target(r)}
      <button class="PODFLOW-switch ${state.mark?'PODFLOW-on':''}" data-action="mark" aria-pressed="${state.mark}">${ic('focus',15)}检查区</button></div>
    <div class="PODFLOW-between"><h2>${esc(r.name)}</h2><span class="PODFLOW-tag">${label[r.kind]}</span></div>
    <div class="PODFLOW-meta">${r.id} <em>·</em> ${size(r.original)} px <em>·</em> ${POD.ext(r.original).toUpperCase()}</div>
    <dl><dt>保留</dt><dd>${esc(r.keep)}</dd><dt>替换</dt><dd>${esc(r.remove)}</dd></dl>
    ${POD.low(r)?'<p class="PODFLOW-alert">分辨率较低，建议补充高清原图。</p>':''}
    <div class="PODFLOW-fill">${PODFLOWSources.solo()}${r.blanks.length?btn('compareAll','原图与底图对比','image'):''}${next(2,r.blanks.length?'查看版型底图':'制作版型底图')}</div>
    </section>`
}
function gallery(){
  return head('版型素材库','选择服装原图，确定需要保留的结构和替换的图案。',`<label class="PODFLOW-search">${ic('search')}<input id="search" type="search" value="${esc(state.search)}" placeholder="搜索名称或编号" aria-label="搜索素材"></label>${db.refs.length?btn('bulk','批量底图','shirt'):''}${btn('upload','导入素材','plus','PODFLOW-primary')}`)+
  PODFLOWSources.entrances()+
  (db.refs.length?`<div class="PODFLOW-library"><div class="PODFLOW-left">
  <div class="PODFLOW-filters">${categories.map(k=>`<button class="${k===state.filter?'PODFLOW-current':''}" data-filter="${k}">${label[k]||k}<small>${db.refs.filter(r=>byKind(r,k)).length}</small></button>`).join('')}</div>
  <div id="tiles">${tiles()}</div></div><aside id="inspect">${matches().length?inspector():''}</aside></div>`:
  `<div class="PODFLOW-drop">${empty('从一张服装原图开始','拖放或批量导入 JPG、PNG、WebP，图片只保存在本机浏览器中。',btn('upload','选择图片','up','PODFLOW-primary'))}</div>`)
}

function blank(){
  const r=ref(),b=active()
  return head('版型底图','先清理旧主题，核对布纹和结构后再复用。',chooseRef())+
  `<div class="PODFLOW-split"><div class="PODFLOW-panel PODFLOW-work">
    <div class="PODFLOW-between"><h2>${state.compare&&b?'回传底图 · '+b.id:'原图 · '+esc(r.name)}</h2>
      <div class="PODFLOW-row">${b?btn('compareAll','对比底图','image','PODFLOW-mini')+btn('compare',state.compare?'切换原图':'最新底图','','PODFLOW-mini'):''}${act('zoom','放大','zoom')}</div></div>
    <div class="PODFLOW-canvas">${state.compare&&b?pic(b.file):target(r,true)}</div>
    ${state.compare&&b?`<p>原图 ${size(r.original)} px　回传 ${size(b.file)} px</p>`:`<div class="PODFLOW-between"><p>在原图上拖动，标记需要检查的区域。框不会写入图片。</p>${btn('undo','撤销末框','','PODFLOW-mini')}</div>`}
    <p class="PODFLOW-tip">${esc(r.hint)}</p>
    </div><section class="PODFLOW-panel PODFLOW-work">
    <div class="PODFLOW-between"><h2>底图处理</h2>${btn('editRef','编辑说明','edit','PODFLOW-mini')}</div>
    <div class="PODFLOW-toggle">${['保留原色','中性白坯'].map(k=>`<button data-mode="${k}" class="${r.mode===k?'PODFLOW-current':''}">${k}</button>`).join('')}</div>
    <dl><dt>保留</dt><dd>${esc(r.keep)}</dd><dt>清理</dt><dd>${esc(r.remove)}</dd><dt>色区</dt><dd>${esc(r.tint)}</dd></dl>
    ${POD.low(r)?'<p class="PODFLOW-alert">短边小于 600 px，仅建议试构图。</p>':''}
    <details><summary>查看底图提示词</summary><pre>${esc(POD.blankPrompt(r))}</pre></details>
    ${US.cached(r)?'<p class="PODFLOW-tip">已有 '+US.cached(r).id+'，可直接在主题库选择并复用。无需再次制作。</p>':''}
    <div class="PODFLOW-row">${btn('blankPack','下载 AI 任务包','down','PODFLOW-primary') }${PODFLOWRuns.enabled()?'<button type="button" class="PODFLOW-btn" data-run="base">选择渠道做底图</button>':btn('copyBlank','复制提示词','copy')}</div>
    <p>可下载任务包离线交接。桌面版可直接交给已登录的 Codex。</p><hr>
    <div class="PODFLOW-row">${btn('asBlank','原图就是白模','check','PODFLOW-mini')}<small>直接核对原件，无需重新出图</small></div>
    <div class="PODFLOW-between"><h2>回传与审核</h2>${btn('addBlank','回传底图','up','PODFLOW-mini')}</div>
    ${r.blanks.length?r.blanks.slice().reverse().map(x=>`<div class="PODFLOW-line">${pic(x.file)}<div><b>${x.id} · ${esc(x.mode)}</b><p>${size(x.file)} · ${x.ok?'已确认':'待核对'}</p></div>${act('viewBlank','查看版本','zoom','data-id="'+x.id+'"')}</div>`).join(''):'<p>查看回传图时，请核对缝线、领口、褶皱和旧图案残留。</p>'}
    ${b&&!b.ok?btn('viewBlank','核对最新底图','check','PODFLOW-primary','data-id="'+b.id+'"'):''}
    <div class="PODFLOW-fill">${next(3,r.blanks.some(b=>b.ok)?'开始主题设计':'先规划主题')}</div>
    </section></div>`
}
function draw(){
  const el=$('.PODFLOW-target.PODFLOW-edit')
  if(!el)return
  let origin=undefined, temp
  const xy=e=>{const d=el.getBoundingClientRect();return [(e.clientX-d.x)/d.width,(e.clientY-d.y)/d.height].map(v=>Math.max(0,Math.min(100,v*100)))}
  function rect(e){
    const [a,b]=origin,[c,d]=xy(e)
    return [Math.min(a,c),Math.min(b,d),Math.abs(a-c),Math.abs(b-d)].map(n=>Math.round(100*n)/100)
  }
  el.onpointerdown=e=>{
    if(e.button||origin)return
    el.setPointerCapture(e.pointerId);origin=xy(e)
    temp=document.createElement('span');temp.className='PODFLOW-zone'
    el.append(temp)
  }
  el.onpointermove=e=>{
    if(!origin)return
    const [x,y,w,h]=rect(e)
    temp.style.cssText=`left:${x}%;top:${y}%;width:${w}%;height:${h}%`
  }
  el.onpointercancel=()=>{origin=null;temp?.remove()}
  el.onpointerup=e=>{
    if(!origin)return
    const v=rect(e);origin=null;temp.remove()
    if(v[2]<1||v[3]<1)return
    ref().rects.push(v);save();render()
  }
}
const themes=[
  ['高山营地','以松林、山脊和一颗晨星为主体，靛蓝与暖橙两色，采用简洁的户外徽章构图。'],
  ['远洋帆影','以帆船、航线与海浪组成流动图形，深海蓝和象牙白，保留大面积布料留白。'],
  ['复古赛车','原创双弯赛道与几何速度线，砖红和米白，使用斜向动势，不出现汽车品牌。']
]
function customDesign(){
  const r=ref(),b=r.blanks.filter(b=>b.ok).at(-1),ps=db.products.filter(p=>p.ref===r.id&&!p.recipe)
  return head('主题设计','每行一个主题，自动分配独立 SPU。已有商品会保留创建时的底图版本。',chooseRef())+
  `<div class="PODFLOW-split"><div class="PODFLOW-panel PODFLOW-work"><div class="PODFLOW-between"><h2>${esc(r.name)}</h2><span class="PODFLOW-tag">${b?'底图 '+b.id:'仅原图参考'}</span></div>
    <div class="PODFLOW-canvas">${pic(b?.file||r.original)}</div>${b?'<p>已锁定这张底图，新主题可以复用。</p>':'<p class="PODFLOW-alert">当前可规划商品。确认首版底图后，才可导出主题 AI 任务。</p>'}${next(2,'管理底图')}</div>
    <div class="PODFLOW-panel PODFLOW-work"><h2>新建主题</h2>
    <div class="PODFLOW-row">${themes.map(([name],i)=>btn('preset',name,'','PODFLOW-mini','data-id="'+i+'"')).join('')}</div>
    ${area('theme','主题名称',state.draft,'每行一个，可写「高山营地 | 胸前松林徽章」',2)}
    ${area('brief','图案、部位与配色',state.brief,'例如 胸前居中，袖带沿用原色，字体沿弧线排列。',4)}
    <div class="PODFLOW-row">${btn('art','附图案参考','plus','PODFLOW-mini')}${state.art?pic(state.art,'图案参考','PODFLOW-miniature')+act('clearArt','取消图案参考','x'):''}</div>
    <p>图案参考会随这批主题一起打包。使用前请确认素材来源。</p>
    <div class="PODFLOW-fill">${btn('create','创建商品草稿','plus','PODFLOW-primary')}</div>
    ${PODFLOWBatch.render('PODFLOW-freeQuantity')}
    <hr><div class="PODFLOW-between"><h2>本版型商品 · ${ps.length}</h2>${ps.some(x=>x.bid)?btn('designAll','下载整批任务','down','PODFLOW-mini'):''}</div>
    ${ps.length?ps.slice().reverse().map(p=>`<div class="PODFLOW-line"><div><b>${esc(p.theme)}</b><p>${p.id} · ${p.bid||'等待底图'}</p></div>${p.bid?act('designPack','下载主题任务包','down','data-id="'+p.id+'"'):''}${act('openProd','打开商品','arrow','data-id="'+p.id+'"')}</div>`).join(''):'<p>创建后可在这里查看每个 SPU。</p>'}
    </div></div>`
}
function matrix(p){
  let vs
  try{vs=POD.variants(p,true)}catch(e){return '<p class="PODFLOW-tip">'+esc(e.message)+'</p>'}
  return `<div class="PODFLOW-between"><h3>销售组合 · ${specs(p).length} 个 SKU</h3><span class="PODFLOW-meta">取消勾选可排除缺码</span></div>
    <div class="PODFLOW-scroll"><table><thead><tr><th>启用</th><th>SKU</th><th>颜色</th><th>尺码</th></tr></thead><tbody>
    ${vs.map(v=>`<tr><td><input type="checkbox" aria-label="${v.sku}" data-sku="${v.sku}" ${p.exclude.includes(v.sku)?'':'checked'}></td><td>${v.sku}</td><td>${esc(v.c.label)}</td><td>${esc(v.s.label)}</td></tr>`).join('')}</tbody></table></div>`
}
function goods(){
  const p=product()
  if(!p)return empty('先创建一个主题','创建商品草稿后，系统会分配 SPU。',next(3,'去主题设计'))
  const b=pinned(p)
  const media=p.media.map((m,i)=>`<div class="PODFLOW-media">
    <div class="PODFLOW-line"><button data-action="viewMedia" data-id="${m.id}">${pic(m.file)}</button><div><b>${m.id} · ${m.role} · ${esc(m.color||'通用')}</b>
    <p>${size(m.file)} · ${m.rejected?'已退回 · 不计入交付':m.ok?'已选用':'候选'}</p></div>
    ${i?act('earlier','向前移动','up','data-id="'+m.id+'"'):''}${act('viewMedia','编辑与审核','edit','data-id="'+m.id+'"')}</div>
    ${m.role==='印花稿'?'':field('url','图片 HTTPS 直链',m.url,'https://…','data-media="'+m.id+'"')+field('alt','图片描述',m.alt,'说明衣服颜色和视角','data-media="'+m.id+'"')}</div>`).join('')
  return head('商品与规格','按颜色和尺码生成 SKU。一个商品可关联多张展示图和独立图稿。',chooseProduct())+PODFLOWDispatch.timeline(p)+
  `<div class="PODFLOW-split PODFLOW-even"><section class="PODFLOW-panel PODFLOW-work"><div class="PODFLOW-line">${pic(b?.file||ref().original)}<div><h2>${esc(p.theme)}</h2><p>${p.id} · ${p.bid||'等待确认底图'}</p></div>${act('openTheme','查看主题说明','book')}</div>
    <div id="productform">
      ${PODFLOWSources.attributes(p)}
      <div class="PODFLOW-pair">${field('price','售价（店铺币种）',p.price,'如 39.90') }${field('supplier','供应商款号（选填）',p.supplier,'基础款编号')}</div>
    </div>
    <div id="matrix">${matrix(p)}</div>
    <label class="PODFLOW-check"><input type="checkbox" name="rights" ${p.rights?'checked':''}>已核对本款原图、人物、文字和图案的使用权限</label>
    <div class="PODFLOW-fill">${next(5,'查看批量导出')}</div></section>
    <section class="PODFLOW-panel PODFLOW-work"><div class="PODFLOW-between"><h2>图像与印花稿</h2>${p.recipe?btn('reopenUS','编辑订单与设计','edit','PODFLOW-mini'):b?btn('designPack','下载 AI 任务','down','PODFLOW-mini','data-id="'+p.id+'"'):next(2,'去确认底图')}</div>
    ${!p.recipe&&b?PODFLOWBatch.render('PODFLOW-freeQuantity'):''}
    <p>先填写颜色，再为每种颜色回传主图。共享视图可选通用，印花稿会单独存放。更换图片时新增记录并取消选用旧版。</p>
    ${b?`<div class="PODFLOW-row">${PODFLOWRuns.enabled()&&!p.recipe?'<button type="button" class="PODFLOW-btn PODFLOW-primary" data-run="fromDraft">用此设计制作商品图</button>':''}${btn('addMedia','回传图片','up')}</div>`:''}
    ${p.media.length?`<div class="PODFLOW-samplegrid">${p.media.filter(m=>!m.rejected).map(m=>`<button data-action="viewMedia" data-id="${m.id}">${pic(m.file,m.alt)}<small>${m.id} · 点击放大核对</small></button>`).join('')}</div>`:''}
    ${media||'<div class="PODFLOW-placeholder">'+ic('image',36)+'<p>等待回传，原图不会作为成品导出。</p></div>'}
    </section></div>`
}
function selected(){return db.products.filter(p=>state.checked.has(p.id))}
function batch(){
  if(!db.products.length)return empty('还没有商品草稿','从素材库选择服装，再到主题设计为它分配 SPU。',next(1,'打开素材库'))
  const ps=selected(),ready=ps.length>0&&ps.every(p=>!POD.issues(db,p).length)
  return head('批量导出','先上传一种格式的商品图片，匹配链接后导出草稿或上架 CSV。',btn('checks','下载检查清单','down'))+
  `<div class="PODFLOW-split PODFLOW-export"><div class="PODFLOW-panel PODFLOW-work"><div class="PODFLOW-between"><h2>商品检查</h2>${btn('all','全选 / 清空','','PODFLOW-mini')}</div>
    ${db.products.map(p=>{
      const errs=POD.issues(db,p)
      return `<div class="PODFLOW-batchitem"><div class="PODFLOW-line">
      <input type="checkbox" aria-label="选择 ${p.id}" data-select="${p.id}" ${state.checked.has(p.id)?'checked':''}>
      ${pic(POD.sales(p)[0]?.file||pinned(p)?.file||db.refs.find(r=>r.id===p.ref).original)}
      <div><b>${esc(p.title||p.theme)}</b><p>${p.id} · ${specs(p).length} SKU · ${POD.sales(p).length} 张展示图</p></div>${btn('openProd','编辑','edit','PODFLOW-mini','data-id="'+p.id+'"')}</div>
      ${errs.length?'<p class="PODFLOW-alert">'+esc(errs.join(' / '))+'</p>':'<p class="PODFLOW-ok">本地字段检查通过，仍需验证公网直链与 Shopify 导入预览。</p>'}</div>`
    }).join('')}</div>
    <aside class="PODFLOW-panel PODFLOW-work"><h2>本批次</h2>
    <dl><dt>商品</dt><dd>${ps.length} SPU</dd><dt>规格</dt><dd>${ps.flatMap(specs).length} SKU</dd><dt>展示</dt><dd>${ps.flatMap(POD.sales).length} 张</dd></dl>
    <div class="PODFLOW-fill">${btn('assets','选用图片与内部清单 ZIP','down','','') }${btn('inventory','SKU 清单 CSV','down') }</div>
    <hr>${PODFLOWDispatch.controls(ps,ready)}</aside></div>`
}
function download(name,value,mime='text/plain;charset=utf-8'){
  const blob=value instanceof Blob?value:new Blob([value],{type:mime})
  const a=document.createElement('a')
  a.href=URL.createObjectURL(blob);a.download=name;document.body.append(a);a.click();a.remove()
  setTimeout(()=>URL.revokeObjectURL(a.href),30000)
}
const asCsv=(name,rows,internal=true)=>download(name,POD.csv(rows,internal),'text/csv;charset=utf-8')
function taskPack(r,ps=[]){
  const files=[],jobs=[]
  const refs=Array.isArray(r)?r.slice():[r]
  function job(key,prompt,file,meta,art){
    const source='source.'+POD.ext(file),refName=art?'motif.'+POD.ext(art):''
    const spec={app:'PODFLOW',author:'Maxwell',id:key,source,refName,...meta,prompt}
    files.push([key+'/'+source,POD.bytes(file)],[key+'/prompt.txt',prompt],[key+'/task.json',JSON.stringify(spec,null,2)])
    if(art)files.push([key+'/'+refName,POD.bytes(art)])
    jobs.push([key,meta.ref,meta.base,meta.spu,meta.color,meta.stage,meta.mode,key+'/'+source,prompt])
  }
  if(!ps.length&&refs.some(x=>US.cached(x))){
    const cached=refs.filter(x=>US.cached(x))
    if(refs.length===1){
      if(!confirm('已有同类底图 '+US.cached(refs[0]).id+'，可以直接复用。确实要重新导出底图制作任务吗？'))return
    }else{
      if(cached.length===refs.length)throw Error('所选素材已有同类底图，无需再制作。')
      note('已跳过 '+cached.length+' 个已有底图的素材。')
      for(const x of cached)refs.splice(refs.indexOf(x),1)
    }
  }
  if(!ps.length)for(const r of refs)job(r.id+'-B'+POD.id(r.blanks.length+1),POD.blankPrompt(r),r.original,{stage:'底图',ref:r.id,mode:r.mode,reviewRectanglesPercent:r.rects})
  for(const p of ps){
    const b=pinned(p)
    if(p.recipe)throw Error('请从主题库按当前订单导出。')
    if(!b?.ok)throw Error('需先确认底图。')
    const list=colors(p)
    if(p.colors.trim()&&!list.length)throw Error('请先核对颜色代码。')
    for(const c of list.length?list:[{code:'',label:''}]){
      if(p.sizes.trim()&&specs(p).length&&!specs(p).some(v=>v.c.code===c.code))continue
      const counter=$('#PODFLOW-freeQuantity')
      const n=counter?PODFLOWBatch.read(counter):1
      for(const v of PODFLOWBatch.plans(POD.designPrompt(r,p,b,c.label),n)){
        job(p.id+(c.code?'-'+c.code:'')+v.suffix,v.prompt,b.file,{stage:'展示图',ref:r.id,spu:p.id,base:b.id,color:c.code,index:v.index,total:n},p.art)
      }
    }
  }
  files.push(['jobs.csv',POD.csv([['任务','参考素材','底图版本','SPU','颜色','阶段','模式','输入文件','计划提示词'],...jobs])],
    ['README.txt','PODFLOW\n每个文件夹是一项独立任务。把 source、可选 motif 和 prompt.txt 交给有权使用的图像工具。请按目录名和版本保存结果，回传工作台并记录实际工具和提示词。task.json 只记录计划。本包仅供本地交接，请勿公开包含的私人素材。'])
  download((ps.length===1?ps[0].id:refs.length===1?refs[0].id:'PODFLOW')+(ps.length?'-design':'-blank')+'.zip',makeZip(files))
}
function delivery(platform){
  const ps=selected()
  if(!ps.length)throw Error('请先选择商品。')
  const files=[['assets.csv',POD.csv(POD.manifest(db,ps))],
    ['checks.csv',POD.csv(checks(ps))],
    ['README.txt','PODFLOW\nimages 为选用的店铺图，artwork 为选用的独立图稿，均保持原始字节。assets.csv 含未选用记录以供追溯，未选用文件不打包。若包含 shopify-draft.csv，仅此文件用于新商品导入。印花稿需按供应商要求核实，包内文件不自动发往工厂。']]
  if(platform)files.push(['shopify-draft.csv',POD.csv(POD.shopify(db,ps),false)])
  const valid=ps.filter(p=>specs(p).length)
  if(valid.length)files.push(['sku.csv',POD.csv(POD.skuRows(valid))])
  for(const p of ps){
    const b=pinned(p)
    const record={app:'PODFLOW',author:'Maxwell',SPU:p.id,ref:p.ref,theme:p.theme,instructions:p.brief,recipe:p.recipe,attributes:{title:p.title,description:p.description,colors:p.colors,sizes:p.sizes,sources:p.sources,reference:p.origin,agent:p.acceptedJob},base:b&&{id:b.id,mode:b.mode,tool:b.tool,time:b.time,prompt:b.prompt,exact:b.exact}}
    files.push(['records/'+p.id+'.json',JSON.stringify(record,null,2)])
    for(const m of p.media.filter(m=>m.ok&&!m.rejected))files.push([(m.role==='印花稿'?'artwork/':'images/')+POD.mediaName(p,m),POD.bytes(m.file)])
  }
  download(platform?'PODFLOW-delivery.zip':'PODFLOW-local.zip',makeZip(files))
}
const checks=ps=>[['SPU','主题','SKU 数','选用展示图','Shopify 本地待办','生产核对'],...ps.map(p=>[p.id,p.theme,specs(p).length,POD.sales(p).length,POD.issues(db,p).join(' / ')||'需在店铺预览确认','另核供应商模板、图稿、工艺、印区和样品'])]
function pick(multiple=false,accept='image/jpeg,image/png,image/webp'){
  const input=$('#picker')
  input.multiple=multiple;input.value='';input.accept=accept
  return new Promise(resolve=>{
    input.onchange=()=>resolve([...input.files]);input.oncancel=()=>resolve([]);input.click()
  })
}
async function readFile(file){
  if(!file)return
  if(!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>25*1024*1024)throw Error('支持单张不超过 25 MB 的 JPEG、PNG、WebP。')
  const reader=new FileReader()
  const data=await new Promise((ok,no)=>{reader.onload=()=>ok(reader.result);reader.onerror=()=>no(reader.error);reader.readAsDataURL(file)})
  const img=new Image();img.src=data;await img.decode()
  return {name:file.name,data,w:img.naturalWidth,h:img.naturalHeight}
}
async function upload(files){
  if(!files.length)return
  const owner=db,added=[]
  let duplicates=0
  for(const file of files){
    const original=await readFile(file)
    if(db!==owner)throw Error("工作区已切换，请重新选择文件。")
    if([...db.refs,...added].some(r=>r.original.data===original.data)){duplicates++;continue}
    let n=db.refs.length+added.length+1
    while((n===1&&PODFLOWSpaces.samples('pacific'))||[...db.refs,...db.others.flatMap(d=>d.refs),...added].some(r=>r.id==='PODFLOW-'+POD.id(n)))n++
    added.push({id:'PODFLOW-'+POD.id(n),name:file.name.replace(/\.[^.]+$/,''),kind:'单品',original,
      keep:'领口、袖口、版型轮廓、缝线、褶皱、人物与原环境',remove:'所有旧主题标记、字样和徽章',tint:'衣身和装饰条分色',rects:[],mode:'保留原色',hint:'请结合原图编辑保留项与清理区域。',blanks:[]})
  }
  if(added.length){
    db.refs.unshift(...added);selectRef(added[0].id);state.filter=categories[0];state.search='';save();goto(1)
  }
  note('新增 '+added.length+' 张，跳过重复 '+duplicates+' 张。')
}
function editRef(){
  const r=ref()
  pop('编辑素材说明',`<form id="refEdit">
    ${field('name','名称',r.name,'','required') }${select('kind','类型',kinds.map(k=>[k,label[k]]),r.kind)}
    ${area('keep','保留结构',r.keep,'',2,'required') }${area('remove','移除图案',r.remove,'',2,'required')}
    ${field('tint','可改色区域',r.tint)}${area('hint','特别说明',r.hint,'',2)}
    <button class="PODFLOW-btn PODFLOW-primary">保存说明</button></form>`)
  $('#refEdit').onsubmit=e=>{
    e.preventDefault();Object.assign(r,Object.fromEntries(new FormData(e.target)));state.filter=categories[0];state.search='';dialog.close();save();render()
  }
}
function compareAll(){
  const r=ref()
  const versions=[{id:r.id,mode:'原始参考图',file:r.original},...r.blanks]
  pop(esc(r.name)+' · 版型对比',`<div class="PODFLOW-reviewbar"><p>拖动倍率，在任一图片上移动鼠标，同步查看三处相同位置。</p><label>倍率 <input type="range" name="scale" min="1" max="4" step=".25" value="1"><output>1×</output></label></div>
    <div class="PODFLOW-triple">${versions.map((v,i)=>`<article><h3>${esc(v.mode)} <small>${v.id}</small></h3>
      <div class="PODFLOW-pan">${pic(v.file,v.mode)}</div><div class="PODFLOW-between"><p>${size(v.file)} px</p>
      ${i?btn('getBlank','保存 PNG','down','PODFLOW-mini','data-id="'+v.id+'"'):''}</div></article>`).join('')}</div>`,true)
  dialog.classList.add('PODFLOW-comparison')
  const scale=modal.querySelector('[name="scale"]')
  const images=modal.querySelectorAll('.PODFLOW-pan img')
  scale.oninput=()=>{
    images.forEach(img=>img.style.transform='scale('+scale.value+')')
    modal.querySelector('output').textContent=scale.value+'×'
  }
  for(const pan of modal.querySelectorAll('.PODFLOW-pan')){
    pan.onpointermove=e=>{
      const box=pan.getBoundingClientRect()
      images.forEach(img=>img.style.transformOrigin=((e.clientX-box.x)*100/box.width)+'% '+((e.clientY-box.y)*100/box.height)+'%')
    }
  }
}
function showBlank(b){
  const r=ref()
  pop('底图核对 · '+b.id,`<div class="PODFLOW-compare"><figure>${pic(r.original)}<figcaption>原图 · ${size(r.original)}</figcaption></figure><figure>${pic(b.file)}<figcaption>${esc(b.mode)} · ${size(b.file)}</figcaption></figure></div>
    <p>核对轮廓、接缝、布纹、褶皱、残留旧标、遮挡与画幅。确认后可供后续主题复用，已绑定商品不会随新版变化。</p>
    ${Math.abs(r.original.w/r.original.h-b.file.w/b.file.h)>.02?'<p class="PODFLOW-alert">宽高比发生变化，请核对是否裁掉衣物。</p>':''}
    <details><summary>${b.exact?'实际提示词':'计划提示词'} · ${esc(b.tool||'工具未记录')}</summary><pre>${esc(b.prompt)}</pre></details>
    <div class="PODFLOW-row">${btn('getBlank','下载底图','down','','data-id="'+b.id+'"')}${b.ok?'<b class="PODFLOW-ok">已确认</b>':btn('approveBlank','确认这版底图','check','PODFLOW-primary','data-id="'+b.id+'"')}</div>`,true)
}
// PODFLOW · keep each image in its own aspect ratio during the sleeve and torso check.
function compareGarment(p,r,file){
  const base=r.blanks.find(b=>b.id===(p.bid||p.sourceBid))
  if(!base)return ''
  const first=base.file
  const changed=first.w*file.h!==first.h*file.w
  return `<div class="PODFLOW-panelReview">
    <div>底图 ${esc(base.id)} · ${size(first)}${pic(first,'版型底图')}</div>
    <div>本次图片 · ${size(file)}${pic(file,'本次图片')}</div>
  </div>${changed?'<p class="PODFLOW-alert">画幅比例有变化。请比对肩宽、袖口、手腕和下摆，确认是否需要重做。</p>':''}`
}
async function intake(isBase,existing){
  const r=ref(),p=product(),file=existing?.file||await readFile((await pick())[0])
  if(!file)return
  if(!existing&&(r.original.data===file.data||r.blanks.some(b=>b.file.data===file.data)||(!isBase&&p.media.some(m=>m.file.data===file.data))))throw Error('这张图与原图、底图或已回传文件完全相同，请核对版本。')
  const comparison=isBase?'':compareGarment(p,r,file)
  const cs=!isBase?colors(p):[]
  const def=existing?.color??cs[0]?.code??''
  const promptFor=code=>isBase?POD.blankPrompt(r):POD.designPrompt(r,p,pinned(p),cs.find(c=>c.code===code)?.label)
  const options=cs.map(c=>[c.code,c.code+' / '+c.label])
  if(def&&!cs.find(c=>c.code===def))options.unshift([def,'未启用 · '+def])
  pop(isBase?'回传底图':'图片记录 · '+p.id,`<form id="record"><div class="PODFLOW-line">${pic(file)}<div><b>${esc(file.name)}</b><p>${size(file)}</p></div>${existing?btn('getMedia','下载','down','PODFLOW-mini','type="button" data-id="'+existing.id+'"'):''}</div>
    ${comparison}
    <details ${existing&&!comparison?'open':''}><summary>放大核对图片</summary>${pic(file,'','PODFLOW-reviewpic')}</details>
    ${!isBase?`<div class="PODFLOW-pair">${select('role','图片用途',roles,existing?.role||'主图')}${select('color','适用颜色',[['','通用'],...options],def)}</div>
    ${field('place','图稿部位 / 备注',existing?.place||'','例如 前胸，供应商模板版本')}
    <p>沿两侧腋下看至袖口，检查袖子与胸腰的分界、褶皱和阴影，排除图案跨过手臂或遮住手腕的情况。</p>
    <label class="PODFLOW-check"><input type="checkbox" name="ok" ${existing?.rejected?'disabled':existing?.ok?'checked':''}>${existing?.rejected?'已退回，请核对修订版':'已核对图案、文字、版型和工艺表现，选用此图'}</label>`:''}
    ${field('tool','实际使用工具',existing?.tool||'','尚未核实可留空')}
    ${area('prompt','提示词记录',existing?.prompt??promptFor(def),'实际输入内容',5)}
    <button type="button" class="PODFLOW-btn PODFLOW-mini" id="PODFLOW-importPrompt">导入提示词 TXT</button>
    <label class="PODFLOW-check"><input type="checkbox" name="exact" ${existing?.exact?'checked':''}>已核对并记录实际提示词，未勾选只记为计划</label>
    <button class="PODFLOW-btn PODFLOW-primary">保存记录</button></form>`,!!comparison)
  const form=$('#record')
  $('#PODFLOW-importPrompt').onclick=async()=>{
    try{
      const [txt]=await pick(false,'.txt')
      if(!txt||!form.isConnected)return
      if(txt.size>128*1024)throw Error('提示词文件过大。')
      const value=(await txt.text()).trim()
      if(!value)throw Error('提示词为空。')
      form.elements.prompt.value=value;form.elements.exact.checked=false
      form.elements.prompt.dispatchEvent(new Event('input'))
    }catch(e){error(e)}
  }
  if(!isBase&&!existing){
    let edited=false
    form.elements.prompt.oninput=()=>{edited=true}
    const update=()=>{if(!edited&&!form.elements.exact.checked)form.elements.prompt.value=form.elements.role.value==='印花稿'?'':promptFor(form.elements.color.value)}
    form.elements.color.onchange=update;form.elements.role.onchange=update
  }
  form.onsubmit=e=>{
    e.preventDefault()
    const x=Object.fromEntries(new FormData(form))
    if(x.exact&&(!x.tool.trim()||!x.prompt.trim()))return note('请填写实际使用工具和提示词。')
    if(!isBase&&x.role==='主图'&&!x.color)return note('请先在商品页配置并选择主图对应的颜色。')
    if(existing?.rejected&&x.ok)return note('此版本已退回，请审核修订版。')
    const props={...x,file,exact:!!x.exact,ok:!!x.ok,time:existing?.time||new Date().toISOString()}
    if(isBase){
      r.blanks.push({...props,id:'B'+POD.id(r.blanks.length+1),keep:r.keep,tint:r.tint,mode:r.mode})
      state.compare=true
    }else{
      if(existing)Object.assign(existing,props)
      else p.media.push({...props,id:'A'+POD.id(p.media.length+1),url:'',alt:''})
      p.rights=false
    }
    dialog.close();save();render()
    if(isBase)showBlank(active())
  }
}
function guide(){
  const lines=[
    ['导入素材','按原图分配素材编号。选择视图并检查要保留、去除和可换色的部分。蓝框只标出复查位置。'],
    ['锁定干净底图','选择已有底图，或在桌面交给 Codex 或 ChatGPT 网页处理原图。核对原图和候选图后再采用。'],
    ['创建主题与 SPU','美国主题库支持按订单换字，共用商品和底图。用无字母稿本地排版，或导出整图 AI 任务。也可切至自由创作。'],
    ['关联图像与 SKU','填写颜色和尺码，取消不可售组合。每种颜色回传选用主图，其他视图共用 SPU。生产图稿另存。'],
    ['批量导出','下载 WebP 和 PNG，上传其中一套。匹配 Shopify 图片链接后导出草稿或上架 CSV。实际导入与工厂履约需另行核对。'],
    ['Agent 进度','先运行文字方案，再按需制作一张图。审核后可转入商品与规格，每一步由你决定。']
  ]
  pop('PODFLOW  /  POD 工作流',lines.map(([t,d],i)=>`<button class="PODFLOW-guide" data-go="${i+1}"><b>0${i+1}</b><div><h3>${t}</h3><p>${d}</p></div>${ic('right')}</button>`).join('')+'<p>作者 Maxwell · MIT · v0.15.0 · 本地操作离线可用。点击执行会把本次要求和所选素材发送给选定服务。点击任意步骤可前往对应页面。</p>')
}
function backup(){
  pop('本地工作区',`<p>${inMemory?'目前只有内存临时副本，请下载备份。':'数据保存在当前浏览器的本地存储。移动文件、清除缓存或更换浏览器前，请导出备份。'}</p>
    <p>${db.refs.length} 份素材 · ${db.products.length} 个商品。备份包含全部 ${db.others.length+1} 个工作区和原始图像，请妥善保管。</p>
    <div class="PODFLOW-row">${btn('backupFile','下载完整备份','down','PODFLOW-primary')}${btn('restore','从备份恢复','up')}</div>
    <hr>${btn('referenceCsv','下载素材清单 CSV','down')}<p>PODFLOW · 本地版 0.15.0 · MIT · 作者 Maxwell</p>`)
}
function validate(data){
  function assert(ok){if(!ok)throw Error('备份格式或关联不正确，未覆盖工作区。')}
  function strings(obj,keys){for(const k of keys.split(' '))assert(typeof obj[k]==='string')}
  function checkFile(f){
    assert(/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/]+=*$/.test(f.data)&&Number.isInteger(f.w)&&Number.isInteger(f.h)&&typeof f.name==='string')
  }
  const unique=arr=>assert(Array.isArray(arr)&&new Set(arr.map(x=>x.id)).size===arr.length)
  assert(data?.v===1);unique(data.refs);unique(data.products)
  for(const r of data.refs){
    strings(r,'id name hint keep remove tint kind mode')
    assert(/^(?:MX|PODFLOW)-\d+$/.test(r.id)&&kinds.includes(r.kind)&&Array.isArray(r.rects)&&r.rects.every(a=>Array.isArray(a)&&a.length===4&&a.every(n=>Number.isFinite(n)&&n>=0&&n<=100)))
    checkFile(r.original);unique(r.blanks)
    r.blanks.forEach((b,i)=>{assert(b.id==='B'+POD.id(i+1));checkFile(b.file);strings(b,'mode prompt tool keep tint')})
  }
  for(const p of data.products){
    strings(p,'id ref bid theme brief title colors sizes price supplier')
    const r=data.refs.find(r=>r.id===p.ref)
    assert(r&&p.id.startsWith(p.ref+'-D')&&/^(?:MX|PODFLOW)-\d+-D\d+$/.test(p.id)&&(!p.bid||r.blanks.some(b=>b.id===p.bid&&b.ok)))
    if(p.recipe)assert(US.valid(p.recipe))
    assert(Array.isArray(p.exclude));if(p.art)checkFile(p.art)
    unique(p.media)
    for(const m of p.media){
      strings(m,'id role color url alt prompt tool')
      assert(/^A\d+$/.test(m.id)&&Number(m.id.slice(1))<=p.media.length&&roles.includes(m.role))
      checkFile(m.file)
    }
  }
  PODFLOWSpaces.check(data,assert)
  assert(Array.isArray(data.others)&&new Set([data.space,...data.others.map(o=>o.space)]).size===data.others.length+1)
  for(const other of data.others){assert(!other.others||Array.isArray(other.others)&&!other.others.length);validate(other);delete other.others}
  for(const r of data.refs)r.reserved=baseSet.find(x=>x.id===r.id)?.reserved||r.reserved||[]
  return data
}
async function restore(){
  const [f]=await pick(false,'.json')
  if(!f)return
  const data=validate(JSON.parse(await f.text()))
  if(!confirm('恢复备份中的 '+(1+data.others.length)+' 个工作区将替换本机所有工作区，请先确认已备份。'))return
  db=data;PODFLOWSpaces.reset();dialog.close();save();goto(1)
}
async function doAction(a,key){
  const r=ref(),p=product(),b=r?.blanks.find(x=>x.id===key),m=p?.media.find(x=>x.id===key)
  const ps=selected()
  switch(a){
    case 'reopenUS':return openDesign(p)
    case 'guide':return guide()
    case 'updates':return PODFLOWUpdates.open()
    case 'backup':return backup()
    case 'backupFile':return download('PODFLOW-'+new Date().toISOString().slice(0,10)+'.json',JSON.stringify(db),'application/json')
    case 'restore':return restore()
    case 'referenceCsv':return asCsv('references.csv',[['素材','名称','视图','尺寸','保留','清理','色区','重点区 x y w h (%)','备注'],...db.refs.map(x=>[x.id,x.name,x.kind,size(x.original),x.keep,x.remove,x.tint,JSON.stringify(x.rects),x.hint])])
    case 'close':return dialog.close()
    case 'upload':return upload(await pick(true))
    case 'bulk':{
      const list=matches()
      if(!list.length)throw Error('请先选择有结果的分类。')
      pop('批量底图任务',`<p>按当前筛选范围列出素材，沿用每张图已设置的模式和复查区。仅打包，不会调用 AI。</p>
        <div>${btn('bulkAll','全选 / 清空','','PODFLOW-mini')}</div>
        <div class="PODFLOW-bulklist">${list.map(x=>`<label class="PODFLOW-line"><input type="checkbox" data-source="${x.id}" ${r===x?'checked':''}>${pic(x.original)}<div><b>${x.id} · ${esc(x.name)}</b><p>${x.mode} · ${label[x.kind]} ${US.cached(x)?'· 已有底图':''} ${POD.low(x)?'· 低清':''}</p></div></label>`).join('')}</div>
        ${btn('bulkDownload','下载所选任务 ZIP','down','PODFLOW-primary')}`)
      return
    }
    case 'bulkAll':{
      const items=[...modal.querySelectorAll('[data-source]')]
      const all=items.every(x=>x.checked)
      items.forEach(x=>x.checked=!all);return
    }
    case 'bulkDownload':{
      const items=[...modal.querySelectorAll('[data-source]:checked')].map(x=>db.refs.find(it=>it.id===x.dataset.source))
      if(!items.length)throw Error('请至少选择一件服装。')
      taskPack(items);dialog.close();return
    }
    case 'reset':state.search='';state.filter=categories[0];break
    case 'editRef':return editRef()
    case 'mark':state.mark=!state.mark;$('#inspect').innerHTML=inspector();return
    case 'zoom':{
      const file=state.step===2&&state.compare&&active()?active().file:r.original
      return pop(esc(r.name)+' · '+size(file),pic(file,'','PODFLOW-full'),true)
    }
    case 'compareAll':return compareAll()
    case 'compare':state.compare=!state.compare;break
    case 'undo':r.rects.pop();save();break
    case 'blankPack':return taskPack(r)
    case 'copyBlank':{
      try{await navigator.clipboard.writeText(POD.blankPrompt(r));note('提示词已复制。')}
      catch{pop('请手动复制',area('copytext','底图提示词',POD.blankPrompt(r),'',9));modal.querySelector('textarea').select()}
      return
    }
    case 'asBlank':{
      let original=r.blanks.find(x=>x.file.data===r.original.data)
      if(!original){
        original={id:'B'+POD.id(r.blanks.length+1),mode:'中性白坯',file:r.original,ok:false,exact:true,
          keep:r.keep,tint:r.tint,tool:'原图直用',prompt:'直接使用上传的白模，无生成指令。',time:new Date().toISOString()}
        r.blanks.push(original);state.compare=true;save()
      }
      return showBlank(original)
    }
    case 'addBlank':return intake(true)
    case 'viewBlank':return showBlank(b)
    case 'getBlank':return download(r.id+'-'+b.id+'.'+POD.ext(b.file),POD.bytes(b.file),'image/'+POD.ext(b.file))
    case 'approveBlank':
      b.ok=true
      db.products.filter(x=>x.ref===r.id&&!x.bid).forEach(x=>x.bid=b.id)
      dialog.close();save();note('底图已确认，已关联待处理主题。');break
    case 'preset':[state.draft,state.brief]=themes[Number(key)];break
    case 'art':state.art=await readFile((await pick())[0])||state.art;break
    case 'clearArt':state.art=null;break
    case 'create':{
      const names=state.draft.split('\n').map(n=>n.trim()).filter(Boolean)
      const designs=names.map(line=>{
        const [name,...detail]=line.split(/[|｜]/)
        return [name.trim(),[state.brief.trim(),detail.join(' ').trim()].filter(Boolean).join('。')]
      })
      if(!names.length||designs.some(([name,text])=>!name||!text))throw Error('请为每个主题填写名称和设计要求。')
      if(new Set(designs.map(x=>x[0])).size!==names.length)throw Error('同一批次内有重复主题。')
      for(const [name,text] of designs){
        const np=POD.newProduct(db,r,name,text,state.art)
        db.products.push(np);state.prod=np.id;state.checked.add(np.id)
      }
      state.draft='';state.brief='';state.art=null;save();note('已创建 '+names.length+' 个 SPU。');break
    }
    case 'designPack':return taskPack(r,[db.products.find(x=>x.id===key)])
    case 'designAll':return taskPack(r,db.products.filter(x=>x.ref===r.id&&x.bid&&!x.recipe))
    case 'openProd':state.prod=key;state.ref=product().ref;return goto(4)
    case 'openTheme':return pop(esc(p.theme),`${p.art?pic(p.art,'','PODFLOW-full'):''}<pre>${esc(p.brief)}</pre><p>底图版本 · ${p.bid||'等待底图'}</p>`)
    case 'addMedia':return intake(false)
    case 'viewMedia':return intake(false,m)
    case 'getMedia':return download(POD.mediaName(p,m),POD.bytes(m.file),'image/'+POD.ext(m.file))
    case 'earlier':{
      const n=p.media.indexOf(m)
      if(n>0){p.media.splice(n,1);p.media.splice(n-1,0,m);save()}break
    }
    case 'all':state.checked=ps.length===db.products.length?new Set():new Set(db.products.map(x=>x.id));break
    case 'checks':if(!ps.length)throw Error('请先选择商品。');return asCsv('checks.csv',checks(ps))
    case 'assets':return delivery(false)
    case 'inventory':if(!ps.length||ps.some(x=>!specs(x).length))throw Error('请先为已选商品设置有效颜色和尺码。');return asCsv('sku.csv',POD.skuRows(ps))
    case 'shop':case 'live':case 'dual':case 'urls':case 'fileUrls':case 'previewUrls':case 'lookupShop':case 'confirmImport':return PODFLOWDispatch.action(a,ps)
    case 'deliver':return delivery(true)
    default:if(state.step===3)return themeAction(a);return
  }
  render()
}
document.addEventListener('click',e=>{
  const el=e.target.closest('button')
  if(!el||!db)return
  const d=el.dataset
  if(d.go){dialog.close();goto(+d.go);return}
  if(d.action){doAction(d.action,d.id).catch(error);return}
  if(d.ref){
    selectRef(d.ref);PODFLOWFeed.sync();$('#tiles').innerHTML=tiles();$('#inspect').innerHTML=inspector()
    if(matchMedia('(max-width: 850px)').matches)$('#inspect').scrollIntoView({block:'start'})
  }
  if(d.filter){
    state.filter=d.filter
    if(matches().length&&!matches().includes(ref()))selectRef(matches()[0].id)
    render()
  }
  if(d.mode){ref().mode=d.mode;state.compare=false;save();render()}
})
function updateTimeline(p){
  const el=$('.PODFLOW-timeline')
  if(el&&state.step===4&&p)el.outerHTML=PODFLOWDispatch.timeline(p)
}
main.addEventListener('input',e=>{
  const el=e.target,k=el.name,p=product()
  if(el.closest('#PODFLOW-freeQuantity')){try{PODFLOWBatch.read(el.closest('#PODFLOW-freeQuantity'))}catch{}return}
  if(el.id==='search'){
    state.search=el.value
    if(matches().length&&!matches().includes(ref()))selectRef(matches()[0].id)
    $('#tiles').innerHTML=tiles();$('#inspect').innerHTML=matches().length?inspector():'';return
  }
  if(k==='theme'){state.draft=el.value;return}
  if(k==='brief'){state.brief=el.value;return}
  if(el.closest('#productform')){
    if(!k)return
    PODFLOWSources.edited(p,k)
    p[k]=el.value;save();$('#matrix').innerHTML=matrix(p);updateTimeline(p)
  }
  if(el.dataset.media){
    p.media.find(m=>m.id===el.dataset.media)[k]=el.value.trimStart();save();updateTimeline(p)
  }
})
main.addEventListener('change',e=>{
  const el=e.target,{sku,select}=el.dataset,p=product()
  if(el.name==='chooseRef'){selectRef(el.value);render()}
  if(el.name==='chooseProduct'){state.prod=el.value;state.ref=product().ref;render()}
  if(el.name==='rights'){p.rights=el.checked;save();updateTimeline(p)}
  if(sku){
    p.exclude=el.checked?p.exclude.filter(x=>x!==sku):[...p.exclude,sku]
    const pos=$('.PODFLOW-scroll').scrollTop
    save();$('#matrix').innerHTML=matrix(p);$('.PODFLOW-scroll').scrollTop=pos;updateTimeline(p)
  }
  if(select){el.checked?state.checked.add(select):state.checked.delete(select);render()}
})
window.addEventListener('dragover',e=>{if(e.dataTransfer.types.includes('Files'))e.preventDefault()})
window.addEventListener('drop',e=>{
  e.preventDefault()
  if([1,7].includes(state.step)&&!dialog.open)PODFLOWSources.drop([...e.dataTransfer.files]).catch(error)
  else note('请使用当前步骤的回传按钮。')
})
init().catch(error)
