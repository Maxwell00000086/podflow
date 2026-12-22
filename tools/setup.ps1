# Maxwell · bootstraps from the Windows inbox PowerShell, then hands off to PowerShell 7.
param([switch]$CheckOnly,[switch]$Interactive,[switch]$InstallMissing,[switch]$InstallCodex,[switch]$Shortcut,[switch]$Launch)
$ErrorActionPreference='Stop'
$root=Split-Path $PSScriptRoot -Parent
Set-Location -LiteralPath $root
if(!$env:OS -or $env:OS -ne 'Windows_NT' -or !$env:PROCESSOR_ARCHITECTURE -or $env:PROCESSOR_ARCHITECTURE -ne 'AMD64'){
 throw '本版工作台需要 Windows x64。'
}
function Find-MaxwellTool([string]$name,[string]$fallback){
 $command=Get-Command -Name $name -CommandType Application -ErrorAction SilentlyContinue | Select-Object -First 1
 if($command){return $command.Source}
 if(Test-Path -LiteralPath $fallback){return $fallback}
 return $null
}
function Test-MaxwellWebView {
 $client='Microsoft\EdgeUpdate\Clients\{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}'
 foreach($key in @("HKLM:\SOFTWARE\WOW6432Node\$client","HKCU:\Software\$client")){
  $pv=(Get-ItemProperty -LiteralPath $key -Name 'pv' -ErrorAction SilentlyContinue).pv
  if($pv -and $pv -ne '0.0.0.0'){return $pv}
 }
}
function Get-MaxwellMissing {
 $script:node=Find-MaxwellTool 'node.exe' "$env:ProgramFiles\nodejs\node.exe"
 $script:ps7=Find-MaxwellTool 'pwsh.exe' "$env:ProgramFiles\PowerShell\7\pwsh.exe"
 $n=if($node){& $node -p 'process.versions.node'}else{'0.0.0'}
 $v=if($ps7){& $ps7 -NoProfile -NonInteractive -Command '$PSVersionTable.PSVersion.ToString()'}else{'0.0.0'}
 $web=Test-MaxwellWebView
 Write-Host "Node.js $n   PowerShell $v   WebView2 $web"
 if([version]$n -lt [version]'22.0.0'){'OpenJS.NodeJS.LTS'}
 if([version]$v -lt [version]'7.2.0'){'Microsoft.PowerShell'}
 if(!$web){'Microsoft.EdgeWebView2Runtime'}
}
function Invoke-MaxwellChecked([string]$exe,[string[]]$arguments){
 & $exe @arguments
 if($LASTEXITCODE -ne 0){throw "命令未成功，退出码 $LASTEXITCODE。请检查上方提示。"}
}
$release=(Get-ItemProperty -LiteralPath 'HKLM:\SOFTWARE\Microsoft\NET Framework Setup\NDP\v4\Full' -ErrorAction SilentlyContinue).Release
if($release -lt 528040 -or !(Test-Path -LiteralPath "$env:windir\Microsoft.NET\Framework64\v4.0.30319\csc.exe")){
 throw '请先安装或修复 .NET Framework 4.8，含 Framework64 编译器。'
}
Write-Host 'Maxwell POD Studio · Windows x64'
$missing=@(Get-MaxwellMissing)
if($missing.Count){
 Write-Host "待安装或升级 $($missing -join ', ')"
 $install=$InstallMissing
 if($Interactive -and !$CheckOnly){$install=(Read-Host '使用 WinGet 安装上列依赖？输入 Y 安装，其他输入退出') -eq 'Y'}
 if(!$install -or $CheckOnly){throw '依赖不齐。可以双击 Setup.cmd 继续，或参考 docs/新电脑安装.md 手动安装。'}
 $winget=Get-Command -Name winget.exe -CommandType Application -ErrorAction SilentlyContinue|Select-Object -First 1
 if(!$winget){throw '系统未提供 WinGet，请按 docs/新电脑安装.md 下载缺少的组件。'}
 foreach($id in $missing){Invoke-MaxwellChecked $winget.Source @('install','--id',$id,'--exact','--source','winget')}
 $missing=@(Get-MaxwellMissing)
 if($missing.Count){throw '请重新登录 Windows 或重启终端后再次执行 Setup.cmd。'}
}
$env:PATH="$(Split-Path $node);$(Split-Path $ps7);$env:PATH"
$OutputEncoding=[Console]::OutputEncoding=New-Object System.Text.UTF8Encoding($false)
$probe=(& $node 'tools/providers.cjs' | Out-String | ConvertFrom-Json)
$codex=$probe.agents|Where-Object id -eq 'codex'
foreach($a in $probe.agents){Write-Host "$($a.name) $($a.version) $($a.reason)"}
if((!$codex.ready -or $InstallCodex) -and !$CheckOnly){
 $install=$InstallCodex
 if(!$codex.version -and $Interactive){$install=(Read-Host '当前未找到 Codex CLI。在项目内安装已测试的 0.179.0 版本？输入 Y 安装，也可跳过') -eq 'Y'}
 if($install){
  $npm=Find-MaxwellTool 'npm.cmd' "$(Split-Path $node)\npm.cmd"
  if(!$npm){throw 'Node.js 安装缺少 npm.cmd。'}
  Invoke-MaxwellChecked $npm @('install','--prefix',"$root\.local\runtime",'--no-audit','--no-fund','--save-exact','@openai/codex@0.179.0')
 }
 Write-Host '首次使用请运行 node tools/providers.cjs login，在浏览器中选择 ChatGPT 登录。'
 if($Interactive -and ((Read-Host '现在打开 Codex 登录？输入 Y 继续，也可跳过') -eq 'Y')){
   Invoke-MaxwellChecked $node @('tools/providers.cjs','login')
 }
}
if($CheckOnly){
 if(!$codex.ready){Write-Host '本机可以构建桌面工作台。Codex 还未就绪。';exit 2}
 Write-Host "构建依赖齐全。Codex 文字已就绪。图像功能检测 $($codex.images)"
 exit 0
}
$exe="$root\dist\Maxwell-0.6\Maxwell POD Studio.exe"
if(Get-Process -Name 'Maxwell POD Studio' -ErrorAction SilentlyContinue | Where-Object Path -eq $exe){throw '请先保存并退出当前目录的工作台，再更新它。'}
Invoke-MaxwellChecked $node @('--test','test/*.test.cjs')
$build=@('-NoProfile','-ExecutionPolicy','RemoteSigned','-File',"$root\desktop\build.ps1")
if($Interactive -or $Shortcut){$build+='-Shortcut'}
Invoke-MaxwellChecked $ps7 $build
Write-Host '构建完成。想检查完整环境，请运行 node tools/providers.cjs。'
if($Launch -or $Interactive){Start-Process -FilePath $exe -WorkingDirectory (Split-Path $exe) -ArgumentList '--agents' -WindowStyle Maximized}
