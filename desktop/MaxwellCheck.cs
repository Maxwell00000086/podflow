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
    }
    await core.ExecuteScriptAsync("document.querySelector('nav button[data-go=\"6\"]').click()");
    await Wait(core,"document.querySelector('.Maxwell-origin')?.innerText.includes('sandbox')");
    if(seeded){
      await Wait(core,"document.querySelectorAll('.Maxwell-shot img').length>=3 && [...document.querySelectorAll('.Maxwell-shot img')].slice(0,3).every(x=>x.naturalWidth>0)");
      await core.ExecuteScriptAsync("document.querySelector('.Maxwell-shot').click()");
      await Wait(core,"document.querySelector('.Maxwell-detail img')?.naturalWidth>0");
      await core.ExecuteScriptAsync("document.querySelector('dialog').close()");
    }
    await core.ExecuteScriptAsync("document.querySelector('[data-mx=\"new\"]').click();var form=document.querySelector('#Maxwell-request');form.elements.title.value='Desktop handoff';form.elements.brief.value='Test progress only';form.requestSubmit()");
    await Wait(core,"document.querySelector('.Maxwell-events code')?.textContent.startsWith('brief-')");
    File.WriteAllText(Path.Combine(home,"ready.txt"),"ready");
    await Wait(core,"document.querySelector('.Maxwell-task progress')?.value===1&&document.querySelector('.Maxwell-task progress')?.max===2");
    await Wait(core,"document.querySelector('.Maxwell-state')?.dataset.status==='done'");
    if(seeded)await Wait(core,"document.querySelectorAll('.Maxwell-shot img').length===1 && document.querySelector('.Maxwell-shot img').naturalWidth===1086");
    File.WriteAllText(Path.Combine(home,"verify.txt"),"Maxwell · task -> claim -> progress -> done · OK");
  }
}
#endif
