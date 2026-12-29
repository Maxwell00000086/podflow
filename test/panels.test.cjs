// PODFLOW · Maxwell · MIT · synthetic masks, no remote calls or private assets.
'use strict'
const test=require('node:test'),assert=require('node:assert/strict')
const fs=require('node:fs'),os=require('node:os'),path=require('node:path')
const {validate,row,classify,segment,render}=require('../tools/garment.cjs')
const panels=require('../tools/panel-map.cjs'),batch=require('../src/batch.js')
const {run,verified}=require('../tools/agent.cjs'),{executeBatch}=require('../tools/runner.cjs')
const point=(x,y)=>({x,y})
function fixture(long=false){
  const side=f=>({
    pit:point(f(240),385),cuffOuter:point(f(50),long?783:386),cuffInner:point(f(169),long?790:444),
    seam:[point(f(356),120),point(f(273),217),point(f(240),385)],
    body:[point(f(240),385),point(f(230),590),point(f(215),911)]
  })
  return {supported:true,sleeve:long?'long':'short',reason:'test',left:side(x=>x),right:side(x=>1000-x),
    hem:[point(215,911),point(500,934),point(785,911)],collar:[point(375,90),point(500,168),point(625,90)]}
}
function frame(w,h,long=false,transparent=false){
  const bytes=Buffer.alloc(w*h*4)
  for(let i=0;i<w*h;i++){
    const x=Math.abs(i%w/w-.5),y=Math.floor(i/w)/h
    const shirt=x<.27&&y>.09&&y<.93||x<.45&&x>.328&&y>.215&&y<(long?.79:.43)||x<.36&&y>.17&&y<.37
    const l=Math.round(211+19*Math.sin(y*47+x*33))
    bytes.set(shirt?[l,l,l,255]:[86,105,127,transparent?0:255],i*4)
  }
  return {w,h,bytes}
}
function design(w,h){
  const bytes=Buffer.alloc(w*h*4)
  for(let i=0;i<w*h;i++)bytes.set(i%w<w*.14?[175,30,0,255]:i%w>w*.86?[0,32,175,255]:[32,110,50,255],i*4)
  return {w,h,bytes}
}
for(const [w,h,long,transparent] of [[170,207,false,false],[231,166,true,true]]){
  test('通用坐标适配不同画幅、袖长与背景 '+w+'×'+h,()=>{
    const mesh=validate(fixture(long),w,h),base=frame(w,h,long,transparent),before=Buffer.from(base.bytes)
    const alpha=segment(base,mesh),art=design(130,170),model={base,alpha,mesh}
    const result=render(model,art)
    assert.deepEqual(render(model,art),result)
    assert.ok(base.bytes.equals(before))
    const pixel=(x,y)=>Math.floor(y*h)*w+Math.floor(x*w)
    const part=(x,y)=>classify(mesh,row(mesh,y*h),x*w,y*h)
    assert.equal(part(.50,.12),0)
    assert.equal(part(.15,.34),2);assert.equal(part(.86,.34),3)
    assert.equal(part(.15,.67),long?2:1)
    for(let i=0;i<w*h;i++){
      if(!alpha[i])assert.equal(result.bytes.readUInt32LE(i*4),before.readUInt32LE(i*4))
      assert.equal(result.bytes[4*i+3],before[4*i+3])
    }
    for(const [x,d] of [[.13,0],[.5,1],[.87,2]]){
      const i=pixel(x,.287)*4
      assert.equal(Math.max(...result.bytes.subarray(i,i+3)),result.bytes[i+d])
    }
    assert.equal(alpha[pixel(.2,.55)],0)
    assert.equal(alpha[pixel(.5,.55)],255)
  })
}
test('斜视领圈两端回弯可定位，拒绝真正的反向领圈',()=>{
  const s=fixture()
  s.collar=[[380,68],[348,82],[326,115],[346,146],[412,167],[496,170],[557,142],[643,69]].map(([x,y])=>point(x,y))
  const m=validate(s,310,415)
  assert.equal(classify(m,row(m,50),153,50),0)
  s.collar.reverse()
  assert.throws(()=>validate(s,310,415),/领弧/)
})
test('拒绝不支持的上衣和危险或交叉的坐标，不降级为整衣重绘',()=>{
  for(const change of [
    s=>s.supported=false,s=>s.sleeve='none',s=>s.left.cuffInner.x=-100,
    s=>s.hem.reverse(),s=>s.left.body[1].x=990,s=>s.collar[1].y=NaN,s=>s.right=s.left
  ]){
    const shape=fixture();change(shape);assert.throws(()=>validate(shape,320,440))
  }
  const plain=frame(130,140)
  plain.bytes.fill(255)
  assert.throws(()=>segment(plain,validate(fixture(),130,140)),/背景/)
})
test('印花模式保持多图构图差异且不再指示生成整衣',()=>{
  const prompts=batch.plans('红岩球场',4).map(p=>batch.promptFor({mapping:'print',brief:p.prompt},false))
  assert.equal(new Set(prompts).size,4)
  for(const p of prompts){
    assert.match(p,/FLAT FULL-BLEED/);assert.doesNotMatch(p,/编辑第一张输入图|每次只输出一张完整商品图/)
  }
  assert.match(batch.promptFor({mapping:'local'},true),/不调用制图模型/)
})
test('实测本地编解码、批次仅识别一次、同内容复用、改图与换区隔离、损坏拦截',{skip:process.platform!=='win32',timeout:90000},async t=>{
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'PODFLOW-panels-'))
  t.after(()=>fs.rmSync(root,{recursive:true,force:true}))
  const jobs=path.join(root,'.podflow','jobs')
  for(const dir of [jobs,path.join(root,'工具')])fs.mkdirSync(dir,{recursive:true})
  fs.copyFileSync(path.join(__dirname,'../工具/刷新图片清单.ps1'),path.join(root,'工具/刷新图片清单.ps1'))
  const base=path.join(root,'reference.png'),plate=path.join(root,'print.png')
  await panels.write(frame(159,202),base)
  await panels.write(design(188,192),plate)
  const data=file=>'data:image/png;base64,'+fs.readFileSync(file).toString('base64')
  let scans=0,draws=0
  const provider={probeOne:()=>({name:'Codex',ready:true,images:true}),execute:async args=>{
    if(args.kind==='vision'){
      assert.equal(args.files.length,1);scans++
      return {thread:'scan-'+scans,result:JSON.stringify(fixture())}
    }
    assert.equal(args.files.length,0)
    assert.match(args.input,/只创作一张平面印花/)
    return {thread:'draw-'+(++draws),result:'ok'}
  },generatedFile:()=>plate}
  async function start(id,mode,allow=true,channel='codex'){
    const job={schema:1,id,space:'main',context:'MX-723',title:'QA',brief:'CANYON',status:'queued',agent:'',total:1,done:0,images:[],history:[]}
    fs.writeFileSync(path.join(jobs,id+'.json'),JSON.stringify(job))
    await executeBatch(root,{op:'execute',stage:'design',provider:channel,webConfirmed:channel==='web',source:'MX-723-B001',input:data(base),quantity:1,
      id,mapping:mode,mapConfirmed:allow,art:mode==='local'?data(plate):''},provider)
    return run(root,['show',id])
  }
  await assert.rejects(start('deny','print',false),/确认/)
  const a=await start('first','print'),b=await start('second','local')
  assert.equal(a.status,'done',a.note);assert.equal(b.status,'done',b.note)
  assert.equal(scans,1);assert.equal(draws,1)
  assert.equal(a.cacheHit,'false');assert.equal(b.cacheHit,'true')
  assert.equal(verified(root,a.images[0]).sha,verified(root,b.images[0]).sha)
  assert.equal(verified(root,a.printId).sha,verified(root,b.printId).sha)
  provider.web={preflight:async()=>true,execute:async args=>{
    assert.deepEqual(args.files,[])
    assert.match(args.input,/只创作一张平面印花/)
    fs.copyFileSync(plate,path.join(args.cwd,'web-result.bin'))
    return {thread:'web-mapped',result:'ok'}
  }}
  const webJob=await start('web','print',true,'web')
  assert.equal(webJob.status,'done',webJob.note)
  assert.equal(webJob.cacheHit,'true')
  assert.equal(scans,1)
  assert.equal(draws,1)
  assert.equal(verified(root,webJob.images[0]).sha,verified(root,a.images[0]).sha)
  const csv=id=>fs.readFileSync(path.join(root,'03_出图任务',id+'.csv'),'utf8')
  assert.match(csv(webJob.printId),/ChatGPT 网页/)
  assert.match(csv(webJob.images[0]),/本地映射/)
  const renamed=path.join(root,'renamed.png')
  fs.copyFileSync(base,renamed)
  const never=()=>false
  assert.ok((await panels.acquire(root,renamed,provider,never)).reused)
  await panels.acquire(root,renamed,provider,never,'aaaaaaaa-1111-1111-1111-111111111111')
  await panels.write(frame(160,202),renamed)
  await panels.acquire(root,renamed,provider,never)
  assert.equal(scans,3)
  fs.writeFileSync(path.join(root,'.podflow','patterns','main',a.geometry,'alpha.u8'),'x')
  await assert.rejects(panels.acquire(root,base,provider,never),/损坏/)
  assert.equal(scans,3)
})

// PODFLOW · Maxwell · all coordinates below belong to synthetic fixtures only.
const layerOps=require('../tools/layers.cjs')
const zone=(role,coords,width=0)=>({role,points:coords.map(p=>point(...p)),width})
const box=(role,x0,y0,x1,y1)=>zone(role,[[x0,y0],[x1,y0],[x1,y1],[x0,y1]])
function wearing(type='model',closure='none'){
  const shape=fixture(true)
  shape.layers={type,worn:true,closure,outline:[[225,89],[775,89],[955,201],[955,790],[710,790],[760,927],[225,927],[225,790],[43,790],[43,202]].map(q=>point(...q)),
    zones:[
      zone('hair',[[274,160],[362,140],[380,240],[370,455],[341,415],[318,310]]),
      zone('skin',[[692,585],[703,635],[638,643],[631,644],[636,659],[702,658],[728,713],[674,785],[612,733],[607,632],[632,586]]),
      box('object',380,245,415,265),box('inner',395,88,605,145)
    ]}
  return shape
}
function renderWorn(shape,w=301,h=355,prepare=()=>{}){
  const base=frame(w,h,true)
  const idx=(x,y)=>Math.round(y*(h-1)/1000)*w+Math.round(x*(w-1)/1000)
  prepare(base.bytes,idx)
  const mesh=validate(shape,w,h),alpha=segment(base,mesh),model={mesh,base,alpha}
  const next=render(model,design(138,96))
  const testPixel=(x,y,kept)=>{
    const i=idx(x,y)
    assert.equal(alpha[i]===0,kept,'mask '+[x,y])
    assert.equal(next.bytes.readUInt32LE(4*i)===base.bytes.readUInt32LE(4*i),kept,'colour '+[x,y])
  }
  const keep=(...points)=>points.forEach(p=>testPixel(...p,true))
  const print=(...points)=>points.forEach(p=>testPixel(...p,false))
  for(let i=0;i<alpha.length;i++)if(model.regions.guard[i])assert.equal(next.bytes.readUInt32LE(4*i),base.bytes.readUInt32LE(4*i))
  return {keep,print,model,next}
}
test('人物前景遮住衣身，发梢、手指、配件不染色，指间衣料仍然贴图',()=>{
  const {keep,print}=renderWorn(wearing(),401,401,(bytes,idx)=>{
    bytes.set([50,55,54,255],4*idx(383,378))
    bytes.set([116,127,136,255],4*idx(603,678))
  })
  keep([343,307],[383,378],[620,668],[603,678],[646,694],[400,253],[490,120],[21,360])
  print([665,651],[521,474],[440,712],[120,365],[878,420])
})
test('连帽衫的帽片、口袋、袖口参与着色，绳、鸡眼和金属头始终在最上层',()=>{
  const s=wearing('hoodie')
  s.layers.zones.push(box('hood',355,97,655,190),box('pocket',352,550,689,764),box('rib',230,821,770,919),
    zone('cord',[[419,170],[421,295],[450,481]],14),box('metal',393,155,440,185),box('metal',442,467,465,502))
  const {keep,print,model}=renderWorn(s)
  keep([410,165],[421,296],[450,487],[330,299],[665,614])
  print([500,163],[536,628],[490,888],[492,343])
  // No lines synthesized when the real blank is flat.
  const flat=new Float32Array(model.alpha.length).fill(211)
  assert.ok(layerOps.stitching(model.base,model.mesh.layout,flat,flat).every(v=>!v))
})
for(const closure of ['closed','partial','open']){
 test('拉链外套保留牙链、拉头及露出的内层 '+closure,()=>{
   const s=wearing('jacket',closure),end=closure==='partial'?425:913
   if(closure!=='closed'){
     s.layers.zones.push(zone('zip',[[410,134],[445,end]],19),zone('zip',[[602,134],[564,end]],19),
       box('gap',485,134,510,end))
   }
   if(closure!=='open')s.layers.zones.push(zone('zip',[[500,closure==='closed'?150:end],[500,920]],18))
   s.layers.zones.push(box('metal',485,405,524,451))
   const {keep,print}=renderWorn(s,270,371)
   keep([500,220],[516,422],[500,708],[333,288],[645,600])
   print([397,560],[630,508],[168,300],[887,378])
   keep([790,378]) // visible gap between the sleeve and the waist
   if(closure==='open')keep([425,560],[586,508])
   if(closure==='closed')print([482,303],[518,602])
   else keep([461,325],[552,333])
   if(closure==='partial')print([470,684],[535,631])
 })
}
test('关键区域缺失或坐标异常时停止，不能仅依靠外接框继续印刷',()=>{
 const sleeve=wearing('jacket','open')
 sleeve.layers.zones.push(zone('zip',[[520,130],[520,930]],28))
 assert.throws(()=>validate(sleeve,245,312),/两侧门襟/)
 for(const update of [
   l=>{l.type='hoodie'},l=>{l.closure='closed'},l=>{l.zones=[]},l=>{l.outline[1].x=1200},
   l=>{l.zones.push(zone('zip',[[410,0],[501,944]],-2))},l=>{l.zones[1].role='unknown'}
 ]){
   const s=wearing();update(s.layers);assert.throws(()=>validate(s,245,312),/遮挡信息/)
 }
})
