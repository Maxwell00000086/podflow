/* PODFLOW · Maxwell · MIT · synchronised inspection of the original files. */
'use strict'
const PODFLOWProof=(()=>{
  const views=[['整件',50,50,1],['左侧袖身',17,44,2.9],['右侧袖身',78,44,2.9],['右腹斜褶',60,67,3.1],['印花细节',64,47,5.5]]
  function mount(host,source,rows,selected=0){
    if(!rows?.length||!source)throw Error('缺少底图或候选。')
    host.classList.add('PODFLOW-proof')
    host.innerHTML='<div class="PODFLOW-proofBar"><div aria-label="切换候选"></div><div aria-label="查看位置"></div></div>'+
      '<div class="PODFLOW-proofPanel"><div class="PODFLOW-proofPics">'+
      '<figure><figcaption>版型底图</figcaption><div><img alt="版型底图" draggable="false"></div></figure>'+
      '<figure><figcaption></figcaption><div><img alt="候选图" draggable="false"></div></figure></div>'+
      '<aside><strong></strong><p></p><div></div></aside></div>'+
      '<p class="PODFLOW-proofTip">点击任一图片可同步放大该位置。选择「整件」恢复全图。左右以画面方向为准。</p>'
    const [left,right]=host.querySelectorAll('img')
    const [choices,zoom]=host.querySelectorAll('.PODFLOW-proofBar>div')
    const box=host.querySelector('aside')
    const caption=host.querySelector('figure:last-child figcaption')
    left.src=source
    for(const img of [left,right]){
      img.addEventListener('error',()=>{img.alt='图片缺失或校验未通过，请重新核对文件'})
      img.onclick=e=>{
        const r=e.currentTarget.getBoundingClientRect()
        focus((e.clientX-r.left)*100/r.width,(e.clientY-r.top)*100/r.height,4)
        press(zoom,-1)
      }
    }
    function add(parent,text,action){
      const btn=document.createElement('button')
      btn.type='button';btn.textContent=text;btn.onclick=action;parent.append(btn)
    }
    function press(parent,n){
      Array.from(parent.children).forEach((btn,i)=>btn.setAttribute('aria-pressed',String(i===n)))
    }
    function focus(x,y,scale){
      for(const img of [left,right]){
        const edge=50/scale
        const clamp=v=>Math.min(100-edge,Math.max(edge,v))
        img.style.transform='scale('+scale+') translate('+(50-clamp(x))+'%,'+(50-clamp(y))+'%)'
      }
    }
    function show(i){
      const row=rows[i]
      press(choices,i)
      caption.textContent=row.label
      right.alt=row.label;right.src=row.file
      box.querySelector('strong').textContent='视觉审核 · '+row.status
      box.querySelector('p').textContent=row.note||row.warning||''
      const list=box.querySelector('div')
      list.replaceChildren()
      for(const line of (row.report||'暂无审核结论').split('\n')){
        const p=document.createElement('p')
        p.textContent=line
        if(/ · (存疑|不符)/.test(line))p.className='PODFLOW-proofFlag'
        list.append(p)
      }
    }
    rows.forEach((r,i)=>add(choices,r.label,()=>show(i)))
    views.forEach(([label,x,y,scale],i)=>add(zoom,label,()=>{press(zoom,i);focus(x,y,scale)}))
    press(zoom,0);show(Math.max(0,selected))
  }
  return {mount}
})()
