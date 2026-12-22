/* PODFLOW · Maxwell · MIT · one approved photograph, two equal-size encodings, one Shopify image slot. */
'use strict'
const PODFLOWDispatch=(()=>{
  const flow=PODFLOWFlow
  let pending,packing=false
  async function formats(file){
    const image=await loadRaster(file)
    const w=image.naturalWidth,h=image.naturalHeight
    if(w*h>32000000)throw Error('图片像素过多，请缩小后再导出。')
    const canvas=document.createElement('canvas')
    canvas.width=w;canvas.height=h
    canvas.getContext('2d').drawImage(image,0,0)
    async function encode(type){
      const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/'+type,.97))
      if(!blob||blob.type!=='image/'+type)throw Error('当前环境无法导出 '+type)
      return new Uint8Array(await blob.arrayBuffer())
    }
    try{
      return {png:POD.ext(file)==='png'?POD.bytes(file):await encode('png'),webp:await encode('webp'),w,h}
    }finally{canvas.width=1;canvas.height=1}
  }
  async function pack(ps){
    const rows=[['SPU','图片编号','用途','颜色','像素','WebP 文件名','PNG 文件名','Product image URL','Image alt text']],files=[]
    for(const {p,m,key} of flow.records(ps)){
      const {png,webp,w,h}=await formats(m.file)
      files.push(['WEBP/'+key+'.webp',webp],['PNG/'+key+'.png',png])
      rows.push([p.id,m.id,m.role,m.color,w+'x'+h,key+'.webp',key+'.png',m.url,m.alt])
    }
    if(!files.length)throw Error('请先审核并选用至少一张展示图。')
    files.push(['shopify-files.csv',POD.csv(rows)],['README.txt','PODFLOW\n选择 WEBP 或 PNG 中的一套上传到 Shopify 文件，保持文件名不变。shopify-files.csv 是链接回填表，不能用于商品导入。返回工作台匹配链接后再导出 Shopify 商品 CSV。'])
    return makeZip(files)
  }
  function controls(ps,ready){
    const items=flow.records(ps),n=items.filter(x=>POD.linkOK(x.m.url)).length
    const disabled=items.length?'':'disabled'
    const done=ps.length&&ps.every(p=>p.sheet===flow.current(p))
    return `<div class="PODFLOW-ship"><div class="PODFLOW-between"><h2>Shopify 导入</h2><span class="PODFLOW-tag">${n} / ${items.length} 已有链接</span></div>
      <h3>1　下载商品图片</h3><p>一张成图同步导出两套。上传其中一套到 Shopify「内容 → 文件」，保留文件名。</p>
      ${btn('dual','下载 WebP + PNG','down','',disabled)}
      <h3>2　匹配图片链接</h3><p>从店铺读取，或粘贴图片地址。核对每张图后回填。</p>
      ${btn('urls','匹配 Shopify 文件','refresh','',disabled)}
      <h3>3　导出商品 CSV</h3><p>草稿版供预览。上架版在导入后请求将商品设为活跃并发布到在线商店。</p>
      <div class="PODFLOW-fill">${btn('shop','Shopify 草稿 CSV','down','',ready?'':'disabled')}${btn('live','Shopify 上架 CSV','down','PODFLOW-primary',ready?'':'disabled')}
      ${btn('deliver','完整交付包 ZIP · 草稿','box','',ready?'':'disabled')}</div>
      ${done?btn('confirmImport','我已在店铺核对导入结果','check'):''}
      <p>${!ps.length?'请选择商品。':ready?'导入前检查店内是否有重复 handle 和 SKU。':'请按左侧提示补全商品、规格、选图和链接。'}</p></div>`
  }
  function timeline(p){
    if(!p)return ''
    const rows=flow.status(db,p)
    return `<section class="PODFLOW-timeline"><div class="PODFLOW-between"><b>${esc(p.id)} · 商品导入进度</b><span>${rows.filter(x=>x[1]).length} / ${rows.length}</span></div>
      <div>${rows.map(([name,ok,desc],i)=>`<button data-go="${i===0?2:i<3?4:5}" data-phase="${ok?'done':'pending'}">${ok?ic('check',15):i+1} ${name}<small>${esc(desc||'')}</small></button>`).join('')}</div></section>`
  }
  function linkForm(){
    pop('匹配 Shopify 文件',`<p>选择已上传的格式。图片名应保留工作台的 SPU 与图片编号。只匹配本批已选用的展示图。</p>
      <select id="PODFLOW-filetype" aria-label="已上传的格式"><option value="webp">WebP</option><option value="png">PNG</option></select>
      ${PODFLOWRuns.enabled()?btn('lookupShop','从 Shopify 只读查询','refresh'):''}
      <details><summary>店铺连接设置</summary><p>在本机为桌面程序设置环境变量 PODFLOW_SHOPIFY_STORE（店铺的 .myshopify.com 域名）和 PODFLOW_SHOPIFY_READ_TOKEN（拥有 read_files 的访问令牌）后重启。请勿把令牌粘贴到下方。未配置时可手动粘贴链接。</p></details>
      ${area('links','粘贴图片直链，每行一条','','https://cdn.shopify.com/…/PODFLOW-001-D001-A001.webp?v=…',4)}
      <div class="PODFLOW-row">${btn('previewUrls','预览匹配','search','PODFLOW-primary') }${btn('fileUrls','导入链接 CSV','up')}</div><p id="PODFLOW-linkmsg"></p>`)
  }
  function preview(urls,format,store=''){
    const {items,unknown}=flow.plan(selected(),urls,format)
    const fresh=items.filter(x=>x.ready)
    pop('核对匹配结果',`<p>${esc(store)} · 可新增 ${fresh.length} 张 · 未匹配或格式不符 ${unknown.length} 条。已有链接不会被覆盖。</p>
      ${items.map(x=>`<div class="PODFLOW-match"><b>${esc(x.key)}</b><p>${x.conflict?'存在多个地址或与原值冲突，请在商品页逐张确认':x.ready?'可回填':x.m.url?'已有地址':'未找到对应文件'}</p><small>${esc(x.links.join('\n')||x.m.url)}</small></div>`).join('')}
      <div class="PODFLOW-row">${btn('urls','重新匹配','left')}<button class="PODFLOW-btn PODFLOW-primary" id="PODFLOW-use" ${fresh.length?'':'disabled'}>回填 ${fresh.length} 条链接</button></div>`)
    $('#PODFLOW-use').onclick=()=>{
      for(const {m,links} of fresh)m.url=links[0]
      dialog.close();save();render()
    }
  }
  function receive(data){
    if(!pending||pending.token!==data.token||pending.box!==$('#PODFLOW-linkmsg')||!dialog.open)return
    const {box,format}=pending;pending=null
    $('[data-action="lookupShop"]').disabled=false
    if(data.message){box.textContent=data.message;return}
    preview(data.urls,format,data.shop)
  }
  async function action(k,ps){
    const format=$('#PODFLOW-filetype')?.value
    if(k==='urls')return linkForm()
    if(k==='previewUrls')return preview($('[name=links]').value.split(/\r?\n/),format)
    if(k==='fileUrls'){
      const [file]=await pick(false,'.csv,text/csv')
      if(!file)return
      if(file.size>8*1024*1024)throw Error('请拆分文件至 8 MB 以下。')
      const [head,...rows]=US.parse(await file.text())
      const n=head?.findIndex(s=>/^(Product image URL|Image Src|URL|Link|图片链接|图片地址)$/i.test(s))
      if(!(n>=0))throw Error('请提供 Product image URL 或 URL 列。')
      return preview(rows.map(r=>r[n]||''),format)
    }
    if(k==='lookupShop'){
      const token=crypto.randomUUID(),box=$('#PODFLOW-linkmsg')
      pending={token,format,box}
      $('[data-action="lookupShop"]').disabled=true
      box.textContent='正在读取已上传的文件…'
      window.chrome.webview.postMessage({op:'shopfiles',token,names:flow.records(ps).map(x=>x.key+'.'+format)})
      return
    }
    if(k==='dual'){
      if(packing)return
      const button=$('[data-action="dual"]'),owner=db,signatures=ps.map(flow.signature)
      packing=true;button.disabled=true;button.textContent='正在打包两套图片…'
      try{
        const zip=await pack(ps)
        if(owner!==db||ps.some((p,i)=>signatures[i]!==flow.signature(p)))throw Error('所选图片已变化，请重新打包。')
        download('PODFLOW-WebP-PNG.zip',zip)
        for(const p of ps)if(POD.sales(p).length)p.dual=flow.signature(p)
        save();note('已生成两套图片，上传其中一套即可。')
      }finally{packing=false;if(state.step===5)render()}
      return
    }
    if(k==='confirmImport'){
      if(ps.length&&ps.every(p=>p.sheet===flow.current(p))&&confirm('已在 Shopify 后台确认本批商品、规格、主图和发布状态均正确？这只记录核对动作。')){
        for(const p of ps)p.imported=new Date().toISOString()
        save();render();note('已记录本批商品的人工核对。')
      }
      return
    }
    const live=k==='live'
    if(live&&!confirm('此表含 '+ps.length+' 个活跃商品。导入 Shopify 后将请求发布到在线商店。已核实售价、图片、使用权限及 SKU 无冲突？'))return
    asCsv(live?'shopify-active.csv':'shopify-draft.csv',POD.shopify(db,ps,live),false)
    for(const p of ps){p.sheet=flow.current(p);p.live=live;delete p.imported}
    save();render()
  }
  return {pack,action,controls,receive,timeline}
})()
