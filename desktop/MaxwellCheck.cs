// Maxwell · compiled only for the isolated WebView2 smoke test.
#if CHECK_BUILD
using System;
using System.IO;
using System.Threading.Tasks;
using Microsoft.Web.WebView2.Core;
static class MaxwellCheck {
  static async Task Wait(CoreWebView2 core,string script){
    for(int i=0;i<55;i++){
      if(await core.ExecuteScriptAsync("Boolean("+script+")")=="true")return;
      await Task.Delay(130);
    }
    throw new Exception("Timeout: "+script+" / "+await core.ExecuteScriptAsync("document.body.innerText.slice(0,1000)"));
  }
  public static async Task Run(CoreWebView2 core,string home){
    await Wait(core,"document.querySelector('nav button[data-go=\"6\"]')");
    bool seeded=await core.ExecuteScriptAsync("document.getElementById('seed').textContent.length>2")=="true";
    if(seeded){
      await Wait(core,"document.querySelectorAll('dialog[open] .Maxwell-pan img').length===3");
      await core.ExecuteScriptAsync("document.querySelector('dialog').close();document.querySelector('nav button[data-go=\"3\"]').click()");
      await Wait(core,"document.querySelectorAll('#catlist .Maxwell-topic').length===72&&document.getElementById('proof').width===1086");
      await core.ExecuteScriptAsync("document.querySelector('[data-action=\"viewBlank\"]').click()");
      await Wait(core,"document.querySelector('dialog [data-action=\"approveBlank\"]')");
      await core.ExecuteScriptAsync("document.querySelector('dialog [data-action=\"approveBlank\"]').click()");
    }
    await Wait(core,"document.querySelectorAll('#nav button').length===5 && document.querySelectorAll('#nav > svg').length===4");
    // Maxwell · exercise the real bridge and the refused URL path without requesting any site.
    await core.ExecuteScriptAsync("document.querySelector('.Maxwell-brand').click();document.querySelector('[data-library=link]').click();var webForm=document.querySelector('#Maxwell-webform');webForm.elements.url.value='https://localhost/';webForm.requestSubmit()");
    await Wait(core,"document.querySelector('#Maxwell-webform p[role]')?.textContent.includes('HTTPS')");
    await core.ExecuteScriptAsync("document.querySelector('dialog').close();document.querySelector('nav button[data-go=\"6\"]').click()");
    await Wait(core,"document.querySelector('.Maxwell-origin')?.innerText.includes('sandbox')");
    if(seeded){
      await Wait(core,"document.querySelectorAll('.Maxwell-shot img').length>=3 && [...document.querySelectorAll('.Maxwell-shot img')].slice(0,3).every(x=>x.naturalWidth>0)");
      await core.ExecuteScriptAsync("document.querySelector('.Maxwell-shot').click()");
      await Wait(core,"document.querySelector('.Maxwell-detail img')?.naturalWidth>0");
      await core.ExecuteScriptAsync("document.querySelector('dialog').close()");
    }
    await core.ExecuteScriptAsync("document.querySelector('[data-mx=\"new\"]').click();var form=document.querySelector('#Maxwell-runform');form.elements.title.value='Desktop handoff';form.elements.brief.value='Test progress only';form.querySelector('[data-run=\"queue\"]').click()");
    await Wait(core,"document.querySelector('.Maxwell-events code')?.textContent.startsWith('brief-')");
    File.WriteAllText(Path.Combine(home,"ready.txt"),"ready");
    await Wait(core,"document.querySelector('.Maxwell-task progress')?.value===1&&document.querySelector('.Maxwell-task progress')?.max===2");
    await Wait(core,"document.querySelector('.Maxwell-state')?.dataset.status==='done'");
    if(seeded)await Wait(core,"document.querySelectorAll('.Maxwell-shot img').length===1 && document.querySelector('.Maxwell-shot img').naturalWidth===1086");
    await Wait(core,"document.querySelectorAll('.Maxwell-conn').length===2");
    if(seeded){
      await Wait(core,"document.querySelector('[data-key=\"qa-return\"]')");
      await core.ExecuteScriptAsync("document.querySelector('[data-key=\"qa-return\"]').click();document.querySelector('[data-run=\"approve\"]').click()");
      await Wait(core,"document.getElementById('Maxwell-approve')");
      await core.ExecuteScriptAsync("document.getElementById('Maxwell-approve').click()");
      await Wait(core,"document.querySelector('#productform')&&document.querySelector('.Maxwell-media img')?.naturalWidth>0");
      await Wait(core,"document.querySelectorAll('#productform [data-origin]').length===4");
      await core.ExecuteScriptAsync("document.querySelector('[data-run=fromDraft]').click()");
      await Wait(core,"document.querySelector('#Maxwell-runform [name=source]')?.value==='MX-009-B002'&&document.querySelector('#Maxwell-runform [name=stage]')?.value==='design'");
      await core.ExecuteScriptAsync("document.querySelector('dialog').close()");
      await core.ExecuteScriptAsync("document.querySelector('nav button[data-go=\"6\"]').click()");
    }
    if(File.Exists(Path.Combine(home,"live-text.txt"))){
      await core.ExecuteScriptAsync("document.querySelector('[data-mx=\"new\"]').click();var f=document.querySelector('#Maxwell-runform');f.elements.title.value='Connection test';f.elements.brief.value='Reply exactly MAXWELL_OK. Do not use any tool.';f.querySelector('[data-run=\"codex\"]').click()");
      for(int i=0;i<260;i++){
        await Task.Delay(500);
        if(await core.ExecuteScriptAsync("Boolean(document.querySelector('.Maxwell-result pre')?.innerText.includes('MAXWELL_OK')&&document.querySelector('[data-run=\"next\"]'))")=="true")break;
        if(await core.ExecuteScriptAsync("Boolean(document.querySelector('.Maxwell-result [data-run=\"retry\"]'))")=="true")throw new Exception("CLI failed");
      }
      await Wait(core,"document.querySelector('.Maxwell-result pre')?.innerText.includes('MAXWELL_OK')");
      await core.ExecuteScriptAsync("document.querySelector('[data-run=\"next\"]').click()");
      await Wait(core,"document.querySelector('#Maxwell-runform [name=brief]')?.value.includes('MAXWELL_OK')&&document.querySelector('#Maxwell-runform [name=stage]')?.value==='design'");
      File.WriteAllText(Path.Combine(home,"live-passed.txt"),"OK");
    }
    File.WriteAllText(Path.Combine(home,"verify.txt"),"Maxwell · task -> claim -> progress -> done · OK");
  }
}
#endif
