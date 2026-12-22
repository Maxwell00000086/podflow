// PODFLOW · Maxwell · MIT · all test data fictional, no network
const test=require('node:test')
const assert=require('node:assert/strict')
const P=require('../src/core.js')
const zip=require('../src/archive.js')
function init(){
 const r={id:'MX-009',blanks:[{ok:true,id:'B001'}]}
 const db={refs:[r],products:[]}
 const p=P.newProduct(db,r,'Summit','test')
 db.products.push(p)
 Object.assign(p,{colors:'NV=Navy, WH=White',sizes:'S,M,L',title:'Summit, "Ridge"',price:'42.50',rights:true})
 p.media=['NV','WH'].map((color,i)=>({role:'主图',ok:true,id:'A00'+(i+1),color,url:'https://img.mystore.shop/path/'+color+'.png',alt:color+' front',file:{data:'data:image/png;base64,AA==',w:1,h:1}}))
 return {p,db,r}
}
test('SPU 绑定当时确认的底图，素材可派生多个商品',()=>{
 const {db,p,r}=init()
 r.blanks.push({ok:true,id:'B002'})
 const other=P.newProduct(db,r,'Sea','')
 assert.equal(other.id,'MX-009-D002');assert.equal(p.bid,'B001');assert.equal(other.bid,'B002')
 assert.equal(P.newProduct(db,{...r,blanks:[]},'','').bid,'')
})
test('规格重排后 SKU 不漂移，可排除缺码',()=>{
 const {p}=init()
 const before=P.variants(p).map(v=>v.sku)
 p.sizes='L,S,M';p.colors='WH=白,NV=蓝'
 assert.deepEqual(P.variants(p).map(v=>v.sku).sort(),before.sort())
 p.exclude=['MX-009-D001-WH-M']
 assert.equal(P.variants(p).length,5)
 assert.equal(P.variants(p,true).length,6)
})
test('拒绝重复代码、同名选项和公式',()=>{
 for(const val of ['M,m','W=White,J=white','X=+23','@A']){
   const {p}=init();p.sizes=val;assert.throws(()=>P.variants(p))
 }
})
test('多图与多变体按最大行数合并，颜色主图可复用，草稿不发布',()=>{
 const {p,db}=init()
 const rows=P.shopify(db,[p])
 assert.equal(rows.length,7)
 assert.equal(rows[1][2],'false');assert.equal(rows[1][3],'draft')
 assert.equal(rows[6][0],'');assert.equal(rows[6][1],'mx-009-d001')
 assert.equal(rows[6][4],'MX-009-D001-WH-L');assert.equal(rows[6][10],'')
 assert.equal(rows[6][13],p.media[1].url)
 assert.equal(rows[3][13],p.media[0].url)
 assert.equal(rows[2][11],2)
})
test('多余视图不增 SKU，印花稿与未选图不进入 Shopify',()=>{
 const {db,p}=init()
 p.sizes='M'
 p.media.push({...p.media[0],role:'细节',url:'https://img.mystore.shop/detail.png'})
 p.media.push({...p.media[1],role:'印花稿',id:'A004',url:'private'})
 p.media.push({...p.media[1],ok:false,url:'pending'})
 const rows=P.shopify(db,[p])
 assert.equal(rows.length,4);assert.equal(rows[3][4],'');assert.equal(rows[3][11],3)
 assert.doesNotMatch(P.csv(rows,false),/pending|private/)
 const sku=P.skuRows([p])
 assert.match(sku[2][sku[0].indexOf('图稿文件名（待核工艺）')],/A004/)
 assert.equal(P.manifest(db,[p]).length,6)
})
test('多 SPU 数据独立；禁止重复商品或空批次',()=>{
 const {db,p}=init()
 const other={...p,id:'MX-009-D002',title:'Another'}
 assert.equal(P.shopify(db,[p,other])[7][1],'mx-009-d002')
 assert.throws(()=>P.shopify(db,[p,p]))
 assert.throws(()=>P.shopify(db,[]))
})
test('本地路径、测试域、内网 IP 与携带用户凭据的地址不作商品图片链接',()=>{
 for(const x of ['file:///a.jpg','http://test/a.png','https://localhost/1.png','https://127.0.0.1/1.jpg','https://user:pass@demo.com/s.jpg','https://abc.example.com/1','https://cdn.shopify.com/file_thumb.png'])assert.equal(P.linkOK(x),false)
 assert.equal(P.linkOK('https://cdn.shopify.com/test.png?v=1'),true)
})
test('不允许错色、空售价、无权使用或未确认底图',()=>{
 for(const mutate of [p=>p.price='0',p=>p.rights=false,p=>p.bid='',p=>p.media[0].alt='',p=>p.media[1].color='NV',p=>p.media[1].ok=false,p=>p.media[1].url=p.media[0].url,p=>p.title='=1+1']){
   const {p,db}=init();mutate(p);assert.throws(()=>P.shopify(db,[p]))
 }
})
test('UTF-8 中文、逗号、引号和换行；内部表保护公式，平台表无 BOM',()=>{
 assert.equal(P.csv([['中文, "蓝"\n第二行','=TEST']]),'\ufeff"中文, ""蓝""\n第二行","\'=TEST"\n')
 assert.equal(P.csv([['Title']],false),'"Title"\n')
})
test('任务包 ZIP 支持 UTF-8 文件名与二进制，拒绝路径穿越和重名',async()=>{
 assert.throws(()=>zip([['../x','foo']]))
 assert.throws(()=>zip([['a','x'],['a','y']]))
 const file=zip([['记录.csv','123456789'],['image.jpg',Uint8Array.of(100,200,255)]])
 const bytes=Buffer.from(await file.arrayBuffer())
 assert.equal(bytes.readUInt32LE(0),0x04034b50)
 assert.equal(bytes.readUInt32LE(14),0xcbf43926)
 assert.equal(bytes.readUInt16LE(bytes.length-12),2)
})
test('Shopify 商品首行写入描述，保护文本，SKU 表保留描述和图稿列',()=>{
 const {p,db}=init()
 p.description='A & B\n<sample>'
 const rows=P.shopify(db,[p]),idx=rows[0].indexOf('Description')
 assert.equal(rows[1][idx],'<p>A &amp; B<br>&lt;sample&gt;</p>')
 assert.ok(rows.slice(2).every(r=>r[idx]===''))
 assert.equal(P.skuRows([p])[1].at(-1),p.description)
})
test('PODFLOW 独立工作区新商品不会与本机其他工作区 SPU 冲突',()=>{
 const {p,r}=init()
 const data={refs:[r],products:[],others:[{refs:[],products:[p]}]}
 assert.equal(P.newProduct(data,r,'Other','').id,'MX-009-D002')
})

test('PODFLOW 上架与草稿 CSV 仅切换首行状态，缺主图链接阻止导出',()=>{
 const {db,p}=init()
 assert.deepEqual(P.shopify(db,[p],true)[1].slice(2,4),['true','active'])
 assert.deepEqual(P.shopify(db,[p])[1].slice(2,4),['false','draft'])
 p.media[0].url=''
 assert.throws(()=>P.shopify(db,[p],true),/直链/)
})
