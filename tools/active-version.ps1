# PODFLOW · Maxwell · MIT · only resolve builds below a local release slot.
function Get-PODFLOWActiveExecutable([string]$Base,[string]$Fallback){
  $marker=Join-Path $Base '.local/podflow-active.json'
  if(Test-Path -LiteralPath $marker -PathType Leaf){
    try{
      $current=Get-Content -LiteralPath $marker -Encoding UTF8 -Raw | ConvertFrom-Json
      if($current.slot -cmatch '^[a-f0-9]{16}$' -and $current.version -match '^\d{1,6}\.\d{1,6}\.\d{1,6}$'){
        $folder=Join-Path $Base ".local/releases/$($current.slot)/dist/PODFLOW-$($current.version)"
        $binary=Join-Path $folder 'PODFLOW.exe'
        if((Test-Path -LiteralPath $binary -PathType Leaf) -and (Test-Path -LiteralPath "$folder/app/index.html" -PathType Leaf)){return $binary}
      }
    }catch{Write-Warning 'PODFLOW marker unavailable. Using original build.'}
  }
  return $Fallback
}
