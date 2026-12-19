# This test runs only in an ephemeral hosted runner and never starts Live or a user session.
$ErrorActionPreference = 'Stop'
if ($env:GITHUB_ACTIONS -ne 'true' -or $env:RUNNER_ENVIRONMENT -ne 'github-hosted' -or $env:RUNNER_OS -ne 'Windows') {
    throw 'Requires a GitHub-hosted Windows runner.'
}
$version = (Get-Content -Raw package.json | ConvertFrom-Json).version
$prior = Join-Path $env:RUNNER_TEMP 'airpilot-test\installers\AirPilot-Setup-2.0.0.exe'
$current = (Resolve-Path "release\AirPilot-Setup-$version.exe").Path
$install = Join-Path $env:LOCALAPPDATA 'Programs\airpilot'
$exe = Join-Path $install 'AirPilot.exe'
$profileDir = Join-Path $env:APPDATA 'AirPilot'
if ((Test-Path $install) -or (Test-Path $profileDir)) { throw 'A clean test profile is required.' }
if ((Get-FileHash -LiteralPath $prior -Algorithm SHA256).Hash -ne '33f7a53ca6cbb7738d316b1096216f9f8b70a184924c4c6eea09acbecd4a979c') { throw 'Prior installer mismatch.' }
function Invoke-AirPilotSetup([string]$File, [string[]]$Options) {
    $p = Start-Process -FilePath $File -ArgumentList $Options -WindowStyle Hidden -Wait -PassThru
    if ($p.ExitCode -ne 0) { throw "Installer returned $($p.ExitCode)" }
}
Invoke-AirPilotSetup -File $prior -Options @('/S', "/D=$install")
if ((Get-Item -LiteralPath $exe).VersionInfo.ProductVersion -notlike '2.0.0*') { throw 'Initial installation failed.' }
$null = New-Item -ItemType Directory -Path $profileDir -Force
$fixture = Join-Path $profileDir 'live-config.json'
'{"effort":"medium"}' | Set-Content -LiteralPath $fixture -Encoding ascii
$before = (Get-FileHash -LiteralPath $fixture).Hash
Invoke-AirPilotSetup -File $current -Options @('/S','--updated')
if ((Get-Item -LiteralPath $exe).VersionInfo.ProductVersion -notlike "$version*") { throw 'Upgrade failed.' }
if ((Get-FileHash -LiteralPath $fixture).Hash -ne $before) { throw 'Test preference was changed.' }
if ((Get-FileHash "$install\resources\app.asar").Hash -ne (Get-FileHash "release\win-unpacked\resources\app.asar").Hash) { throw 'Application payload mismatch.' }
Write-Host "Installed 2.0.0 and upgraded to $version in an isolated profile. Test data preserved."
Write-Host "Authenticode status: $((Get-AuthenticodeSignature -FilePath $current).Status)"
