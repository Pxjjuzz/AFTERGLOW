Add-Type -AssemblyName System.Drawing

$assets = Join-Path $PSScriptRoot '..\assets'
$webAssets = Join-Path $PSScriptRoot '..\src\assets'
$sourcePath = Join-Path $assets 'ember-lens.png'
if (-not (Test-Path $sourcePath)) {
  throw "Missing source icon: $sourcePath"
}
New-Item -ItemType Directory -Force -Path $webAssets | Out-Null

$source = [System.Drawing.Image]::FromFile($sourcePath)

function ConvertTo-ResizedPng([System.Drawing.Image]$image, [int]$size) {
  $bitmap = New-Object System.Drawing.Bitmap($size, $size, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
  $graphics = [System.Drawing.Graphics]::FromImage($bitmap)
  $graphics.CompositingMode = [System.Drawing.Drawing2D.CompositingMode]::SourceCopy
  $graphics.CompositingQuality = [System.Drawing.Drawing2D.CompositingQuality]::HighQuality
  $graphics.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
  $graphics.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::HighQuality
  $graphics.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
  $graphics.DrawImage($image, 0, 0, $size, $size)

  $stream = New-Object System.IO.MemoryStream
  $bitmap.Save($stream, [System.Drawing.Imaging.ImageFormat]::Png)
  $bytes = $stream.ToArray()
  $stream.Dispose()
  $graphics.Dispose()
  $bitmap.Dispose()
  return ,$bytes
}

try {
  [System.IO.File]::WriteAllBytes((Join-Path $assets 'icon.png'), (ConvertTo-ResizedPng $source 512))
  [System.IO.File]::WriteAllBytes((Join-Path $webAssets 'ember-lens.png'), (ConvertTo-ResizedPng $source 256))

  $sizes = @(16, 20, 24, 32, 40, 48, 64, 128, 256)
  $images = @()
  foreach ($size in $sizes) {
    $images += ,(ConvertTo-ResizedPng $source $size)
  }

  $output = New-Object System.IO.MemoryStream
  $writer = New-Object System.IO.BinaryWriter($output)
  $writer.Write([UInt16]0)
  $writer.Write([UInt16]1)
  $writer.Write([UInt16]$sizes.Count)

  $offset = 6 + (16 * $sizes.Count)
  for ($i = 0; $i -lt $sizes.Count; $i++) {
    $size = $sizes[$i]
    $bytes = $images[$i]
    $dimension = if ($size -ge 256) { 0 } else { $size }
    $writer.Write([byte]$dimension)
    $writer.Write([byte]$dimension)
    $writer.Write([byte]0)
    $writer.Write([byte]0)
    $writer.Write([UInt16]1)
    $writer.Write([UInt16]32)
    $writer.Write([UInt32]$bytes.Length)
    $writer.Write([UInt32]$offset)
    $offset += $bytes.Length
  }
  foreach ($bytes in $images) {
    $writer.Write($bytes)
  }
  $writer.Flush()
  [System.IO.File]::WriteAllBytes((Join-Path $assets 'icon.ico'), $output.ToArray())
  $writer.Dispose()
  $output.Dispose()
  Write-Output "Wrote assets/icon.png, assets/icon.ico ($($sizes.Count) sizes) and src/assets/ember-lens.png"
} finally {
  $source.Dispose()
}
