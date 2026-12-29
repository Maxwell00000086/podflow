/* PODFLOW · Maxwell · MIT · offline domain logic */
(function(root){
'use strict'
const id=n=>String(n).padStart(3,'0')
const low=r=>Math.min(r.original.w,r.original.h)<600
const regionText=r=>r.rects.map((v,i)=>'区域 '+(i+1)+'：'+v.map(n=>Math.round(n*10)/10+'%').join(' / ')).join('；')
function blankPrompt(r){
  return [
    '请编辑附件中的这件服装，交付一张无主题装饰的干净版型底图。保持原图宽高比、镜头、主体大小、姿势和照明，图外不加标题或水印。',
    '保留：'+r.keep+'。清理：'+r.remove+'。清除原有字标、徽章、数字及印花后，用周边布纹、经纬方向和褶皱自然修复。不能用模糊或平涂遮盖。',
    r.mode==='中性白坯'?'将可着色布片中性化为柔白，保留阴影、缝线、分区边界和材质差异，不漂白皮肤、环境和五金。可分色位置：'+r.tint+'。':'保留原衣料颜色和明暗，保留拼接色块；清除色块内原有的主题图案。',
    r.rects.length?'画面重点复查区（左、上、宽、高占原图百分比）：'+regionText(r)+'。注意框外的残留标记，不能把框画进成图。':'请检查全图的细小标记，尤其标签、肩袖与帽里。',
    r.hint,r.kind==='上身拼图'?'保留原有视图布局，分别处理各个视图；被遮挡处不可推断为真实裁片。':'',
    low(r)?'这是一张低分辨率参考，仅供构图试验。':''
  ].filter(Boolean).join('\n')
}
function designPrompt(r,p,b,color=''){
  if(b&&p.coverage!=='local'){
    const dye=typeof module==='undefined'?root.PODFLOWDye:require('./dye.js')
    return dye.full({r,b,theme:p.theme,idea:p.brief,color,scene:p.scene,art:!!p.art})
  }
  return [
    '请以所附已清理的版型底图为唯一服装结构依据，制作一张 POD 服装展示图。主题「'+p.theme+'」。',
    '设计要求：'+p.brief,
    p.art?'另附独立图案稿，保持原稿内容、比例、字号层级和颜色，按指定位置贴合衣面，不擅自改字或增加图标。':'创作原创图案。没有指定文字时不添加文字，不复用原图商标、队名或队徽。',
    '结构锁定：'+(b?.keep||r.keep)+'。可配色范围：'+(b?.tint||r.tint)+'。'+(color?'本次衣身颜色：'+color+'。':'沿用底图颜色。'),
    '只在指定部位施加图案。尊重缝线、拉链、抽绳、头发及手部遮挡；图文随面料褶皱和透视变化。不要改变衣长、领型、袖型、拍摄角度、背景和人物。不要制造未指明的立体工艺。',
    '保持原始画幅；只交付展示图，不带说明、区域框、文件编号或作者水印。'
  ].join('\n')
}
function newProduct(db,r,theme,brief,art){
  let n=1
  const used=new Set([db,...(db.others||[])].flatMap(space=>[...space.products.map(p=>p.id),...(space.refs?.find(x=>x.id===r.id)?.reserved||[])]))
  while(used.has(r.id+'-D'+id(n))||r.reserved?.includes(r.id+'-D'+id(n)))n++
  const b=r.blanks.filter(b=>b.ok).at(-1)
  const draft={id:r.id+'-D'+id(n),ref:r.id,bid:b?.id||'',theme,brief,art,title:'',description:'',colors:'',sizes:'',price:'',media:[],rights:false,exclude:[],supplier:''}
  const reference=db.references?.find(x=>x.id===db.defaultRef)
  return reference&&root.PODFLOWMarket?root.PODFLOWMarket.adopt(draft,reference):draft
}
// PODFLOW · Maxwell · stage all approved designs before changing the current workspace.
function seriesDrafts(db,r,b,entries,parent){
  if(!b?.ok||!r?.blanks.includes(b)||!entries.length||entries.length>300)throw Error('请选择有效白模和成图。')
  if(parent&&(parent.ref!==r.id||parent.bid!==b.id))throw Error('原商品的白模已更改。')
  const used=new Set(db.products.flatMap(p=>p.media.map(m=>m.job).filter(Boolean)))
  const temp={...db,defaultRef:'',products:db.products.slice()}
  const out=[],group=entries[0].job.batch
  for(const {job:j,file} of entries){
    if(!group||j.batch!==group||used.has(j.id)||j.status!=='done'||j.duplicate||j.stage!=='design'||!file||
      j.space!==db.space||j.source!==r.id+'-'+b.id||(j.spu||'')!==(parent?.id||''))throw Error('存在已采用或不属于本批的任务，未新增商品。')
    used.add(j.id)
    const no=j.variant.split('/')[0].padStart(3,'0')
    const p=newProduct(temp,r,(parent?.theme||j.title)+' · '+no,j.brief,parent?.art||null)
    p.bid=b.id;p.coverage=parent?.coverage||'full';p.scene=parent?.scene??0
    p.description='';p.sources={};p.values={}
    const list=options(parent?.colors||'')
    const c=list.find(x=>x.code===j.color)||(list.length===1?list[0]:null)
    if(c)p.colors=c.code+'='+c.label
    p.sizes=parent?.sizes||''
    if(parent?.title)p.title=parent.title+' · '+no
    if(parent?.exclude)p.exclude=parent.exclude.filter(s=>s.startsWith(parent.id+'-')).map(s=>p.id+s.slice(parent.id.length))
    p.media.push({id:'A001',role:'主图',color:c?.code||'',file,job:j.id,tool:j.provider==='web'?'ChatGPT 网页':j.agent+' CLI',time:j.updated,
      prompt:j.prompt,exact:true,ok:true,url:'',alt:'',place:''})
    temp.products.push(p);out.push(p)
  }
  return out
}
// PODFLOW · Maxwell · an explicit human selection can span several completed batches.
// Stage drafts in memory first. A missing photo or an invalid size must leave zero new SPUs.
function productionDrafts(db,r,b,entries,parent,settings={}){
  if(!entries.length||entries.length>300)throw Error('请选择 1 至 300 张商品图。')
  const {prefix='',colors='',sizes='',price=''}=settings
  if(colors&&options(colors).length!==1)throw Error('一张主图仅对应一种颜色，请填写一个颜色代码。')
  if(price&&(!/^\d+(\.\d{1,2})?$/.test(price)||!Number.isFinite(+price)||+price<=0))throw Error('请输入大于零的售价，最多两位小数。')
  const temp={...db,products:db.products.slice()}
  const hashes=new Set(db.products.flatMap(p=>p.media.map(m=>m.proofSha).filter(Boolean)))
  const titles=new Set(db.products.map(p=>p.title))
  let skuCount=0,unfinished=0
  const drafts=entries.map(({file,job,sha},index)=>{
    if(!/^[a-f0-9]{64}$/.test(sha)||hashes.has(sha)||job.warning||job.vision&&job.vision!=='ok'||
      job.context!==r.id||job.images?.[0]!=='PODFLOW-AI-'+job.id)throw Error('存在重复、跨版型或未通过审核的图片。')
    hashes.add(sha)
    const [p]=seriesDrafts(temp,r,b,[{file,job}],parent)
    const key=(prefix||parent?.title||parent?.theme||job.title).trim()
    let n=index+1
    do{p.title=key+' · '+id(n++)}while(titles.has(p.title))
    titles.add(p.title)
    p.theme=p.title
    p.art=null
    p.price=price
    if(colors){p.colors=colors;p.media[0].color=options(colors)[0].code}
    if(sizes)p.sizes=sizes
    if(colors||sizes)p.exclude=[]
    if(p.colors&&p.sizes){
      const count=variants(p).length
      if(!count)throw Error('这组规格没有可用 SKU。')
      skuCount+=count
    }else{
      if(p.sizes)variants({...p,colors:'SAMPLE'})
      unfinished++
    }
    p.media[0].proofSha=sha
    p.media[0].originBatch=job.batch
    temp.products.push(p)
    return p
  })
  return {drafts,skuCount,unfinished}
}
function options(text){
  if(!text.trim())return []
  return text.split(/[,，\n]+/).filter(x=>x.trim()).map(x=>{
    const [c,...words]=x.trim().split('=')
    const code=c.trim().toUpperCase()
    const label=words.length?words.join('=').trim():c.trim()
    if(!/^[A-Z0-9]{1,14}$/.test(code)||!label||/^[=+\-@]/.test(label)) throw Error('规格使用字母或数字代码，可写 NV=藏青 或 XL。')
    return {code,label}
  })
}
function variants(p,all=false){
  const colors=options(p.colors), sizes=options(p.sizes)
  for (const list of [colors,sizes]) {
    if(!list.length)throw Error('请填写颜色和尺码。')
    if(['code','label'].some(k=>new Set(list.map(v=>v[k].toLowerCase())).size!==list.length))throw Error('颜色或尺码的代码、名称有重复。')
  }
  if(colors.length*sizes.length>2000)throw Error('本版工作台每款最多展开 2,000 个组合，请拆分。')
  return colors.flatMap(c=>sizes.map(s=>({sku:p.id+'-'+c.code+'-'+s.code,c,s}))).filter(v=>all||!p.exclude.includes(v.sku))
}
function linkOK(link){
  try {
    const u=new URL(link)
    const h=u.hostname.toLowerCase()
    return /^https:\/\//i.test(link)&&!/[\s\\]/.test(link)&&!u.username&&!u.password&&h.includes('.')&&
      !/(^|\.)(localhost|local|test|invalid|internal|example|example\.org|example\.net|example\.com)\.?$/.test(h)&&
      !/^([0-9]+\.){3}[0-9]+$/.test(h)&&u.pathname.length>1&&!u.pathname.endsWith('/')&&!/_(small|thumb|medium)\.[^./]+$/i.test(u.pathname)
  } catch { return false }
}
const sales=p=>p.media.filter(m=>m.ok&&!m.rejected&&m.role!=='印花稿')
const match=(m,c)=>m.color===c
function issues(db,p){
  const errs=[]
  const r=db.refs.find(r=>r.id===p.ref)
  if(!r?.blanks.some(b=>b.ok&&b.id===p.bid))errs.push('未确认底图')
  if(!p.rights)errs.push('素材和设计使用权待确认')
  if(!p.title.trim()||/^[=+\-@]/.test(p.title.trim()))errs.push('需有效商品标题')
  if(!/^\d+(\.\d{1,2})?$/.test(p.price)||Number(p.price)<=0||!Number.isFinite(Number(p.price)))errs.push('需填写正数售价')
  const imgs=sales(p)
  if(!imgs.length)errs.push('无已选用的展示图')
  if(imgs.length>250)errs.push('每款最多 250 张商品图片')
  if(imgs.some(m=>!linkOK(m.url)))errs.push('展示图需有效的公网 HTTPS 直链')
  const links=imgs.map(m=>m.url?.trim()).filter(Boolean)
  if(new Set(links).size!==links.length)errs.push('展示图链接重复')
  if(imgs.some(m=>!m.alt.trim()||m.alt.length>512||/^[=+\-@]/.test(m.alt.trim())))errs.push('需有效图片描述（1–512 字）')
  try{
    const vars=variants(p)
    if(!vars.length)errs.push('无选中规格')
    const codes=new Set(vars.map(v=>v.c.code))
    if(imgs.some(m=>m.color&&!codes.has(m.color)))errs.push('图片关联的颜色未启用')
    for(const code of codes) if(!imgs.some(m=>m.role==='主图'&&match(m,code)))errs.push('缺少 '+code+' 主图')
    if(imgs.length&&imgs[0].role!=='主图')errs.push('请将主图移到首位')
  }catch(e){errs.push(e.message)}
  return errs
}
const headers=['Title','URL handle','Published on online store','Status','SKU','Option1 name','Option1 value','Option2 name','Option2 value','Price','Product image URL','Image position','Image alt text','Variant image URL','Description']
function shopify(db,products,live=false){
  if(!products.length)throw Error('请选择商品。')
  const rows=[headers], used=new Set()
  for(const p of products){
    const err=issues(db,p)
    if(err.length)throw Error(p.id+' · '+err.join(' / '))
    const vs=variants(p),ms=sales(p)
    if(used.has(p.id))throw Error('重复 SPU')
    used.add(p.id)
    for(let i=0;i<Math.max(vs.length,ms.length);i++){
      const v=vs[i],m=ms[i]
      if(v&&used.has(v.sku))throw Error('重复 SKU')
      if(v)used.add(v.sku)
      rows.push([i?'':p.title.trim(),p.id.toLowerCase(),i?'':live?'true':'false',i?'':live?'active':'draft',
        v?.sku||'',v?'Color':'',v?.c.label||'',v?'Size':'',v?.s.label||'',v?p.price:'',
        m?.url||'',m?i+1:'',m?.alt||'',v?ms.find(x=>x.role==='主图'&&match(x,v.c.code)).url:'',
        i||!p.description?.trim()?'':'<p>'+p.description.trim().replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replace(/\r?\n/g,'<br>')+'</p>'])
    }
  }
  return rows
}
// Guard formula-like text in human-facing spreadsheets. Platform fields are validated separately.
function csv(rows,internal=true){
  return (internal?'\ufeff':'')+rows.map(row=>row.map(cell=>{
    let s=String(cell??'').replace(/\r\n?/g,'\n')
    if(internal&&/^\s*[=+\-@]/.test(s))s="'"+s
    return '"'+s.replaceAll('"','""')+'"'
  }).join(',')).join('\n')+'\n'
}
function bytes(f){
  return Uint8Array.from(atob(f.data.split(',')[1]),c=>c.charCodeAt(0))
}
function ext(f){
  return ({'image/jpeg':'jpg','image/png':'png','image/webp':'webp'})[f.data.slice(5,f.data.indexOf(';'))]||'bin'
}
const mediaName=(p,m)=>p.id+'-'+m.id+'.'+ext(m.file)
function manifest(db,ps){
  const rows=[['SPU','素材','底图版本','主题','素材编号','用途','颜色代码','状态','本地文件名','像素','外链','图片描述','工具','记录时间','提示词记录','提示词内容','源文件名','展示顺序','部位或备注']]
  for(const p of ps)for(const m of p.media){
    const pos=sales(p).indexOf(m)
    rows.push([p.id,p.ref,p.bid,p.theme,m.id,m.role,m.color,m.rejected?'退回':m.ok?'选用':'候选',mediaName(p,m),m.file.w+'×'+m.file.h,m.url,m.alt,m.tool,m.time,m.exact?'实际':'计划',m.prompt,m.file.name,pos>=0?pos+1:'',m.place||''])
  }
  return rows
}
function skuRows(ps){
  const rows=[['SPU','商品标题','SKU','颜色','尺码','售价','供应商款号','主图文件名','图稿文件名（待核工艺）','商品描述']]
  for(const p of ps)for(const v of variants(p)){
    const m=sales(p).find(m=>m.role==='主图'&&match(m,v.c.code))
    rows.push([p.id,p.title,v.sku,v.c.label,v.s.label,p.price,p.supplier,m?mediaName(p,m):'',p.media.filter(m=>m.role==='印花稿'&&m.ok&&!m.rejected&&(!m.color||match(m,v.c.code))).map(m=>mediaName(p,m)).join(' | '),p.description||''])
  }
  return rows
}
const api={id,low,blankPrompt,designPrompt,newProduct,seriesDrafts,productionDrafts,options,variants,issues,linkOK,sales,shopify,csv,bytes,ext,mediaName,manifest,skuRows}
if(typeof module!=='undefined')module.exports=api
else root.POD=api
})(globalThis)
