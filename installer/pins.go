// 설치할 파일의 버전과 해시를 고정합니다. 배포처의 최신판이 바뀌어도 여기 적힌 파일만 설치합니다.
//
// 새 버전으로 바꿀 때: https://api.modrinth.com/v2/version/<버전 id> 에서 url, filename, sha512를 옮겨 적고
// 게임에서 확인한 뒤 설치기를 다시 만듭니다. Sodium은 Iris가 지정한 버전(dependencies)이어야 합니다.
package main

const fabricLoader = "0.20.1"

type pin struct{ title, name, url, sha512 string }

var pins = struct{ voice, fabricAPI, sodium, iris, bsl pin }{
	voice: pin{
		"음성채팅 모드", "voicechat-fabric-2.6.28+26.4.1.jar",
		"https://cdn.modrinth.com/data/9eGKb6K1/versions/yAnufIxa/voicechat-fabric-2.6.28%2B26.4.1.jar",
		"9abed9c7875b636b2d5876b2dd858037364cf55c85f1ef937e23596f582c0aa19f8f8cbe76923b594d52ce447547d79886846451ac4fc3e21ac450389d3ca1ac",
	},
	fabricAPI: pin{
		"Fabric API", "fabric-api-0.170.1+26.4.1.jar",
		"https://cdn.modrinth.com/data/P7dR8mSH/versions/PBs6hru1/fabric-api-0.170.1%2B26.4.1.jar",
		"376b56e67cd1fba6d07580b5fe905e7a8ae9b624aa19ea5014cee05e077c72153f50a03b6c23dc8f3f28069c86418260149201a787eb21a7aed4c07852d0f5f4",
	},
	sodium: pin{
		"쉐이더 모드(Sodium)", "sodium-fabric-0.9.4+mc26.4.jar",
		"https://cdn.modrinth.com/data/AANobbMI/versions/Q5eO2uNw/sodium-fabric-0.9.4%2Bmc26.4.jar",
		"e4dea8840af5397584f0b665b6acc551ce0170e41f47428b11f18755269203c7ab3133d89e171ea28af14dfdad279e328252246e7d1d137315e258df6cb3f391",
	},
	iris: pin{
		"쉐이더 모드(Iris)", "iris-fabric-1.12.5+mc26.4.1.jar",
		"https://cdn.modrinth.com/data/YL57xq9U/versions/nBF8yX1c/iris-fabric-1.12.5%2Bmc26.4.1.jar",
		"3b5e22f800751527dc4aec523b63cee8f227de561f191b639a82fc82439a53e3a6bfc3be9388c811511076c61744489e3c9d273c5c954f4ee3c70c81d5c0e0a2",
	},
	bsl: pin{
		"BSL 쉐이더", "BSL_v10.1.10.zip",
		"https://cdn.modrinth.com/data/Q1vvjJYV/versions/7va59jcf/BSL_v10.1.10.zip",
		"006d309d1283ba95da1f8b6f85f882c8558e33c44f32b625b4e68a0002179b76d99181716d20081239e221f78e66787c395828abc81b0f28080e89895db8b277",
	},
}
