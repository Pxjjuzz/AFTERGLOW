param(
  [Parameter(Mandatory=$true)][string]$Source,
  [string]$FFmpeg='ffmpeg'
)
$ErrorActionPreference='Stop'
$target=Join-Path $PSScriptRoot '../src/studio/assets/vision'
New-Item -ItemType Directory -Force $target | Out-Null
# Only the text-free rightmost 800 pixels; no soundtrack is retained.
$shots=@(
  @{Name='pink-lily';Start=2.92;Duration=1.24},
  @{Name='rose';Start=4.26;Duration=1.06},
  @{Name='ivory-lily';Start=5.42;Duration=1.32},
  @{Name='carnation';Start=6.90;Duration=1.22},
  @{Name='twin-lilies';Start=8.36;Duration=1.38},
  @{Name='amber-lily';Start=2.16;Duration=0.70}
)
foreach($shot in $shots) {
  $output=Join-Path $target ($shot.Name+'.mp4')
  & $FFmpeg -hide_banner -loglevel error -ss $shot.Start -i $Source -t $shot.Duration -an -vf 'crop=800:1080:1120:0,scale=640:864,tpad=stop_mode=clone:stop_duration=0.1,minterpolate=fps=60:mi_mode=mci:mc_mode=aobmc:me_mode=bidir:vsbmc=1' -c:v libx264 -crf 18 -preset medium -pix_fmt yuv420p -g 15 -movflags +faststart -y $output
  if($LASTEXITCODE -ne 0){throw ('Failed to encode '+$shot.Name)}
  Write-Output ('Encoded '+$shot.Name)
}
