# 시험용 Windows(GitHub Actions)에서만 씁니다. 꾸러미를 설치해 실행하고, 파일이 실제 AppData에 들어갔는지 봅니다.
param([Parameter(Mandatory)][string]$Exe, [switch]$Virtualized)
$ErrorActionPreference = "Stop"
if (-not $env:GITHUB_ACTIONS) { throw "GitHub Actions에서만 실행하세요. 마인크래프트 폴더를 바꿉니다." }
$tag = if ($Virtualized) { "virt" } else { "real" }
$cn = "CN=VacationStoreTest"
$msix = Join-Path $env:RUNNER_TEMP "$tag.msix"
& "$PSScriptRoot\pack.ps1" -Exe $Exe -Name "Vacation.StoreTest.$tag" -Publisher $cn -PublisherDisplay "Test" -Display "Store Test $tag" -Version "1.8.0.0" -Out $msix -Alias "vacation-$tag.exe" -Virtualized:$Virtualized
$cert = New-SelfSignedCertificate -Type Custom -Subject $cn -KeyUsage DigitalSignature -CertStoreLocation Cert:\CurrentUser\My -TextExtension @("2.5.29.37={text}1.3.6.1.5.5.7.3.3", "2.5.29.19={text}")
$cer = Join-Path $env:RUNNER_TEMP "$tag.cer"
Export-Certificate -Cert $cert -FilePath $cer | Out-Null
Import-Certificate -FilePath $cer -CertStoreLocation Cert:\LocalMachine\TrustedPeople | Out-Null
$st = Get-ChildItem "${env:ProgramFiles(x86)}\Windows Kits\10\bin\10.*\x64\signtool.exe" | Select-Object -Last 1
& $st.FullName sign /fd SHA256 /sha1 $cert.Thumbprint $msix
if ($LASTEXITCODE) { throw "signtool failed" }

$mc = "$env:APPDATA\.minecraft"; $game = "$env:APPDATA\.vacation-minecraft"
Remove-Item -Recurse -Force $mc, $game -ErrorAction SilentlyContinue
New-Item -ItemType Directory $mc | Out-Null
[IO.File]::WriteAllText("$mc\launcher_profiles.json", '{"profiles":{},"version":3}')
Import-Module Appx -UseWindowsPowerShell -WarningAction SilentlyContinue
Add-AppxPackage -Path $msix
$p = Start-Process "$env:LOCALAPPDATA\Microsoft\WindowsApps\vacation-$tag.exe" -PassThru -Wait
"[$tag] exit code: $($p.ExitCode)"
$mods = @(Get-ChildItem "$game\mods\*.jar" -ErrorAction SilentlyContinue)
$version = Test-Path "$mc\versions\vacation-minecraft-voice-*\*.json"
$profile = (Get-Content -Raw "$mc\launcher_profiles.json") -match "vacation-minecraft-voice"
"[$tag] outside the package: mods=$($mods.Count) version=$version profile=$profile"
$mods | ForEach-Object { "  $($_.Name)" }
$ok = $p.ExitCode -eq 0 -and $mods.Count -eq 5 -and $version -and $profile
"[$tag] RESULT: $(if ($ok) { 'INSTALLED FOR THE GAME' } else { 'NOT VISIBLE TO THE GAME' })"
if (-not $Virtualized -and -not $ok) { exit 1 }
