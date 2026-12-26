# PODFLOW · Maxwell · MIT · read-only visual checks on two local files. No image files are written.
param([Parameter(Mandatory)][string]$Candidate,[Parameter(Mandatory)][string]$Base)
$ErrorActionPreference='Stop'
Add-Type -AssemblyName System.Drawing
function Read-PODFLOWFrame([string]$Path){
  $im=[Drawing.Image]::FromFile($Path)
  try{
    if(([long]$im.Width*$im.Height) -gt 60000000){throw 'Image exceeds analysis limit'}
    $small=[Drawing.Bitmap]::new(24,24)
    try{
      $g=[Drawing.Graphics]::FromImage($small)
      try{
        $g.Clear([Drawing.Color]::White)
        $g.InterpolationMode=[Drawing.Drawing2D.InterpolationMode]::HighQualityBilinear
        $g.DrawImage($im,0,0,24,24)
      }finally{$g.Dispose()}
      $rgb=[byte[]]::new(24*24*3)
      $k=0
      for($y=0;$y -lt 24;$y++){
        for($x=0;$x -lt 24;$x++){
          $p=$small.GetPixel($x,$y)
          $rgb[$k++]=$p.R
          $rgb[$k++]=$p.G
          $rgb[$k++]=$p.B
        }
      }
      return @{w=$im.Width;h=$im.Height;sketch=[Convert]::ToBase64String($rgb)}
    }finally{$small.Dispose()}
  }finally{$im.Dispose()}
}
$ref=$null
if([IO.Path]::GetExtension($Base) -ne '.webp'){$ref=Read-PODFLOWFrame $Base}
@{image=(Read-PODFLOWFrame $Candidate);reference=$ref} | ConvertTo-Json -Compress
