// 여기만 고치면 됩니다.
export const CONFIG = {
  // 배경 테마. themes 폴더 안의 폴더 이름입니다.
  theme: 'hanok',

  // 서버의 마인크래프트 버전. 모드와 쉐이더팩 링크에 씁니다.
  // 바꿀 때는 installer/core.go 의 gameVersion 도 같이 바꾸고 설치기를 다시 만들어야 합니다.
  gameVersion: '26.4.1',

  // 디스코드 초대 링크. 예: 'https://discord.gg/abcd1234'
  // 비워 두면 버튼이 "준비 중"으로 보입니다.
  discordInvite: 'https://discord.gg/5Mu9BDYzZA',

  // 서버를 여는 시각(한국 시간). 그 전에는 상자에 디스코드 초대장과 COMING SOON만 보이고,
  // 시각이 되면 설치기와 설명서가 저절로 나타납니다. 비워 두면 항상 모두 보입니다.
  openAt: '2027-01-02T20:00:00+09:00',

  // 설치기 파일. 비워 두면 버튼이 "준비 중"으로 보입니다.
  installer: 'downloads/VacationMinecraftModeSetup.exe',
  installerSize: '8.9MB',
};
