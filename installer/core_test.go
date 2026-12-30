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
	"os"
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

func fake(t *testing.T, badHash bool) {
	noShaders = false
	jar := []byte("jar-content")
	mux := http.NewServeMux()
	srv := httptest.NewServer(mux)
	t.Cleanup(srv.Close)
	sum := sha512.Sum512(jar)
	h := hex.EncodeToString(sum[:])
	if badHash {
		h = strings.Repeat("0", 128)
	}
	mux.HandleFunc("/v2/versions/loader/26.4.1", func(w http.ResponseWriter, r *http.Request) {
		fmt.Fprint(w, `[{"loader":{"version":"9.9-beta","stable":false}},{"loader":{"version":"0.20.1","stable":true}}]`)
	})
	mux.HandleFunc("/v2/versions/loader/26.4.1/0.20.1/profile/json", func(w http.ResponseWriter, r *http.Request) {
		fmt.Fprint(w, `{"id":"fabric-loader-0.20.1-26.4.1","inheritsFrom":"26.4.1","mainClass":"net.fabricmc.loader.impl.launch.knot.KnotClient","arguments":{"jvm":["-DFabricMcEmu= net.minecraft.client.main.Main "]},"libraries":[]}`)
	})
	mux.HandleFunc("/v2/project/simple-voice-chat/version", func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Query().Get("game_versions") != `["26.4.1"]` || r.URL.Query().Get("loaders") != `["fabric"]` || r.UserAgent() != userAgent {
			w.WriteHeader(400)
			return
		}
		f := func(n string) string {
			return fmt.Sprintf(`[{"url":"%s/jar","filename":"%s","primary":true,"hashes":{"sha512":"%s"}}]`, srv.URL, n, h)
		}
		fmt.Fprintf(w, `[{"version_type":"beta","date_published":"2026-12-12T00:00:00Z","files":%s},{"version_type":"release","date_published":"2026-10-01T00:00:00Z","files":%s},{"version_type":"release","date_published":"2026-11-20T00:00:00Z","files":%s}]`,
			f("voicechat-fabric-beta.jar"), f("voicechat-fabric-old.jar"), f("voicechat-fabric-new.jar"))
	})
	one := func(name string, data []byte, extra string) string {
		sum := sha512.Sum512(data)
		mux.HandleFunc("/file/"+name, func(w http.ResponseWriter, r *http.Request) { w.Write(data) })
		return fmt.Sprintf(`{"version_type":"release","date_published":"2026-12-05T00:00:00Z","files":[{"url":"%s/file/%s","filename":"%s","primary":true,"hashes":{"sha512":"%s"}}]%s}`, srv.URL, name, name, hex.EncodeToString(sum[:]), extra)
	}
	reply := func(path, loader, body string) {
		mux.HandleFunc(path, func(w http.ResponseWriter, r *http.Request) {
			if loader != "" && r.URL.Query().Get("loaders") != `["`+loader+`"]` || noShaders {
				w.WriteHeader(404)
				return
			}
			fmt.Fprint(w, body)
		})
	}
	// Iris가 0.9.3을 지정하면 최신인 0.9.4가 있어도 0.9.3을 받아야 함
	reply("/v2/project/iris/version", "fabric", "["+one("iris-fabric-1.12.3+mc26.4.1.jar", []byte("iris"), `,"dependencies":[{"project_id":"AANobbMI","version_id":"tFcTKXDx","dependency_type":"required"}]`)+"]")
	reply("/v2/version/tFcTKXDx", "", one("sodium-fabric-0.9.3+mc26.4.1.jar", []byte("sodium"), ""))
	reply("/v2/project/sodium/version", "fabric", "["+one("sodium-fabric-0.9.4+mc26.4.1.jar", []byte("sodium4"), "")+"]")
	reply("/v2/project/bsl-shaders/version", "iris", "["+one("BSL_v10.1.8.zip", bslZip(), "")+"]")
	mux.HandleFunc("/jar", func(w http.ResponseWriter, r *http.Request) { w.Write(jar) })
	fabricMeta, modrinthAPI, modrinthCDN = srv.URL, srv.URL, srv.URL+"/"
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
	if len(jars) != 1 || filepath.Base(jars[0]) != "voicechat-fabric-new.jar" {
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

func TestBadFilenameStaysInside(t *testing.T) {
	if n := (modFile{Filename: `..\..\evil.jar`}).name(); n != "evil.jar" {
		t.Fatal(n)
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
	if n := names(filepath.Join(game, "mods")); n != "iris-fabric-1.12.3+mc26.4.1.jar other.jar sodium-fabric-0.9.3+mc26.4.1.jar voicechat-fabric-new.jar" {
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
	if n := names(filepath.Join(app, folderName, "mods")); n != "voicechat-fabric-new.jar" {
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
	if n := names(filepath.Join(game, "mods")); n != "other.jar voicechat-fabric-new.jar" {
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
