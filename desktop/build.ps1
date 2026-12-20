# Builds the Brothers Nation Windows installer (desktop\dist\Brothers-Nation-Setup.exe).
# It reuses the Electron tools already downloaded for Nova Bot in C:\Users\<you>\nova-bot-build.
$ErrorActionPreference = 'Stop'
$here  = $PSScriptRoot
$work  = Join-Path $env:USERPROFILE 'nova-bot-build'
$mods  = Join-Path $work 'app\node_modules'
$env:Path = (Join-Path $work 'tools\node') + ';' + $env:Path
$env:ELECTRON_CACHE         = Join-Path $work '.cache\electron'
$env:ELECTRON_BUILDER_CACHE = Join-Path $work '.cache\electron-builder'
$env:CSC_IDENTITY_AUTO_DISCOVERY = 'false'   # no code-signing certificate (those cost money)

Copy-Item (Join-Path $here '..\site\icons\icon-512.png') (Join-Path $here 'icon.png') -Force
if (Test-Path (Join-Path $here 'dist')) { Remove-Item (Join-Path $here 'dist') -Recurse -Force }   # previous build output only

node (Join-Path $mods 'electron-builder\cli.js') --projectDir $here --win nsis --x64 --publish never "-c.electronDist=$(Join-Path $mods 'electron\dist')"
if ($LASTEXITCODE) { throw 'electron-builder failed.' }
Get-ChildItem (Join-Path $here 'dist') -Filter '*.exe' | ForEach-Object { "Installer ready: $($_.FullName)  ($([math]::Round($_.Length/1MB)) MB)" }
