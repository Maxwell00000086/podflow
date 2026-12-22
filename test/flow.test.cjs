// PODFLOW · Maxwell · MIT · offline checks of panel prompts, task boundaries and store file reconciliation
'use strict'
const test=require('node:test')
const assert=require('node:assert/strict')
const flow=require('../src/fulfillment.js')
const US=require('../src/personal.js')
const {lookup}=require('../tools/shopify.cjs')
const url=(k,ext='webp')=>'https://cdn.shopify.com/s/files/1/2/'+k+'.'+ext+'?v=718'
const media=(id='A001')=>({id,ok:true,role:'主图',file:{name:'primary.png',w:1000,h:1000}})
const goods=()=>['MX-015-D701','MX-015-D702'].map(id=>({id,media:[media()]}))
test('整衣默认包含分袖和版型限制，附加否定词生效，允许无字插画',()=>{
 for(const t of US.catalog){
   const c={...US.recipe(t),negative:'手腕消失',lines:['','','']}
   assert.ok(US.valid(c))
   const [g]=US.resolve(c,'')
   const prompt=US.full(c,g.lines,{id:'MX-015'},{id:'B001'})
   for(const text of ['禁止双臂与胸膛粘连','接触阴影','画面左袖','画面右袖','手腕消失','完整无字插画'])assert.ok(prompt.includes(text),t.id+' '+text)
 }
})
test('在相同编号跨工作区或同款不同 SPU 时，进度仅认当前商品和明确关联任务',()=>{
 const p=goods()[0];p.media[0].job='linked';p.bid='B001'
 const filter=flow.scope({space:'main'},p,{id:'MX-015',blanks:[{id:'B001',job:'base'},{id:'B002',job:'not-used'}]})
 const jobs=[{id:'unscoped'},{id:'base'},{id:'not-used'},{id:'linked',space:'newspace'},{id:'linked'},
   {space:'main',spu:'MX-015-D702',id:'sibling'},{space:'main',spu:p.id,id:'run'}]
 assert.deepEqual(jobs.filter(j=>flow.matches(j,filter)).map(j=>j.id),['base','linked','run'])
 assert.ok(flow.matches({space:'main',context:'MX-015'},flow.scope({space:'main'},null,{id:'MX-015'})))
 assert.ok(!flow.matches(jobs.at(-1),flow.scope({space:'main'},null,{id:'MX-015'})))
})
test('Shopify 乱序链接按全名与格式匹配，跳过印花稿及退回版，不覆盖已有链接',()=>{
 const ps=goods()
 ps[1].media=[{...media(),rejected:true},media('A002'),{...media('A003'),role:'印花稿'}]
 const a='MX-015-D701-A001',b='MX-015-D702-A002'
 const plan=flow.plan(ps,[url(b),url(a),url(a),url(b,'png'),url('MX-015-D702-A001'),'C:/local.webp'])
 assert.deepEqual(plan.items.map(x=>x.links[0]),[url(a),url(b)])
 assert.equal(plan.unknown.length,3)
 assert.ok(plan.items.every(x=>x.ready))
 ps[0].media[0].url=url(a)
 assert.ok(flow.plan(ps,[url(a,'png')],'png').items[0].conflict)
 assert.ok(flow.plan(ps,[url(b),url(b)+'2']).items[1].conflict)
 assert.equal(flow.plan(ps,[url(b,'png')],'png').items[1].ready,true)
})
test('只读 Shopify Files 查询仅接收 READY 图片，验证域名、数量、文件名，处理分页',async()=>{
 const env={PODFLOW_SHOPIFY_STORE:'sample.myshopify.com',PODFLOW_SHOPIFY_READ_TOKEN:'offline-only'}
 const name='MX-015-D701-A001',args={names:[name+'.webp']}
 let count=0
 const send=async(u,o)=>{
   assert.equal(u,'https://sample.myshopify.com/admin/api/2026-10/graphql.json')
   const {query,variables}=JSON.parse(o.body)
   assert.match(query,/^query /);assert.equal(variables.after,count?'page2':null)
   assert.equal(variables.q,'filename:"'+args.names[0]+'"')
   count++
   return {ok:true,json:async()=>({data:{files:{nodes:[{fileStatus:'READY',image:{url:url(name)}},{fileStatus:'PROCESSING',image:{url:'not-ready'}}],pageInfo:{hasNextPage:count===1,endCursor:'page2'}}}})}
 }
 assert.deepEqual((await lookup(args,env,send)).urls,[url(name)])
 assert.equal(count,2)
 await assert.rejects(lookup(args,{...env,PODFLOW_SHOPIFY_STORE:'localhost'},send))
 for(const names of [[],['a.png'],Array(501).fill(args.names[0])])await assert.rejects(lookup({names},env,send))
 assert.equal(count,2)
})
