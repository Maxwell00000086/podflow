// PODFLOW · Maxwell · MIT · downloaded builds share the original private data root.
'use strict'
const path=require('node:path'),fs=require('node:fs')
const home=path.resolve(__dirname,'..')
const slot=/^[0-9a-f]{16}$/
function workspace(folder){
  const parent=path.dirname(folder)
  return slot.test(path.basename(folder))&&path.basename(parent)==='releases'&&path.basename(path.dirname(parent))==='.local'
    ?path.resolve(parent,'../..'):folder
}
const root=workspace(home)
function active(base){
  try{
    const info=JSON.parse(fs.readFileSync(path.join(base,'.local','podflow-active.json'),'utf8'))
    if(!slot.test(info.slot)||!/^\d+\.\d+\.\d+$/.test(info.version))return null
    const dir=path.join(base,'.local','releases',info.slot)
    const exe=path.join(dir,'dist','PODFLOW-'+info.version,'PODFLOW.exe')
    if(fs.existsSync(exe)&&fs.existsSync(path.join(path.dirname(exe),'app','index.html')))return {dir,exe,info}
  }catch{}
  return null
}
function idle(base){
  const file=path.join(base,'.local','podflow-update.lock')
  if(!fs.existsSync(file))return
  try{
    const pid=Number(fs.readFileSync(file,'utf8'))
    if(Number.isInteger(pid)&&pid>0)process.kill(pid,0)
  }catch(e){if(['ESRCH','ENOENT'].includes(e.code))return}
  throw Error('工作台正在备份或更新，请完成后再提交任务。')
}
module.exports={home,root,workspace,active,idle}
