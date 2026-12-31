#!/bin/sh
# Linux에서 Windows용 exe를 만듭니다. 필요: go, cpp, binutils-mingw-w64-x86-64
set -e
cd "$(dirname "$0")"
x86_64-w64-mingw32-windres --preprocessor=cpp --codepage=65001 -O coff -o app_windows_amd64.syso app.rc
go vet . && go test .
GOOS=windows GOARCH=amd64 CGO_ENABLED=0 go build -buildvcs=false -trimpath -ldflags "-s -w -H windowsgui $EXTRA" -o "${1:-../downloads/VacationMinecraftVoiceSetup.exe}" .
