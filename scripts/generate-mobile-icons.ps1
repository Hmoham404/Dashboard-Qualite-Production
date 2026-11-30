$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing
$projectRoot = Split-Path $PSScriptRoot -Parent
$iconDirectory = Join-Path $projectRoot 'public/icons'
New-Item -ItemType Directory -Force -Path $iconDirectory | Out-Null
foreach ($item in @(@{Name='icon-192.png';Size=192}, @{Name='icon-512.png';Size=512}, @{Name='apple-touch-icon.png';Size=180})) {
  $bitmap = [System.Drawing.Bitmap]::new($item.Size, $item.Size)
  $graphics = [System.Drawing.Graphics]::FromImage($bitmap)
  $graphics.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
  $graphics.Clear([System.Drawing.ColorTranslator]::FromHtml('#fce7f3'))
  $graphics.ScaleTransform($item.Size / 64, $item.Size / 64)
  $pink = [System.Drawing.SolidBrush]::new([System.Drawing.ColorTranslator]::FromHtml('#db2777'))
  $white = [System.Drawing.SolidBrush]::new([System.Drawing.Color]::White)
  $shield = [System.Drawing.Drawing2D.GraphicsPath]::new()
  $shield.AddLines([System.Drawing.PointF[]]@([System.Drawing.PointF]::new(32,12),[System.Drawing.PointF]::new(49,19),[System.Drawing.PointF]::new(49,31)))
  $shield.AddBezier(49,31,49,41,41,49,32,54)
  $shield.AddBezier(32,54,23,49,15,41,15,31)
  $shield.AddLine(15,31,15,19)
  $shield.CloseFigure()
  $graphics.FillPath($pink,$shield)
  $inside = [System.Drawing.Drawing2D.GraphicsPath]::new()
  $inside.AddLines([System.Drawing.PointF[]]@([System.Drawing.PointF]::new(32,19),[System.Drawing.PointF]::new(43,23),[System.Drawing.PointF]::new(43,31)))
  $inside.AddBezier(43,31,43,38,38,43,32,47)
  $inside.AddBezier(32,47,26,43,21,38,21,31)
  $inside.AddLine(21,31,21,23)
  $inside.CloseFigure()
  $graphics.FillPath($white,$inside)
  $pen = [System.Drawing.Pen]::new($pink,3.5)
  $pen.StartCap = [System.Drawing.Drawing2D.LineCap]::Round
  $pen.EndCap = [System.Drawing.Drawing2D.LineCap]::Round
  $pen.LineJoin = [System.Drawing.Drawing2D.LineJoin]::Round
  $graphics.DrawLines($pen,[System.Drawing.PointF[]]@([System.Drawing.PointF]::new(26,32),[System.Drawing.PointF]::new(30,36),[System.Drawing.PointF]::new(38,27)))
  $bitmap.Save((Join-Path $iconDirectory $item.Name),[System.Drawing.Imaging.ImageFormat]::Png)
  $pen.Dispose(); $inside.Dispose(); $shield.Dispose(); $pink.Dispose(); $white.Dispose(); $graphics.Dispose(); $bitmap.Dispose()
}
if (Test-Path (Join-Path $projectRoot 'android/app/src/main/res')) {
  $sourceIcon = [System.Drawing.Image]::FromFile((Join-Path $iconDirectory 'icon-512.png'))
  foreach ($density in @(@{Name='mdpi';Size=48},@{Name='hdpi';Size=72},@{Name='xhdpi';Size=96},@{Name='xxhdpi';Size=144},@{Name='xxxhdpi';Size=192})) {
    $destination = Join-Path $projectRoot ('android/app/src/main/res/mipmap-' + $density.Name)
    foreach ($name in @('ic_launcher','ic_launcher_round','ic_launcher_foreground')) {
      $size = if ($name -eq 'ic_launcher_foreground') { [int]($density.Size * 2.25) } else { $density.Size }
      $nativeIcon = [System.Drawing.Bitmap]::new($size,$size)
      $nativeGraphics = [System.Drawing.Graphics]::FromImage($nativeIcon)
      $nativeGraphics.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
      $nativeGraphics.Clear([System.Drawing.ColorTranslator]::FromHtml('#fce7f3'))
      if ($name -eq 'ic_launcher_foreground') {
        $padding = [int]($size * .15)
        $nativeGraphics.DrawImage($sourceIcon,$padding,$padding,$size-2*$padding,$size-2*$padding)
      } else { $nativeGraphics.DrawImage($sourceIcon,0,0,$size,$size) }
      $nativeIcon.Save((Join-Path $destination ($name + '.png')),[System.Drawing.Imaging.ImageFormat]::Png)
      $nativeGraphics.Dispose(); $nativeIcon.Dispose()
    }
  }
  $sourceIcon.Dispose()
}
