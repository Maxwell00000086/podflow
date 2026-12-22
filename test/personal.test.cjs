const test=require('node:test')
const assert=require('node:assert/strict')
const US=require('../src/personal.js')
const P=require('../src/core.js')
const c=US.recipe(US.catalog[0])
const r={id:'MX-009',keep:'衣型',blanks:[{id:'B002',mode:'纯白白模',ok:false}],mode:'中性白坯',reserved:['MX-009-D001']}
const b=r.blanks[0]
test('72 个主题可离线解析，所有示例字段齐全',()=>{
 assert.equal(US.catalog.length,72)
 assert.equal(new Set(US.catalog.map(t=>t.group)).size,12)
 assert.equal(new Set(US.catalog.map(t=>t.id)).size,72)
 for(const t of US.catalog){
   const recipe=US.recipe(t)
   assert.ok(US.valid(recipe))
   const [g]=US.resolve(recipe,t.fields.join(',')+'\n'+t.sample)
   assert.deepEqual(g.lines,t.sample.split(','))
   const prompt=US.full(recipe,g.lines,r,b)
   for(const word of g.lines)assert.ok(prompt.includes(word))
   assert.notEqual(US.variant(t,[recipe],0).c.idea,recipe.idea)
 }
})
test('城市、号码、俱乐部动态替换。三笔订单去重，前导零保留',()=>{
 const gs=US.resolve(c,'order,city,club,number\nA,Austin,Kites,07\nB,Austin,Kites,22\nC,Austin,Kites,07')
 assert.equal(gs.length,2);assert.deepEqual(gs[0].orders,['A','C']);assert.equal(gs[0].lines[2],'07')
 assert.equal(US.concepts(c,gs).length,1)
})
test('两种吉祥物只需两份无字构思，同图换人不把客户信息送入母稿提示词',()=>{
 const x={...c,idea:'{mascot} 配两颗星',lines:['{city}','{name}','No. {number}']}
 const gs=US.resolve(x,'city,name,number,mascot\nA,BOB,01,狼\nA,TOM,02,狼\nB,DAN,03,鹰')
 const cs=US.concepts(x,gs)
 assert.equal(gs.length,3);assert.equal(cs.length,2)
 const prompts=cs.map(g=>US.master({...x,...g})).join()
 assert.doesNotMatch(prompts,/BOB|TOM|DAN|\{mascot\}/);assert.match(prompts,/狼/);assert.match(prompts,/鹰/)
 const v=US.full({...x,...gs[1]},gs[1].lines,r,b);assert.match(v,/TOM/);assert.doesNotMatch(v,/BOB/)
})
test('含撇号、重音、逗号、双引号、制表符和空行',()=>{
 assert.deepEqual(US.resolve(c,'\uFEFFcity,club,number\r\n"St. Paul, MN","A ""B""",00')[0].lines,['St. Paul, MN','A "B"','00'])
 assert.equal(US.resolve(c,"city\tclub\tnumber\nQuébec\tO’Neil\t03")[0].lines[1],'O’Neil')
})
test('阻止漏填、错列、语法残留、超长文字、重复单号',()=>{
 for(const s of ['city,club\nA,B','city,club,number\nA,B,','city,club,number\nA,B','order,city,club,number\n1,A,B,07\n1,C,D,89','city,club,number\nA,B,{num}','city,club,number\nA,B,'+'x'.repeat(49)])
   assert.throws(()=>US.resolve(c,s))
 assert.throws(()=>US.keys({...c,lines:['{broken','','']}))
})
test('白坯与白模为同类，可复用候选且保留审核边界。手工 SPU 不撞号',()=>{
 assert.equal(US.cached(r).id,'B002')
 const p=P.newProduct({products:[]},r,'','','')
 assert.equal(p.id,'MX-009-D002');assert.equal(p.bid,'')
})
test('不自动重复已经保存的创意，组合耗尽给用户明确反馈',()=>{
 const t=US.catalog[0],seen=Array.from({length:10},(_,i)=>US.recipe(t,i))
 assert.throws(()=>US.variant(t,seen,9))
 assert.equal(US.variant(t,seen.slice(0,7),0).n,7)
})
