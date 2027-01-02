package main

import (
	"archive/zip"
	"bytes"
	"crypto/sha512"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"net/url"
	"os"
	"path"
	"path/filepath"
	"strings"
	"testing"
)

const bslProps = "# BSL\r\nprofile.comment=설명\r\nprofile.LOW=SHADOW !AO shadowMapResolution=1024\r\nprofile.MEDIUM=profile.LOW AO shadowMapResolution=2048 \\\r\n  LIGHT_SHAFT:2 !program.composite3\r\n  profile.HIGH = profile.MEDIUM shadowMapResolution=3072 FXAA\r\nsliders=AO shadowMapResolution\r\n"

func bslZip() []byte {
	var b bytes.Buffer
	z := zip.NewWriter(&b)
	w, _ := z.Create("shaders/shaders.properties")
	w.Write([]byte(bslProps))
	z.Close()
	return b.Bytes()
}

// noShaders: BSL 주소만 고장 난 경우
var noShaders bool

const fabricJSON = `{"id":"fabric-loader-0.20.1-26.4.1","inheritsFrom":"26.4.1","mainClass":"net.fabricmc.loader.impl.launch.knot.KnotClient","arguments":{"jvm":["-DFabricMcEmu= net.minecraft.client.main.Main "]},"libraries":[{"name":"org.ow2.asm:asm:9.10.1","url":"https://maven.fabricmc.net/"},{"name":"net.fabricmc:fabric-loader:0.20.1","url":"https://maven.fabricmc.net/"}]}`

var fabricReply string

func fake(t *testing.T, badHash bool) {
	noShaders, fabricReply = false, fabricJSON
	mux := http.NewServeMux()
	srv := httptest.NewServer(mux)
	real, meta := pins, fabricMeta
	t.Cleanup(func() { srv.Close(); pins, fabricMeta = real, meta })
	fabricMeta = srv.URL
	mux.HandleFunc("/v2/versions/loader/26.4.1/0.20.1/profile/json", func(w http.ResponseWriter, r *http.Request) {
		if r.UserAgent() != userAgent {
			w.WriteHeader(400)
			return
		}
		fmt.Fprint(w, fabricReply)
	})
	serve := func(name string, data []byte, shader bool) pin {
		sum := sha512.Sum512(data)
		h := hex.EncodeToString(sum[:])
		if badHash {
			h = strings.Repeat("0", 128)
		}
		mux.HandleFunc("/file/"+name, func(w http.ResponseWriter, r *http.Request) {
			if shader && noShaders {
				w.WriteHeader(404)
				return
			}
			w.Write(data)
		})
		return pin{name, name, srv.URL + "/file/" + name, h}
	}
	pins.voice = serve("voicechat-fabric-new.jar", []byte("jar-content"), false)
	pins.fabricAPI = serve("fabric-api-new.jar", []byte("api"), false)
	pins.sodium = serve("sodium-fabric-0.9.3+mc26.4.1.jar", []byte("sodium"), true)
	pins.iris = serve("iris-fabric-1.12.3+mc26.4.1.jar", []byte("iris"), true)
	pins.bsl = serve("BSL_v10.1.8.zip", bslZip(), true)
}

const launcher = `{"profiles":{"abc":{"name":"내 프로필 <1>","type":"custom","unknownField":123456789012345678}},"settings":{"keepLauncherOpen":true},"version":3}`

func setup(t *testing.T) (string, string) {
	app := t.TempDir()
	mc := filepath.Join(app, ".minecraft")
	os.MkdirAll(mc, 0o755)
	os.WriteFile(filepath.Join(mc, "launcher_profiles.json"), []byte(launcher), 0o644)
	os.WriteFile(filepath.Join(mc, "options.txt"), []byte("version:4000\r\nlang:en_us\r\nfov:0.5\r\n"), 0o644)
	return app, mc
}
func quiet(int, string) {}

func TestInstallTwiceThenRemove(t *testing.T) {
	fake(t, false)
	app, mc := setup(t)
	game := filepath.Join(app, folderName)
	for i := 0; i < 2; i++ {
		if _, err := install(app, "", quiet); err != nil {
			t.Fatal(err)
		}
	}
	jars, _ := filepath.Glob(filepath.Join(game, "mods", "*"))
	if names(filepath.Join(game, "mods")) != "fabric-api-new.jar "+hanbokName+" "+guideName+" "+handyName+" voicechat-fabric-new.jar" {
		t.Fatalf("mods: %v", jars)
	}
	var top struct {
		Profiles map[string]map[string]any `json:"profiles"`
		Settings map[string]any            `json:"settings"`
	}
	raw, _ := os.ReadFile(filepath.Join(mc, "launcher_profiles.json"))
	if err := json.Unmarshal(raw, &top); err != nil {
		t.Fatal(err)
	}
	if len(top.Profiles) != 2 || top.Profiles[profileKey]["gameDir"] != game || top.Settings["keepLauncherOpen"] != true {
		t.Fatalf("profiles: %s", raw)
	}
	if !strings.Contains(string(raw), "123456789012345678") || !strings.Contains(string(raw), "내 프로필 <1>") {
		t.Fatal("기존 프로필이 바뀜")
	}
	v, _ := os.ReadFile(filepath.Join(mc, "versions", versionID, versionID+".json"))
	if !strings.Contains(string(v), `"id": "`+versionID+`"`) || !strings.Contains(string(v), `"-DFabricMcEmu= net.minecraft.client.main.Main "`) {
		t.Fatalf("version: %s", v)
	}
	if o, _ := os.ReadFile(filepath.Join(game, "options.txt")); !strings.HasPrefix(string(o), "lang:ko_kr\n") {
		t.Fatalf("options: %q", o)
	}
	os.MkdirAll(filepath.Join(game, "screenshots"), 0o755)
	if err := remove(app, quiet); err != nil {
		t.Fatal(err)
	}
	raw, _ = os.ReadFile(filepath.Join(mc, "launcher_profiles.json"))
	if strings.Contains(string(raw), profileKey) || !strings.Contains(string(raw), `"abc"`) {
		t.Fatalf("remove: %s", raw)
	}
	if _, err := os.Stat(filepath.Join(game, "screenshots")); err != nil {
		t.Fatal("스크린샷 폴더가 지워짐")
	}
	if _, err := os.Stat(filepath.Join(game, "mods")); err == nil {
		t.Fatal("mods가 남음")
	}
}

func TestFailuresLeaveNothing(t *testing.T) {
	fake(t, true)
	app, mc := setup(t)
	if _, err := install(app, "HIGH", quiet); err == nil {
		t.Fatal("해시가 다른데 설치됨")
	}
	if raw, _ := os.ReadFile(filepath.Join(mc, "launcher_profiles.json")); string(raw) != launcher {
		t.Fatal("실패했는데 런처 파일이 바뀜")
	}
	if _, err := os.Stat(filepath.Join(app, folderName)); err == nil {
		t.Fatal("실패했는데 폴더가 생김")
	}
	if _, err := install(t.TempDir(), "", quiet); err == nil || !strings.Contains(err.Error(), "찾지 못했어요") {
		t.Fatalf("런처 없음: %v", err)
	}
}

// 옮겨 적다가 빠뜨리거나 다른 파일을 적지 않았는지
func TestPins(t *testing.T) {
	for _, p := range []pin{pins.voice, pins.fabricAPI, pins.sodium, pins.iris, pins.bsl} {
		u, err := url.Parse(p.url)
		if err != nil || !strings.HasPrefix(p.url, "https://cdn.modrinth.com/data/") || path.Base(u.Path) != p.name {
			t.Errorf("%s: 주소와 파일 이름이 다름 %s", p.name, p.url)
		}
		if b, err := hex.DecodeString(p.sha512); err != nil || len(b) != sha512.Size || strings.ToLower(p.sha512) != p.sha512 {
			t.Errorf("%s: 해시가 이상함", p.name)
		}
		if !strings.Contains(p.name, "26.4") && p != pins.bsl {
			t.Errorf("%s: 게임 버전이 다름", p.name)
		}
	}
}

func TestFabricFromElsewhere(t *testing.T) {
	fake(t, false)
	for _, r := range [][2]string{{"asm:9.10.1\",\"url\":\"https://maven.fabricmc.net/", "asm:9.10.1\",\"url\":\"https://evil.example/"}, {"fabric-loader:0.20.1", "fabric-loader:0.20.2"}, {`"inheritsFrom":"26.4.1"`, `"inheritsFrom":"26.3"`}} {
		fabricReply = strings.Replace(fabricJSON, r[0], r[1], 1)
		if fabricReply == fabricJSON {
			t.Fatal("시험이 잘못됨", r[0])
		}
		app, _ := setup(t)
		if _, err := install(app, "", quiet); err == nil {
			t.Errorf("%s: 설치됨", r[1])
		}
		if _, err := os.Stat(filepath.Join(app, folderName)); err == nil {
			t.Error("실패했는데 폴더가 생김")
		}
	}
}

func read(t *testing.T, parts ...string) string {
	b, err := os.ReadFile(filepath.Join(parts...))
	if err != nil {
		t.Fatal(err)
	}
	return string(b)
}
func names(dir string) string {
	l, _ := filepath.Glob(filepath.Join(dir, "*"))
	for i := range l {
		l[i] = filepath.Base(l[i])
	}
	return strings.Join(l, " ")
}

func TestShaders(t *testing.T) {
	fake(t, false)
	app, _ := setup(t)
	game := filepath.Join(app, folderName)
	os.MkdirAll(filepath.Join(game, "mods"), 0o755)
	for _, n := range []string{"sodium-fabric-0.9.4+mc26.4.1.jar", "iris-fabric-1.11.7+mc26.4.1.jar", "other.jar"} { // 직접 넣어 둔 옛 파일과 다른 모드
		os.WriteFile(filepath.Join(game, "mods", n), nil, 0o644)
	}
	if warn, err := install(app, "HIGH", quiet); warn != nil || err != nil {
		t.Fatal(warn, err)
	}
	if n := names(filepath.Join(game, "mods")); n != "fabric-api-new.jar "+hanbokName+" iris-fabric-1.12.3+mc26.4.1.jar other.jar sodium-fabric-0.9.3+mc26.4.1.jar "+guideName+" "+handyName+" voicechat-fabric-new.jar" {
		t.Fatal(n)
	}
	if s := read(t, game, "shaderpacks", "BSL_v10.1.8.zip.txt"); s != "AO=true\nFXAA=true\nLIGHT_SHAFT=2\nSHADOW=true\nshadowMapResolution=3072\n" {
		t.Fatalf("%q", s)
	}
	conf := filepath.Join(game, "config", "iris.properties")
	if s := read(t, conf); s != "shaderPack=BSL_v10.1.8.zip\nenableShaders=true\n" {
		t.Fatalf("%q", s)
	}
	// 게임에서 바꾼 품질과 다른 설정은 다시 설치해도 남고, 꺼 둔 쉐이더는 다시 켜짐
	os.WriteFile(filepath.Join(game, "shaderpacks", "BSL_v10.1.8.zip.txt"), []byte("AO=false\n"), 0o644)
	os.WriteFile(conf, []byte("#comment\r\nshaderPack=BSL_v10.1.7.zip\r\nenableShaders=false\r\nmaxShadowRenderDistance=12\r\n"), 0o644)
	if warn, err := install(app, "MEDIUM", quiet); warn != nil || err != nil {
		t.Fatal(warn, err)
	}
	if s := read(t, game, "shaderpacks", "BSL_v10.1.8.zip.txt"); s != "AO=false\n" {
		t.Fatalf("%q", s)
	}
	if s := read(t, conf); s != "#comment\nmaxShadowRenderDistance=12\nshaderPack=BSL_v10.1.8.zip\nenableShaders=true\n" {
		t.Fatalf("%q", s)
	}
	// 다른 쉐이더팩을 쓰고 있으면 바꾸지 않음
	os.WriteFile(conf, []byte("shaderPack=Mine.zip\n"), 0o644)
	os.WriteFile(filepath.Join(game, "shaderpacks", "Mine.zip"), nil, 0o644)
	install(app, "HIGH", quiet)
	if s := read(t, conf); s != "shaderPack=Mine.zip\n" {
		t.Fatalf("%q", s)
	}
	if err := remove(app, quiet); err != nil {
		t.Fatal(err)
	}
	if n := names(filepath.Join(game, "shaderpacks")); n != "Mine.zip" {
		t.Fatal(n)
	}
	if _, err := os.Stat(conf); err == nil {
		t.Fatal("iris 설정이 남음")
	}
}

func TestShaderFailureKeepsVoice(t *testing.T) {
	fake(t, false)
	noShaders = true
	app, mc := setup(t)
	warn, err := install(app, "HIGH", quiet)
	if err != nil || warn == nil {
		t.Fatal(warn, err)
	}
	if n := names(filepath.Join(app, folderName, "mods")); n != "fabric-api-new.jar "+hanbokName+" "+guideName+" "+handyName+" voicechat-fabric-new.jar" {
		t.Fatal(n)
	}
	if !strings.Contains(read(t, mc, "launcher_profiles.json"), profileKey) {
		t.Fatal("프로필이 없음")
	}
}

func TestPackOptions(t *testing.T) {
	if o, err := packOptions(bslZip(), "MEDIUM"); err != nil || string(o) != "AO=true\nLIGHT_SHAFT=2\nSHADOW=true\nshadowMapResolution=2048\n" {
		t.Fatalf("%q %v", o, err)
	}
	if o, err := packOptions(bslZip(), "없음"); err != nil || o != nil { // 이름이 바뀌었으면 BSL 기본값으로
		t.Fatalf("%q %v", o, err)
	}
	if _, err := packOptions([]byte("<html>"), "HIGH"); err == nil {
		t.Fatal("zip이 아닌데 통과함")
	}
}

func TestSameJudgementAsWebsite(t *testing.T) {
	var want map[string]int
	if err := json.Unmarshal([]byte(read(t, "testdata", "gpus.json")), &want); err != nil || len(want) < 50 {
		t.Fatal(err, len(want))
	}
	for n, tier := range want {
		if got := gpuTier(n); got != tier {
			t.Errorf("%s: 설치기 %d, 홈페이지 %d", n, got, tier)
		}
	}
}

func TestJudge(t *testing.T) {
	for _, c := range []struct {
		s    specs
		tier int
		gpu  string
	}{
		{specs{[]string{"Intel(R) UHD Graphics 630", "NVIDIA GeForce RTX 3060"}, 16, 12, 3686400}, 3, "NVIDIA GeForce RTX 3060"},
		{specs{[]string{"Parsec Virtual Display Adapter", "NVIDIA GeForce GTX 1060 6GB"}, 16, 12, 2073600}, 2, "NVIDIA GeForce GTX 1060 6GB"},
		{specs{[]string{"NVIDIA GeForce RTX 3060"}, 16, 12, 8294400}, 2, "NVIDIA GeForce RTX 3060"},
		{specs{[]string{"NVIDIA GeForce GTX 1060 6GB"}, 16, 12, 8294400}, 1, "NVIDIA GeForce GTX 1060 6GB"},
		{specs{[]string{"NVIDIA GeForce RTX 3060"}, 4, 12, 2073600}, 0, "NVIDIA GeForce RTX 3060"},
		{specs{[]string{"NVIDIA GeForce RTX 3060"}, 6, 12, 2073600}, 1, "NVIDIA GeForce RTX 3060"},
		{specs{[]string{"NVIDIA GeForce RTX 3060"}, 16, 2, 2073600}, 0, "NVIDIA GeForce RTX 3060"},
		{specs{[]string{"Intel(R) Iris(R) Xe Graphics"}, 8, 8, 2073600}, 1, "Intel Iris Xe Graphics"},
		{specs{nil, 0, 0, 0}, -1, "확인하지 못함"},
	} {
		if v := judge(c.s); v.tier != c.tier || v.gpu != c.gpu {
			t.Errorf("%+v → %+v", c.s, v)
		}
	}
}

// 26.3용으로 설치한 사람이 다시 설치하는 경우
func TestUpgradeFrom263(t *testing.T) {
	fake(t, false)
	app, mc := setup(t)
	game := filepath.Join(app, folderName)
	os.MkdirAll(filepath.Join(game, "mods"), 0o755)
	os.MkdirAll(filepath.Join(mc, "versions", versionName+"26.3"), 0o755)
	os.MkdirAll(filepath.Join(mc, "versions", "26.3"), 0o755)
	for _, n := range []string{"sodium-fabric-0.9.3+mc26.3.jar", "iris-fabric-1.12.3+mc26.3.jar", "voicechat-fabric-2.6.20+26.3.jar", "other.jar"} {
		os.WriteFile(filepath.Join(game, "mods", n), nil, 0o644)
	}
	if _, err := install(app, "", quiet); err != nil {
		t.Fatal(err)
	}
	if n := names(filepath.Join(game, "mods")); n != "fabric-api-new.jar "+hanbokName+" other.jar "+guideName+" "+handyName+" voicechat-fabric-new.jar" {
		t.Fatal(n)
	}
	if n := names(filepath.Join(mc, "versions")); n != "26.3 "+versionID {
		t.Fatal(n)
	}
	if err := remove(app, quiet); err != nil {
		t.Fatal(err)
	}
	if n := names(filepath.Join(mc, "versions")); n != "26.3" {
		t.Fatal(n)
	}
}

// 실제 배포처에서 받아 보는 시험. REAL_INSTALL에 빈 폴더를 주었을 때만 돕니다.
func TestReal(t *testing.T) {
	app := os.Getenv("REAL_INSTALL")
	if app == "" {
		t.Skip()
	}
	os.MkdirAll(filepath.Join(app, ".minecraft"), 0o755)
	os.WriteFile(filepath.Join(app, ".minecraft", "launcher_profiles.json"), []byte(launcher), 0o644)
	if warn, err := install(app, "HIGH", quiet); warn != nil || err != nil {
		t.Fatal(warn, err)
	}
}

// 손으로 넣은 예전 한복 파일은 이름이 달라도 지우고, 남의 모드와 설정은 그대로 둡니다.
func TestOldHanbokFiles(t *testing.T) {
	fake(t, false)
	app, _ := setup(t)
	game := filepath.Join(app, folderName)
	mods := filepath.Join(game, "mods")
	os.MkdirAll(filepath.Join(mods, "hanbok-folder.jar"), 0o755)
	os.MkdirAll(filepath.Join(game, "config"), 0o755)
	jar := func(name, id string) {
		var b bytes.Buffer
		z := zip.NewWriter(&b)
		w, _ := z.Create("fabric.mod.json")
		fmt.Fprintf(w, `{"schemaVersion":1,"id":%q,"version":"1.0.1"}`, id)
		z.Close()
		os.WriteFile(filepath.Join(mods, name), b.Bytes(), 0o644)
	}
	for _, n := range []string{"hanbok-1.0.0.jar", "hanbok-1.0.1 (1).jar", "hanbok-1.0.1.jar.old", "내 한복.jar", hanbokName} {
		jar(n, "hanbok")
	}
	for _, n := range []string{"vacation-guide-1.0.0.jar", "vacation-guide-1.0.0 (1).jar", "vacation-guide-1.0.0.jar.old"} {
		jar(n, "vacation_guide")
	}
	jar("hanbok-addon.jar", "someone_else")
	os.WriteFile(filepath.Join(mods, "hanbok-broken.jar"), []byte("zip이 아님"), 0o644)
	os.WriteFile(filepath.Join(game, "options.txt"), []byte("key_key.hanbok.open:key.keyboard.j\n"), 0o644)
	os.WriteFile(filepath.Join(game, "config", "other.json"), []byte("{}"), 0o644)
	for i := 0; i < 2; i++ {
		if _, err := install(app, "", quiet); err != nil {
			t.Fatal(err)
		}
		if n := names(mods); n != "fabric-api-new.jar "+hanbokName+" hanbok-addon.jar hanbok-broken.jar hanbok-folder.jar "+guideName+" "+handyName+" voicechat-fabric-new.jar" {
			t.Fatal(n)
		}
	}
	if read(t, mods, hanbokName) != string(hanbokJar) || read(t, mods, guideName) != string(guideJar) || read(t, mods, handyName) != string(handyJar) {
		t.Fatal("파일 내용이 다름")
	}
	if !strings.Contains(read(t, game, "options.txt"), "key_key.hanbok.open:key.keyboard.j") || read(t, game, "config", "other.json") != "{}" {
		t.Fatal("설정이 바뀜")
	}
}

// exe 안의 파일이 이름과 같은 모드, 같은 버전인지
func TestOurJars(t *testing.T) {
	for _, m := range ours {
		p := filepath.Join(t.TempDir(), m.file.name)
		os.WriteFile(p, m.file.data, 0o644)
		z, err := zip.OpenReader(p)
		if err != nil {
			t.Fatal(err)
		}
		f, _ := z.Open("fabric.mod.json")
		var v struct{ ID, Version string }
		json.NewDecoder(f).Decode(&v)
		z.Close()
		if v.ID != m.id || !strings.HasSuffix(m.file.name, "-"+v.Version+".jar") {
			t.Errorf("%s: %+v", m.file.name, v)
		}
	}
}
