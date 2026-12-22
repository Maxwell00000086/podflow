/* PODFLOW · Maxwell · MIT · separate local workspaces, independent shortcuts and the five-step workflow. */
'use strict'
const PODFLOWSpaces=(()=>{
  const names=['素材库','版型底图','主题设计','商品与规格','批量导出','Agent 进度','商品参考库']
  const icons=['grid','shirt','star','box','down','progress','book']
  const uid=()=>crypto.randomUUID()
  function prepare(data){
    data.space??='main'
    data.name??='默认工作区'
    data.references??=[]
    data.shortcuts??=[7,3,4]
    data.others??=[]
    data.products.forEach(PODFLOWMarket.prepare)
    return data
  }
  function check(data,assert){
    prepare(data)
    const identifier=v=>typeof v==='string'&&/^(main|[a-f0-9-]{36})$/.test(v)
    assert(identifier(data.space)&&typeof data.name==='string'&&data.name.trim()&&data.name.length<=36)
    assert(Array.isArray(data.shortcuts)&&data.shortcuts.every(n=>[1,2,3,4,5,7].includes(n)))
    assert(Array.isArray(data.references)&&new Set(data.references.map(r=>r.id)).size===data.references.length)
    for(const r of data.references){
      assert(identifier(r.id)&&['title','description','sizes','colors','image','origin','handle'].every(k=>typeof r[k]==='string'))
      assert(Array.isArray(r.pairs)&&r.pairs.every(a=>Array.isArray(a)&&a.length===2&&a.every(v=>typeof v==='string')))
    }
    for(const p of data.products){
      assert(typeof p.description==='string'&&PODFLOWMarket.fields.every(k=>['manual','agent','reference'].includes(p.sources[k])&&typeof p.values[k]==='object'&&p.values[k]&&Object.values(p.values[k]).every(v=>typeof v==='string')))
    }
  }
  function navigation(){
    $('#nav').innerHTML=names.slice(0,5).map((label,i)=>`<button data-go="${i+1}" ${state.step===i+1?'aria-current="step"':''}><b>${'ABCDE'[i]}</b>${label}</button>`).join(ic('arrow',17))
    $('#PODFLOW-dock').innerHTML=`<button data-space="menu" aria-label="菜单与工作区">${ic('grid',16)}菜单<span>${esc(db.name)}</span>${ic('right',14)}</button>
      <div class="PODFLOW-links">${db.shortcuts.map(n=>`<button data-space="jump" data-id="${n}" ${state.step===n?'aria-current="page"':''}>${ic(icons[n-1],16)}${names[n-1]}</button>`).join('')}</div>
      <button data-go="6" ${state.step===6?'aria-current="page"':''}>${ic('progress',17)}Agent 进度</button>`
  }
  const hasStudy=document.getElementById('PODFLOW-studies')?.textContent.length>4
  const hasPacific=document.getElementById('PODFLOW-pacific')?.textContent.length>4
  const samples=key=>key==='pacific'?hasPacific:hasStudy
  function study(key){
    const sample=validate(JSON.parse($(key==='pacific'?'#PODFLOW-pacific':'#PODFLOW-studies').textContent))
    const dest=[db,...db.others].find(x=>x.space===sample.space)
    if(!dest&&[db,...db.others].some(d=>d.products.some(p=>sample.products.some(q=>q.id===p.id))))return note('样品编号与已有商品冲突，已保留原工作区。')
    enter(dest||sample)
    selectRef(db.refs[0].id);goto(4)
  }
  function menu(){
    pop('菜单与工作区',`<div class="PODFLOW-spaceList">${[db,...db.others].map(d=>`<button data-space="switch" data-id="${d.space}" aria-pressed="${d===db}"><span>${esc(d.name)}<small>${d.refs.length} 张素材 · ${d.references?.length||0} 个参考 · ${d.products.length} 款商品</small></span>${ic(d===db?'check':'arrow')}</button>`).join('')}</div>
      <div class="PODFLOW-row">${['new','rename'].map((k,i)=>`<button class="PODFLOW-btn PODFLOW-mini" data-space="${k}">${ic(i?'edit':'plus',15)}${i?'重命名':'新建工作区'}</button>`).join('')}</div>
      <p>素材、参考商品与草稿按工作区分开。切换前请保存正在编辑的主题。Agent 进度仅显示当前商品或素材的关联任务。</p>
      <hr><div class="PODFLOW-between"><h3>独立页面</h3><button data-space="customize">${ic('edit',15)} 自定义快捷菜单</button></div>
      <div class="PODFLOW-menuGrid">${names.map((t,i)=>`<button data-go="${i+1}">${ic(icons[i],17)}${t}</button>`).join('')}</div>
      <div class="PODFLOW-row">${btn('backup','备份与恢复','save','PODFLOW-mini')}${btn('guide','工作流说明','book','PODFLOW-mini')}</div>`)
  }
  function enter(dest){
    if(dest===db){dialog.close();return}
    const {others,...current}=db
    db=prepare({...dest,others:[current,...others.filter(x=>x!==dest)]})
    reset()
    dialog.close();save();goto(1)
  }
  function reset(){
    Object.assign(USpace,{current:null,session:null,view:'studio',q:'',filter:'',pick:'',load:USpace.load+1})
    USpace.drafts.clear()
    Object.assign(state,{search:'',filter:categories[0],checked:new Set(db.products.map(p=>p.id)),draft:'',brief:'',art:null,mark:true})
    selectRef(db.refs.find(r=>r.id==='MX-009')?.id||db.refs[0]?.id)
    PODFLOWSources.reset()
    PODFLOWFeed.switchSpace()
  }
  function rename(create){
    pop(create?'新建工作区':'重命名工作区',`<form id="PODFLOW-spaceform">${field('label','工作区名称',create?'':db.name,'例如 复古校队系列','required maxlength="36"')}<button class="PODFLOW-btn PODFLOW-primary">${create?'建立并切换':'保存名称'}</button></form>`)
    const f=$('#PODFLOW-spaceform')
    f.elements.label.select()
    f.onsubmit=e=>{
      e.preventDefault()
      const name=f.elements.label.value.trim()
      if(!name||[db,...db.others].some(s=>(create||s!==db)&&s.name===name))return note('请使用不同的工作区名称。')
      if(create)return enter({v:1,space:uid(),name,refs:[],products:[]})
      db.name=name;save();navigation();dialog.close()
    }
  }
  function customize(){
    pop('自定义快捷菜单',`<form id="PODFLOW-linksform"><p>选择要常驻在流程下方的页面。完整菜单和 Agent 进度始终可用。</p>${[7,1,2,3,4,5].map(n=>`<label class="PODFLOW-check"><input type="checkbox" name="shortcut" value="${n}" ${db.shortcuts.includes(n)?'checked':''}>${names[n-1]}</label>`).join('')}<button class="PODFLOW-btn PODFLOW-primary">保存快捷菜单</button></form>`)
    $('#PODFLOW-linksform').onsubmit=e=>{
      e.preventDefault()
      db.shortcuts=new FormData(e.target).getAll('shortcut').map(Number)
      save();navigation();PODFLOWFeed.indicators();dialog.close()
    }
  }
  document.addEventListener('click',e=>{
    const d=e.target.closest('[data-space]')?.dataset
    if(!d)return
    if(d.space==='study'||d.space==='pacific')return study(d.space)
    if(d.space==='menu')menu()
    if(d.space==='jump')goto(Number(d.id))
    if(d.space==='new'||d.space==='rename')rename(d.space==='new')
    if(d.space==='customize')customize()
    if(d.space==='switch')enter([db,...db.others].find(s=>s.space===d.id))
  })
  return {prepare,check,navigation,reset,uid,samples}
})()
