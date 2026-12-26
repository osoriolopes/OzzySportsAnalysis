# Converte um vídeo (AVI, MKV…) para MP4 (H.264 + AAC) com o conversor que já vem no Windows (Media Foundation).
# Saída (uma por linha): "p <0-100>" progresso; "ok"; "erro <motivo>".
param([string]$In, [string]$Out)
$ErrorActionPreference = 'Stop'
try {
  Add-Type -AssemblyName System.Runtime.WindowsRuntime
  Add-Type 'public class OzzyProgress : System.IProgress<double> { public double Value; public void Report(double v) { Value = v; } }'
  $as = [System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object { $_.Name -eq 'AsTask' -and $_.IsGenericMethod }
  $opT = $as | Where-Object { $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1' } | Select-Object -First 1
  $acP = $as | Where-Object { $_.GetParameters().Count -eq 2 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncActionWithProgress`1' -and $_.GetParameters()[1].ParameterType.Name -eq 'IProgress`1' } | Select-Object -First 1
  function Wait-Op($op, [type]$t) { $k = $opT.MakeGenericMethod($t).Invoke($null, @($op)); $k.Wait(); $k.Result }
  [void][Windows.Storage.StorageFile, Windows.Storage, ContentType = WindowsRuntime]
  [void][Windows.Storage.StorageFolder, Windows.Storage, ContentType = WindowsRuntime]
  [void][Windows.Media.Transcoding.MediaTranscoder, Windows.Media, ContentType = WindowsRuntime]
  [void][Windows.Media.MediaProperties.MediaEncodingProfile, Windows.Media, ContentType = WindowsRuntime]
  $src = Wait-Op ([Windows.Storage.StorageFile]::GetFileFromPathAsync($In)) ([Windows.Storage.StorageFile])
  $dir = Wait-Op ([Windows.Storage.StorageFolder]::GetFolderFromPathAsync([IO.Path]::GetDirectoryName($Out))) ([Windows.Storage.StorageFolder])
  $info = Wait-Op ([Windows.Media.MediaProperties.MediaEncodingProfile]::CreateFromFileAsync($src)) ([Windows.Media.MediaProperties.MediaEncodingProfile])
  $v = $info.Video
  if (-not $v -or -not $v.Width) { 'erro semvideo'; exit 1 }
  # mesmo tamanho e mesmos quadros por segundo do original
  $w = $v.Width - ($v.Width % 2); $h = $v.Height - ($v.Height % 2)
  $n = $v.FrameRate.Numerator; $d = $v.FrameRate.Denominator; if (-not $n -or -not $d) { $n = 30; $d = 1 }
  $p = [Windows.Media.MediaProperties.MediaEncodingProfile]::CreateMp4([Windows.Media.MediaProperties.VideoEncodingQuality]::HD1080p)
  $p.Video.Width = $w; $p.Video.Height = $h; $p.Video.FrameRate.Numerator = $n; $p.Video.FrameRate.Denominator = $d
  $p.Video.Bitrate = [uint32][math]::Min(20e6, [math]::Max(1.5e6, $w * $h * ($n / $d) * 0.13))
  if (-not $info.Audio -or -not $info.Audio.SampleRate) { $p.Audio = $null }
  $dst = Wait-Op ($dir.CreateFileAsync([IO.Path]::GetFileName($Out), [Windows.Storage.CreationCollisionOption]::ReplaceExisting)) ([Windows.Storage.StorageFile])
  $tr = New-Object Windows.Media.Transcoding.MediaTranscoder
  $tr.HardwareAccelerationEnabled = $true
  $prep = Wait-Op ($tr.PrepareFileTranscodeAsync($src, $dst, $p)) ([Windows.Media.Transcoding.PrepareTranscodeResult])
  if (-not $prep.CanTranscode) { "erro $($prep.FailureReason)"; exit 1 }
  $pg = [OzzyProgress]::new()
  $task = $acP.MakeGenericMethod([double]).Invoke($null, @($prep.TranscodeAsync(), $pg))
  while (-not $task.Wait(250)) { 'p ' + [math]::Floor($pg.Value) }
  'ok'
} catch { $e = $_.Exception; while ($e.InnerException) { $e = $e.InnerException }; 'erro 0x{0:X8}' -f $e.HResult; exit 1 }
