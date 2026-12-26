// PODFLOW · Maxwell · MIT · visible garment layers and foreground exclusions.
// Geometry is expressed in thousandths of the original image, never a named template.
'use strict'
const {check}=require('./agent.cjs')
const roles=['hood','pocket','rib','cord','zip','metal','skin','hair','inner','gap','object']
const preserve=new Set(['cord','zip','metal','skin','hair','inner','gap','object'])
function schema(object,line){
  const region=object({role:{type:'string',enum:roles},points:line,width:{type:'integer'}})
  return object({type:{type:'string',enum:['plain','model','hoodie','jacket','unknown']},
    worn:{type:'boolean'},closure:{type:'string',enum:['none','closed','open','partial']},
    outline:line,zones:{type:'array',items:region}})
}
const guidance=[
 '可接受独立上衣、真人上身、连帽、拉链开襟及有遮挡的长短袖。衣料须是无印花的浅色中性白模。看得到左右袖、主要胸腹与边界即可，人物的头或手局部出画可以。多件、印花未清理或完全无法确认则拒绝，数组留空。人物和附件仅作像素位置分析，不识别人。',
 'layers.type 选 hoodie、jacket、model 或 plain，worn 表示真人穿着，closure 描述前中拉链或开口。仅纯色背景无帽无拉链的独立白模用 plain，此时 outline 和 zones 可留空。其他情况必须逐项定位。',
 'layers.outline 沿整件外轮廓按顺时针密集描边（40–80 个点），从肩帽上缘沿外袖至袖口，绕过双手手腕，沿下摆再返回另一侧。领口与遮挡区可由 zones 扣除。不可框入大片背景。',
 'zones 是分开的可见区域，除 cord 和 zip 外，每项 points 为封闭多边形，沿边缘顺序描点，width 为 0。每个部分单列，不相连的部分不要拼起来。坐标按原画布 0..1000，禁止使用外接矩形代替轮廓。',
 '必须标注 hood 整个帽子和帽里，pocket 袋鼠兜及其斜边，rib 袖口和下摆罗纹各自标出。抽绳 cord 和拉链 zip 用中心线，width 填真实宽度占画布宽度的千分数，沿曲线精确取点。每条绳从鸡眼中心延伸到金属尾端，鸡眼和拉链头等额外金属件用 metal 小多边形。',
 '所有前景独立扣除。skin 包括脸、脖子、手腕、手指，hair 是头发胡须等，inner 是内搭、裤子或领口内露出的其他衣物，gap 是敞开拉链中露出的空隙或两臂和腰间的背景，object 是饰品和其他遮挡。至少精确沿所有与衣服相接的边界标注。指缝细分，头发外沿贴合发束。没有的部分不要虚构。',
 '开襟外套必须分别描两侧拉链边，标 gap 或 inner，衣身仍给完整的外部几何。连帽衫的 collar 只给帽子压在胸口的下边缘。衣片数据与 layers 同时输出。'
].join('\n')


const part={body:1,hood:2,rib:3,pocket:4}
function validate(shape,w,h){
  const l=shape.layers
  if(!l)return null // v1 isolated templates saved before foreground layers
  const valid=(ok,what)=>check(ok,'遮挡信息不完整（'+what+'）。请核对底图，未继续制图。')
  const types=['model','hoodie','jacket','plain']
  valid(typeof l.worn==='boolean'&&Array.isArray(l.zones)&&l.zones.length<=65,'区域数量或人物标记')
  if(l.type==='plain'&&!l.worn&&l.closure==='none'&&!l.zones.length)return null
  valid(l.type!=='model'||l.worn,'真人穿着')
  valid(types.includes(l.type)&&['none','closed','partial','open'].includes(l.closure),'服装类型')
  const points=(items,min,max)=>{
    valid(Array.isArray(items)&&items.length>=min&&items.length<=max,'轮廓数量')
    return items.map(p=>{
      valid([p?.x,p?.y].every(n=>Number.isInteger(n)&&n>=0&&n<=1000),'坐标范围')
      return [p.x*(w-1)/1000,p.y*(h-1)/1000]
    })
  }
  const outline=points(l.outline,8,160)
  const zones=l.zones.map(z=>{
    const stroke=z?.role==='cord'||z?.role==='zip'
    valid(roles.includes(z?.role)&&(!stroke||Number.isInteger(z.width)&&z.width>0&&z.width<=100),'保护线宽')
    const path=points(z.points,stroke?2:3,110)
    if(stroke){
      const [x,y]=path[0]
      valid(path.some(([a,b])=>Math.hypot(x-a,y-b)>=1),'保护线长度')
    }else{
      const area=path.reduce((a,[x,y],i)=>{
        const next=path[(i+1)%path.length]
        return a+x*next[1]-y*next[0]
      },0)
      valid(Math.abs(area)>.01,'遮挡轮廓')
    }
    return {role:z.role,points:path,width:stroke?Math.max(1,z.width*w/1000):0}
  })
  const has=(...k)=>zones.some(z=>k.includes(z.role))
  valid(!l.worn||has('skin','hair','inner','object'),'人物')
  valid(l.type!=='hoodie'||has('hood'),'帽子')
  valid((l.closure!=='none')===has('zip'),'拉链')
  valid(!['open','partial'].includes(l.closure)||has('gap','inner'),'开襟内侧')
  if(l.closure==='open')valid(zones.filter(z=>z.role==='zip').length>=2,'两侧门襟')
  return {type:l.type,closure:l.closure,worn:l.worn,outline,zones}
}
// Even-odd fill keeps the original silhouette concavities, including finger gaps.
function fill(points,w,h,paint){
  const ys=points.map(p=>p[1]),top=Math.max(0,Math.floor(Math.min(...ys))),end=Math.min(h,Math.ceil(Math.max(...ys)))
  for(let y=top;y<end;y++){
    const xs=[]
    for(let i=0,j=points.length-1;i<points.length;j=i++){
      const [a,b]=points[j],[c,d]=points[i]
      if((b>y)!==(d>y))xs.push(a+(y-b)*(c-a)/(d-b))
    }
    xs.sort((a,b)=>a-b)
    for(let k=0;k+1<xs.length;k+=2){
      const right=Math.min(w-1,Math.floor(xs[k+1]))
      for(let x=Math.max(0,Math.ceil(xs[k]));x<=right;x++)paint(y*w+x)
    }
  }
}
function stroke(points,w,h,r,paint,loop=false){
  for(let j=loop?0:1;j<points.length;j++){
    const [a,b]=points[(j+points.length-1)%points.length],[c,d]=points[j]
    const dx=c-a,dy=d-b,n=dx*dx+dy*dy||1
    const x0=Math.max(0,Math.floor(Math.min(a,c)-r)),x1=Math.min(w-1,Math.ceil(Math.max(a,c)+r))
    const y0=Math.max(0,Math.floor(Math.min(b,d)-r)),y1=Math.min(h-1,Math.ceil(Math.max(b,d)+r))
    for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){
      const u=Math.max(0,Math.min(1,((x-a)*dx+(y-b)*dy)/n))
      const sq=(x-a-dx*u)**2+(y-b-dy*u)**2
      if(sq<=r*r)paint(y*w+x,Math.sqrt(sq))
    }
  }
}
// The immutable layer is separate from all print coordinates. Never bridge an
// open front, re-colour skin, or reuse garment texture as hair or hardware.
function regions(base,layout){
  const {w,h,bytes:b}=base,n=w*h,labels=Buffer.alloc(n),guard=Buffer.alloc(n)
  const unit=Math.min(w,h)/1000
  for(const z of layout.zones){
    if(!preserve.has(z.role))fill(z.points,w,h,i=>{labels[i]=part[z.role]})
  }
  for(const z of layout.zones){
    if(!preserve.has(z.role))continue
    const hold=i=>{guard[i]=255}
    if(z.width){
      const width=z.width*.5+unit*.42
      if(z.role==='cord'){
        // Capped cord beneath the eyelet, narrower metal aglet at the free end.
        const end=z.points.at(-1),prev=z.points.at(-2)
        const dx=end[0]-prev[0],dy=end[1]-prev[1],length=Math.hypot(dx,dy)||1
        stroke(z.points,w,h,width,i=>{
          const x=i%w-end[0],y=Math.floor(i/w)-end[1],along=(x*dx+y*dy)/length
          if(along>0)return
          if(along < -z.width*2.55||Math.abs(dx*y-dy*x)<length*width*.73)hold(i)
        })
      }else stroke(z.points,w,h,width,hold)
    }else{
      // Refine a strongly coloured underlayer (e.g. denim) against a narrow
      // neutral hem. Retain all of the underlayer when colour is ambiguous.
      let vivid=0,total=0
      const protectInner=z.role==='inner'&&z.points.every(p=>p[1]>h*.5)
      if(protectInner)fill(z.points,w,h,i=>{
        const k=4*i;total++
        if(Math.abs(b[k]-b[k+2])>20)vivid++
      })
      if(protectInner&&vivid>total*.7){
        const hem=new Set()
        stroke(z.points,w,h,unit*4,i=>{
          const k=4*i
          if(b[k+1]>94&&Math.abs(b[k]-b[k+2])<7&&Math.abs(b[k]-b[k+1])<6)hem.add(i)
        },true)
        fill(z.points,w,h,i=>{if(!hem.has(i))hold(i)})
      }else fill(z.points,w,h,hold)
      if(z.role==='hair'||z.role==='skin'){
        // Preserve fine flyaways and skin-toned edges outside the coarse AI trace.
        stroke(z.points,w,h,unit*(z.role==='hair'?18:8),i=>{
          const k=i*4,blue=b[k],red=b[k+2],g=b[k+1]
          if(red-blue>14||z.role==='hair'&&(g<107||Math.max(red,g,blue)-Math.min(red,g,blue)>17))hold(i)
        },true)
      }
    }
  }
  opening(layout,w,h,guard)
  return {labels,guard}
}


// The empty space between two open zip tracks belongs to the layer beneath.
// Do not infer a solid bridge across a hand, a T-shirt or an open jacket.
function opening(layout,w,h,guard){
  if(layout.closure!=='open'&&layout.closure!=='partial')return
  const lo=new Int32Array(h).fill(w),hi=new Int32Array(h).fill(-1)
  for(const z of layout.zones)if(z.role==='zip')stroke(z.points,w,h,1,i=>{
    const y=Math.floor(i/w),x=i%w
    lo[y]=Math.min(lo[y],x);hi[y]=Math.max(hi[y],x)
  })
  for(let y=0;y<h;y++)if(hi[y]>=lo[y])guard.fill(255,y*w+lo[y],y*w+hi[y]+1)
}
function segment(base,mesh){
  const {w,h,bytes:b}=base,n=w*h,{layout}=mesh
  const {guard}=regions(base,layout),inside=Buffer.alloc(n),band=Buffer.alloc(n),alpha=Buffer.alloc(n)
  fill(layout.outline,w,h,i=>{inside[i]=1})
  const radius=Math.max(2,Math.round(Math.min(w,h)*.014))
  stroke(layout.outline,w,h,radius,i=>{band[i]=1},true)
  // A local outside colour estimate handles varying studio backgrounds. Work
  // inside a narrow uncertainty band, never extrapolate across the whole frame.
  const stride=w+1,field=new Uint32Array(stride*(h+1)),count=new Uint32Array(field.length)
  for(let y=0;y<h;y++){
    let s=0,c=0
    for(let x=0;x<w;x++){
      const i=y*w+x,j=(y+1)*stride+x+1
      if(!inside[i]&&!band[i]&&!guard[i]){s+=b[i*4+1];c++}
      field[j]=field[j-stride]+s;count[j]=count[j-stride]+c
    }
  }
  const d=radius*2
  function exterior(x,y){
    const l=Math.max(0,x-d),r=Math.min(w,x+d+1),t=Math.max(0,y-d)*stride,v=Math.min(h,y+d+1)*stride
    const sum=a=>a[t+l]+a[v+r]-a[v+l]-a[t+r]
    const c=sum(count)
    if(c>=radius)return sum(field)/c
    if(Math.min(y,h-y,x,w-x)>=radius)return 255
    const edge=y<radius?x:y>=h-radius?(h-1)*w+x:x<radius?y*w:y*w+w-1
    return b[edge*4+1]
  }
  const uncertain=Buffer.alloc(n),queue=new Uint32Array(n)
  let first=0,last=0
  for(let i=0;i<n;i++){
    if(guard[i]||(!inside[i]&&!band[i]))continue
    const k=i*4,blue=b[k],g=b[k+1],red=b[k+2],saturation=Math.max(red,g,blue)-Math.min(red,g,blue)
    // Never tint warm skin or strongly coloured clothing outside a neutral blank.
    if(saturation>32||red-blue>23)continue
    let weight=inside[i]
    if(band[i]){
      const outside=exterior(i%w,Math.floor(i/w))
      if(outside<166){
        weight=1
        // A connected background can enter the band. A dark recess in the
        // waffle knit cannot become a transparent pinhole inside the sleeve.
        if(g<outside+Math.max(25,(196-outside)*.56)){
          uncertain[i]=1
          if(!inside[i]&&(i<w||i>=n-w||!band[i-1]||!band[i+1]||!band[i+w]||!band[i-w])){
            uncertain[i]=2;queue[last++]=i
          }
        }
      }
    }
    alpha[i]=Math.round(weight*b[k+3])
  }
  function visit(j,g){
    if(uncertain[j]!==1)return
    const tone=b[j*4+1]
    if(tone-g>18)return
    if(j>w&&j<n-w-1&&j%w>0&&j%w<w-1){
      let smooth=0
      for(const off of [-1,1,-w,w,-w-1,-w+1,w-1,w+1])
        if(Math.abs(b[(j+off)*4+1]-tone)<8)smooth++
      if(smooth<5&&tone>82)return
    }
    uncertain[j]=2;queue[last++]=j
  }
  while(first<last){
    const i=queue[first++],g=b[i*4+1]
    alpha[i]=0
    if(i%w)visit(i-1,g)
    if(i%w<w-1)visit(i+1,g)
    visit(i-w,g);visit(i+w,g)
  }
  let visible=0
  for(let i=0;i<n;i++){
    if(band[i]&&alpha[i]&&i>w&&i<n-w-1&&i%w&&i%w<w-1){
      let outside=0,back=0,front=0,nf=0
      for(const j of [i-1,i+1,i-w,i+w]){
        if(uncertain[j]===2){back+=b[j*4+1];outside++}
        else if(alpha[j]){front+=b[j*4+1];nf++}
      }
      if(outside&&nf){
        const delta=front/nf-back/outside
        if(delta>25)alpha[i]=Math.round(alpha[i]*Math.min(1,Math.max(0,(b[i*4+1]-back/outside)/delta)))
      }
    }
    if(alpha[i]>127)visible++
  }
  check(visible>n*.07&&visible<n*.965,'可见衣片范围异常，请核对遮挡与白模。')
  return alpha
}
// Recover the actual thread highlights and furrows along a pocket opening.
// The trace only bounds the search. A flat patch with no relief stays flat.
function stitching({w,h},layout,L,soft){
  if(!layout.zones.some(z=>z.role==='pocket'))return null
  const field=new Float32Array(w*h),unit=Math.min(w,h)/1000
  const radius=Math.max(3,unit*25),run=Math.max(2,unit*8)
  for(const z of layout.zones)if(z.role==='pocket'){
    const ys=z.points.map(p=>p[1]),top=Math.min(...ys),height=Math.max(...ys)-top
    for(let j=0;j<z.points.length;j++){
      const start=z.points[j],end=z.points[(j+1)%z.points.length]
      const vx=end[0]-start[0],vy=end[1]-start[1],len=Math.hypot(vx,vy)
      if(!len||Math.min(start[1],end[1])>top+.65*height)continue
      const tx=vx/len,ty=vy/len
      stroke([start,end],w,h,radius,i=>{
        const x=i%w,y=Math.floor(i/w)
        const s=Math.min(len,Math.max(0,(x-start[0])*tx+(y-start[1])*ty))
        const r=Math.hypot(x-start[0]-tx*s,y-start[1]-ty*s)
        if(x<run||x>=w-run||y<run||y>=h-run)return
        let mean=0
        for(let sample=-7;sample<=7;sample++){
          const q=run*sample/7
          mean+=L[Math.round(y+ty*q)*w+Math.round(x+tx*q)]
        }
        const distance=Math.min(1,2*(1-r/radius))
        const vertical=Math.max(0,Math.min(1,(top+.64*height-y)/(.15*height)))
        const contrast=mean/15-soft[i]
        const level=Math.sign(contrast)*Math.max(0,Math.abs(contrast)-5)
        const effect=Math.min(1,Math.max(-1,level/29))*distance*vertical
        if(Math.abs(effect)>Math.abs(field[i]))field[i]=effect
      })
    }
  }
  return field
}
module.exports={schema,guidance,roles,preserve,part,validate,regions,segment,stitching}
