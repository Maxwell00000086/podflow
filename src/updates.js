/* PODFLOW · Maxwell · MIT · explicit channel checks and verified local handoff */
'use strict'
const PODFLOWUpdates=(()=>{
  const native=location.origin==='https://studio.maxwell.test'&&window.chrome?.webview
  const version='0.15.0'
  let channel='beta',busy=false,checking=false,workspace='',target,archive=''
  const stages=['capture','backup','pull','test','build','verify']
  const names=['保存工作区','备份文件','拉取版本','运行测试','构建程序','核对数据']
  const hint={
    current:'这个渠道已是最新版本。',
    older:'这个渠道的版本低于当前版本。为保护工作记录，暂不提供降级。',
    unsupported:'此版本尚未支持安全更新，请等待兼容版本。',
    available:'可以更新。请先保存当前编辑，并结束进行中的生产任务。'
  }
  function view(){return dialog.open&&$('#PODFLOW-updates')}
  function stateText(message,warning=false){
    if(!view())return
    const area=$('#PODFLOW-updateStatus')
    area.textContent=message
    area.classList.toggle('PODFLOW-updateWarn',warning)
  }
  function controls(){
    if(!view())return
    for(const el of document.querySelectorAll('#PODFLOW-updates [data-channel]')){
      el.disabled=busy||checking
      el.setAttribute('aria-pressed',String(el.dataset.channel===channel))
    }
    $('#PODFLOW-updateCheck').disabled=checking||busy||!native
    $('#PODFLOW-updateCheck').textContent=checking?'正在检查…':'重新检查'
    $('#PODFLOW-updateApply').hidden=!target||busy
    $('#PODFLOW-updateApply').disabled=!target||busy
    $('#modal [data-action="close"]').disabled=busy
    $('#PODFLOW-updatePath').textContent=archive?'最近备份　'+archive:''
    $('#PODFLOW-backupFolder').hidden=!native||busy
  }
  function stage(phase,message){
    if(!view())return
    const idx=stages.indexOf(phase)
    if(idx>=0)$('#PODFLOW-updateSteps').innerHTML=names.map((name,i)=>`<li class="${i===idx?'PODFLOW-updateNow':i<idx?'PODFLOW-updateDone':''}"><b>${i<idx?'✓':i+1}</b>${name}</li>`).join('')
    stateText(message)
    controls()
  }
  function fail(text){
    busy=checking=false;target=null;workspace=''
    stateText(text,true)
    controls()
  }
  async function check(next){
    if(busy||checking||!native)return
    channel=next;checking=true;target=null
    try{localStorage.setItem('PODFLOW-update-channel',channel)}catch{}
    $('#PODFLOW-updateSteps').replaceChildren()
    $('#PODFLOW-updateNext').textContent='正在读取…'
    $('#PODFLOW-updateRef').textContent=channel==='beta'?'beta/*':'main'
    stateText('正在向 GitHub 查询发布版本，素材和任务留在本机。')
    controls()
    native.postMessage({op:'checkUpdate',mode:channel})
  }
  function open(){
    if(busy||checking&&view())return
    pop('检查更新',`<div id="PODFLOW-updates">
      <div class="PODFLOW-updateChoice" role="group" aria-label="更新渠道">
        <button data-channel="stable">正式版<small>日常生产</small></button>
        <button data-channel="beta">测试版<small>提前体验新功能</small></button>
      </div>
      <div class="PODFLOW-updateVersions">
        <div>正在使用<strong>v${version}</strong><small>PODFLOW · Maxwell</small></div>
        ${ic('right',20)}
        <div>可用版本<strong id="PODFLOW-updateNext">等待检查</strong><small id="PODFLOW-updateRef"></small></div>
      </div>
      <p id="PODFLOW-updateStatus" role="status" aria-live="polite"></p>
      <ol id="PODFLOW-updateSteps"></ol>
      <div class="PODFLOW-updateNote"><b>先备份，再切换</b><p>工作区、原图、成图、任务与清单会备份到本机。新窗口核对成功后自动重启。更新期间请勿退出或修改资料。</p><small id="PODFLOW-updatePath"></small><button type="button" id="PODFLOW-backupFolder">打开备份目录</button></div>
      <div class="PODFLOW-row"><button class="PODFLOW-btn" id="PODFLOW-updateCheck">重新检查</button>
        <button class="PODFLOW-btn PODFLOW-primary" id="PODFLOW-updateApply" hidden>备份并更新</button></div>
    </div>`)
    for(const el of document.querySelectorAll('#PODFLOW-updates [data-channel]'))el.onclick=()=>check(el.dataset.channel)
    $('#PODFLOW-updateCheck').onclick=()=>check(channel)
    $('#PODFLOW-backupFolder').onclick=()=>native?.postMessage({op:'updateBackups'})
    $('#PODFLOW-updateApply').onclick=()=>apply().catch(e=>fail(e.message))
    controls()
    if(!native)stateText('请打开独立桌面版检查更新。浏览器版不会改动电脑上的程序。')
    else if(!checking)check(channel)
    else stateText('正在检查版本…')
  }
  async function snapshot(){
    if(inMemory||locked||!storage)throw Error('工作区尚未安全保存。请先下载完整备份，解决存储或多窗口冲突。')
    flush()
    // This transaction waits for any outstanding IndexedDB write.
    const saved=await new Promise((resolve,reject)=>{
      const tx=storage.transaction('projects')
      const req=tx.objectStore('projects').get('current')
      tx.oncomplete=()=>resolve(req.result)
      tx.onabort=()=>reject(Error('无法读取本地工作区，请先检查保存状态。'))
    })
    if(locked||inMemory||saveTimer||(saved?.rev||0)!==revision)throw Error('工作区有未保存的变化，请先处理并重新检查。')
    return JSON.stringify(db)
  }
  async function apply(){
    if(!target||busy||!native||checking)return
    busy=true;archive=''
    stage('capture','正在保存工作区，请勿关闭窗口')
    workspace=await snapshot()
    native.postMessage({op:'applyUpdate',mode:channel,id:target.commit})
  }
  function receive({data}){
    if(data?.type!=='podflowUpdate')return
    if(data.backup)archive=data.backup
    if(data.phase==='error')return fail(data.message)
    if(data.phase==='checked'){
      checking=false
      if(!view()||data.channel!==channel)return
      archive=archive||data.current?.backup||''
      const r=data.remote
      target=data.status==='available'?r:null
      $('#PODFLOW-updateNext').textContent='v'+r.version
      $('#PODFLOW-updateRef').textContent=r.branch+' · '+r.commit.slice(0,7)
      const switching=target&&data.earlier
      $('#PODFLOW-updateApply').textContent=switching?'备份并切换到 v'+r.version:'备份并更新'
      stateText(switching?'这个渠道的版本较早。切换前将备份全部工作区，内容不一致时继续使用原版。':hint[data.status]||'未识别的发布状态。',!!switching)
      controls()
    }else if(data.phase==='installed'){
      workspace=''
      stateText('已完成校验，正在切换新版。')
    }else if(busy)stage(data.phase,data.message)
  }
  async function init(){
    $('#PODFLOW-update').innerHTML=ic('refresh',16)+'<span>检查更新</span>'
    if(!native)return
    try{if(localStorage.getItem('PODFLOW-update-channel')==='stable')channel='stable'}catch{}
    native.addEventListener('message',receive)
    dialog.addEventListener('cancel',e=>{if(busy)e.preventDefault()})
    if(location.hash==='#updated'){
      document.body.inert=true
      const binary=new TextEncoder().encode(await snapshot())
      const hash=await crypto.subtle.digest('SHA-256',binary)
      window.PODFLOWBootDigest=[...new Uint8Array(hash)].map(v=>v.toString(16).padStart(2,'0')).join('')
    }
  }
  function activated(current,backup){
    document.body.inert=false;channel=current||channel;archive=backup||''
    history.replaceState(null,'','#home')
    try{localStorage.setItem('PODFLOW-update-channel',channel)}catch{}
    note('已更新到 v'+version+'，工作区核对通过。')
  }
  return {init,open,activated,chunk:i=>busy&&workspace?workspace.slice(i*262144,(i+1)*262144):null}
})()
