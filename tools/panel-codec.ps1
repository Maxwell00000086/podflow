# PODFLOW · Maxwell · MIT · lossless BGRA transport for local cloth mapping.
param([ValidateSet('read','write')][string]$Action,[string]$Image,[string]$Pixels)
$ErrorActionPreference='Stop'
Add-Type -AssemblyName System.Drawing
$inputImage=$null
$bmp=$null
try {
  $output=$Action -eq 'write'
  if($output){
    $bytes=[IO.File]::ReadAllBytes($Pixels)
    $w=[BitConverter]::ToInt32($bytes,0)
    $h=[BitConverter]::ToInt32($bytes,4)
    if($bytes.Length -ne 8+4L*$w*$h){throw 'Bad pixel buffer'}
  }else{
    $inputImage=[Drawing.Image]::FromFile($Image)
    $w=$inputImage.Width
    $h=$inputImage.Height
    if($inputImage.PropertyIdList -contains 274 -and $inputImage.GetPropertyItem(274).Value[0] -gt 1){throw 'EXIF orientation must be normalized'}
  }
  if($w -lt 96 -or $h -lt 96 -or $w -gt 8192 -or $h -gt 8192 -or 1L*$w*$h -gt 16000000){throw 'Invalid frame dimensions'}
  $fmt=[Drawing.Imaging.PixelFormat]::Format32bppArgb
  if($output){$bmp=[Drawing.Bitmap]::new($w,$h,$fmt)}
  else{
    $bmp=$inputImage
    $bytes=[byte[]]::new(8+4*$w*$h)
    [BitConverter]::GetBytes([int]$w).CopyTo($bytes,0)
    [BitConverter]::GetBytes([int]$h).CopyTo($bytes,4)
  }
  $region=[Drawing.Rectangle]::new(0,0,$w,$h)
  $mode=if($output){[Drawing.Imaging.ImageLockMode]::WriteOnly}else{[Drawing.Imaging.ImageLockMode]::ReadOnly}
  $locked=$bmp.LockBits($region,$mode,$fmt)
  try{
    if($locked.Stride -ne $w*4){throw 'Unexpected stride'}
    if($output){[Runtime.InteropServices.Marshal]::Copy($bytes,8,$locked.Scan0,4*$w*$h)}
    else{[Runtime.InteropServices.Marshal]::Copy($locked.Scan0,$bytes,8,4*$w*$h)}
  }finally{$bmp.UnlockBits($locked)}
  if($output){$bmp.Save($Image,[Drawing.Imaging.ImageFormat]::Png)}
  else{[IO.File]::WriteAllBytes($Pixels,$bytes)}
}finally{
  if($bmp){$bmp.Dispose()}
  if($inputImage -and $bmp -ne $inputImage){$inputImage.Dispose()}
}
