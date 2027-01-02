# Vacation Minecraft

친구들이 함께하는 마인크래프트 서버의 안내 페이지입니다. 상자 안에서 설치기(음성채팅, 한복, 사용법 모드와 BSL 쉐이더)와 디스코드 초대장을 받을 수 있습니다.

**https://vacation-minecraft.github.io** (상자로 바로 가기: 주소 뒤에 `#chest`)

지금 테마는 한옥마을입니다. 눈을 뜨면 한복 입은 빨간 양이 있고, 한옥거리를 따라가면 상자가 나옵니다.

## 고칠 곳

`js/config.js`

- `discordInvite`: 디스코드 초대 링크. 비워 두면 버튼이 "초대장 준비 중"으로 보입니다.
- `openAt`: 서버를 여는 시각(한국 시간). 그 전에는 상자에 디스코드 초대장과 COMING SOON만 보이고, 시각이 되면 설치기와 설명서가 저절로 나타납니다. 비워 두면 항상 모두 보입니다.
- `theme`: 배경 테마. `themes` 폴더 안의 폴더 이름입니다.

`main` 브랜치에 올리면 잠시 뒤 페이지에 반영됩니다.

## 테마 바꾸기

상자, 버튼, 설명서는 모든 테마가 함께 쓰고, 배경과 연출만 `themes/<이름>`에 있습니다.

1. `themes/<새 이름>/scene.js`를 만듭니다. 내보낼 것은 `text`(화면에 나오는 말)와 `play`(장면을 만드는 함수) 두 가지입니다. `themes/hanok/scene.js` 맨 위에 설명이 있습니다.
2. 같은 폴더에 `fallback.webp`(3D를 못 쓰는 PC에 보일 그림)와 `og.jpg`(링크를 공유할 때 보일 그림, 1200x630)를 넣습니다.
3. `js/config.js`의 `theme`과 `index.html`의 `og:image` 주소를 새 이름으로 바꿉니다.

설치기와 런처 프로필 이름은 테마와 상관없이 `Vacation Minecraft`라서 다시 설치할 필요가 없습니다.

## 내 PC에서 보기

`index.html`을 더블클릭하면 3D가 나오지 않습니다. 이 폴더에서 `python -m http.server`를 실행하고 `http://localhost:8000`을 여세요.

## 설치기가 하는 일

먼저 그래픽카드, 메모리, CPU를 읽어 마인크래프트와 BSL 쉐이더를 쓸 수 있는지 알려 줍니다. 읽은 값은 창에만 보이고 어디에도 보내지 않습니다. 판단 기준은 `js/pc.js`와 같아서, 한쪽을 고치면 `installer/specs.go`도 같이 고쳐야 합니다(`installer/testdata/check.mjs`를 돌린 뒤 `go test`).

1. `.minecraft/versions/vacation-minecraft-voice-26.4.1`에 Fabric 실행 정보를 넣습니다.
2. Modrinth에서 Simple Voice Chat과 Fabric API를 받아, 설치기에 적어 둔 SHA-512와 같은지 확인한 뒤 `%APPDATA%\.vacation-minecraft\mods`에 넣습니다. 한복 모드(`installer/hanbok.jar`), 사용법 모드(`installer/guide.jar`), 편의 모드(`installer/handy.jar`)는 서버와 같은 파일이고 exe 안에 들어 있어 그대로 넣습니다. 서버는 이 모드가 있어야 들어올 수 있습니다.
3. 런처에 `Vacation Minecraft (음성채팅)` 프로필을 추가합니다. 런처 설정은 처음 한 번 `.vacation-backup`으로 복사해 둡니다.
4. 게임의 멀티플레이 목록 맨 위에 우리 서버를 넣습니다. 이미 있던 서버는 그대로 둡니다. 주소는 `installer/servers.go`에 있습니다.

음성채팅 모드의 한국어 번역에 빠진 문장은 `installer/ko_kr.json`에 있고, 작은 리소스팩으로 넣어 켜 둡니다. 게임 언어가 영어면 처음 한 번만 이 프로필의 언어를 한국어로 바꿉니다.

BSL 쉐이더를 골랐다면 Modrinth에서 Iris, Sodium, BSL Shaders도 받아 넣고, 사양에 맞는 품질(HIGH 또는 MEDIUM)로 켜 둡니다. BSL은 재배포가 허락되지 않아 저장소나 exe에 넣지 않고, 설치할 때마다 원래 배포처에서 받습니다. 쉐이더를 받지 못해도 음성채팅 설치는 끝까지 합니다.

설치하는 버전은 `installer/pins.go`에 고정되어 있습니다. 배포처에 새 버전이 올라와도 자동으로 바뀌지 않습니다. 서버의 게임 버전이나 모드를 올릴 때는 이 파일의 주소와 해시를 바꾸고 게임에서 확인한 뒤 설치기를 다시 만들어야 합니다.

기존 월드, 설정, 다른 프로필은 바꾸지 않습니다. 관리자 권한도 쓰지 않습니다. DLL은 Windows 시스템 폴더에서만 읽습니다.

서버에도 Simple Voice Chat 모드가 있어야 하고 UDP 24454 포트가 열려 있어야 음성이 됩니다.

다시 만들기(Linux): `installer/build.sh`. 홈페이지의 파일 지문(SHA-256)도 함께 바뀌므로 `index.html`까지 커밋해야 합니다. 같은 소스와 같은 Go 버전(1.27.5)으로 만들면 같은 파일이 나와서, 올려 둔 exe가 소스와 같은지 확인할 수 있습니다.

설치기 파일 이름은 `VacationMinecraftModeSetup.exe`입니다. `VacationMinecraftVoiceSetup.exe`는 예전 주소로 오는 사람을 위한 똑같은 파일이라 지우지 않습니다(`build.sh`가 함께 만듭니다).

## 쓰인 것

- three.js 0.188.0 (MIT, `vendor/three-LICENSE.txt`)
- 설치할 때 받는 것: Fabric Loader, Simple Voice Chat, Iris, Sodium, BSL Shaders (각 배포처의 라이선스를 따름)
- Galmuri11 글꼴 (SIL OFL 1.1, `fonts/Galmuri-LICENSE.txt`)

비공식 팬 페이지이며 Mojang, Microsoft와 관련이 없습니다.
