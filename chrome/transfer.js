// PODFLOW · Maxwell · MIT · verified task media transfer.
// Chrome isolated world. Bind one visible response in one new conversation. No navigation
// to media URLs, cookies, page-internal endpoints or access to the user's Downloads directory.
function observeDownload(automatic){
  if(location.origin!=='https://chatgpt.com')return 'mismatch'
  const ref=globalThis.PODFLOWbound
  if(!ref||location.pathname!==ref.path)return 'mismatch'
  let armed=0,reading=false
  const local=src=>typeof src==='string'&&src.startsWith('blob:https://chatgpt.com/')
  const read=async src=>{
    if(!local(src)||reading||ref.bytes||location.pathname!==ref.path)return
    reading=true
    try{
      const blob=await (await fetch(src,{credentials:'omit',redirect:'error'})).blob()
      if(!blob.size||blob.size>25*1024*1024||!/^image\/(png|jpeg)$/.test(blob.type))return
      if(src===ref.src){
        const bitmap=await createImageBitmap(blob)
        const same=bitmap.width===ref.image.naturalWidth&&bitmap.height===ref.image.naturalHeight
        bitmap.close()
        if(!same)return
      }
      const bytes=await new Promise((resolve,reject)=>{
        const reader=new FileReader()
        reader.onload=()=>resolve(reader.result.split(',')[1])
        reader.onerror=reject;reader.readAsDataURL(blob)
      })
      if(location.pathname===ref.path)ref.bytes=bytes
    }catch{}finally{reading=false}
  }
  const listener=event=>{
    if(location.pathname!==ref.path)return
    const btn=event.target.closest?.('button')
    if(btn&&(event.isTrusted||automatic)&&/download|save image|下载|保存图片|儲存圖片|下載/i.test([btn.title,btn.ariaLabel,btn.dataset.testid].join(' '))){
      armed=Date.now()
      if(event.isTrusted&&local(ref.src))read(ref.src)
    }
    const a=event.target.closest?.('a[download]')
    if(a&&(a.href===ref.src&&event.isTrusted||Date.now()-armed<=20000))read(a.href)
  }
  document.addEventListener('click',listener,true)
  ref.unsubscribe=()=>document.removeEventListener('click',listener,true)
  if(automatic&&local(ref.src)&&ref.image.closest('button[data-testid="generated-image-preview"]')){
    return read(ref.src).then(()=>ref.bytes?'saved':'button')
  }
  return automatic?'button':'waiting'
}
function receiveDownload(){
  const ref=globalThis.PODFLOWbound
  if(!ref||location.origin!=='https://chatgpt.com'||location.pathname!==ref.path)return {error:true}
  const bytes=ref.bytes
  delete ref.bytes
  return {bytes}
}
function clearBinding(){
  globalThis.PODFLOWbound?.unsubscribe()
  delete globalThis.PODFLOWbound
}
