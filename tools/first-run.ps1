# PODFLOW · Maxwell · MIT · AI entry point for a trusted Windows clone. No model calls or login.
[CmdletBinding()]
param([switch]$NoLaunch)
$ErrorActionPreference='Stop'
$root=Split-Path $PSScriptRoot -Parent
if($env:OS -ne 'Windows_NT'){throw 'PODFLOW 独立工作台需要 Windows x64。离线预览可打开 index.html。'}
$exe=Join-Path $root 'dist\PODFLOW-0.13.0\PODFLOW.exe'
$portable=Join-Path $root 'PODFLOW.exe'
if(Test-Path -LiteralPath $portable -PathType Leaf){$exe=$portable}
. (Join-Path $PSScriptRoot 'active-version.ps1')
$exe=Get-PODFLOWActiveExecutable $root $exe
$folder=Split-Path $exe -Parent
$mutex=New-Object System.Threading.Mutex($false,'Local\PODFLOWPodStudioFirstRun')
$held=$false
try{
  try{$held=$mutex.WaitOne(120000)}catch [System.Threading.AbandonedMutexException]{$held=$true}
  if(!$held){throw '另一个启动任务正在进行，请检查构建进度。'}
  $running=Get-Process -Name 'PODFLOW' -ErrorAction SilentlyContinue | Where-Object Path -eq $exe | Select-Object -First 1
  if($running){
    if(!$running.Responding){throw '当前窗口未响应，请先确认已保存工作区。'}
    Write-Output "PODFLOW 已打开，沿用进程 $($running.Id) · $exe"
    return
  }
  if(!(Test-Path -LiteralPath $exe -PathType Leaf) -or !(Test-Path -LiteralPath (Join-Path $folder 'app\index.html'))){
    if($exe -eq $portable){throw '请完整解压便携包，缺少 app 目录。'}
    Push-Location -LiteralPath $root
    try{& (Join-Path $root 'tools\setup.ps1')}
    catch{
      if($NoLaunch -or $_.Exception.Message -notlike '依赖不齐*'){throw}
      $wizard=Join-Path $root 'Setup.cmd'
      Start-Process -FilePath $wizard -WorkingDirectory $root -WindowStyle Normal
      Write-Warning '缺少运行组件，已打开安装向导。确认安装后将自动构建并启动工作台。'
      return
    }finally{Pop-Location}
  }
  if($NoLaunch){Write-Output "PODFLOW 已就绪 · $exe";return}
  $p=Start-Process -FilePath $exe -WorkingDirectory $folder -WindowStyle Maximized -PassThru
  for($i=0;$i -lt 100;$i++){
    $p.Refresh()
    if($p.HasExited){throw '桌面程序已退出，请检查 WebView2 与程序目录。'}
    if($p.MainWindowHandle -ne 0 -and $p.Responding){Write-Output "PODFLOW 已启动 · PID $($p.Id) · $exe";return}
    Start-Sleep -Milliseconds 150
  }
  throw '已启动进程，但没有确认窗口可用。'
}finally{
  if($held){$mutex.ReleaseMutex()}
  $mutex.Dispose()
}
