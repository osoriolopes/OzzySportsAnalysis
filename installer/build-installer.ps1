# Gera OzzySportsAnalysis-Setup-<versão>.exe
# Motor: Electron oficial (conferido por SHA-256). Instalador: IExpress (já vem no Windows).
# Pasta "vendor" com: electron-v45.2.1-win32-x64.zip, SHASUMS256.txt (oficiais do Electron) e rcedit-x64.exe.
# Procurada em: -Vendor, variável de ambiente OZZY_VENDOR, pasta "vendor" do projeto.
param(
  [string]$Vendor = '',
  [string]$OutDir = '',
  [string]$Stage = '',
  [switch]$StageOnly
)
$ErrorActionPreference = 'Stop'
if (-not $Vendor) { $Vendor = @($env:OZZY_VENDOR, (Join-Path (Split-Path $PSScriptRoot -Parent) 'vendor')) | Where-Object { $_ -and (Test-Path (Join-Path $_ 'electron-v45.2.1-win32-x64.zip')) } | Select-Object -First 1 }
if (-not $Vendor) { throw 'Pasta vendor não encontrada. Coloque electron-v45.2.1-win32-x64.zip e SHASUMS256.txt (github.com/electron/electron/releases) e rcedit-x64.exe (github.com/electron/rcedit/releases) na pasta "vendor" do projeto, ou informe -Vendor.' }
$root    = Split-Path $PSScriptRoot -Parent
$elDir   = Join-Path $root 'electron'
$appDir  = Join-Path $root 'app'
$Version = (Get-Content (Join-Path $elDir 'package.json') -Raw | ConvertFrom-Json).version
if (-not $OutDir) { $OutDir = Join-Path $root 'dist' }
$stage   = if ($Stage) { $Stage } else { Join-Path $env:SystemDrive 'ozbuild' }   # caminho curto: o IExpress falha com caminhos longos
$prog    = Join-Path $stage 'OzzySportsAnalysis'
$zipEl   = Join-Path $Vendor 'electron-v45.2.1-win32-x64.zip'

# 1) motor
$want = ((Select-String (Join-Path $Vendor 'SHASUMS256.txt') -Pattern 'electron-v45.2.1-win32-x64.zip$').Line -split '\s+')[0]
if ((Get-FileHash $zipEl -Algorithm SHA256).Hash.ToLower() -ne $want.ToLower()) { throw 'O pacote do Electron não confere com o SHA-256 oficial' }
if (Test-Path $stage) { Remove-Item $stage -Recurse -Force }
New-Item -ItemType Directory -Force $prog | Out-Null
Expand-Archive $zipEl -DestinationPath $prog -Force
Rename-Item (Join-Path $prog 'electron.exe') 'OzzySportsAnalysis.exe'
Remove-Item (Join-Path $prog 'resources\default_app.asar') -ErrorAction SilentlyContinue
Get-ChildItem (Join-Path $prog 'locales') | Where-Object { $_.Name -notin 'pt-BR.pak', 'en-US.pak' } | Remove-Item

# 2) o programa
$res = Join-Path $prog 'resources\app'
New-Item -ItemType Directory -Force $res | Out-Null
foreach ($f in 'package.json', 'main.js', 'preload.js', 'datastore.js', 'streams.js', 'convert.js', 'convert.ps1', 'selftest-media.js', 'ozzy.ico') { Copy-Item (Join-Path $elDir $f) $res }
Copy-Item $appDir (Join-Path $res 'app') -Recurse
foreach ($must in 'app\index.html', 'app\assets\pix-qr.png', 'app\js\app.js', 'main.js', 'datastore.js', 'streams.js', 'convert.js', 'convert.ps1', 'preload.js') { if (-not (Test-Path (Join-Path $res $must))) { throw "Falta $must" } }

# 3) nome, ícone e versão do executável
& (Join-Path $Vendor 'rcedit-x64.exe') (Join-Path $prog 'OzzySportsAnalysis.exe') --set-icon (Join-Path $elDir 'ozzy.ico') `
  --set-version-string FileDescription 'OzzySportsAnalysis' --set-version-string ProductName 'OzzySportsAnalysis' --set-version-string CompanyName 'OzzySportsAnalysis' `
  --set-version-string InternalName 'OzzySportsAnalysis' --set-version-string OriginalFilename 'OzzySportsAnalysis.exe' --set-version-string LegalCopyright 'OzzySportsAnalysis' `
  --set-file-version "$Version.0" --set-product-version $Version
if ($LASTEXITCODE) { throw 'rcedit falhou' }
if ($StageOnly) { Write-Output "Programa montado em $prog"; return }

# 4) instalador
$pkg = Join-Path $stage 'src'; New-Item -ItemType Directory -Force $pkg | Out-Null
foreach ($f in 'install.cmd', 'install.ps1', 'uninstall.ps1') { Copy-Item (Join-Path $PSScriptRoot $f) $pkg }
foreach ($f in 'install.ps1', 'uninstall.ps1') {
  $p = Join-Path $pkg $f
  $txt = [IO.File]::ReadAllText($p) -replace "(?m)^\`$ver\s*=\s*'[^']*'", "`$ver   = '$Version'"
  [IO.File]::WriteAllText($p, $txt, (New-Object Text.UTF8Encoding $true))
}
Copy-Item (Join-Path $pkg 'uninstall.ps1') $prog
Compress-Archive -Path (Join-Path $prog '*') -DestinationPath (Join-Path $pkg 'app.zip') -CompressionLevel Optimal
$all = @('install.cmd', 'install.ps1', 'uninstall.ps1', 'app.zip')
$lines = @(
  '[Version]', 'Class=IEXPRESS', 'SEDVersion=3', '[Options]', 'PackagePurpose=InstallApp', 'ShowInstallProgramWindow=1', 'HideExtractAnimation=0',
  'UseLongFileName=1', 'InsideCompressed=0', 'CAB_FixedSize=0', 'CAB_ResvCodeSigning=0', 'RebootMode=N',
  'InstallPrompt=%InstallPrompt%', 'DisplayLicense=%DisplayLicense%', 'FinishMessage=%FinishMessage%', 'TargetName=%TargetName%',
  'FriendlyName=%FriendlyName%', 'AppLaunched=%AppLaunched%', 'PostInstallCmd=%PostInstallCmd%', 'AdminQuietInstCmd=%AdminQuietInstCmd%',
  'UserQuietInstCmd=%UserQuietInstCmd%', 'SourceFiles=SourceFiles', '[Strings]', 'InstallPrompt=', 'DisplayLicense=', 'FinishMessage=',
  "TargetName=$stage\OzzySportsAnalysis-Setup.exe", 'FriendlyName=Instalador OzzySportsAnalysis', 'AppLaunched=cmd /c install.cmd', 'PostInstallCmd=<None>',
  'AdminQuietInstCmd=', 'UserQuietInstCmd=')
for ($i = 0; $i -lt $all.Count; $i++) { $lines += "FILE$i=`"$($all[$i])`"" }
$lines += '[SourceFiles]', "SourceFiles0=$pkg\", '[SourceFiles0]'
for ($i = 0; $i -lt $all.Count; $i++) { $lines += "%FILE$i%=" }
$sed = Join-Path $stage 'OzzySportsAnalysis.sed'
[IO.File]::WriteAllText($sed, (($lines -join "`r`n") + "`r`n"), [Text.Encoding]::ASCII)
$p = Start-Process "$env:WINDIR\System32\iexpress.exe" -ArgumentList '/N', '/Q', $sed -Wait -PassThru -WindowStyle Hidden
if (-not (Test-Path "$stage\OzzySportsAnalysis-Setup.exe")) { throw "IExpress falhou (código $($p.ExitCode))" }
# ícone do instalador
& (Join-Path $Vendor 'rcedit-x64.exe') "$stage\OzzySportsAnalysis-Setup.exe" --set-icon (Join-Path $elDir 'ozzy.ico') | Out-Null
New-Item -ItemType Directory -Force $OutDir | Out-Null
$out = Join-Path $OutDir "OzzySportsAnalysis-Setup-$Version.exe"
Copy-Item "$stage\OzzySportsAnalysis-Setup.exe" $out -Force
Get-Item $out
