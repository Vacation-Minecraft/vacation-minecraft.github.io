#!/bin/sh
# Linux에서 Windows용 exe를 만듭니다. 필요: go, cpp, binutils-mingw-w64-x86-64
set -e
cd "$(dirname "$0")"
x86_64-w64-mingw32-windres --preprocessor=cpp --codepage=65001 -O coff -o app_windows_amd64.syso app.rc
go vet . && go test .
GOOS=windows GOARCH=amd64 CGO_ENABLED=0 go build -buildvcs=false -trimpath -ldflags "-s -w -buildid= -H windowsgui $EXTRA" -o "${1:-../downloads/VacationMinecraftVoiceSetup.exe}" .
# 홈페이지에 보이는 파일 지문(SHA-256)도 새 exe에 맞춥니다.
if [ -z "$1" ]; then
  sum=$(sha256sum ../downloads/VacationMinecraftVoiceSetup.exe | cut -c1-64)
  sed -i "s|<code id=\"sha256\">[0-9a-f]*</code>|<code id=\"sha256\">$sum</code>|" ../index.html
fi
