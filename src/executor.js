/* Maxwell · human review between every creative step. */
'use strict'
const MaxwellRuns=(()=>{
  const native=location.origin==='https://studio.maxwell.test'&&window.chrome?.webview
  const send=(op,props={})=>native?.postMessage({op,...props})
  const labels={plan:'文字方案',blank:'版型底图',design:'主题商品图'}
  const click=(k,t,primary=false,attr='')=>`<button type="button" data-run="${k}" class="Maxwell-btn ${primary?'Maxwell-primary':''}" ${attr}>${t}</button>`
  let env,active,images=[],inFlight=false,lastError='',chose,options
  const enabled=()=>!!native
  function inputs(){
    return db.refs.flatMap(r=>[{id:r.id,name:r.name+' / 原图',file:r.original,r},
      ...r.blanks.map(b=>({id:r.id+'-'+b.id,name:r.name+' / '+b.mode+(b.ok?'':' · 待确认'),file:b.file,r,b}))])
  }
  function systemBar(){
    const agents=env?.agents||[]
    return `<div class="Maxwell-runtime"><div>
      ${agents.length?agents.map(a=>`<span class="Maxwell-conn" data-ready="${a.ready}" title="${esc(a.version||a.reason)}"><i></i><b>${esc(a.name)}</b> ${a.ready?(a.images?'文字与图片':'仅文字'):esc(a.reason)}</span>`).join(''):'正在检查本机 Agent…'}
      </div><button data-run="detect">${ic('refresh',15)} 检查环境</button></div>
      ${lastError?`<p class="Maxwell-alert" role="alert">${esc(lastError)}</p>`:''}`
  }
  function panel(j,all){
    active=j;images=all
    if(!j)return ''
    const origin=j.source?`<code>${esc(j.source)}</code>`:''
    const title=({fields:'商品属性',ideas:'参考发散'})[j.purpose]||labels[j.stage]||'本地需求'
    const cmd=j.status==='queued'?click('launch','选择 Agent 执行',true):
      j.provider&&j.status==='running'?click('stop','停止执行'):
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
    if(!j.provider&&!cmd)return ''
    return `<section class="Maxwell-result"><div class="Maxwell-between"><h3>${title} · ${esc(j.title)}</h3>${origin}</div>
      <p>${esc(j.note)}</p>${text}
      ${j.stage==='design'&&output?'<p>采用前放大检查双臂、腋下阴影、袖口和衣身边界。出现粘连、文字错误或漏染，请调整后重做。</p>':''}
      ${j.parent?`<p>上一步 · ${esc(j.parent)}</p>`:''}
      ${cmd||actions?`<div class="Maxwell-row">${cmd}${actions}</div>`:''}</section>`
  }
  function findAccepted(j){
    if(j.stage==='blank')return db.refs.find(r=>r.blanks.some(b=>b.job===j.id))
    return db.products.find(p=>p.media.some(m=>m.job===j.id))
  }
  function compose(preset={}){
    const {stage='plan',source='',title='',brief='',parent='',id='',art=null}=preset
    options=inputs()
    chose={parent,id,art,spu:preset.spu||'',color:preset.color||'',mode:preset.mode,purpose:preset.purpose||'',ticket:preset.ticket||'',target:preset.target,before:preset.before,extra:preset.extra||[]}
    const items=[['','不发送图片'],...options.map(x=>[x.id,x.id+' · '+x.name])]
    pop('交给 Agent',`<form id="Maxwell-runform">
      ${field('title','任务名',title,'例如 华夫格长袖 · 看台人浪','required maxlength="120"'+(id?' readonly':''))}
      <div class="Maxwell-pair">${select('stage','这一步做什么',Object.entries(labels),stage)}
      ${select('source','附带素材',items,source)}</div>
      <div id="Maxwell-inputpeek"></div>
      ${area('brief','本次要求',brief,'写下你希望完成的内容。仅处理这一步。',5,'required maxlength="8000"'+(id?' readonly':''))}
      <div id="Maxwell-choices"></div>
      <div class="Maxwell-row">${id||chose.purpose||chose.spu?'':click('queue','只存文字')}<span id="Maxwell-submit" class="Maxwell-row"></span></div>
    </form>`)
    const form=$('#Maxwell-runform')
    form.onsubmit=e=>e.preventDefault()
    if(chose.purpose||chose.spu)form.elements.stage.disabled=true
    if(chose.extra.length||chose.spu)form.elements.source.disabled=true
    form.elements.source.onchange=choices
    form.elements.stage.onchange=choices
    choices()
  }
  function choices(){
    const form=$('#Maxwell-runform')
    if(!form)return
    const step=form.elements.stage.value,src=options.find(x=>x.id===form.elements.source.value)
    const art=step==='design'&&chose.art
    const imgs=[src?.file,art,...chose.extra].filter(Boolean)
    const issue=imgs.reduce((n,f)=>n+f.data.length,0)>68*1024*1024?'附件合计请控制在 50 MB 以内。':step==='blank'&&(!src||src.b)?'请先选择服装原图。':step==='design'&&!src?.b?'请先选择对应的版型底图。':
      step==='design'&&!src.b.ok?'请先在版型底图中核对并确认这一版。':''
    const duplicate=step==='blank'&&src&&!src.b&&US.cached({...src.r,mode:chose.mode||src.r.mode})
    $('#Maxwell-inputpeek').innerHTML=`<div class="Maxwell-row">${imgs.map(f=>pic(f,f.name,'Maxwell-previewInput')).join('')}
      <p>${imgs.length?esc(imgs.map(f=>f.name).join(' · ')):'只发送文字'}</p></div>
      ${issue?`<p class="Maxwell-alert">${issue}</p>`:''}
      ${duplicate?`<label class="Maxwell-check"><input name="redo" type="checkbox" required>已有 ${duplicate.id}。仍要再制作一张底图</label>`:''}`
    $('#Maxwell-choices').innerHTML=`<p class="Maxwell-tip">即将把要求和所选附件发送给对应服务。${step==='plan'?'本次仅返回文字。':'本次只请求 1 张，可能占用生图额度。'}结果等你审核后再继续。</p>`
    $('#Maxwell-submit').innerHTML=(env?.agents||[]).map(a=>{
      const reason=issue||(!a.ready?a.reason:step!=='plan'&&!a.images?'当前不支持出图':src&&a.id==='claude'?'当前只支持无附件文字':'')
      return click(a.id,(a.id==='codex'?'Codex':'Claude')+(step==='plan'?' · 执行':' · 出 1 张'),a.id==='codex',`title="${esc(reason||a.name)}" ${reason||inFlight?'disabled':''}`)
    }).join('')||click('detect','检查运行环境')
  }
  function noteEmpty(){note('请填写任务名和本次要求。')}
  function submit(provider){
    const f=$('#Maxwell-runform')
    if(!f||inFlight)return
    const el=f.elements,stage=el.stage.value,src=options.find(x=>x.id===el.source.value)
    const title=el.title.value.trim(),note=el.brief.value.trim()
    if(!title||!note)return noteEmpty()
    if(provider!=='queue'&&!f.reportValidity())return
    lastError='';inFlight=true;choices()
    if(!chose.id&&!chose.spu&&!chose.target){
      if(src&&state.ref!==src.r.id)selectRef(src.r.id)
      if(stage==='blank'||chose.purpose==='ideas')state.prod=''
    }
    const current=product()
    const taskSpu=chose.spu||chose.target?.id||(stage==='design'&&src?.b?.id!==current?.bid?'':current?.id||'')
    if(!taskSpu)state.prod=''
    MaxwellFeed.sync()
    const meta={context:state.ref||'',spu:taskSpu,color:chose.color,purpose:chose.purpose,ticket:chose.ticket,space:db.space}
    if(chose.target){
      chose.target.request={ticket:chose.ticket,before:chose.before}
      save()
    }
    if(provider==='queue')send('enqueue',{title,note,...meta})
    else send('execute',{title,note,...meta,extra:chose.extra.map(f=>f.data),id:chose.id,source:src?.id||'',mode:chose.mode||src?.r.mode||'',provider,stage,parent:chose.parent,input:src?.file.data||'',art:stage==='design'&&chose.art?.data||''})
    if(chose.id){dialog.close();if(state.step!==6)goto(6)}
  }
  async function accept(j,item){
    if(!item||findAccepted(j))return
    const src=inputs().find(x=>x.id===j.source)
    if(!src)throw Error('这个工作区缺少对应版型，请先恢复原工作区。')
    if(locked||inMemory)throw Error('当前无法保存，请先备份并恢复本地工作区。')
    const hash=await crypto.subtle.digest('SHA-256',POD.bytes(src.file))
    if(Array.from(new Uint8Array(hash),n=>n.toString(16).padStart(2,'0')).join('')!==j.sourceHash)throw Error('当前版型内容发生变化，请检查素材编号。')
    const res=await fetch('https://media.maxwell.invalid/Maxwell-media/'+item.sha)
    if(!res.ok)throw Error('图片读取失败，请先检查清单。')
    const blob=await res.blob(), file=await readFile(new File([blob],item.id+'.'+(blob.type==='image/jpeg'?'jpg':'png'),{type:blob.type}))
    const base=j.stage==='blank'
    const bound=j.spu&&db.products.find(p=>p.id===j.spu&&p.ref===src.r.id&&p.bid===src.b?.id)
    if(j.spu&&!bound)throw Error('原商品或底图已经变化，请回到原工作区。')
    if(!base&&!src.b?.ok)throw Error('请先核实所用底图。')
    pop(base?'采用这张底图':'转入商品与规格',`${pic(file,item.role,'Maxwell-reviewpic')}${file.w!==src.file.w||file.h!==src.file.h?`<p class="Maxwell-alert">尺寸与底图不同 · ${size(src.file)} → ${size(file)}。请核查裁切和轮廓。</p>`:''}
      <p>${base?'采用后会保留旧底图，并使用这一版继续主题设计。':bound?'将这张图作为 '+esc(bound.id)+' 的候选图，保留原属性与已选商品图。':'为这张图新建商品草稿，随后填写颜色、尺码和价格。不会自动发布。'}</p>
      <button class="Maxwell-btn Maxwell-primary" id="Maxwell-approve">我已核对，确认采用</button>`)
    $('#Maxwell-approve').onclick=()=>{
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
      if($('#Maxwell-runform'))dialog.close()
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
        const plan=c=>compose({title:(p.theme+' · '+p.id).slice(0,120),spu:p.id,color:c?.code,source:p.ref+'-'+p.bid,stage:'design',brief:POD.designPrompt(ref(),p,base,c?.label),art:p.art})
        if(options.length<2)return plan(options[0])
        pop('选择本次制作的颜色',`<p>使用 ${esc(p.id)} 的 ${p.bid} 底图，一次只制作一个颜色。</p>${options.map((c,i)=>`<button class="Maxwell-btn" data-draftcolor="${i}">${esc(c.label)}</button>`).join('')}`)
        for(const button of modal.querySelectorAll('[data-draftcolor]'))button.onclick=()=>plan(options[Number(button.dataset.draftcolor)])
        return
      }
      case 'design':{
        const s=session(),b=picked()
        if(!b?.ok)throw Error('请先核对确认底图。')
        const group=US.resolve(s.c,s.csv)[s.index]
        if(!group)throw Error('请先核对本条变量。')
        const c={...s.c,idea:group.idea,notes:group.notes}
        const p=saveDesign()
        return compose({stage:'design',spu:p.id,source:ref().id+'-'+b.id,title:US.find(c.id).title+' · '+ref().name,brief:US.full(c,group.lines,ref(),b,!!s.art),art:s.art})
      }
      case 'reviewfields':return MaxwellSources.review(j)
      case 'reviewideas':return MaxwellSources.ideas(j)
      case 'launch':return compose({title:j.title,brief:j.brief||j.note,id:j.id,purpose:j.purpose,ticket:j.ticket,...draftInput(j)})
      case 'retry':return compose({parent:j.id,source:j.source,title:j.title,brief:j.brief,stage:j.stage,mode:j.mode,purpose:j.purpose,ticket:j.ticket,...draftInput(j)})
      case 'revise':return compose({parent:j.id,source:j.source,title:j.title,brief:('请修改以下方案。\n'+j.result).slice(0,7800)})
      case 'next':return compose({stage:'design',source:j.source,title:j.title,brief:j.result.slice(0,8000),parent:j.id})
      case 'stop':return send('stop',{id:j.id})
      case 'recover':return send('recover',{id:j.id})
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
