param([switch]$Silent)
# Instalador do OzzySportsAnalysis (por usuário, sem administrador). Os dados ficam em %APPDATA%\OzzySportsAnalysis
# e nunca são mexidos pela instalação. A versão nova é testada (abre escondida, com dados vazios) antes de substituir a atual.
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Windows.Forms
$ver   = '0.0.0'   # o gerador do instalador grava aqui a versão
$name  = 'OzzySportsAnalysis'
$dir   = Join-Path $env:LOCALAPPDATA "Programs\$name"
$new   = Join-Path $env:LOCALAPPDATA "Programs\$name-novo"
$bak   = Join-Path $env:LOCALAPPDATA "Programs\$name-anterior"
$title = "Instalador $name"
function Say($msg, $buttons = 'OK', $icon = 'Information') { if ($Silent) { return 'OK' }; return [System.Windows.Forms.MessageBox]::Show($msg, $title, $buttons, $icon).ToString() }
function Log($m) { try { Add-Content -LiteralPath (Join-Path $env:TEMP 'ozzysportsanalysis-instalador.log') -Value ((Get-Date -Format 'yyyy-MM-dd HH:mm:ss') + ' ' + $m) -Encoding UTF8 } catch {} }

if ((Say "Instalar o $name $ver em:`n$dir`n`nSerão criados atalhos na Área de Trabalho e no Menu Iniciar.`nSuas partidas e configurações são mantidas." 'OKCancel') -ne 'OK') { exit 1 }
$swapped = $false
try {
  if (-not [Environment]::Is64BitOperatingSystem) { throw "O $name precisa do Windows 10 ou 11 de 64 bits." }
  Log "instalando $ver"
  if (Test-Path -LiteralPath $new) { Remove-Item -LiteralPath $new -Recurse -Force }
  Expand-Archive -LiteralPath (Join-Path $PSScriptRoot 'app.zip') -DestinationPath $new -Force
  foreach ($f in "$name.exe", 'resources\app\main.js', 'resources\app\preload.js', 'resources\app\datastore.js', 'resources\app\streams.js', 'resources\app\convert.js', 'resources\app\convert.ps1', 'resources\app\app\index.html', 'resources\app\app\assets\pix-qr.png') {
    if (-not (Test-Path -LiteralPath (Join-Path $new $f))) { throw "O pacote do instalador está incompleto (falta $f). Baixe o instalador de novo." }
  }
  # teste de abertura
  $chk = Join-Path $env:TEMP ("ozzy-check-" + [guid]::NewGuid().ToString('N') + '.txt')
  $p = Start-Process -FilePath (Join-Path $new "$name.exe") -ArgumentList "--ozzy-check=`"$chk`"" -PassThru -WindowStyle Hidden
  if (-not $p.WaitForExit(90000)) { try { $p.Kill() } catch {}; throw 'A versão nova não terminou o teste de abertura a tempo. Nada foi alterado.' }
  $res = if (Test-Path -LiteralPath $chk) { (Get-Content -LiteralPath $chk -Raw).Trim() } else { 'sem resposta' }
  Remove-Item -LiteralPath $chk -Force -ErrorAction SilentlyContinue
  Log "teste: $res"
  if ($res -notlike "ok $ver*") { throw "A versão nova não passou no teste de abertura ($res). A versão instalada continua como estava." }

  # o programa aberto NÃO é encerrado à força (poderia haver captura ou gravação em andamento):
  # o usuário fecha (o programa termina de salvar sozinho) e a instalação continua
  $aberto = { @(Get-Process -Name $name -ErrorAction SilentlyContinue | Where-Object { $_.Path -and $_.Path.StartsWith($dir, [StringComparison]::OrdinalIgnoreCase) }) }
  if ((& $aberto).Count -and $Silent) {
    $limite = (Get-Date).AddMinutes(2)
    while ((& $aberto).Count -and (Get-Date) -lt $limite) { Start-Sleep -Seconds 2 }
    if ((& $aberto).Count) { throw "O $name continua aberto. Feche o programa e rode a atualização de novo. Nada foi alterado." }
  }
  while ((& $aberto).Count) {
    $r = [System.Windows.Forms.MessageBox]::Show("O $name está aberto.`n`nFeche o programa (ele termina de salvar sozinho) e clique em Repetir.`nCancelar interrompe a atualização sem mudar nada.", $title, 'RetryCancel', 'Warning').ToString()
    if ($r -ne 'Retry') { throw 'Atualização cancelada: o programa continuava aberto. Nada foi alterado.' }
    Start-Sleep -Milliseconds 800
  }
  Start-Sleep -Milliseconds 800

  # troca da versão
  if (Test-Path -LiteralPath $bak) { Remove-Item -LiteralPath $bak -Recurse -Force }
  $swapped = $true
  if (Test-Path -LiteralPath $dir) { Move-Item -LiteralPath $dir -Destination $bak -Force }
  Move-Item -LiteralPath $new -Destination $dir -Force
  if (-not (Test-Path -LiteralPath (Join-Path $dir "$name.exe"))) { throw 'Os arquivos novos não ficaram no lugar.' }
  $swapped = $false
  if (Test-Path -LiteralPath $bak) { Remove-Item -LiteralPath $bak -Recurse -Force -ErrorAction SilentlyContinue }

  $exe = Join-Path $dir "$name.exe"
  $uninst = "powershell.exe -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File `"$dir\uninstall.ps1`""
  $sh = New-Object -ComObject WScript.Shell
  $startDir = Join-Path ([Environment]::GetFolderPath('Programs')) $name
  New-Item -ItemType Directory -Force -Path $startDir | Out-Null
  foreach ($lnk in @((Join-Path ([Environment]::GetFolderPath('Desktop')) "$name.lnk"), (Join-Path $startDir "$name.lnk"))) {
    $s = $sh.CreateShortcut($lnk); $s.TargetPath = $exe; $s.IconLocation = "$exe,0"; $s.WorkingDirectory = $dir; $s.Description = 'Análise de vídeo de futebol'; $s.Save()
  }
  $s = $sh.CreateShortcut((Join-Path $startDir "Desinstalar $name.lnk"))
  $s.TargetPath = 'powershell.exe'; $s.Arguments = "-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File `"$dir\uninstall.ps1`""; $s.IconLocation = "$exe,0"; $s.Save()

  $reg = "HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\$name"
  New-Item -Path $reg -Force | Out-Null
  $size = [int]((Get-ChildItem -LiteralPath $dir -File -Recurse | Measure-Object Length -Sum).Sum / 1KB)
  $vals = @{ DisplayName = $name; DisplayVersion = $ver; Publisher = $name; DisplayIcon = "$exe,0"; InstallLocation = $dir; UninstallString = $uninst; QuietUninstallString = "$uninst -Silent" }
  foreach ($k in $vals.Keys) { Set-ItemProperty -Path $reg -Name $k -Value $vals[$k] }
  foreach ($k in 'NoModify', 'NoRepair') { New-ItemProperty -Path $reg -Name $k -Value 1 -PropertyType DWord -Force | Out-Null }
  New-ItemProperty -Path $reg -Name 'EstimatedSize' -Value $size -PropertyType DWord -Force | Out-Null
  Log "instalado $ver"
  if ((Say "$name $ver instalado.`n`nAbrir agora?" 'YesNo') -eq 'Yes') { Start-Process -FilePath $exe -WorkingDirectory $dir }
  exit 0
} catch {
  $msg = $_.Exception.Message
  if ($swapped -and (Test-Path -LiteralPath $bak)) {
    try { if (Test-Path -LiteralPath $dir) { Remove-Item -LiteralPath $dir -Recurse -Force }; Move-Item -LiteralPath $bak -Destination $dir -Force; $msg += "`n`nA versão anterior foi restaurada." }
    catch { $msg += "`n`nA versão anterior está guardada em $bak." }
  }
  if (Test-Path -LiteralPath $new) { Remove-Item -LiteralPath $new -Recurse -Force -ErrorAction SilentlyContinue }
  Log "falhou: $msg"
  Say ("A instalação falhou:`n" + $msg) 'OK' 'Error' | Out-Null
  exit 1
}
