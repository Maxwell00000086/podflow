// PODFLOW · Maxwell · MIT · product references, field selection and desktop startup contract.
'use strict'
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs')
const market=require('../src/market.js'),P=require('../src/core.js')
const reader=require('../tools/reference.cjs')
const csv='\uFEFFURL handle,Title,Description,Option1 name,Option1 value,Option2 name,Option2 value,Product image URL\ntee,"Tee, sample","<p>第一行\n第二行</p>",Size,M,Color,Navy,https://shop.store/tee.jpg\ntee,,,,L,,Navy,\ntee,,,,M,,Sky Blue,\npolo,Polo,,,S,Color,Black,'
const [tee,polo]=market.fromCsv(csv)
function draft(){
  const p=P.newProduct({products:[]},{id:'MX-001',blanks:[]},'Sample','Test')
  return market.adopt(p,{...tee,id:'ref'})
}
test('同 handle 合并多行与多图，保留换行和颜色缺码',()=>{
  assert.equal(tee.title,'Tee, sample')
  assert.equal(tee.description,'第一行\n第二行')
  assert.equal(tee.colors,'Navy, C1=Sky Blue')
  assert.equal(tee.sizes,'M, L')
  assert.equal(tee.image,'https://shop.store/tee.jpg')
  assert.equal(polo.title,'Polo')
  assert.deepEqual(P.variants(draft()).map(x=>x.sku),['MX-001-D001-NAVY-M','MX-001-D001-NAVY-L','MX-001-D001-C1-M'])
})
test('旧 Shopify 和中文表头，重复列与异常格式拒绝',()=>{
  const [old]=market.fromCsv('Handle,Title,Body (HTML),Option1 Name,Option1 Value,Image Src\nitem,Hat,<b>Sample</b>,Size,OS,https://mystore.shop/img.jpg')
  assert.equal(old.description,'Sample');assert.equal(old.sizes,'OS')
  const [zh]=market.fromCsv('SPU,商品标题,颜色,尺码\nX,运动衫,藏青,"S,M,L"')
  assert.equal(zh.colors,'C1=藏青');assert.equal(zh.sizes,'S, M, L')
  for(const v of ['Title,title\nx,y','junk\nxx','Title\n"x','Title\nx,y'])assert.throws(()=>market.fromCsv(v))
})
test('三种来源并用，保留自定义和留白，拒绝错配与编辑后回传',()=>{
  const p=draft()
  market.setMode(p,'description','manual',tee)
  market.setMode(p,'title','agent',tee)
  market.adopt(p,polo)
  assert.equal(p.description,'');assert.equal(p.colors,'Black')
  p.request={ticket:'aa',before:{title:''}}
  const job={ticket:'aa',result:'{"title":"My own","description":"Unexpected","sizes":["XL"]}'}
  assert.deepEqual(market.suggestions(p,job),{title:'My own'})
  assert.throws(()=>market.suggestions(p,{...job,ticket:'bb'}))
  p.title='Edited'
  assert.throws(()=>market.suggestions(p,job))
  market.setMode(p,'title','reference',tee);assert.equal(p.title,tee.title)
  market.setMode(p,'title','agent',tee);assert.equal(p.title,'Edited')
  market.prepare({title:'Legacy',colors:'',sizes:'',description:''})
})
test('链接解析读集合、变体、标题和相对图片地址，不运行页面脚本',()=>{
  const url='https://store.shop/product'
  const page='<script type="application/ld+json">'+JSON.stringify({'@graph':[{'@type':'ItemList',itemListElement:[
    {item:{'@type':'ProductGroup',name:'Harbor',image:'/1.jpg',description:'<script>skip<\/script>Short',hasVariant:[{size:'S',color:'White'},{size:'M',color:'Green'}]}},
    {item:{'@type':'Product',name:'Snow',image:'file:///file'}}]}]}).replace('skip</script>','skip<\\/script>')+'</script>'
  const [a,b]=reader.extract(page,url)
  assert.deepEqual([a.title,a.colors,a.sizes,a.description,a.image],['Harbor','White, Green','S, M','Short','https://store.shop/1.jpg'])
  assert.equal(b.image,'')
  assert.equal(reader.extract('<meta property="og:title" content="Demo">',url)[0].summary,true)
  assert.throws(()=>reader.extract('No items',url))
})
test('限制本地地址、认证网址、端口与非 HTTPS 跳转',()=>{
  for(const url of ['http://example.shop','file:///c:/','https://localhost','https://user@store.shop','https://[::1]','https://127.0.0.1','https://site.local','https://a.store:8080'])assert.throws(()=>reader.publicUrl(url))
  for(const ip of ['127.0.0.1','100.64.1.1','169.254.169.254','10.0.0.2','172.31.7.1','192.168.5.1','198.18.2.1','::1'])assert.ok(!reader.public4(ip))
  assert.equal(reader.public4('8.8.8.8'),true)
})
test('Windows 启动器与构建版本一致，AI 使用同一入口',()=>{
  const version=require('../package.json').version.split('.').slice(0,2).join('.')
  for(const f of ['tools/setup.ps1','tools/first-run.ps1','tools/open-studio.ps1','desktop/build.ps1','tools/build.cjs','tools/agent.cjs'])assert.ok(fs.readFileSync(f,'utf8').includes('PODFLOW-'+version),f)
  for(const f of ['AGENTS.md','CLAUDE.md','GEMINI.md','.github/copilot-instructions.md','README.md'])assert.match(fs.readFileSync(f,'utf8'),/tools\/first-run\.ps1/)
})
