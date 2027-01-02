# 설치기 exe를 Microsoft Store용 MSIX로 묶습니다(Windows, Windows SDK 필요).
# Store에 올리는 파일은 서명하지 않습니다. 심사를 통과하면 Store가 서명합니다.
param(
  [Parameter(Mandatory)][string]$Exe,
  [Parameter(Mandatory)][string]$Name,             # Partner Center: Package/Identity/Name
  [Parameter(Mandatory)][string]$Publisher,        # Partner Center: Package/Identity/Publisher (CN=...)
  [Parameter(Mandatory)][string]$PublisherDisplay,
  [Parameter(Mandatory)][string]$Display,          # 예약한 앱 이름과 같아야 함
  [Parameter(Mandatory)][string]$Version,          # 1.8.0.0 (마지막은 항상 0)
  [Parameter(Mandatory)][string]$Out,
  [string]$Alias = "",                             # 시험용: 명령창에서 부를 이름
  [switch]$Virtualized                             # 시험용: 파일 격리를 끄지 않은 꾸러미
)
$ErrorActionPreference = "Stop"
$dir = Join-Path ([IO.Path]::GetTempPath()) ("msix-" + [guid]::NewGuid())
New-Item -ItemType Directory $dir | Out-Null
Copy-Item $Exe (Join-Path $dir "Setup.exe")
Copy-Item -Recurse (Join-Path $PSScriptRoot "assets") $dir
$x = [IO.File]::ReadAllText((Join-Path $PSScriptRoot "AppxManifest.xml"))
$esc = { param($s) [Security.SecurityElement]::Escape($s) }
$x = $x.Replace("@NAME@", (& $esc $Name)).Replace("@PUBLISHER@", (& $esc $Publisher)).Replace("@VERSION@", $Version)
$x = $x.Replace("@DISPLAY@", (& $esc $Display)).Replace("@PUBLISHER_DISPLAY@", (& $esc $PublisherDisplay))
$ext = ""
if ($Alias) {
  $ext = "<Extensions><uap3:Extension Category=`"windows.appExecutionAlias`" Executable=`"Setup.exe`" EntryPoint=`"Windows.FullTrustApplication`"><uap3:AppExecutionAlias><desktop:ExecutionAlias Alias=`"$Alias`"/></uap3:AppExecutionAlias></uap3:Extension></Extensions>"
}
$x = $x.Replace("<!-- @ALIAS@ -->", $ext)
if ($Virtualized) {
  $x = $x -replace "\s*<desktop6:FileSystemWriteVirtualization>.*", "" -replace "\s*<rescap:Capability Name=`"unvirtualizedResources`"/>", ""
}
[IO.File]::WriteAllText((Join-Path $dir "AppxManifest.xml"), $x)
$sdk = Get-ChildItem "${env:ProgramFiles(x86)}\Windows Kits\10\bin\10.*\x64\makeappx.exe" | Sort-Object { [version]$_.Directory.Parent.Name } | Select-Object -Last 1
& $sdk.FullName pack /o /d $dir /p $Out
if ($LASTEXITCODE) { throw "makeappx failed" }
Remove-Item -Recurse -Force $dir
