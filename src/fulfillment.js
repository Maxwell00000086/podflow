/* PODFLOW · Maxwell · MIT · derive Shopify files, exact URL matches, product milestones and scoped tasks. */
(function(root){
'use strict'
const pod=typeof module==='undefined'?root.POD:require('./core.js')
const stable=(p,m)=>p.id+'-'+m.id
function records(products){
  return products.flatMap(p=>pod.sales(p).map(m=>({p,m,key:stable(p,m)})))
}
const signature=p=>JSON.stringify(pod.sales(p).map(m=>[m.id,m.time,m.file.name,m.file.w,m.file.h]))
function fileName(url){
  if(!pod.linkOK(url))return ''
  try{return decodeURIComponent(new URL(url).pathname.split('/').at(-1))}catch{return ''}
}
function plan(products,urls,format='webp'){
  const candidates=new Map(),unknown=[]
  const list=records(products),keys=new Set(list.map(x=>x.key.toLowerCase()))
  for(const url of new Set(urls.map(x=>x.trim()).filter(Boolean))){
    const f=fileName(url).toLowerCase(),key=f.replace(/\.(webp|png)$/,'')
    if(!keys.has(key)||f!==key+'.'+format){unknown.push(url);continue}
    if(!candidates.has(key))candidates.set(key,[])
    candidates.get(key).push(url)
  }
  return {unknown,items:list.map(({p,m,key})=>{
    const links=candidates.get(key.toLowerCase())||[]
    const conflict=links.length>1||!!(m.url&&links.length&&m.url!==links[0])
    return {p,m,key,links,conflict,ready:links.length===1&&!conflict&&!m.url}
  })}
}
function current(p){
  return JSON.stringify([p.title,p.description,p.price,p.colors,p.sizes,p.exclude,p.rights,signature(p),pod.sales(p).map(m=>[m.url,m.alt,m.color])])
}
function status(db,p){
  if(!p)return []
  const ms=pod.sales(p)
  let variants=0
  try{variants=pod.variants(p).length}catch{}
  const linked=ms.filter(m=>pod.linkOK(m.url)).length
  const valid=pod.issues(db,p).length===0
  return [
    ['确认底图',db.refs.find(r=>r.id===p.ref)?.blanks.some(b=>b.id===p.bid&&b.ok)],
    ['选用商品图',ms.length>0,ms.length+' 张'],
    ['商品与规格',!!p.title.trim()&&variants>0&&Number(p.price)>0,variants+' SKU'],
    ['双格式打包',!!ms.length&&p.dual===signature(p)],
    ['图片链接',!!ms.length&&linked===ms.length,linked+' / '+ms.length],
    ['导出 CSV',valid&&p.sheet===current(p),p.sheet===current(p)?(p.live?'上架版':'草稿版'):valid?'可导出':'待核对'],
    ['店铺导入',valid&&p.sheet===current(p)&&!!p.imported,p.imported&&p.sheet===current(p)?'已人工核对':'待确认']
  ]
}
function scope(db,p,r){
  const ids=[p?.ideaJob,p?.blankJob,...Object.values(p?.acceptedJob||{}),...p?.media?.map(m=>m.job)||[],
    ...r?.blanks?.filter(b=>!p||b.id===p.bid).map(b=>b.job)||[]].filter(Boolean)
  return {space:db.space,spu:p?.id||'',ref:r?.id||'',ids:[...new Set(ids)]}
}
function matches(j,filter){
  if(j.space&&j.space!==filter.space)return false
  if(filter.ids.includes(j.id))return true
  if(j.space!==filter.space)return false
  if(filter.spu)return j.spu===filter.spu
  return !j.spu&&(j.context||j.source?.split('-').slice(0,2).join('-')||'')===filter.ref
}
const api={stable,records,signature,fileName,plan,current,status,scope,matches}
if(typeof module!=='undefined')module.exports=api
else root.PODFLOWFlow=api
})(globalThis)
