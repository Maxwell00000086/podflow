// PODFLOW · Maxwell · MIT · image-independent, inverse texture coordinates.
// Everything below is local. No garment name or template-specific coordinates.
'use strict'
const {check}=require('./agent.cjs')
const layers=require('./layers.cjs')
const clamp=(v,a=0,b=1)=>Math.min(b,Math.max(a,v))
const mix=(a,b,k)=>a+(b-a)*k
const ease=x=>{x=clamp(x);return x*x*(3-2*x)}
const median=a=>a.sort((l,r)=>l-r)[a.length>>1]
function sample(curve,t){
  if(t<=curve[0][0])return curve[0][1]
  for(let i=1;i<curve.length;i++){
    const [b,v]=curve[i]
    if(t>b)continue
    const [a,u]=curve[i-1],[c,p]=curve[Math.max(0,i-2)],[d,q]=curve[Math.min(curve.length-1,i+1)]
    const f=(t-a)/(b-a)
    return mix(u,v,ease(f))+(b-a)*f*(1-f)*((1-f)*(v-p)/(b-c)-f*(q-u)/(d-a))
  }
  return curve.at(-1)[1]
}
function validate(shape,w,h){
  check(shape?.supported===true&&['short','long'].includes(shape.sleeve),'未识别到可映射的白模。'+String(shape?.reason||'请换清晰底图。').slice(0,120))
  const valid=(yes,part)=>check(yes,'衣片坐标异常（'+part+'），未派发印花任务。请核对底图。')
  function point(p){
    valid([p?.x,p?.y].every(n=>Number.isInteger(n)&&n>=0&&n<=1000),'坐标范围')
    return [p.x*(w-1)/1000,p.y*(h-1)/1000]
  }
  function curve(list,flip=false,neckline=false){
    valid(Array.isArray(list)&&list.length>=3&&list.length<=40,'曲线点数')
    // A foreshortened collar can curl outwards at either shoulder.
    // Parameterize the lower arc between the true horizontal extrema.
    if(neckline){
      const xs=list.map(p=>point(p)[0])
      const first=xs.indexOf(Math.min(...xs)),last=xs.lastIndexOf(Math.max(...xs))
      valid(first<last&&first<list.length*.4&&last>=list.length*.6,'领弧方向')
      valid(list[0].y<=list[first].y&&list.at(-1).y<=list[last].y,'领弧端点')
      list=list.slice(first,last+1)
    }
    // Quantized landmarks can share an abscissa at a seam. Merge only
    // neighbouring samples within 1% of the frame. Never sort a bad contour.
    const a=[],tol=(flip?h:w)*.01
    for(const p of list){
      const v=flip?point(p).reverse():point(p),last=a.at(-1)
      if(last&&last[0]>=v[0]){
        valid(last[0]-v[0]<=tol&&Math.abs(last[1]-v[1])<.10*(flip?w:h),'曲线顺序')
        last[1]=(last[1]+v[1])/2
      }else a.push(v)
    }
    valid(a.length>=3,'曲线点数')
    return a
  }
  const collar=curve(shape.collar,false,true),hem=curve(shape.hem)
  const neck=Math.max(...collar.map(p=>p[1])),bottom=Math.max(...hem.map(p=>p[1]))
  valid(neck<h*.52&&bottom-neck>h*.25&&hem.at(-1)[0]-hem[0][0]>w*.13&&collar.at(-1)[0]-collar[0][0]>w*.045,'领圈或下摆')
  const center=(collar[0][0]+collar.at(-1)[0])/2
  function panel(s,dir){
    valid(s&&typeof s==='object','袖片')
    const seam=curve(s.seam,true),body=curve(s.body,true),pit=point(s.pit),outside=point(s.cuffOuter),inside=point(s.cuffInner)
    const [y,x]=seam[0],end=seam.at(-1),maxY=Math.max(inside[1],outside[1])
    valid(Math.abs(end[1]-pit[0])<.09*w&&Math.abs(end[0]-pit[1])<.09*h&&
      Math.abs(body[0][1]-pit[0])<.12*w&&Math.abs(body[0][0]-pit[1])<.12*h&&body.at(-1)[0]>bottom-.23*h,'腋下与侧缝')
    valid((pit[0]-center)*dir>.055*w&&pit[1]>y+.045*h&&pit[1]<bottom-.12*h,'肩点和腋点')
    valid((outside[0]-inside[0])*dir>0&&Math.hypot(outside[0]-inside[0],outside[1]-inside[1])>w*.035&&
       maxY>y+.07*h&&(outside[0]-center)*dir>.10*w,'袖口方向或宽度')
    const boundary=[...seam.filter(v=>v[0]<pit[1]),[pit[1],pit[0]],...body.filter(v=>v[0]>pit[1])]
    return {dir,x,y,pit,boundary,body,maxY,inside,outside}
  }
  const left=panel(shape.left,-1),right=panel(shape.right,1)
  for(let y=Math.max(left.y,right.y);y<bottom;y+=Math.max(1,h/200)){
    valid(sample(right.boundary,y)-sample(left.boundary,y)>.075*w,'衣身宽度')
  }
  return {collar,hem,neck,bottom,center,left,right,layout:layers.validate(shape,w,h)}
}
const lum=(b,k)=>(b[k]*.0722+b[k+1]*.7152+b[k+2]*.2126)
// The AI gives topology. Recover the pixel edge from transparency or an exterior
// flood, so a dark fold surrounded by fabric is never a new cutout.
function segment({w,h,bytes:b},mesh){
  if(mesh.layout){
    const alpha=layers.segment({w,h,bytes:b},mesh)
    verifyPanels(mesh,alpha,w,h)
    return alpha
  }
  const n=w*h,alpha=Buffer.alloc(n),inside=new Uint8Array(n),q=new Int32Array(n)
  const border=[],middle=[]
  for(let x=0;x<w;x++)border.push(x,x+w*(h-1))
  for(let y=1;y<h-1;y++)border.push(y*w,y*w+w-1)
  const cx=Math.round(mesh.center)
  for(let y=Math.floor(mesh.neck);y<mesh.bottom;y+=2){
    const left=sample(mesh.left.body,y),right=sample(mesh.right.body,y)
    for(let x=Math.ceil(mix(left,right,.26));x<mix(left,right,.74);x+=4)middle.push(4*(y*w+x))
  }
  const color=(ids,c)=>median(ids.map(k=>b[k+c]))
  const fg=[0,1,2].map(c=>color(middle,c))
  check(Math.min(...fg)>146&&Math.max(...fg)-Math.min(...fg)<42,'自动映射需要浅色中性白模，请先提取白模。')
  const transparent=border.filter(i=>b[4*i+3]<20).length>border.length*.85
  if(transparent){
    for(let i=0;i<n;i++)alpha[i]=b[4*i+3]?255:0
  }else{
    const ref=border.map(i=>i*4),bg=[0,1,2].map(c=>color(ref,c))
    const chrom=bg[2]-bg[0],fc=fg[2]-fg[0],span=fg[1]-bg[1]
    const chromatic=Math.abs(chrom-fc)>12
    check(chromatic||Math.abs(span)>27,'白模与背景太接近，请提供透明背景或有对比的纯色底图。')
    const dist=span||1
    // Remove gradual studio light falloff with the closest border brightness.
    const bands=new Float32Array(4*h)
    for(let y=0;y<h;y++)for(let side=0;side<2;side++){
      const index=4*(y*w+(side?w-1:0)),g=b[index+1],c=b[index+2]-b[index]
      const good=(!chromatic||Math.abs(c-chrom)<Math.abs(chrom-fc)*.48)&&Math.abs(g-bg[1])<Math.max(20,Math.abs(span)*.64)
      bands[4*y+side]=good?g:bg[1];bands[4*y+side+2]=good?c:chrom
    }
    let head=0,tail=0
    function seed(i){
      if(i<0||i>=n||inside[i])return
      inside[i]=1
      const k=i*4,y=(i/w)|0,x=i-y*w,t=x/(w-1)
      const g=mix(bands[4*y],bands[4*y+1],t),c=mix(bands[4*y+2],bands[4*y+3],t)
      const l=(b[k+1]-g)/(fg[1]-g||dist)
      const d=chromatic?(b[k+2]-b[k]-c)/(fc-c):0
      const score=chromatic?mix(clamp(l),clamp(d),Math.abs(span)<32?.9:.70):l
      if(score<.50||b[k+3]<8){q[tail++]=i;inside[i]=2}
    }
    for(const i of border)seed(i)
    while(head<tail){const i=q[head++];seed(i-1);seed(i+1);seed(i-w);seed(i+w)}
    for(let i=0;i<n;i++)alpha[i]=inside[i]===2?0:255
    // Estimate subpixel coverage from colours just inside and outside the edge.
    for(let i=w+1;i<n-w-1;i++){
      const out=inside[i]===2
      if([i-1,i+1,i-w,i+w].every(j=>(inside[j]===2)===out))continue
      let back=0,front=0,nb=0,nf=0
      for(let dy=-2;dy<=2;dy++)for(let dx=-2;dx<=2;dx++){
        const j=i+dy*w+dx
        if(j<0||j>=n)continue
        if(inside[j]===2){back+=b[j*4+1];nb++}else{front+=b[j*4+1];nf++}
      }
      const s=front/nf-back/nb
      if(Math.abs(s)>25)alpha[i]=Math.round(255*ease(((b[4*i+1]-back/nb)/s-.03)/.94))
    }
  }
  // Keep only the component under the torso. Reject masks that leak to the frame.
  const start=Math.round((mesh.neck+mesh.bottom)*.5)*w+cx
  check(alpha[start]>128,'未找到连通衣身，请检查背景或前景遮挡。')
  inside.fill(0)
  let head=0,tail=1
  q[0]=start;inside[start]=1
  function visit(i){if(i>=0&&i<n&&!inside[i]&&alpha[i]){q[tail++]=i;inside[i]=1}}
  while(head<tail){const i=q[head++];visit(i-w);visit(i+w);if(i%w)visit(i-1);if(i%w!==w-1)visit(i+1)}
  for(let i=0;i<n;i++)if(!inside[i])alpha[i]=0
  check(tail>n*.09&&tail<n*.94&&border.filter(i=>alpha[i]>127).length<border.length*.065,
    '前景范围异常，未开始生成。请使用完整白模和有对比的背景。')
  verifyPanels(mesh,alpha,w,h)
  return alpha
}
function verifyPanels(mesh,alpha,w,h){
  const parts=[0,0,0,0]
  for(let y=0;y<h;y++){
    const scan=row(mesh,y)
    for(let x=0;x<w;x++)if(alpha[y*w+x]>127)parts[classify(mesh,scan,x,y)]++
  }
  const total=parts.reduce((sum,p)=>sum+p,0)
  check(parts[1]>total*.18&&parts[2]>total*.012&&parts[3]>total*.012,'无法可靠分离衣身与两袖，请先核对底图。')
}
function row(m,y){
  return {l:sample(m.left.boundary,y),r:sample(m.right.boundary,y),
    start:sample(m.left.body,y),end:sample(m.right.body,y)}
}
function classify(m,s,x,y){
  if(y<=m.neck&&x>=m.collar[0][0]&&x<=m.collar.at(-1)[0]&&y<=sample(m.collar,x))return 0
  if(x<s.l&&y<=m.left.maxY)return 2
  if(x>s.r&&y<=m.right.maxY)return 3
  return 1
}


function blur(a,w,h,r){
  const b=new Float32Array(a.length),d=2*r+1
  for(let y=0;y<h;y++){
    const k=y*w
    let s=a[k]*r
    for(let x=0;x<=r;x++)s+=a[k+x]
    for(let x=0;x<w;x++){
      b[k+x]=s/d
      s+=a[k+Math.min(w-1,x+r+1)]-a[k+Math.max(0,x-r)]
    }
  }
  const c=new Float32Array(a.length)
  for(let x=0;x<w;x++){
    let s=b[x]*r
    for(let y=0;y<=r;y++)s+=b[x+y*w]
    for(let y=0;y<h;y++){
      c[x+y*w]=s/d
      s+=b[x+Math.min(h-1,y+r+1)*w]-b[x+Math.max(0,y-r)*w]
    }
  }
  return c
}
// Normalize by visible coverage. Studio background never bleeds into cloth
// luminance, edge normals or the field used to bend the print.
function weighted(source,alpha,w,h,r){
  const weight=new Float32Array(alpha.length),signal=new Float32Array(alpha.length)
  for(let i=0;i<source.length;i++){
    weight[i]=alpha[i]>=224?1:0
    signal[i]=weight[i]*source[i]
  }
  const mass=blur(weight,w,h,r),filtered=blur(signal,w,h,r)
  for(let i=0;i<filtered.length;i++)filtered[i]=mass[i]>.001?filtered[i]/mass[i]:source[i]
  return filtered
}
function swatch(art){
  const bins=new Map(),p=art.bytes
  for(let i=0;i<p.length;i+=44){
    if(p[i+3]<200)continue
    const key=(p[i]>>5)*64+(p[i+1]>>5)*8+(p[i+2]>>5)
    const a=bins.get(key)||[0,0,0,0]
    a[3]++
    for(let c=0;c<3;c++)a[c]+=p[i+c]
    bins.set(key,a)
  }
  const top=[...bins.values()].sort((a,b)=>b[3]-a[3])[0]
  check(top,'印花没有可见内容。')
  return top.map(n=>n/top[3])
}
// Separate fibre relief, local folds and overall illumination. Highlights on
// fabric return part of the neutral light, even where the ink is very dark.
function lightField(mean,local,white){
  const ref=.65*white+.35*local
  const level=clamp((mean-ref)/white,-.68,.34)
  const shadow=.12+.88*Math.exp(Math.min(0,level)*5.1)
  const sheen=clamp(level*1.18+Math.max(0,mean-local)*.0037,0,.34)
  return {shadow,sheen}
}
function clothTone(fibre,light,value){
  const tint=7+.905*value
  const diffuse=tint*light.shadow
  return mix(diffuse,255,light.sheen)+fibre*(.97+value/390)
}
function armUV(side,x,y,inner,outer){
  const [ox,oy]=side.outside,[ix,iy]=side.inside
  const slope=(iy-oy)/(ix-ox)
  const dist=oy-y+(x-ox)*slope
  const height=Math.max(1,oy-side.y+(side.x-ox)*slope)
  const v=clamp(1-dist/height)
  const cross=clamp((x-outer)/((inner-outer)||1))
  const end=clamp(((x-ox)*(ix-ox)+(y-oy)*(iy-oy))/((ix-ox)**2+(iy-oy)**2))
  const u=mix(cross,end,ease((v-.56)/.37))
  return [u+.16*u*(1-u)*(1-2*u),v]
}
function lightLayers({base,alpha}){
  const {w,h,bytes:b}=base,n=w*h
  const L=new Float32Array(n),samples=[]
  for(let i=0;i<n;i++){
    L[i]=lum(b,i*4)
    if(!(i%67)&&alpha[i]===255)samples.push(L[i])
  }
  const white=Math.max(132,median(samples))
  const size=Math.max(1,Math.round(Math.min(w,h)/300))
  const smooth=(signal,r)=>weighted(signal,alpha,w,h,r)
  const fine=smooth(L,size),soft=smooth(smooth(fine,2*size),2*size)
  const broad=smooth(smooth(soft,size*11),size*10)
  return {L,soft,fine,broad,white,r:size*3}
}
function render(model,art){
  const {base,alpha,mesh:m}=model,{w,h,bytes:b}=base,out=Buffer.from(b)
  const trim=swatch(art)
  const masks=m.layout?(model.regions??=layers.regions(base,m.layout)):null
  // A batch of many prints shares one set of immutable illumination fields.
  const {L,soft,fine,broad,white,r}=model.fields??=lightLayers(model)
  const seam=masks?(model.stitches??=layers.stitching(base,m.layout,L,soft)):null
  const plate=art.bytes,aw=art.w,ah=art.h
  for(let y=0;y<h;y++){
    const s=row(m,y)
    let lo=0,hi=w-1
    while(lo<w&&!alpha[y*w+lo])lo++
    while(hi>lo&&!alpha[y*w+hi])hi--
    if(lo===w)continue
    const torsoWidth=Math.max(w*.1,s.end-s.start)
    for(let x=lo;x<=hi;x++){
      const i=y*w+x,mask=alpha[i]/255
      if(!mask||masks?.guard[i])continue
      const zone=masks?.labels[i]
      const panel=zone===layers.part.hood||zone===layers.part.rib?0:zone===layers.part.pocket?1:classify(m,s,x,y)
      const dx=(soft[y*w+Math.min(w-1,x+r)]-soft[y*w+Math.max(0,x-r)])/white
      const dy=(soft[Math.min(h-1,y+r)*w+x]-soft[Math.max(0,y-r)*w+x])/white
      const relief=clamp((soft[i]-broad[i])/white,-.21,.21)
      let u=0,v=0,ink=panel?1:0
      if(panel>=2){
        const left=panel===2
        const [cross,length]=armUV(left?m.left:m.right,x,y,left?s.l:s.r,left?lo:hi)
        const along=clamp(length+.049*dy+.062*relief,0,1)
        // Independent outer strips of the same full-bleed artwork. No chest inside sleeves.
        u=clamp(.012+.126*cross+dx*.031,.005,.14)
        if(!left)u=1-u
        v=.04+along*.93
        ink=1-ease((length-.945)/.018)
      }else if(panel===1){
        const z=clamp((x-s.start)/torsoWidth)
        const bottom=sample(m.hem,x)
        u=.14+.72*clamp(z+.033*dx+.022*relief)
        const t=(y-m.neck)/Math.max(h*.20,bottom-m.neck)
        v=.082+.91*t+.037*dy+.039*relief
        if(v<0)v=-v
        ink=1-ease((t-.977)/.014)
      }
      const ax=clamp(u,0,.999999)*(aw-1),ay=clamp(v,0,.999999)*(ah-1)
      const x0=Math.floor(ax),y0=Math.floor(ay),k=(y0*aw+x0)*4
      const fx=ax-x0,fy=ay-y0
      const channel=c=>mix(mix(plate[k+c],plate[k+4+c],fx),mix(plate[k+4*aw+c],plate[k+4*aw+4+c],fx),fy)
      const coat=ink*channel(3)/255
      const illumination=lightField(fine[i],broad[i],white)
      for(let c=0;c<3;c++){
        const color=mix(trim[c],channel(c),coat)
        let value=clothTone((L[i]-fine[i])*mask*(masks ? .48 : 1),illumination,color)
        if(seam&&seam[i]){
          const ridge=seam[i]
          value=ridge>0?mix(value,240,.55*ridge):value*(1+.59*ridge)
        }
        out[i*4+c]=clamp(Math.round(mix(b[i*4+c],value,mask)),0,255)
      }
    }
  }
  return {bytes:out,w,h}
}
module.exports={validate,segment,render,row,classify,sample}
