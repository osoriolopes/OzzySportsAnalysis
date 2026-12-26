param([switch]$Silent)
# Desinstalador do OzzySportsAnalysis. As partidas, equipes e painéis (em %APPDATA%\OzzySportsAnalysis) só são apagados
# se o usuário pedir; sem janela (-Silent) eles ficam.
Add-Type -AssemblyName System.Windows.Forms
$ver   = '0.0.0'
$name  = 'OzzySportsAnalysis'
$dir   = Join-Path $env:LOCALAPPDATA "Programs\$name"
$data  = Join-Path $env:APPDATA $name
$title = "Desinstalar $name"
$wipe  = $false
if (-not $Silent) {
  if ([System.Windows.Forms.MessageBox]::Show("Remover o $name deste PC?`n`nVídeos, PDFs e planilhas que você exportou não são afetados.", $title, 'YesNo', 'Question') -ne 'Yes') { exit 1 }
  if (Test-Path -LiteralPath $data) {
    $r = [System.Windows.Forms.MessageBox]::Show("Apagar também as partidas codificadas, equipes, painéis e playlists?`n`nSim: apagar tudo.`nNão: manter (voltam se você instalar de novo).", $title, 'YesNoCancel', 'Warning')
    if ($r -eq 'Cancel') { exit 1 }
    $wipe = $r -eq 'Yes'
  }
}
# o programa aberto NÃO é encerrado à força (poderia haver captura ou gravação em andamento)
$aberto = { @(Get-Process -Name $name -ErrorAction SilentlyContinue | Where-Object { $_.Path -and $_.Path.StartsWith($dir, [StringComparison]::OrdinalIgnoreCase) }) }
if ((& $aberto).Count -and $Silent) { $limite = (Get-Date).AddMinutes(2); while ((& $aberto).Count -and (Get-Date) -lt $limite) { Start-Sleep -Seconds 2 }; if ((& $aberto).Count) { exit 1 } }
while ((& $aberto).Count) {
  $r = [System.Windows.Forms.MessageBox]::Show("O $name está aberto.`n`nFeche o programa (ele termina de salvar sozinho) e clique em Repetir.`nCancelar interrompe a desinstalação sem mudar nada.", $title, 'RetryCancel', 'Warning').ToString()
  if ($r -ne 'Retry') { exit 1 }
  Start-Sleep -Milliseconds 800
}
Start-Sleep -Milliseconds 800
$startDir = Join-Path ([Environment]::GetFolderPath('Programs')) $name
foreach ($p in @((Join-Path ([Environment]::GetFolderPath('Desktop')) "$name.lnk"), $startDir, (Join-Path $env:LOCALAPPDATA "Programs\$name-anterior"), (Join-Path $env:LOCALAPPDATA "Programs\$name-novo"))) {
  if (Test-Path -LiteralPath $p) { Remove-Item -LiteralPath $p -Recurse -Force -ErrorAction SilentlyContinue }
}
Remove-Item -Path "HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\$name" -Recurse -Force -ErrorAction SilentlyContinue
if ($wipe -and (Test-Path -LiteralPath $data)) { Remove-Item -LiteralPath $data -Recurse -Force -ErrorAction SilentlyContinue }
# o desinstalador está dentro da pasta do programa: a pasta é apagada logo depois que este script termina
Start-Process -FilePath 'cmd.exe' -ArgumentList "/c timeout /t 2 /nobreak >nul & rmdir /s /q `"$dir`"" -WindowStyle Hidden
if (-not $Silent) { [System.Windows.Forms.MessageBox]::Show($(if ($wipe -or -not (Test-Path -LiteralPath $data)) { "$name foi removido." } else { "$name foi removido.`nSuas partidas continuam em $data e voltam se você instalar de novo." }), $title, 'OK', 'Information') | Out-Null }
exit 0
