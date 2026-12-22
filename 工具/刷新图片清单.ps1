# maxwell POD Studio
$ErrorActionPreference='Stop'
$root=Split-Path $PSScriptRoot -Parent
Add-Type -AssemblyName System.Drawing
$tasks=@{}
$ids=@{}
foreach($csv in Get-ChildItem -LiteralPath "$root/03_出图任务" -Filter '*.csv' -File){
 foreach($t in Import-Csv -LiteralPath $csv.FullName -Encoding UTF8){
  if(!$t.图片路径){continue}
  $key=$t.图片路径.Replace('\','/')
  if($tasks.ContainsKey($key)){throw "重复图片路径 $key"}
  if(!$t.图片编号 -or $ids.ContainsKey($t.图片编号)){throw "缺少或重复编号 $($t.图片编号)"}
  $ids[$t.图片编号]=$true
  $tasks[$key]=$t
 }
}
$rows=@(foreach($f in Get-ChildItem -LiteralPath "$root/04_成图" -Recurse -File | Sort-Object FullName){
 if($f.Extension -notin '.png','.jpeg','.jpg','.webp'){continue}
 $key=$f.FullName.Substring($root.Length+1).Replace('\','/')
 $t=$tasks[$key]
 if(!$t){throw "成图缺少任务 $key"}
 $im=[Drawing.Image]::FromFile($f.FullName)
 try{$size="$($im.Width)x$($im.Height)"}finally{$im.Dispose()}
 $t|Select-Object *,@{Name='尺寸像素';Expression={$size}},@{Name='文件SHA256';Expression={(Get-FileHash -LiteralPath $f.FullName).Hash}}
 $tasks.Remove($key)
})
if(!$rows.Count -or $tasks.Count){throw "成图或任务缺失 $($tasks.Keys)"}
if(!(Test-Path "$root/06_CSV")){New-Item -ItemType Directory -Path "$root/06_CSV"|Out-Null}
$rows | Export-Csv -LiteralPath "$root/06_CSV/图片清单.csv" -Encoding utf8BOM
Write-Output "已核对 $($rows.Count) 张，未关联 0 张"
