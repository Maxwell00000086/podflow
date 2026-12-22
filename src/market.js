/* PODFLOW · Maxwell · MIT · product references and field provenance. No network or model access. */
(function(root){
'use strict'
const {parse}=typeof module==='undefined'?root.US:require('./personal.js')
const pod=typeof module==='undefined'?root.POD:require('./core.js')
const labels={title:'商品标题',description:'商品描述',colors:'颜色',sizes:'尺码'}
const fields=Object.keys(labels)
const trim=x=>String(x??'').trim()
const clean=x=>trim(x).replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1\s*>/gi,'').replace(/<br\s*\/?>|<\/(?:p|li|div|h\d)>/gi,'\n').replace(/<[^>]+>/g,'').replace(/&(amp|lt|gt|quot|nbsp|#39);/gi,(_,k)=>({amp:'&',lt:'<',gt:'>',quot:'"',nbsp:' ','#39':"'"}[k.toLowerCase()])).replace(/\n{3,}/g,'\n\n').trim()
const unique=items=>Array.from(new Map(items.map(trim).filter(Boolean).map(x=>[x.toLowerCase(),x])).values())
function options(list,prefix){
  const values=unique(list.flatMap(x=>trim(x).split(/[,，|\n]+/)))
  const used=new Set(values.map(x=>x.toUpperCase()))
  let seq=0
  return values.map(x=>{
    if(/^[a-z0-9]{1,14}$/i.test(x)||/^[a-z0-9]{1,14}=[^=]+$/i.test(x))return x
    let code
    do{code=prefix+(++seq)}while(used.has(code))
    return code+'='+x
  }).join(', ')
}
function record(data,origin){
  const value={title:clean(data.title),description:clean(data.description),colors:options(data.colors||[],'C'),sizes:options(data.sizes||[],'S'),image:trim(data.image),handle:trim(data.handle),origin,pairs:data.pairs||[]}
  if(fields.some(k=>value[k].length>20000)||value.image.length>4096||value.handle.length>2048)throw Error('商品字段过长，请精简后再导入。')
  return value
}
function fromCsv(text,origin='CSV'){
  const [head=[],...rows]=parse(text),norm=x=>x.toLowerCase().replace(/[ _-]/g,'')
  const keys=head.map(norm)
  if(!keys.length||!rows.length||keys.includes('')||new Set(keys).size!==keys.length)throw Error('请检查表头、重复列和商品数据。')
  if(rows.length>20000)throw Error('单次最多读取 20,000 行，请拆分文件。')
  const groups=new Map()
  let last=''
  for(const [i,row] of rows.entries()){
    if(row.length>head.length)throw Error('第 '+(i+2)+' 行列数超出表头。')
    const val=(...names)=>names.map(k=>row[keys.indexOf(norm(k))]).find(Boolean)||''
    const title=val('Title','Product title','Name','标题','商品标题','产品名称','商品名称')
    const handle=val('URL handle','Handle','SPU','Product ID','商品编号','商品链接','URL')
    const key=handle||title||last||'商品 '+(i+1)
    if(!groups.has(key))groups.set(key,{handle,title,description:'',colors:[],sizes:[],names:[],pairs:[]})
    const g=groups.get(key)
    last=key
    g.title||=title
    g.description||=val('Description','Body (HTML)','商品描述','描述','产品描述')
    g.image||=val('Product image URL','Image Src','Variant image URL','图片链接','主图链接','Image')
    let color=val('color','colors','colour','颜色','颜色名称'),size=val('size','sizes','尺码','尺寸')
    for(let n=1;n<=3;n++){
      const name=val('Option'+n+' name','选项'+n+'名称')
      if(name)g.names[n]=name
      const value=val('Option'+n+' value','选项'+n+'值')
      if(/^(颜色|colou?rs?)$/i.test(g.names[n]))color=value||color
      if(/^(尺码|尺寸|sizes?)$/i.test(g.names[n]))size=value||size
    }
    if(color)g.colors.push(color)
    if(size)g.sizes.push(size)
    if(color&&size&&!/[,，|\n]/.test(color+size))g.pairs.push([color,size])
  }
  const list=Array.from(groups.values(),g=>record(g,origin)).filter(r=>fields.some(k=>r[k])||r.image)
  if(!list.length)throw Error('找不到商品字段。支持 Title、Description、Color、Size 或中文列名。')
  if(list.length>500)throw Error('每批最多导入 500 款商品。')
  return list
}
function prepare(p){
  p.description??=''
  p.sources??={}
  p.values??={}
  for(const k of fields){
    p.sources[k]??=p[k]?'manual':'reference'
    p.values[k]??={}
  }
  return p
}
function setMode(p,k,mode,reference){
  if(!fields.includes(k)||!['reference','agent','manual'].includes(mode))throw Error('属性来源无效。')
  prepare(p)
  const old=p.sources[k]
  p.values[k][old]=p[k]
  p.sources[k]=mode
  p[k]=mode==='reference'?reference?.[k]||'':p.values[k][mode]??''
  p.rights=false
}
function adopt(p,item){
  prepare(p)
  if(p.reference!==item?.id)delete p.request
  p.reference=item?.id||''
  p.origin=item?{origin:item.origin,handle:item.handle,title:item.title}:null
  for(const k of fields)if(p.sources[k]==='reference')setMode(p,k,'reference',item)
  if(p.sources.colors==='reference'&&p.sources.sizes==='reference'){
    p.exclude=[]
    if(item?.pairs?.length){
      const normalize=x=>x.toLowerCase().split('=').at(-1).trim()
      const pair=(c,s)=>JSON.stringify([normalize(c),normalize(s)])
      const matrix=new Set(item.pairs.map(([c,s])=>pair(c,s)))
      try{p.exclude=pod.variants(p,true).filter(v=>!matrix.has(pair(v.c.label,v.s.label))).map(v=>v.sku)}catch{}
    }
  }
  return p
}
function readResult(text){
  try{return JSON.parse(trim(text).replace(/^```(?:json)?\s*/i,'').replace(/\s*```$/,''))}
  catch{throw Error('回复格式不完整，可查看原文或修改后重试。')}
}
function suggestions(p,job){
  if(!p?.request||p.request.ticket!==job.ticket)throw Error('请回到发起任务的工作区，核对当前商品与最新请求。')
  const obj=readResult(job.result)
  const out={}
  for(const k of fields){
    if(!Object.hasOwn(p.request.before,k)||p.sources[k]!=='agent'||p[k]!==p.request.before[k])continue
    const v=obj?.[k]
    if(typeof v!=='string'&&!(Array.isArray(v)&&v.every(x=>typeof x==='string')))continue
    const x=k==='sizes'||k==='colors'?options([v].flat(),k==='sizes'?'S':'C'):clean(v)
    if(!x||x.length>12000||/^[=+\-@]/.test(x))continue
    if(k==='sizes'||k==='colors')pod.options(x)
    out[k]=x
  }
  if(!Object.keys(out).length)throw Error('暂无可采用的属性。已编辑、改过来源和空白的建议均已跳过。')
  return out
}
const api={fromCsv,fields,labels,record,prepare,adopt,setMode,readResult,suggestions,clean}
if(typeof module!=='undefined')module.exports=api
else root.PODFLOWMarket=api
})(globalThis)
