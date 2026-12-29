# PODFLOW · Maxwell · MIT · packaged desktop / isolated verification
param([switch]$PrivateImages,[switch]$CheckBuild,[switch]$Shortcut,[switch]$LiveText)
$ErrorActionPreference='Stop'
$root=Split-Path $PSScriptRoot -Parent
Push-Location $root
try{
  $ver='1.0.4402.50'
  $pkg="$root/.local/webview2-$ver"
  $dst="$root/dist/PODFLOW-0.15.0"
  $buildArgs=@("tools/build.cjs","--desktop")
  if($CheckBuild){
    $check="$root/.local/desktop-check-"+[guid]::NewGuid().ToString("N")
    $buildArgs+=@("--check", $check)
  }
  $sdk="$pkg/lib/net462"
  if(!(Test-Path "$root/.local")){New-Item -ItemType Directory "$root/.local"|Out-Null}
  if(!(Test-Path "$pkg.nupkg")){
    Invoke-WebRequest -Uri "https://api.nuget.org/v3-flatcontainer/microsoft.web.webview2/$ver/microsoft.web.webview2.$ver.nupkg" -OutFile "$pkg.nupkg" -TimeoutSec 45
  }
  if((Get-FileHash "$pkg.nupkg").Hash -ne 'CE932A5FC2E49A050839434EEC3D31F8FF0B7CB8E2FFCC79CB541B256F4B1F2B'){throw 'SDK download checksum mismatch.'}
  if(!(Test-Path "$pkg")){[IO.Compression.ZipFile]::ExtractToDirectory("$pkg.nupkg",$pkg)}
  if($PrivateImages){
    if(Test-Path '03_出图任务/MX-009.csv'){
      & "$root/工具/刷新图片清单.ps1"
      Import-Csv -LiteralPath '03_出图任务/MX-009.csv' -Encoding UTF8 | ConvertTo-Json -Depth 3 -AsArray | Set-Content '.local/blank-records.json' -Encoding utf8NoBOM
    }
    $buildArgs+="--private"
  }
  node @buildArgs
  if($LASTEXITCODE){throw 'Web app build failed.'}
  if($CheckBuild){
    $sandbox="$check/sandbox"
    New-Item -ItemType Directory -Path "$sandbox/tools" -Force|Out-Null
    Copy-Item -LiteralPath "$root/tools/agent.cjs","$root/tools/runtime.cjs","$root/tools/update.cjs","$root/tools/runner.cjs","$root/tools/panel-codec.ps1","$root/tools/garment.cjs","$root/tools/layers.cjs","$root/tools/panel-map.cjs","$root/tools/queue.cjs","$root/tools/quality.cjs","$root/tools/vision.cjs","$root/tools/image-check.ps1","$root/tools/sessions.cjs","$root/tools/speed.cjs","$root/tools/providers.cjs","$root/tools/reference.cjs","$root/tools/shopify.cjs" -Destination "$sandbox/tools/"
    New-Item -ItemType Directory -Path "$sandbox/src" -Force|Out-Null
    Copy-Item -LiteralPath "$root/src/batch.js","$root/src/dye.js","$root/src/market.js","$root/src/core.js","$root/src/personal.js","$root/src/catalog.js" -Destination "$sandbox/src/"
    if($LiveText){Set-Content -LiteralPath "$check/live-text.txt" -Value "one text probe"}
    if($PrivateImages){
      if(!$LiveText -and (Test-Path -LiteralPath "$root/.local/collection08.json")){
        Copy-Item -LiteralPath "$root/test/desktop-provider.cjs" -Destination "$sandbox/tools/providers.cjs" -Force
        Set-Content -LiteralPath "$check/fixture-speed.txt" -Value 'Local fixtures only'
      }
      New-Item -ItemType Directory -Path "$sandbox/06_CSV" -Force|Out-Null
      Copy-Item -LiteralPath "$root/06_CSV/PODFLOW-gallery.json" -Destination "$sandbox/06_CSV/"
      Copy-Item -LiteralPath "$root/04_成图" -Destination $sandbox -Recurse
      Copy-Item -LiteralPath "$root/03_出图任务","$root/工具" -Destination $sandbox -Recurse
    }
    $dst=$check
  }
  $dlls=@("$sdk/Microsoft.Web.WebView2.Core.dll","$sdk/Microsoft.Web.WebView2.WinForms.dll","$pkg/runtimes/win-x64/native/WebView2Loader.dll")
  foreach($dll in $dlls){
    if((Get-AuthenticodeSignature -LiteralPath $dll).Status -ne 'Valid'){throw 'WebView2 library signature check failed.'}
    Copy-Item -LiteralPath $dll -Destination $dst
  }
  foreach($notice in 'LICENSE','NOTICE'){Copy-Item -LiteralPath "$pkg/$notice.txt" -Destination "$dst/WebView2-$notice.txt"}
  # Reuse the Studio wordmark's vector P for the desktop application icon.
  Add-Type -AssemblyName System.Drawing
  $bitmap=[Drawing.Bitmap]::new(256,256)
  $g=[Drawing.Graphics]::FromImage($bitmap)
  $g.SmoothingMode='AntiAlias'
  $g.ScaleTransform(4,4)
  $shape=[Drawing.Drawing2D.GraphicsPath]::new()
  foreach($a in @(@(0,0,180),@(40,0,270),@(40,40,0),@(0,40,90))){$shape.AddArc($a[0],$a[1],24,24,$a[2],90)}
  $shape.CloseFigure()
  $blue=[Drawing.SolidBrush]::new([Drawing.ColorTranslator]::FromHtml('#2858E7'))
  $g.FillPath($blue,$shape)
  $g.TranslateTransform(10,14)
  function Write-LogoPolygon([string]$color,[int[]]$coords){
    $points=for($i=0;$i -lt $coords.Count;$i+=2){[Drawing.Point]::new($coords[$i],$coords[$i+1])}
    $brush=[Drawing.SolidBrush]::new([Drawing.ColorTranslator]::FromHtml($color))
    $g.FillPolygon($brush,[Drawing.Point[]]$points)
    $brush.Dispose()
  }
  Write-LogoPolygon '#FFFFFF' (4,0,32,0,41,9,41,19,32,28,15,28,15,38,4,38)
  Write-LogoPolygon '#2858E7' (15,9,28,9,31,12,31,16,28,19,15,19)
  Write-LogoPolygon '#B1CEFF' (20,32,33,32,27,38,20,38)
  $g.Dispose();$blue.Dispose();$shape.Dispose()
  $mem=[IO.MemoryStream]::new();$bitmap.Save($mem,[Drawing.Imaging.ImageFormat]::Png);$bitmap.Dispose()
  $icon="$root/.local/studio.ico"
  $bw=[IO.BinaryWriter]::new([IO.File]::Create($icon))
  $bw.Write([byte[]](0,0,1,0,1,0,0,0,0,0,1,0,32,0));$bw.Write([int]$mem.Length);$bw.Write([int]22);$bw.Write($mem.ToArray());$bw.Dispose();$mem.Dispose()
  $exe="$dst/PODFLOW.exe"
  $flags=@('/nologo','/target:winexe','/reference:System.Web.Extensions.dll','/platform:x64','/optimize+','/codepage:65001',"/win32icon:$icon","/out:$exe","/reference:$($dlls[0])","/reference:$($dlls[1])",'/reference:System.Windows.Forms.dll','/reference:System.Drawing.dll')
  if($CheckBuild){$flags+='/define:CHECK_BUILD'}
  $flags=$flags | ForEach-Object {$_[0]+$_.Substring(1).Replace('/','\')}
  & "$env:WINDIR/Microsoft.NET/Framework64/v4.0.30319/csc.exe" @flags "$root\desktop\Studio.cs" "$root\desktop\PODFLOWBridge.cs" "$root\desktop\PODFLOWCheck.cs" "$root\desktop\PODFLOWExecution.cs" "$root\desktop\PODFLOWUpdate.cs"
  if($LASTEXITCODE){throw 'Desktop build failed.'}
  $webFlags=$flags | Where-Object {$_ -notlike '/out:*'}
  & "$env:WINDIR/Microsoft.NET/Framework64/v4.0.30319/csc.exe" @webFlags "/out:$dst\PODFLOW.Web.exe" "/resource:$root\desktop\gpt-page.js,PODFLOW.gpt" "$root\desktop\PODFLOWWeb.cs"
  if($LASTEXITCODE){throw 'Web browser build failed.'}
  if($CheckBuild){
    Copy-Item -LiteralPath "$root/tools/web-draw.cjs","$root/tools/chrome.cjs" -Destination "$sandbox/tools/"
    Copy-Item -LiteralPath "$root/test/web-fixture.html" -Destination $check
    $proc=Start-Process -FilePath $exe -WorkingDirectory $dst -WindowStyle Hidden -PassThru
    $limit=[datetime]::UtcNow.AddSeconds(30)
    while(!(Test-Path "$check/ready.txt") -and !$proc.HasExited -and [datetime]::UtcNow -lt $limit){Start-Sleep -Milliseconds 160}
    function Assert-PODFLOWWindow {
      if(Test-Path "$check/error.txt"){throw (Get-Content "$check/error.txt" -Raw)}
    }
    Assert-PODFLOWWindow
    $task=(Get-ChildItem -LiteralPath "$sandbox/.podflow/jobs" -Filter 'brief-*.json' -File | Select-Object -First 1).BaseName
    if(!$task){throw "Missing desktop request in $check"}
    node "$sandbox/tools/agent.cjs" claim $task --agent Codex --total 2 | Out-Null
    node "$sandbox/tools/agent.cjs" progress $task --agent Codex --done 1 --note 'QA only' | Out-Null
    Start-Sleep -Milliseconds 2900
    $img=if($PrivateImages){@('--image','MX-009-B002')}else{@()}
    node "$sandbox/tools/agent.cjs" finish $task --agent Codex @img | Out-Null
    if($PrivateImages){
      node "$root/test/desktop-fixture.cjs" $sandbox
      if($LASTEXITCODE){throw "Image replay failed"}
    }
    if(!$proc.WaitForExit(180000)){throw "Window check timed out in $check"}
    Assert-PODFLOWWindow
    if(!(Test-Path "$check/verify.txt")){throw "Desktop check failed in $check"}
    Get-Content "$check/verify.txt"
    node "$root/test/web-host.cjs" $check
    if($LASTEXITCODE){throw "Web browser check failed in $check"}
  }elseif($Shortcut){
    $lnk=Join-Path ([Environment]::GetFolderPath('Desktop')) 'PODFLOW.lnk'
    $shell=New-Object -ComObject WScript.Shell
    $link=$shell.CreateShortcut($lnk)
    # Update only this checkout's previous PODFLOW shortcut. Keep custom shortcuts intact.
    $previous=@([IO.Path]::GetFullPath("$root/dist/PODFLOW-0.14.0/PODFLOW.exe"),[IO.Path]::GetFullPath("$root/dist/PODFLOW-0.13.0/PODFLOW.exe"),[IO.Path]::GetFullPath("$root/dist/PODFLOW-0.12.0/PODFLOW.exe"),[IO.Path]::GetFullPath("$root/dist/PODFLOW-0.11.0/PODFLOW.exe"),[IO.Path]::GetFullPath("$root/dist/PODFLOW-0.10.0/PODFLOW.exe"),[IO.Path]::GetFullPath("$root/dist/PODFLOW-0.8/PODFLOW.exe"),[IO.Path]::GetFullPath("$root/dist/PODFLOW-0.9/PODFLOW.exe"),[IO.Path]::GetFullPath("$root/dist/PODFLOW-0.9.1/PODFLOW.exe"))
    if((Test-Path $lnk) -and $link.TargetPath -ne [IO.Path]::GetFullPath($exe)){
      if($link.TargetPath -notin $previous -or $link.Arguments){throw 'A different shortcut already uses this name.'}
      Copy-Item -LiteralPath $lnk -Destination "$root/.local/PODFLOW-shortcut-$([guid]::NewGuid().ToString('N')).lnk"
    }
    $link.Arguments=""
    $link.TargetPath=[IO.Path]::GetFullPath($exe);$link.WorkingDirectory=[IO.Path]::GetFullPath($dst);$link.IconLocation=$link.TargetPath+',0'
    $link.Description='PODFLOW';$link.Save()
    Write-Output $lnk
  }
}finally{Pop-Location}
