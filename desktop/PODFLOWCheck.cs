// PODFLOW · Maxwell · MIT · compiled only for the isolated WebView2 smoke test.
#if CHECK_BUILD
using System;
using System.IO;
using System.Threading.Tasks;
using Microsoft.Web.WebView2.Core;
static class PODFLOWCheck {
  static async Task Wait(CoreWebView2 core,string script,int attempts=160){
    for(int i=0;i<attempts;i++){
      if(await core.ExecuteScriptAsync("Boolean("+script+")")=="true")return;
      await Task.Delay(130);
    }
    throw new Exception("Timeout: "+script+" / "+await core.ExecuteScriptAsync("document.querySelector('#toast')?.textContent+' '+document.body.innerText.slice(-950)"));
  }
  public static async Task Run(CoreWebView2 core,string home){
    await Wait(core,"document.querySelector('nav button[data-go=\"6\"]')");
    await Wait(core,"document.getElementById('PODFLOW-update')?.textContent.includes('检查更新') && typeof PODFLOWUpdates.open==='function'");
    bool seeded=await core.ExecuteScriptAsync("document.getElementById('seed').textContent.length>2")=="true";
    if(seeded){
      await Wait(core,"document.querySelectorAll('dialog[open] .PODFLOW-pan img').length===3");
      await core.ExecuteScriptAsync("document.querySelector('dialog').close();document.querySelector('nav button[data-go=\"3\"]').click()");
      await Wait(core,"document.querySelectorAll('#catlist .PODFLOW-topic').length===72&&document.getElementById('proof').width===1086");
      await core.ExecuteScriptAsync("document.querySelector('[data-action=\"viewBlank\"]').click()");
      await Wait(core,"document.querySelector('dialog [data-action=\"approveBlank\"]')");
      await core.ExecuteScriptAsync("document.querySelector('dialog [data-action=\"approveBlank\"]').click()");
    }
    await Wait(core,"document.querySelectorAll('#nav button').length===5 && document.querySelectorAll('#nav > svg').length===4");
    // PODFLOW · exercise the real bridge and the refused URL path without requesting any site.
    await core.ExecuteScriptAsync("document.querySelector('.PODFLOW-brand').click();document.querySelector('[data-library=link]').click();var webForm=document.querySelector('#PODFLOW-webform');webForm.elements.url.value='https://localhost/';webForm.requestSubmit()");
    await Wait(core,"document.querySelector('#PODFLOW-webform p[role]')?.textContent.includes('HTTPS')");
    await core.ExecuteScriptAsync("document.querySelector('dialog').close();document.querySelector('nav button[data-go=\"6\"]').click()");
    await Wait(core,"document.querySelector('.PODFLOW-origin')?.innerText.includes('sandbox')");
    await Wait(core,"document.querySelectorAll('.PODFLOW-shot,.PODFLOW-task').length===0");
    await core.ExecuteScriptAsync("document.querySelector('[data-podflow=\"new\"]').click();var form=document.querySelector('#PODFLOW-runform');form.elements.title.value='Desktop handoff';form.elements.brief.value='Test progress only';form.querySelector('[data-run=\"queue\"]').click()");
    await Wait(core,"document.querySelector('.PODFLOW-events code')?.textContent.startsWith('brief-')");
    File.WriteAllText(Path.Combine(home,"ready.txt"),"ready");
    await Wait(core,"document.querySelector('.PODFLOW-task progress')?.value===1&&document.querySelector('.PODFLOW-task progress')?.max===2");
    await Wait(core,"document.querySelector('.PODFLOW-state')?.dataset.status==='done'");
    if(seeded)await Wait(core,"document.querySelectorAll('.PODFLOW-shot img').length===1 && document.querySelector('.PODFLOW-shot img').naturalWidth===1086");
    await Wait(core,"document.querySelectorAll('.PODFLOW-conn').length===2");
    if(seeded){
      await Wait(core,"document.querySelector('[data-key=\"qa-return\"]')");
      await core.ExecuteScriptAsync("document.querySelector('[data-key=\"qa-return\"]').click()");
      await Wait(core,"document.querySelector('.PODFLOW-events code')?.textContent==='qa-return'&&document.querySelector('[data-run=approve]')");
      await core.ExecuteScriptAsync("document.querySelector('[data-run=approve]').click()");
      await Wait(core,"document.getElementById('PODFLOW-approve')");
      await core.ExecuteScriptAsync("document.getElementById('PODFLOW-approve').click()");
      await Wait(core,"document.querySelector('#productform')&&document.querySelector('.PODFLOW-media img')?.naturalWidth>0");
      await Wait(core,"document.querySelectorAll('#productform [data-origin]').length===4");
      await core.ExecuteScriptAsync("document.querySelector('[data-run=fromDraft]').click()");
      await Wait(core,"document.querySelector('#PODFLOW-runform [name=source]')?.value==='MX-009-B002'&&document.querySelector('#PODFLOW-runform [name=stage]')?.value==='design'");
      await core.ExecuteScriptAsync("document.querySelector('#PODFLOW-runQuantity [value=\"4\"]').click()");
      await Wait(core,"document.querySelector('#PODFLOW-choices')?.textContent.includes('本次出 4 张')");
      await core.ExecuteScriptAsync("document.querySelector('dialog').close()");
      await core.ExecuteScriptAsync("document.querySelector('nav button[data-go=\"6\"]').click()");
    }
    if(File.Exists(Path.Combine(home,"live-text.txt"))){
      await core.ExecuteScriptAsync("document.querySelector('[data-podflow=\"new\"]').click();var f=document.querySelector('#PODFLOW-runform');f.elements.title.value='Connection test';f.elements.brief.value='Reply exactly PODFLOW_OK. Do not use any tool.';f.querySelector('[data-run=\"codex\"]').click()");
      for(int i=0;i<260;i++){
        await Task.Delay(500);
        if(await core.ExecuteScriptAsync("Boolean(document.querySelector('.PODFLOW-result pre')?.innerText.includes('PODFLOW_OK')&&document.querySelector('[data-run=\"next\"]'))")=="true")break;
        if(await core.ExecuteScriptAsync("Boolean(document.querySelector('.PODFLOW-result [data-run=\"retry\"]'))")=="true")throw new Exception("CLI failed");
      }
      await Wait(core,"document.querySelector('.PODFLOW-result pre')?.innerText.includes('PODFLOW_OK')");
      await core.ExecuteScriptAsync("document.querySelector('[data-run=\"next\"]').click()");
      await Wait(core,"document.querySelector('#PODFLOW-runform [name=brief]')?.value.includes('PODFLOW_OK')&&document.querySelector('#PODFLOW-runform [name=stage]')?.value==='design'");
      File.WriteAllText(Path.Combine(home,"live-passed.txt"),"OK");
    }
    if(await core.ExecuteScriptAsync("document.getElementById('PODFLOW-pacific').textContent.length>4")=="true"){
      await core.ExecuteScriptAsync("document.querySelector('dialog')?.close();document.querySelector('.PODFLOW-brand').click();document.querySelector('[data-space=pacific]').click()");
      await Wait(core,"document.querySelectorAll('.PODFLOW-media img').length===2 && [...document.querySelectorAll('.PODFLOW-media img')].every(i=>i.naturalWidth>1400)");
      await Wait(core,"document.body.innerText.includes('PODFLOW-001-D001')&&document.body.innerText.includes('6 SKU')");
    }
    var result="PODFLOW · task -> claim -> progress -> done · OK";
    if(File.Exists(Path.Combine(home,"fixture-speed.txt"))){
      await core.ExecuteScriptAsync("document.querySelector('nav button[data-go=\"3\"]').click()");
      await Wait(core,"document.querySelector('#PODFLOW-quantity [value=\"2\"]')");
      await core.ExecuteScriptAsync("document.querySelector('#PODFLOW-quantity [value=\"2\"]').click();document.querySelector('[data-run=design]').click()");
      await Wait(core,"document.querySelector('#PODFLOW-choices')?.textContent.includes('本次出 2 张')&&document.querySelector('input[name=boost]:enabled:not(:checked)')");
      await Wait(core,"document.querySelector('#PODFLOW-runform [name=mapping]')?.value==='print'&&document.querySelector('#PODFLOW-mapTip').textContent.includes('自动复用')");
      await core.ExecuteScriptAsync("document.querySelector('#PODFLOW-channel [value=web]').click()");
      await Wait(core,"document.querySelector('[name=webHost]')?.value==='chrome'&&document.querySelector('#PODFLOW-firstChrome:not([hidden]) [data-run=chromePrepare]')&&!document.querySelector('[data-run=web]:enabled')&&document.querySelector('#PODFLOW-dirPath').textContent.includes('ChromeConnector')");
      await core.ExecuteScriptAsync("document.querySelector('#PODFLOW-firstChrome').scrollIntoView({block:'center'})");
      await Task.Delay(250);
      using(var file=File.Create(Path.Combine(home,"chrome-setup.png")))await core.CapturePreviewAsync(CoreWebView2CapturePreviewImageFormat.Png,file);
      await core.ExecuteScriptAsync("document.querySelector('[name=webHost]').value='embedded';document.querySelector('[name=webHost]').dispatchEvent(new Event('change',{bubbles:true}))");
      await Wait(core,"document.querySelector('[data-run=web]:enabled')&&document.querySelector('#PODFLOW-performance').hidden&&document.querySelector('[name=strategy]').value==='pool'&&!document.querySelector('[name=autoDownload]').checked");
      await core.ExecuteScriptAsync("document.querySelector('#PODFLOW-channel [value=mixed]').click();document.querySelector('#PODFLOW-webOptions').scrollIntoView({block:'center'})");
      await Wait(core,"document.querySelector('[data-run=mixed]:enabled')&&document.querySelector('[name=strategy] option[value=sessions]').disabled");
      await Task.Delay(250);
      using(var file=File.Create(Path.Combine(home,"web-options.png")))await core.CapturePreviewAsync(CoreWebView2CapturePreviewImageFormat.Png,file);
      await core.ExecuteScriptAsync("document.querySelector('[data-run=mixed]').click()");
      await Wait(core,"document.querySelector('#PODFLOW-cost[open]')?.innerText.includes('网页 1 张，Codex 1 张')&&document.querySelector('.PODFLOW-briefs select option:last-child')?.textContent.includes('ChatGPT 网页')");
      await core.ExecuteScriptAsync("document.querySelector('#PODFLOW-cost button').click()");
      await Wait(core,"!document.querySelector('#PODFLOW-cost')");
      await core.ExecuteScriptAsync("document.querySelector('#PODFLOW-channel [value=codex]').click()");
      await core.ExecuteScriptAsync("var mapChoice=document.querySelector('#PODFLOW-runform [name=mapping]');mapChoice.value='local';mapChoice.onchange()");
      await Wait(core,"!document.querySelector('[name=flat]').parentElement.hidden&&document.querySelector('#PODFLOW-runQuantity').hidden&&document.querySelector('#PODFLOW-performance').hidden");
      await core.ExecuteScriptAsync("mapChoice.value='';mapChoice.onchange();document.querySelector('#PODFLOW-hundred').click();document.querySelector('#PODFLOW-dispatch').scrollIntoView({block:'center'})");
      await Task.Delay(280);
      using(var file=File.Create(Path.Combine(home,"dispatch-preview.png")))await core.CapturePreviewAsync(CoreWebView2CapturePreviewImageFormat.Png,file);
      await core.ExecuteScriptAsync("document.querySelector('[data-run=codex]').click()");
      await Wait(core,"document.querySelector('#PODFLOW-cost[open]')?.innerText.includes('25 个 Codex 主会话 × 每组 4 张')&&document.querySelector('#PODFLOW-cost').innerText.includes('同时最多 2 组、8 张')");
      await Wait(core,"document.querySelector('#PODFLOW-cost')?.innerText.includes('已启用独立视觉审核')");
      await Wait(core,"document.querySelector('#PODFLOW-cost .PODFLOW-trial')?.innerText.includes('余下 96 张')&&document.querySelectorAll('.PODFLOW-briefs option').length===125");
      await core.ExecuteScriptAsync("document.querySelector('.PODFLOW-briefs summary').click();var which=document.querySelector('.PODFLOW-briefs select');which.value='g24';which.onchange()");
      await Wait(core,"document.querySelector('.PODFLOW-briefs pre').textContent.includes('97、98、99、100')");
      await core.ExecuteScriptAsync("which.value='99';which.onchange()");
      await Wait(core,"document.querySelector('.PODFLOW-briefs pre').textContent.includes('第 100 / 100 张')&&document.querySelector('.PODFLOW-briefs pre').textContent.includes('缝合腋窝')");
      await core.ExecuteScriptAsync("document.querySelector('#PODFLOW-cost button').click()");
      await Wait(core,"!document.querySelector('#PODFLOW-cost')");
      await core.ExecuteScriptAsync("var first=document.querySelector('#PODFLOW-runform [name=trial]');first.value='one';first.onchange();document.querySelector('[data-run=codex]').click()");
      await Wait(core,"document.querySelector('#PODFLOW-cost[open]')?.innerText.includes('审图后预排 25 个主会话')&&document.querySelector('.PODFLOW-briefs select')?.options.length===126");
      await core.ExecuteScriptAsync("document.querySelector('#PODFLOW-cost button').click()");
      await Wait(core,"!document.querySelector('#PODFLOW-cost')");
      await core.ExecuteScriptAsync("first.value='auto';first.onchange();document.querySelector('#PODFLOW-runQuantity [value=\"2\"]').click();document.querySelector('input[name=boost]').click()");
      await Wait(core,"document.querySelector('[data-run=codex]:enabled')?.textContent.includes('应用并执行')");
      await core.ExecuteScriptAsync("document.querySelector('[data-run=codex]').click()");
      await Wait(core,"document.querySelector('#PODFLOW-cost[open]')?.innerText.includes('增加 Codex 额度消耗')&&document.querySelector('#PODFLOW-cost').innerText.includes('GPT-6.3 Astra')&&document.querySelector('#PODFLOW-cost').innerText.includes('本次 2 张')");
      await core.ExecuteScriptAsync("document.querySelector('#PODFLOW-cost button').click()");
      await Wait(core,"!document.querySelector('#PODFLOW-cost')");
      if(Directory.GetFiles(Path.Combine(home,"sandbox",".podflow","jobs"),"brief-*.json").Length!=1)throw new Exception("Cancellation submitted a job");
      await Wait(core,"document.querySelector('dialog[open] [data-run=codex]:enabled')");
      await core.ExecuteScriptAsync("document.querySelector('[data-run=codex]').click()");
      await Wait(core,"document.querySelector('#PODFLOW-cost[open] .PODFLOW-primary')");
      await core.ExecuteScriptAsync("document.querySelector('#PODFLOW-cost .PODFLOW-primary').click()");
      await Wait(core,"document.querySelector('[data-run=pause]')");
      await core.ExecuteScriptAsync("document.querySelector('[data-run=pause]').click()");
      await Wait(core,"document.querySelector('[data-run=continue]')?.textContent.includes('2 张')");
      await core.ExecuteScriptAsync("document.querySelector('[data-run=continue]').click()");
      await Wait(core,"document.querySelector('#PODFLOW-runform [name=strategy]')?.value==='sessions'&&document.querySelector('#PODFLOW-runform [name=parallel]').value==='1'&&!document.querySelector('#PODFLOW-runform input[name=boost]').checked");
      await core.ExecuteScriptAsync("document.querySelector('#PODFLOW-runform input[name=boost]').click();document.querySelector('dialog [data-run=codex]').click()");
      await Wait(core,"document.querySelector('#PODFLOW-cost[open]')?.innerText.includes('确认继续派发')");
      await core.ExecuteScriptAsync("document.querySelector('#PODFLOW-cost .PODFLOW-primary').click()");
      await Wait(core,"document.querySelector('[data-run=series]')?.textContent.includes('2 张')&&document.querySelectorAll('.PODFLOW-task').length===2");
      await Wait(core,"document.querySelector('.PODFLOW-monitor')?.innerText.includes('已结束')&&document.querySelector('.PODFLOW-result').innerText.includes('00000000-0000-4000-8000-000000000009')");
      await Wait(core,"document.querySelector('.PODFLOW-threads summary')");
      await core.ExecuteScriptAsync("document.querySelector('.PODFLOW-threads summary').click()");
      await Wait(core,"document.querySelector('.PODFLOW-threads[open] [data-session]')?.textContent.includes('打开 Codex')");
      await core.ExecuteScriptAsync("document.querySelector('[data-podflow=batch]').click()");
      await Wait(core,"document.querySelectorAll('.PODFLOW-shot').length===2");
      await core.ExecuteScriptAsync("document.querySelector('.PODFLOW-monitor').scrollIntoView({block:'center'})");
      await Task.Delay(280);
      using(var file=File.Create(Path.Combine(home,"monitor-preview.png")))await core.CapturePreviewAsync(CoreWebView2CapturePreviewImageFormat.Png,file);
      await Wait(core,"document.querySelector('.PODFLOW-visionReport[data-verdict=ok]')?.textContent.includes('袖身分离')");
      await core.ExecuteScriptAsync("document.querySelector('.PODFLOW-shot').click()");
      await Wait(core,"document.querySelector('dialog[open] .PODFLOW-visionReport[open]')?.textContent.includes('审核界面测试')");
      await core.ExecuteScriptAsync("document.querySelector('dialog[open] [data-podflow=compare]').click()");
      await Wait(core,"document.querySelectorAll('.PODFLOW-proofPics img').length===2&&[...document.querySelectorAll('.PODFLOW-proofPics img')].every(i=>i.naturalWidth>0)");
      await core.ExecuteScriptAsync("document.querySelector('.PODFLOW-proofBar>div:last-child button:nth-child(4)').click();document.querySelector('.PODFLOW-proofBar>div:first-child button:nth-child(2)').click()");
      await Wait(core,"[...document.querySelectorAll('.PODFLOW-proofPics img')].every(i=>i.style.transform.includes('3.1'))&&document.querySelector('.PODFLOW-proofPanel aside').textContent.includes('v002')");
      await core.ExecuteScriptAsync("document.querySelector('dialog[open]').close();document.querySelector('[data-run=series]').click()");
      await Wait(core,"document.querySelectorAll('.PODFLOW-series input').length===2");
      await core.ExecuteScriptAsync("document.querySelector('#PODFLOW-checkSeries').click();document.querySelector('#PODFLOW-createSeries').click()");
      await Wait(core,"document.querySelector('#productform')&&document.querySelectorAll('.PODFLOW-media img').length===1&&document.querySelector('.PODFLOW-media img').naturalWidth>1400");
      await core.ExecuteScriptAsync("document.querySelector('nav button[data-go=\"3\"]').click()");
      await Wait(core,"document.querySelector('#PODFLOW-quantity [value=\"2\"]')");
      await core.ExecuteScriptAsync("document.querySelector('#PODFLOW-quantity [value=\"2\"]').click();document.querySelector('[data-run=design]').click()");
      await Wait(core,"document.querySelector('#PODFLOW-runform [name=trial]')");
      await core.ExecuteScriptAsync("var modeChoice=document.querySelector('#PODFLOW-runform [name=mapping]');modeChoice.value='';modeChoice.onchange();var trial=document.querySelector('#PODFLOW-runform [name=trial]');trial.value='one';trial.onchange();document.querySelector('[data-run=codex]').click()");
      await Wait(core,"document.querySelector('#PODFLOW-cost[open] .PODFLOW-primary')?.innerText.includes('先出 1 张')");
      await core.ExecuteScriptAsync("document.querySelector('#PODFLOW-cost .PODFLOW-primary').click()");
      await Wait(core,"document.querySelector('[data-run=continue]')?.textContent.includes('审图后继续')");
      await core.ExecuteScriptAsync("document.querySelector('[data-run=continue]').click()");
      await Wait(core,"document.querySelectorAll('.PODFLOW-audit img').length===2&&document.querySelector('[name=reviewed]')?.validity.valueMissing");
      await core.ExecuteScriptAsync("document.querySelector('[data-run=codex]').click()");
      await Wait(core,"!document.querySelector('#PODFLOW-cost')");
      await core.ExecuteScriptAsync("document.querySelector('[name=reviewed]').click();document.querySelector('[data-run=codex]').click()");
      await Wait(core,"document.querySelector('#PODFLOW-cost[open]')&&document.querySelector('.PODFLOW-briefs pre').textContent.includes('第 2 / 2 张')");
      await core.ExecuteScriptAsync("document.querySelector('#PODFLOW-cost .PODFLOW-primary').click()");
      await Wait(core,"document.querySelector('.PODFLOW-monitor')?.innerText.includes('已结束')&&document.querySelector('[data-run=series]')?.textContent.includes('2 张')");
      result+=" · 25x4 prompt preview -> cancel -> pause/resume -> parallel fixtures -> independent review + synchronized zoom -> split -> sample -> review -> remainder · OK";
      await core.ExecuteScriptAsync("document.querySelector('nav button[data-go=\"3\"]').click()");
      await Wait(core,"document.querySelector('#PODFLOW-quantity [value=\"2\"]')");
      await core.ExecuteScriptAsync("document.querySelector('#PODFLOW-quantity [value=\"2\"]').click();document.querySelector('[data-run=design]').click()");
      await Wait(core,"document.querySelector('#PODFLOW-channel [value=mixed]')");
      await core.ExecuteScriptAsync("var mapWeb=document.querySelector('#PODFLOW-runform [name=mapping]');mapWeb.value='';mapWeb.onchange();document.querySelector('[name=webHost]').value='embedded';document.querySelector('#PODFLOW-channel [value=mixed]').click();document.querySelector('[name=autoDownload]').click();document.querySelector('[data-run=mixed]').click()");
      await Wait(core,"document.querySelector('#PODFLOW-cost[open]')?.innerText.includes('整批自动下载')");
      await core.ExecuteScriptAsync("document.querySelector('#PODFLOW-cost .PODFLOW-primary').click()");
      await Wait(core,"document.querySelector('.PODFLOW-monitor')?.innerText.includes('累计已收网页 1 张 / Codex 1 张')&&document.querySelector('.PODFLOW-monitor').innerText.includes('建议通过 2')",850);
      result+=" · desktop mixed -> one WebView2 download + one CLI fixture -> review both · OK";
      await core.ExecuteScriptAsync("document.querySelector('[data-run=production]').click()");
      await Wait(core,"document.querySelectorAll('#PODFLOW-proofs article').length>=2");
      await core.ExecuteScriptAsync("document.querySelector('#PODFLOW-pickAll').click()");
      await Wait(core,"document.querySelector('#PODFLOW-summary').innerText.includes('新增')&&!document.querySelector('#PODFLOW-produce').disabled");
      await Task.Delay(250);
      using(var file=File.Create(Path.Combine(home,"production-setup.png")))await core.CapturePreviewAsync(CoreWebView2CapturePreviewImageFormat.Png,file);
      await core.ExecuteScriptAsync("var qaSamples=document.querySelectorAll('#PODFLOW-proofs input:checked').length;document.querySelector('#PODFLOW-produce').click()");
      await Wait(core,"document.querySelectorAll('.PODFLOW-picked img').length===qaSamples&&document.querySelector('#PODFLOW-runQuantity').hidden&&document.querySelector('[data-run=codex]:enabled')");
      await core.ExecuteScriptAsync("document.querySelector('[data-run=codex]').click()");
      await Wait(core,"document.querySelector('#PODFLOW-cost[open] .PODFLOW-briefs pre')?.textContent.includes('本张样品方向')&&document.querySelectorAll('.PODFLOW-briefs select option').length===qaSamples*4");
      await core.ExecuteScriptAsync("document.querySelector('#PODFLOW-cost button').click()");
      await Wait(core,"!document.querySelector('#PODFLOW-cost')");
      await core.ExecuteScriptAsync("var trial15=document.querySelector('#PODFLOW-runform [name=trial]');trial15.value='one';trial15.onchange();document.querySelector('input[name=boost]').click();document.querySelector('dialog [data-run=codex]').click()");
      await Wait(core,"document.querySelector('#PODFLOW-cost[open]')?.innerText.includes('确认先出 1 张')&&document.querySelector('#PODFLOW-cost').innerText.includes('加速档')");
      await core.ExecuteScriptAsync("document.querySelector('#PODFLOW-cost .PODFLOW-primary').click()");
      await Wait(core,"document.querySelector('.PODFLOW-monitor')?.innerText.includes('按样扩款')&&document.querySelector('.PODFLOW-monitor').innerText.includes('已中断')&&document.querySelector('[data-run=continue]')");
      if(!File.Exists(Path.Combine(home,"sandbox","series-pilot.txt")))throw new Exception("Sample and blank were not received together.");
      await core.ExecuteScriptAsync("document.querySelector('[data-run=production]').click();document.querySelector('#PODFLOW-production [value=products]').click();var form15=document.querySelector('#PODFLOW-production');form15.elements.colors.value='NV=Navy';form15.elements.sizes.value='S,M,L';form15.elements.price.value='35.50';document.querySelector('#PODFLOW-pickAll').click()");
      await Wait(core,"document.querySelector('#PODFLOW-summary')?.innerText.includes('个 SKU')&&document.querySelectorAll('#PODFLOW-proofs input:checked').length>0&&!document.querySelector('#PODFLOW-produce').disabled");
      await core.ExecuteScriptAsync("var qaDrafts=document.querySelectorAll('#PODFLOW-proofs input:checked').length;document.querySelector('#PODFLOW-produce').click()");
      await Wait(core,"document.querySelectorAll('[data-select]:checked').length===qaDrafts&&document.querySelector('[data-action=dual]:enabled')&&selected().every(p=>POD.variants(p).length===3&&!p.rights&&!p.media[0].url)");
      result+=" · production preview across runs -> fast pilot with sample + blank -> stop -> staged drafts -> selected SKUs for export · OK";
    }
    File.WriteAllText(Path.Combine(home,"verify.txt"),result);
  }
}
#endif
