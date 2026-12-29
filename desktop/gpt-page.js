// PODFLOW · Maxwell · MIT · desktop-controlled actions on a single new conversation.
// Only fixed status words leave the page. Never read history, output text, tokens or storage.
function podflowPage(action,data,origin){
  'use strict'
  if(location.origin!==origin)return 'mismatch'
  const all=(selector,root=document)=>Array.from(root.querySelectorAll(selector))
  const shown=el=>el&&!el.hidden&&el.getClientRects().length>0
  const first=s=>all(s).find(shown)
  const label=b=>[b.getAttribute('aria-label'),b.title,b.dataset.testid].filter(Boolean).join(' ')
  const enabled=b=>b&&!b.disabled&&b.getAttribute('aria-disabled')!=='true'
  const download=b=>enabled(b)&&shown(b)&&/download|save image|下载|保存(?:生成的)?(?:图片|图像)|儲存圖片|下載/i.test(label(b))
  const dialog=()=>first('[role="dialog"],dialog[open]')
  if(action==='newChat'){
    if(!/^\/dots\//.test(location.pathname))return 'continue'
    const btn=first('button[data-initial-home-action="new-chat"]')
    if(!btn||!enabled(btn))return 'wait'
    btn.click()
    return 'switched'
  }
  if(first('#challenge-running,#challenge-form,iframe[src*="challenges.cloudflare.com"]')||/just a moment|请稍候|checking your browser/i.test(document.title))return 'challenge'
  if(first('[data-testid="login-button"],[data-testid="login-button-mobile"],a[href*="/auth/login"]')||
    all('button,a').some(b=>shown(b)&&/^(log in|sign in|登录|登入|登錄)$/i.test(b.innerText.trim())))return 'login'
  const alerts=all('[role="alert"],[data-sonner-toast],[data-testid="error-message"]').filter(shown).map(a=>a.innerText).join(' ')
  if(/too many|usage limit|rate limit|reached.{0,30}limit|try again later|限额|上限|频繁|稍后再试|次数已用完/i.test(alerts))return 'limit'
  if(/failed|error|失败|出错|无法上传/i.test(alerts))return action==='compose'||action==='send'?'upload':'missing'
  if(action==='ready'&&/^\/dots\//.test(location.pathname))return 'wait'
  const users=all('[data-message-author-role="user"]').filter(shown)
  const assistants=all('[data-message-author-role="assistant"]').filter(shown)
  const editor=first('#prompt-textarea,[contenteditable="true"].ProseMirror')
  const normal=t=>t.replace(/[\u200b\ufeff]/g,'').replace(/\s+/g,' ').trim()
  const box=editor?.closest('form')||editor?.closest('[data-type="unified-composer"],[data-testid="composer"]')||editor?.parentElement?.parentElement?.parentElement
  if(action==='viewer'){
    const pane=dialog()
    if(!pane)return 'wait'
    const buttons=all('button,a[download]',pane).filter(download)
    if(!buttons.length)return 'wait'
    if(buttons.length!==1)return 'mismatch'
    buttons[0].click()
    return 'clicked'
  }
  if(['result','download','accept','bind','release'].includes(action)){
    if(users.length>1)return 'mismatch'
    if(action==='release'&&(dialog()||all('textarea,[contenteditable="true"]').some(e=>shown(e)&&normal(e.value||e.innerText||''))||
      first('[data-testid="attachment"],[data-testid="file-preview"],[data-testid="composer-attachment"]')))return 'keep'
    const main=first('main,[role="main"]')||document.body
    // Some ChatGPT layouts show messages without role attributes. Match this tab's
    // submitted prompt inside the visible conversation, never the sidebar or editor.
    if(!users.length){
      const expected=normal(data.prompt)
      const match=all('p,div[dir],div[class*="whitespace-pre"],[data-turn="user"]',main)
        .filter(x=>shown(x)&&!x.closest('form,nav,aside,[contenteditable=true]')&&normal(x.textContent).includes(expected))
      if(match.length)users.push(match[match.length-1])
    }
    if(!users.length)return 'wait'
    if(!normal(users[0].innerText).includes(normal(data.prompt))&&!normal(users[0].textContent).includes(normal(data.prompt)))return 'mismatch'
    if(first('[data-testid="stop-button"],button[aria-label="Stop generating"],button[aria-label="停止生成"],button[aria-label="停止"],button[aria-label="Stop"]'))return 'wait'
    const replies=all('[data-turn="assistant"],[data-message-author-role="assistant"],[data-testid^="conversation-turn-"]')
      .filter(el=>!el.contains(users[0])&&(users[0].compareDocumentPosition(el)&Node.DOCUMENT_POSITION_FOLLOWING))
    if(!replies.length)replies.push(main)
    const images=[...new Set(replies.flatMap(r=>all('img',r)))].filter(im=>
      !im.closest('nav,aside,form,[data-message-author-role=user]')&&(users[0].compareDocumentPosition(im)&Node.DOCUMENT_POSITION_FOLLOWING)&&
      shown(im)&&im.complete&&im.naturalWidth>=256&&im.naturalHeight>=256&&im.width>90)
    if(images.length>1)return 'mismatch'
    if(!images.length)return 'wait'
    const image=images[0]
    if(action==='bind'){
      // Only Chrome calls this action, in the extension's isolated world.
      if(!/^\/c\/[\w-]+\/?$/.test(location.pathname))return 'wait'
      globalThis.PODFLOWbound={image,path:location.pathname,src:image.currentSrc||image.src}
      return 'image'
    }
    if(action==='release'){
      const ref=globalThis.PODFLOWbound
      return ref?.path===location.pathname&&ref.image===image&&ref.src===(image.currentSrc||image.src)?'close':'keep'
    }
    if(action==='accept'||action==='result')return 'image'
    if(dialog())return 'mismatch'
    let group=image
    while(group&&group!==document.body&&group!==main&&replies.some(r=>r.contains(group))){
      const buttons=all('button,a[download]',group).filter(download)
      if(buttons.length>1)return 'mismatch'
      if(buttons.length===1){buttons[0].click();return 'clicked'}
      group=group.parentElement
    }
    const preview=image.closest('button[data-testid="generated-image-preview"]')
    if(preview&&enabled(preview)){preview.click();return 'viewer'}
    return 'wait'
  }
  if(users.length||assistants.length||location.pathname!=='/')return 'mismatch'
  if(!editor||!box||!first('[data-testid="profile-button"],[data-testid*="profile-button"],[data-testid="accounts-profile-button"],button[aria-label*="profile menu" i],button[aria-label*="个人资料"],button[aria-label*="帐户菜单"],button[aria-label*="账户菜单"]'))return 'wait'
  const text=()=>('value' in editor?editor.value:editor.innerText)||''
  const remove=()=>all('button',box).filter(b=>/remove (file|image|attachment)|remove-file|移除(文件|图|附件)|删除(文件|图|附件)/i.test(label(b))).length
  if(action==='ready')return normal(text())||remove()?'mismatch':'ready'
  if(action==='compose'){
    if(normal(text())||remove())return 'mismatch'
    editor.focus()
    if(data.files.length){
      const list=new DataTransfer()
      for(const f of data.files){
        const bytes=Uint8Array.from(atob(f.base64),c=>c.charCodeAt(0))
        list.items.add(new File([bytes],f.name,{type:f.mime}))
      }
      const picker=all('input[type=file]').find(e=>!e.disabled&&(!e.accept||/image|png|jpeg/.test(e.accept))&&(e.multiple||data.files.length===1))
      if(picker){
        picker.files=list.files
        picker.dispatchEvent(new Event('change',{bubbles:true}))
      }else editor.dispatchEvent(new ClipboardEvent('paste',{clipboardData:list,bubbles:true,cancelable:true}))
    }
    return 'attached'
  }
  if(action==='type'||action==='send'){
    const attached=Math.max(remove(),all('[data-testid="attachment"],[data-testid="file-preview"],[data-testid="composer-attachment"]',box).length,
      all('img',box).filter(img=>shown(img)&&img.complete&&/^(blob:|data:image|https:)/.test(img.src)&&img.naturalWidth>=48).length)
    if(attached>data.count)return 'mismatch'
    if(attached!==data.count||box.querySelector('[role="progressbar"],[aria-busy="true"],[data-testid="uploading"]'))return 'wait'
    if(action==='type'){
      if(normal(text()))return 'mismatch'
      editor.focus()
      if('value' in editor){
        Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,'value').set.call(editor,data.prompt)
        editor.dispatchEvent(new InputEvent('input',{bubbles:true,inputType:'insertText',data:data.prompt}))
      }else if(!document.execCommand('insertText',false,data.prompt))return 'layout'
      return 'typed'
    }
    if(normal(text())!==normal(data.prompt))return 'mismatch'
    const button=all('button[data-testid="send-button"],button#composer-submit-button,button[aria-label="Send prompt"],button[aria-label="发送提示"],button[data-composer-primary-action][type=submit],button[aria-label="发送"],button[aria-label="Send"]',box).find(shown)
    if(!enabled(button)||/stop|voice|停止|语音/i.test(label(button)))return 'wait'
    button.click()
    return 'sent'
  }
  return 'layout'
}
