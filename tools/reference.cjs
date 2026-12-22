// PODFLOW · Maxwell · MIT · bounded, unauthenticated HTTPS reads. Never render or execute the page.
'use strict'
const https=require('node:https'),dns=require('node:dns').promises,net=require('node:net')
const {clean,record}=require('../src/market.js')
function check(value){if(!value)throw Error('仅支持无需登录、使用标准端口的公网 HTTPS 商品链接。')}
function publicUrl(value,base){
  let u
  try{u=new URL(value,base)}catch{check(false)}
  check(u.protocol==='https:'&&!u.port&&!u.username&&!u.password&&u.href.length<=4096&&
    /^[a-z0-9.-]+\.[a-z]{2,}$/i.test(u.hostname)&&!net.isIP(u.hostname)&&!/\.(?:local|internal|test|invalid|localhost)$/i.test(u.hostname))
  u.hash=''
  return u
}
const reserved=new net.BlockList()
for(const netmask of ['0.0.0.0/8','10.0.0.0/8','100.64.0.0/10','127.0.0.0/8','169.254.0.0/16','172.16.0.0/12','192.0.0.0/24','192.0.2.0/24','192.88.99.0/24','192.168.0.0/16','198.18.0.0/15','198.51.100.0/24','203.0.113.0/24','224.0.0.0/3']){
  const [addr,bits]=netmask.split('/')
  reserved.addSubnet(addr,Number(bits))
}
const public4=ip=>net.isIPv4(ip)&&!reserved.check(ip)
async function read(url,image=false,proxy=false,redirect=0,deadline=Date.now()+16000){
  const u=publicUrl(url)
  if(redirect>4||Date.now()>=deadline)throw Error('跳转过多或读取超时。')
  const signal=AbortSignal.timeout(Math.max(1,deadline-Date.now()))
  const addresses=await Promise.race([dns.lookup(u.hostname,{family:4,all:true}),new Promise((_,no)=>signal.addEventListener('abort',()=>no(Error('域名解析超时。')),{once:true}))])
  const mapped=addresses.length&&addresses.every(a=>/^198\.1[89]\./.test(a.address))
  if(mapped&&!proxy)throw Error('本机 DNS 返回虚拟地址。如果你正在使用可信代理，请勾选虚拟 DNS 后重试。')
  check(addresses.length&&(mapped&&proxy===true||addresses.every(a=>public4(a.address))))
  const result=await new Promise((resolve,reject)=>{
    const req=https.get(u,{agent:false,signal,family:4,lookup:(_host,_opts,cb)=>cb(null,addresses[0].address,4),
      headers:{'User-Agent':'PODFLOW-POD-Studio/0.6','Accept':image?'image/jpeg,image/png,image/webp':'text/html,application/ld+json,application/json','Accept-Encoding':'identity'}},res=>{
      const type=(res.headers['content-type']||'').split(';')[0].trim().toLowerCase()
      if([301,302,303,307,308].includes(res.statusCode)&&res.headers.location){
        resolve({next:res.headers.location});res.destroy();return
      }
      if(res.statusCode!==200||!(image?['image/jpeg','image/png','image/webp']:['text/html','application/xhtml+xml','application/ld+json','application/json']).includes(type)){
        reject(Error('网站未返回可用'+(image?'图片':'商品页')+'（HTTP '+res.statusCode+'）。可改用 CSV 或本地图片。'));res.destroy();return
      }
      const parts=[]
      let length=0
      res.on('error',reject)
      res.on('data',b=>{
        length+=b.length
        if(length>(image?12:4)*1024*1024){reject(Error('网页超过 4 MB 或图片超过 12 MB，请改用本地文件。'));res.destroy();return}
        parts.push(b)
      })
      res.on('end',()=>resolve({url:u.href,type,bytes:Buffer.concat(parts)}))
    })
    req.on('error',reject)
  })
  if(result.next)return read(publicUrl(result.next,u),image,proxy,redirect+1,deadline)
  return result
}
function extract(html,url){
  const safe=link=>{try{return link?publicUrl(link,url).href:''}catch{return ''}}
  const items=[],seen=new Set(),meta={}
  const list=v=>v==null?[]:Array.isArray(v)?v:[v]
  const strings=v=>list(v).map(x=>typeof x==='object'?x?.name||x?.value:x).filter(x=>typeof x==='string'||typeof x==='number').map(String)
  function add(obj){
    const group=list(obj.hasVariant||obj.variants).filter(x=>x&&typeof x==='object')
    const first=v=>strings(v)[0]||''
    const title=first(obj.name||obj.title),description=first(obj.description||obj.body_html)
    if(!title||items.length>=100)return
    const handle=safe(obj.url)||first(obj.handle||obj.sku)
    const image=list(obj.image||obj.images)[0]
    const id=JSON.stringify([title,handle])
    if(seen.has(id))return
    seen.add(id)
    const prop=(o,k)=>{
      const option=list(obj.options).findIndex(x=>new RegExp(k==='size'?'^(size|尺码)$':'^(colou?r|颜色)$','i').test(x?.name||x))
      const additional=list(o.additionalProperty).find(v=>v?.name?.toLowerCase?.()===k)
      return strings(o[k]||additional?.value||(option>=0?o['option'+(option+1)]:null))
    }
    const all=[obj,...group,...list(obj.offers).map(x=>x?.itemOffered).filter(Boolean)]
    items.push(record({title,description,handle,image:safe(image?.url||image?.contentUrl||image?.src||image),
      colors:all.flatMap(o=>prop(o,'color')),sizes:all.flatMap(o=>prop(o,'size')),
      pairs:all.flatMap(o=>{
        const c=prop(o,'color'),s=prop(o,'size')
        return c.length===1&&s.length===1?[[c[0],s[0]]]:[]
      }).slice(0,2000)},url))
  }
  function visit(v,depth=0){
    if(!v||typeof v!=='object'||depth>10||items.length>=100)return
    if(Array.isArray(v)){for(const x of v)visit(x,depth+1);return}
    if(list(v['@type']).some(x=>/^(?:https?:\/\/schema.org\/)?Product(?:Group|Model)?$/i.test(x))||v.title&&v.variants){add(v);return}
    if(v['@type']==='ListItem'&&v.name&&typeof v.item!=='object')add({...v,url:v.url||v.item})
    for(const key of ['@graph','itemListElement','mainEntity','item','product','products','offers','itemOffered'])visit(v[key],depth+1)
  }
  function parse(x){
    let data
    try{data=JSON.parse(x)}catch{return}
    visit(data)
  }
  if(/^\s*[\[{]/.test(html))parse(html)
  else{
    for(const [,tag,content] of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi))if(/application\/ld\+json/i.test(tag))parse(content)
    for(const [tag] of html.matchAll(/<meta\b[^>]*>/gi)){
      const attrs=Object.fromEntries([...tag.matchAll(/\b(property|name|content)\s*=\s*(["'])([\s\S]*?)\2/gi)].map(x=>[x[1].toLowerCase(),x[3]]))
      meta[(attrs.property||attrs.name||'').toLowerCase()]=attrs.content
    }
    if(!items.length&& (meta['og:title']||meta.description||meta['og:description'])){
      add({name:meta['og:title']||html.match(/<title[^>]*>([^<]*)<\/title>/i)?.[1],description:meta['og:description']||meta.description,image:clean(meta['og:image']),url})
      if(items.length)items[0].summary=true
    }
  }
  if(!items.length)throw Error('未读到公开商品信息。请换用商品详情页、商品 CSV 或直接导入图片。')
  if(Buffer.byteLength(JSON.stringify(items))>1500000)throw Error('集合过大，请分批使用 CSV 导入。')
  return items
}
async function request(req){
  try{
    const image=req.op==='webimage'
    const result=await read(req.url,image,req.proxy===true)
    if(image){
      const type=require('./runner.cjs').format(result.bytes)
      check('image/'+(type==='jpg'?'jpeg':type)===result.type)
      return {type:'webdata',token:req.token,mime:result.type,data:result.bytes.toString('base64')}
    }
    return {type:'webdata',token:req.token,items:extract(result.bytes.toString('utf8'),result.url)}
  }catch(e){
    return {type:'webdata',token:req.token,message:e.code?'无法读取公开网址，请检查网络、证书和访问权限，或使用 CSV。':e.message}
  }
}
module.exports={publicUrl,public4,extract,request}
