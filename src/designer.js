/* PODFLOW · Maxwell · MIT · local typographic mockup. Original garment bytes remain untouched. */
function paintProof(canvas,base,motif,c,lines){
  const w=base?.naturalWidth||1086,h=base?.naturalHeight||1448
  canvas.width=w;canvas.height=h
  const ctx=canvas.getContext('2d',{willReadFrequently:true})
  if(base)ctx.drawImage(base,0,0)
  else {ctx.fillStyle=c.ink>7?'#232e45':'#f0ede4';ctx.fillRect(0,0,w,h)}
  const [,ink,accent]=US.palettes[c.ink],size=w*c.width/100
  const logo=document.createElement('canvas')
  logo.width=1200;logo.height=1040
  const g=logo.getContext('2d')
  g.translate(600,520)
  const font=['Impact, Arial Black','Arial Black, Arial','Georgia','Georgia','Arial'][c.layout]
  function lettering(s,y,height,maxWidth,main=false){
    if(!s)return
    g.save();g.fillStyle=ink;g.textAlign='center';g.textBaseline='middle';g.lineJoin='round'
    const style=c.layout===3&&main?'italic ':''
    g.font=style+'900 '+height+'px '+(main?font:'Arial')+',sans-serif'
    const width=g.measureText(s).width
    const scale=Math.min(1,maxWidth/Math.max(1,width))
    if(main&&c.layout===0){
      const letters=Array.from(s),advance=letters.map(k=>g.measureText(k).width+15)
      const total=advance.reduce((a,b)=>a+b,0),k=Math.min(1.45,maxWidth/total)
      let pos=-total*k/2
      for(const [i,ch] of letters.entries()){
        const x=pos+advance[i]*k/2
        g.save();g.translate(x,y+60*(x/490)**2);g.rotate(Math.atan(x/2100));g.scale(k,1)
        g.lineWidth=20;g.strokeStyle=accent;g.strokeText(ch,0,0)
        g.lineWidth=9;g.strokeStyle='#fcf7e8';g.strokeText(ch,0,0)
        g.fillText(ch,0,0);g.restore();pos+=advance[i]*k
      }
    }else{
      g.translate(0,y)
      if(c.layout===1&&main)g.transform(1,0,-.17,1,0,0)
      g.scale(scale,Math.max(.53,Math.sqrt(scale)))
      if(main&&c.layout===3){g.fillStyle=accent;g.fillText(s,7,12);g.fillStyle=ink}
      g.fillText(s,0,0)
    }
    g.restore()
  }
  const [top,mid,last]=lines
  const mainY=motif?-186:-28
  g.fillStyle=accent;g.strokeStyle=accent
  if(c.layout===1){
    g.rotate(-.068)
    for(const j of [-1,1])for(let i=0;i<3;i++)g.fillRect(-480+i*30,j*(motif?424:275)+i*13,920-i*52,6+i*2)
  }else if(c.layout===2){
    g.lineWidth=13;g.beginPath();g.ellipse(0,0,554,motif?500:355,0,0,2*Math.PI);g.stroke()
    g.lineWidth=4;g.beginPath();g.ellipse(0,0,535,motif?480:336,0,0,2*Math.PI);g.stroke()
  }else if(c.layout===4)g.fillRect(-165,motif?303:106,330,11)
  else for(const j of [-1,1]){
    g.fillRect(j===1?350:-500,motif?350:197,150,10)
    g.fillRect(j===1?350:-460,(motif?350:197)+19,110,5)
  }
  lettering(top,motif?-351:-200,80,c.layout===2?595:905)
  lettering(mid,mainY,c.layout===0?242:201,c.layout===2?889:970,true)
  if(motif){
    const k=Math.min(590/motif.naturalWidth,322/motif.naturalHeight)
    const a=motif.naturalWidth*k,b=motif.naturalHeight*k
    g.drawImage(motif,-a/2,115-b/2,a,b)
  }
  lettering(last,motif?366:210,71,c.layout===4||c.layout===1?885:645)
  const rect={x:w*c.cx/100-size/2,y:h*c.cy/100-size*520/1200,width:size,height:size*1040/1200}
  if(rect.x<0||rect.y<0||rect.x+rect.width>w||rect.y+rect.height>h)throw Error('设计超出画幅，请移动中心或缩小宽度。')
  ctx.save()
  if(base){
    const work=ctx.getImageData(Math.floor(rect.x),Math.floor(rect.y),Math.floor(size),Math.floor(rect.height))
    let amount=0
    for(let i=0;i<work.data.length;i+=16)amount+=work.data[i+1]
    ctx.globalCompositeOperation=amount/(work.data.length/16)>165&&c.ink<8?'multiply':'source-over'
    ctx.globalAlpha=.96
  }
  ctx.drawImage(logo,rect.x,rect.y,rect.width,rect.height)
  ctx.restore()
}
const USpace={drafts:new Map(),current:null,filter:'',q:'',view:'studio',session:null,step:0,pick:'',load:0}
function startTheme(t){
  return {c:US.recipe(t),csv:t.fields.join(',')+'\n'+t.sample,art:null,n:0,mode:'ai',index:0}
}
function session(){
  const r=ref()
  if(!USpace.session||USpace.current!==r.id){
    USpace.drafts.clear()
    USpace.session=startTheme(US.catalog[0]);USpace.current=r.id;USpace.pick=''
    if(r.id==='MX-009'){USpace.session.c.cx=45;USpace.session.c.width=50}
  }
  return USpace.session
}
function picked(){
  const r=ref()
  return r.blanks.find(b=>b.id===USpace.pick)||r.blanks.filter(b=>b.ok).at(-1)||r.blanks.at(-1)
}
const categoryNames=[...new Set(US.catalog.map(t=>t.group))]
function catMatches(){
  return US.catalog.filter(t=>(!USpace.filter||t.group===USpace.filter)&&[t.title,t.en,t.group,...t.ideas].join(' ').toLowerCase().includes(USpace.q.trim().toLowerCase()))
}
function catList(){
  const s=session(),visible=catMatches()
  return visible.map(t=>`<button data-us="pick" data-id="${t.id}" class="PODFLOW-topic ${s.c.id===t.id?'PODFLOW-chosen':''}"><span><b>${esc(t.title)}</b><small>${esc(t.en)}</small></span>${ic(s.c.id===t.id?'check':'right',15)}</button>`).join('')||'<p>没有匹配的主题，可切换到自由创作。</p>'
}
function recipeList(){
  const ps=db.products.filter(p=>p.ref===state.ref&&p.recipe)
  return ps.length?`<div class="PODFLOW-savedthemes"><h3>已保存方案</h3>${ps.slice().reverse().map(p=>`<button class="PODFLOW-topic" data-us="open" data-id="${p.id}"><span><b>${esc(p.theme)}</b><small>${p.id} · ${p.bid}</small></span>${ic('right',16)}</button>`).join('')}</div>`:''
}
function design(){
  const r=ref()
  if(USpace.view==='legacy')return '<div class="PODFLOW-modebar">'+btn('studioMode','返回美国主题库','left','PODFLOW-mini')+'</div>'+customDesign()
  const s=session(),c=s.c,t=US.find(c.id),b=picked()
  const dark=c.ink>7,whole=s.mode==='ai'
  const slider=(k,name,min,max)=>`<label>${name} <input type="range" data-config="${k}" min="${min}" max="${max}" value="${c[k]}"><output>${c[k]}%</output></label>`
  return head('美国 POD 主题库','按文化和兴趣选题。可以更换设计方向，也可以只替换订单文字。',chooseRef()+btn('freeMode','自由创作','edit'))+
  `<div class="PODFLOW-usgrid"><aside class="PODFLOW-panel PODFLOW-librarymenu"><div class="PODFLOW-between"><h2>主题</h2><span class="PODFLOW-tag">${US.catalog.length} 款</span></div>
    <label class="PODFLOW-search">${ic('search')}<input type="search" name="us-search" placeholder="球迷 / Racing / 宠物" value="${esc(USpace.q)}"></label>
    <select name="category" aria-label="筛选文化类别">${opts([['','全部 '+categoryNames.length+' 类'],...categoryNames],USpace.filter)}</select>
    <div id="catlist">${catList()}</div>${recipeList()}
    <p>2026.12 选题快照 · 非销量榜</p></aside>
    <section class="PODFLOW-panel PODFLOW-proofpanel"><div class="PODFLOW-between"><div><h2>${esc(t.title)}</h2><p>${esc(t.en)} · ${t.group}</p></div>${btn('variation','换构图','star','PODFLOW-mini')}</div>
    ${b?`<div class="PODFLOW-baseSelect"><select aria-label="复用已有底图" name="reuse">${opts(r.blanks.map(x=>[x.id,x.id+' · '+x.mode+(x.ok?' · 已确认':' · 待核对')]),b.id)}</select>
      ${btn('viewBlank','核对','zoom','PODFLOW-mini','data-id="'+b.id+'"')}</div>`:'<p class="PODFLOW-tip">当前用排版板预览。回传版型底图后可以预览上身效果。</p>'}
    <div class="PODFLOW-proof"><canvas id="proof" aria-label="本地排版预览"></canvas><span id="proofbadge"></span></div>
    <div class="PODFLOW-between"><span id="proofcount"></span><div class="PODFLOW-row">${act('prevProof','上一条','left') }${act('nextProof','下一条','right')}</div></div>
    ${whole?`<section class="PODFLOW-panels"><h3 id="PODFLOW-direction"></h3><p id="PODFLOW-concept"></p><p>前身放主景，双袖画独立纹样。保留袖窿、腋窝阴影和前后遮挡。核对后再采用成图。</p></section>`:`<div class="PODFLOW-knobs">${slider('cx','水平',12,88)}${slider('cy','垂直',12,88)}${slider('width','宽度',12,68)}</div>
    <p>本地平面预览，未模拟褶皱位移、袖带改色或前景遮挡。${dark?'浅色字适合深底。':''}</p>`}
    </section>
    <section class="PODFLOW-panel PODFLOW-editor"><div class="PODFLOW-toggle">${['ai','hybrid'].map((v,i)=>`<button data-us="route" data-id="${v}" class="${s.mode===v?'PODFLOW-current':''}">${i?'局部套版':'整衣满版'}</button>`).join('')}</div>
    ${whole?PODFLOWBatch.render('PODFLOW-quantity',s.quantity||1):''}
    ${whole?select('scene','整衣构图',PODFLOWDye.routes.map(([label],i)=>[String(i),label]),String(c.scene||0)):''}
    <div class="PODFLOW-pair">${select('layout',whole?'字体方向':'排版',US.layouts.map((x,i)=>[String(i),x]),String(c.layout))}${select('ink','印花配色',US.palettes.map(([x],i)=>[String(i),x]),String(c.ink))}</div>
    ${area('idea','图案构思 · 可编辑',c.idea,'主角、动作、环境与细节',2)}
    <div class="PODFLOW-row">${btn('loadMotif',s.art?'更换图案参考':whole?'导入整衣风格参考':'导入透明图案','up','PODFLOW-mini') }${s.art?act('dropMotif','移除参考图案','x'):btn('masterUS','下载无字图案任务','down','PODFLOW-mini')}</div>
    ${whole?'<p>可选一张成衣图作为配色、笔触和构图参考。版型取自白模。三行均清空可生成无字图案。</p>':''}
    <div class="PODFLOW-typefields">${c.lines.map((line,i)=>field('line'+i,['上行','主文字','下行'][i],line,'留空不印')).join('')}</div>
    <div><div class="PODFLOW-between"><b>变量数据</b><div class="PODFLOW-row">${btn('csvUS','模板','down','PODFLOW-mini') }${btn('importUS','导入 CSV','up','PODFLOW-mini')}</div></div>
    <textarea name="orders" aria-label="订单数据" rows="4" spellcheck="false">${esc(s.csv)}</textarea>
    <p>每行一单，也可粘贴表格。印字和图案构思均可用 {变量}，例如 {mascot}。表头须与变量对应。<button class="PODFLOW-exampleLink" data-action="variableHelp">查看例子</button></p></div>
    ${whole?`<details id="PODFLOW-negatives"><summary>版型保护与否定词 · 已启用</summary><p>${esc(PODFLOWDye.guard)}</p>${area('negative','本款追加否定词',c.negative||'','例如 手腕消失、袖口错位、腋下补画、衣摆被裁切',2,'maxlength="500"')}</details>`:''}
    <details id="textreview"><summary>编辑 AI 补充要求并查看本条提示词</summary>${area('notes','构图与风格补充',c.notes,'如 丝网印刷，只用两色。请勿填写订单信息。',2)}<pre id="promptView"></pre></details>
    <div id="ordermsg"></div>
    ${PODFLOWRuns.enabled()&&whole?'<button class="PODFLOW-btn PODFLOW-primary" data-run="design">用 Codex 制作整衣满版</button>':''}
    <div class="PODFLOW-row">${btn('saveUS','保存为商品','box') }${btn('exportUS',s.mode==='hybrid'?'导出本地套版':'导出 AI 任务','down','PODFLOW-primary')}</div>
    <p>一个设计对应一个 SPU。订单文字仅用于本次预览与导出，不写入商品或 Shopify。导出文件包含明文，请妥善保管。</p>
    </section></div>`
}

const decoded=new WeakMap()
function loadRaster(file){
  if(!file)return Promise.resolve(null)
  if(!decoded.has(file)){
    const img=new Image()
    img.src=file.data
    decoded.set(file,img.decode().then(()=>img))
  }
  return decoded.get(file)
}
async function refreshProof(){
  const output=$('#proof')
  if(!output)return
  const token=++USpace.load,s=session(),b=picked(),c=s.c
  const msg=$('#ordermsg'),exp=$('[data-action="exportUS"]')
  exp.disabled=true
  try{
    const quantity=s.mode==='ai'?PODFLOWBatch.read($('#PODFLOW-quantity')):1
    if(s.mode==='ai')s.quantity=quantity
    const gs=US.resolve(c,s.csv),count=gs.reduce((n,g)=>n+g.orders.length,0)
    s.index=(s.index+gs.length)%gs.length
    const group=gs[s.index],cs=US.concepts(c,gs)
    const effective={...c,idea:group.idea,notes:group.notes}
    $('#proofcount').textContent='设计 '+(s.index+1)+' / '+gs.length+' · '+group.orders.length+' 条记录'
    if(s.mode==='ai'){
      const [name,plan]=PODFLOWDye.direction(c)
      $('#PODFLOW-direction').textContent=name+' · '+US.palettes[c.ink][0]
      $('#PODFLOW-concept').textContent=plan
    }
    $('#proofbadge').textContent=s.mode==='ai'?(b?'白模预览 · 生成后审核整衣效果':'等待版型底图'):(b?'底图 '+b.id:'排版板')+(s.art?' · 图案与文字':' · 纯文字预览')
    const [base,art]=await Promise.all([loadRaster(b?.file),loadRaster(s.art)])
    if(USpace.load!==token)return
    if(s.mode==='ai'){
      output.width=base?.naturalWidth||720;output.height=base?.naturalHeight||720
      if(base)output.getContext('2d').drawImage(base,0,0)
    }else paintProof(output,base,art,c,group.lines)
    $('#promptView').textContent=s.mode==='hybrid'?(s.art?'复用已上传的图案，无需 AI。':'无字图案任务 '+group.concept+'\n'+US.master(effective))+'\n\n本地印字\n'+group.lines.join('\n'):b?PODFLOWBatch.plans(US.full(effective,group.lines,ref(),b,!!art),quantity).map(v=>v.prompt).join('\n\n────────\n\n'):'需先回传一张底图。'
    const tasks=s.mode==='hybrid'?0:gs.length*quantity
    msg.innerHTML=`<p class="PODFLOW-tip">${count} 条记录 · ${gs.length} 份设计 · ${cs.length} 种构思 · ${tasks} 份整图 AI 任务<br>${s.mode==='hybrid'?(s.art?'复用已导入图案，文字在本机合成。':'当前仅排印文字。需要图形时请先导入无字母稿。'):'下载仅保存任务包。桌面执行本条设计，共 '+quantity+' 张。'}${b?.ok?'':' 请先核对并确认底图后导出。'}</p>`
    if(cs.length>1&&(s.art||s.mode==='hybrid')){
      msg.innerHTML+='<p class="PODFLOW-alert">有多种图案构思，请按构思分批套版，或移除共用图案后选择 AI 整图。</p>'
      exp.disabled=true
    }else exp.disabled=!b?.ok
  }catch(e){
    if(token!==USpace.load)return
    output.width=1;output.height=1;$('#promptView').textContent='';$('#proofcount').textContent='请检查输入'
    $('#proofbadge').textContent='等待变量数据'
    msg.innerHTML='<p class="PODFLOW-alert">'+esc(e.message)+'</p>'
    if(b?.file)loadRaster(b.file).then(base=>{if(token===USpace.load){output.width=base.naturalWidth;output.height=base.naturalHeight;output.getContext('2d').drawImage(base,0,0)}}).catch(()=>{})
  }
}
function saveDesign(){
  const r=ref(),s=session(),b=picked(),c=s.c,t=US.find(c.id)
  if(!b?.ok)throw Error('请先点底图旁的「核对」，确认后即可保存或导出。')
  if(!c.idea.trim())throw Error('请填写图案构思。')
  US.keys(c)
  const same=db.products.find(p=>p.ref===r.id&&p.bid===b.id&&p.art?.data===s.art?.data&&JSON.stringify(p.recipe)===JSON.stringify(c))
  if(same){state.prod=same.id;return same}
  const p=POD.newProduct(db,r,t.title+' / '+US.layouts[c.layout],[t.en,c.idea,US.palettes[c.ink][0],c.notes].filter(Boolean).join(' · '),s.art)
  p.recipe=structuredClone(c);p.bid=b.id;p.coverage=c.coverage;p.scene=c.scene
  db.products.push(p);state.checked.add(p.id);state.prod=p.id;save()
  return p
}
function openDesign(p){
  selectRef(p.ref);state.prod=p.id;USpace.current=p.ref;USpace.pick=p.bid;USpace.view='studio'
  const t=US.find(p.recipe.id)
  USpace.drafts.clear()
  USpace.session={...startTheme(t),c:structuredClone(p.recipe),mode:p.recipe.coverage==='local'?'hybrid':'ai',art:p.art||null,csv:US.keys(p.recipe).join(',')+'\n'}
  USpace.session.c.scene??=0;USpace.session.c.coverage??='full'
  USpace.q='';USpace.filter='';goto(3)
}
async function exportDesign(){
  const s=session(),r=ref(),b=picked(),c=structuredClone(s.c),ai=s.mode==='ai'
  const quantity=ai?PODFLOWBatch.read($('#PODFLOW-quantity')):1
  const groups=US.resolve(c,s.csv)
  const cs=US.concepts(c,groups)
  if(cs.length>1&&(!ai||s.art))throw Error('请按图案构思分别套版。')
  if(!b?.ok)throw Error('请先确认复用的底图。')
  if(!ai&&(b.file.w*b.file.h>20000000||b.file.w*b.file.h*groups.length>70000000))throw Error('本批像素总量较大，请拆分批次。')
  const p=saveDesign(),files=[]
  const stamp=new Date().toISOString().replace(/[^0-9]/g,'')
  const rows=[['批号','记录','SPU','底图','主题','设计','上行','主文字','下行','用途','文件','渲染方式','提示词或本地参数']]
  const input='source.'+POD.ext(b.file)
  if(ai)files.push([input,POD.bytes(b.file)])
  if(p.art)files.push(['motif.'+POD.ext(p.art),POD.bytes(p.art)])
  files.push(['recipe.json',JSON.stringify({app:'PODFLOW',author:'Maxwell',ref:p.ref,bid:p.bid,spu:p.id,quantity,recipe:c},null,2)])
  const canvas=document.createElement('canvas')
  const [base,art]=ai?[]:await Promise.all([loadRaster(b.file),loadRaster(p.art)])
  const button=$('[data-action="exportUS"]')
  try{
    button.disabled=true
    for(const g of groups){
      const plans=ai?PODFLOWBatch.plans(US.full({...c,idea:g.idea,notes:g.notes},g.lines,r,b,!!p.art),quantity):[{suffix:'',prompt:JSON.stringify({layout:US.layouts[c.layout],palette:US.palettes[c.ink],cx:c.cx,cy:c.cy,width:c.width})}]
      for(const variant of plans){
      const id=p.id+'-'+g.key+variant.suffix
      const path=ai?'prompts/'+id+'.txt':'proofs/'+id+'.png'
      const spec=variant.prompt
      if(ai)files.push([path,spec])
      else{
        paintProof(canvas,base,art,c,g.lines)
        const blob=await new Promise(ok=>canvas.toBlob(ok,'image/png'))
        if(!blob)throw Error('本地渲染失败，请缩小图片后重试。')
        files.push([path,new Uint8Array(await blob.arrayBuffer())])
      }
      for(const order of g.orders)rows.push([stamp,order,p.id,p.ref+'-'+p.bid,p.theme,id,...g.lines,ai?'AI 计划':'本地预览，待核对',path,ai?'未调用模型':'Canvas',spec])
      }
    }
    files.push(['orders.csv',POD.csv(rows)],['README.txt','PODFLOW · '+(ai?'每个 prompts 文本配合共用 source 和可选 motif，分别交给图像编辑工具。尚未执行生图。':'proofs 为同一底图上的平面套版预览，未处理立体褶皱、遮挡或印刷校色。')+' orders.csv 为内部订单映射表，请勿导入店铺。文件含个性化信息。'])
    download(p.id+'-'+(ai?'tasks':'proofs')+'-'+stamp+'.zip',makeZip(files))
    note('已打包 '+(groups.length*quantity)+' 份设计，共用 '+p.id)
    if(state.step===3)render()
  }finally{button.disabled=false}
}
async function themeAction(k){
  const s=session(),t=US.find(s.c.id)
  switch(k){
    case 'variableHelp':
      return pop('美国主题 · 个性化用法',`<h3>同一图案换号码</h3><p>把上行、主文字和下行设为 {city}、{club}、{number}。下表可直接粘贴到变量数据框中。</p>
      <pre>order,city,club,number
A01,RIVER CITY,HAWKS,07
A02,RIVER CITY,HAWKS,22
A03,RIVER CITY,HAWKS,07</pre>
      <p>这三笔订单会合并成两份排版。同一无字图案可以复用。编号 07 用文本形式保存，避免表格软件去掉开头的零。</p>
      <h3>不同图案换主角</h3><p>在图案构思中写「{mascot} 与交叉球棒」，并增加 mascot 列。填狼与鹰会得到两份无字图案任务。完成后按不同图案分批导入透明母稿，或选 AI 整图。</p>
      <h3>自由调整</h3><p>可以写 HOME OF {name}，也能清空任意一行。花括号内请使用英文字母开头的字段名，可以带数字和下划线。订单号列 order 可省略。不要把客户数据写进通用说明，导出的文件请妥善保管。</p>
      <p>“换一版”会改变图案构思、排版和配色，保留订单数据。对已上传的图案，仅改变排版与配色设置，不自动重画原稿。</p>`)
    case 'studioMode':USpace.view='studio';break
    case 'freeMode':USpace.view='legacy';break
    case 'loadMotif':{
      const [file]=await pick(false,s.mode==='ai'?'image/png,image/webp,image/jpeg':'image/png,image/webp')
      if(!file)return
      if(s.mode==='hybrid'&&!['image/png','image/webp'].includes(file.type))throw Error('请使用透明 PNG 或 WebP 图案。')
      s.art=await readFile(file);break
    }
    case 'dropMotif':s.art=null;break
    case 'masterUS':{
      if(!s.c.idea.trim())throw Error('请填写图案构思。')
      const groups=US.resolve(s.c,s.csv),cs=US.concepts(s.c,groups)
      const rows=[['主题','图案','使用该图案的设计','提示词','状态']]
      const files=cs.map(x=>{
        const prompt=US.master({...s.c,idea:x.idea,notes:x.notes})
        rows.push([t.en,x.key,x.groups.join(' / '),prompt,'未调用 AI'])
        return [x.key+'/prompt.txt',prompt]
      })
      return download(t.id+'-artwork.zip',makeZip([...files,['task.csv',POD.csv(rows)]]))
    }
    case 'prevProof':s.index--;return refreshProof()
    case 'nextProof':s.index++;return refreshProof()
    case 'variation':{
      const used=db.products.filter(p=>p.ref===state.ref&&p.recipe).map(p=>p.recipe)
      const v=US.variant(t,[...used,s.c],s.n)
      Object.assign(s.c,{idea:v.c.idea,layout:v.c.layout,ink:v.c.ink,scene:v.c.scene})
      s.n=v.n;break
    }
    case 'importUS':{
      const [file]=await pick(false,'.csv,.tsv,.txt')
      if(!file)return
      if(file.size>1000000)throw Error('变量文件过大，请分批导入。')
      s.csv=await file.text();s.index=0;break
    }
    case 'csvUS':{
      const ks=US.keys(s.c)
      return asCsv(t.id+'-variables.csv',[['order',...ks.filter(k=>k!=='order')]])
    }
    case 'saveUS':{
      const p=saveDesign();note('当前设计已关联 '+p.id+'。更换订单数据将复用该商品。')
      break
    }
    case 'exportUS':return exportDesign()
    default:return
  }
  render()
}
function syncConfig(el){
  if(!el.closest('.PODFLOW-usgrid'))return
  const k=el.name,s=session(),c=s.c
  if(el.closest('#PODFLOW-quantity')){refreshProof();return}
  if(k==='us-search'){USpace.q=el.value;$('#catlist').innerHTML=catList();return}
  if(k==='category'){USpace.filter=el.value;$('#catlist').innerHTML=catList();return}
  if(k==='reuse'){USpace.pick=el.value;render();return}
  if(el.dataset.config){
    c[el.dataset.config]=Number(el.value);el.nextElementSibling.textContent=el.value+'%'
  }else if(k==='scale')return
  else if(k==='orders'){s.csv=el.value;s.index=0}
  else if(k==='layout'||k==='ink'||k==='scene')c[k]=Number(el.value)
  else if(k==='idea'||k==='notes'||k==='negative')c[k]=el.value
  else if(/^line[0-2]$/.test(k))c.lines[Number(k.at(-1))]=el.value
  else return
  refreshProof()
}
document.addEventListener('click',e=>{
  const el=e.target.closest('[data-us]')
  if(!el)return
  const {us,id}=el.dataset
  if(us==='open')return openDesign(db.products.find(p=>p.id===id))
  if(us==='route'){
    const s=session();s.mode=id;s.c.coverage=id==='ai'?'full':'local'
    if(id==='hybrid'&&s.art?.data.startsWith('data:image/jpeg'))s.art=null
  }
  if(us==='pick'&&session().c.id!==id){
    const old=session(),t=US.find(id)
    USpace.drafts.set(old.c.id,old)
    const tmp=USpace.drafts.get(id)||startTheme(t)
    if(!USpace.drafts.has(id)){tmp.mode=old.mode;tmp.c.coverage=old.c.coverage}
    USpace.session=tmp
  }
  const pos=$('#catlist').scrollTop
  render();$('#catlist').scrollTop=pos
})
document.addEventListener('input',e=>syncConfig(e.target))
