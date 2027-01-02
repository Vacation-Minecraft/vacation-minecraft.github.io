# 시험용 Windows(GitHub Actions)에서만 씁니다. 꾸러미를 설치해 실행하고, 게임이 읽을 실제 폴더에 파일이 들어갔는지 봅니다.
# -Existing: 예전 설치기를 쓴 PC처럼 %APPDATA%\.vacation-minecraft가 이미 있는 경우
param([Parameter(Mandatory)][string]$Exe, [switch]$Existing)
$ErrorActionPreference = "Stop"
if (-not $env:GITHUB_ACTIONS) { throw "GitHub Actions에서만 실행하세요. 마인크래프트 폴더를 바꿉니다." }
$tag = if ($Existing) { "old" } else { "new" }
$mc = "$env:APPDATA\.minecraft"
$old = "$env:APPDATA\.vacation-minecraft"
if ((Test-Path $mc) -or (Test-Path $old)) { throw "이미 마인크래프트 폴더가 있어 멈춥니다." }

$cn = "CN=VacationStoreTest"
$msix = Join-Path $env:RUNNER_TEMP "$tag.msix"
python "$PSScriptRoot\pack.py" --exe $Exe --name "Vacation.StoreTest.$tag" --publisher $cn --publisher-display "Test" --display "Store Test $tag" --version "1.8.0.0" --out $msix --alias "vacation-$tag.exe"
if ($LASTEXITCODE) { throw "pack.py failed" }
$cert = New-SelfSignedCertificate -Type Custom -Subject $cn -KeyUsage DigitalSignature -CertStoreLocation Cert:\CurrentUser\My -TextExtension @("2.5.29.37={text}1.3.6.1.5.5.7.3.3", "2.5.29.19={text}")
$cer = Join-Path $env:RUNNER_TEMP "$tag.cer"
Export-Certificate -Cert $cert -FilePath $cer | Out-Null
Import-Certificate -FilePath $cer -CertStoreLocation Cert:\LocalMachine\TrustedPeople | Out-Null
$st = Get-ChildItem "${env:ProgramFiles(x86)}\Windows Kits\10\bin\10.*\x64\signtool.exe" | Select-Object -Last 1
& $st.FullName sign /fd SHA256 /sha1 $cert.Thumbprint $msix
if ($LASTEXITCODE) { throw "signtool failed" }

New-Item -ItemType Directory $mc | Out-Null
if ($Existing) { New-Item -ItemType Directory $old | Out-Null }
$game = if ($Existing) { $old } else { "$mc\vacation-minecraft" }
[IO.File]::WriteAllText("$mc\launcher_profiles.json", '{"profiles":{},"version":3}')
Import-Module Appx -UseWindowsPowerShell -WarningAction SilentlyContinue
Add-AppxPackage -Path $msix
$p = Start-Process "$env:LOCALAPPDATA\Microsoft\WindowsApps\vacation-$tag.exe" -PassThru -Wait
$mods = @(Get-ChildItem "$game\mods\*.jar" -ErrorAction SilentlyContinue)
$version = Test-Path "$mc\versions\vacation-minecraft-voice-*\*.json"
$dir = (Get-Content -Raw "$mc\launcher_profiles.json" | ConvertFrom-Json).profiles."vacation-minecraft-voice".gameDir
"[$tag] Windows $([Environment]::OSVersion.Version) exit code: $($p.ExitCode)"
"[$tag] outside the package: mods=$($mods.Count) version=$version gameDir=$dir"
$ok = $p.ExitCode -eq 0 -and $mods.Count -eq 5 -and $version -and $dir -eq $game
"[$tag] RESULT: $(if ($ok) { 'INSTALLED FOR THE GAME' } else { 'NOT VISIBLE TO THE GAME' })"
if (-not $ok) { exit 1 }
