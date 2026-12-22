# Maxwell · visible Windows desktop launcher. No downloads, rebuilds or background services.
param([switch]$Agents,[switch]$Themes,[switch]$Check)
$ErrorActionPreference='Stop'
$root=Split-Path $PSScriptRoot -Parent
$exe=Join-Path $root 'dist/Maxwell-0.5/Maxwell POD Studio.exe'
if(!(Test-Path -LiteralPath $exe)){ $exe=Join-Path $root 'Maxwell POD Studio.exe' }
if(!(Test-Path -LiteralPath $exe)){throw '此副本只有源码。请在 Windows 使用 PowerShell 7 运行 ./desktop/build.ps1，再启动 Maxwell POD Studio。'}
$folder=Split-Path $exe -Parent
if(!(Test-Path -LiteralPath (Join-Path $folder 'app/index.html'))){throw '缺少 app/index.html，请完整解压工作台。'}
if($Check){Write-Output $exe;return}
$arg=if($Agents){'--agents'}elseif($Themes){'--themes'}else{'--review'}
Start-Process -FilePath $exe -WorkingDirectory $folder -ArgumentList $arg -WindowStyle Maximized
