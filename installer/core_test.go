package main

import (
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

func fake(t *testing.T, badHash bool) {
	jar := []byte("jar-content")
	mux := http.NewServeMux()
	srv := httptest.NewServer(mux)
	t.Cleanup(srv.Close)
	sum := sha512.Sum512(jar)
	h := hex.EncodeToString(sum[:])
	if badHash {
		h = strings.Repeat("0", 128)
	}
	mux.HandleFunc("/v2/versions/loader/26.3", func(w http.ResponseWriter, r *http.Request) {
		fmt.Fprint(w, `[{"loader":{"version":"9.9-beta","stable":false}},{"loader":{"version":"0.20.1","stable":true}}]`)
	})
	mux.HandleFunc("/v2/versions/loader/26.3/0.20.1/profile/json", func(w http.ResponseWriter, r *http.Request) {
		fmt.Fprint(w, `{"id":"fabric-loader-0.20.1-26.3","inheritsFrom":"26.3","mainClass":"net.fabricmc.loader.impl.launch.knot.KnotClient","arguments":{"jvm":["-DFabricMcEmu= net.minecraft.client.main.Main "]},"libraries":[]}`)
	})
	mux.HandleFunc("/v2/project/simple-voice-chat/version", func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Query().Get("game_versions") != `["26.3"]` || r.URL.Query().Get("loaders") != `["fabric"]` || r.UserAgent() != userAgent {
			w.WriteHeader(400)
			return
		}
		f := func(n string) string {
			return fmt.Sprintf(`[{"url":"%s/jar","filename":"%s","primary":true,"hashes":{"sha512":"%s"}}]`, srv.URL, n, h)
		}
		fmt.Fprintf(w, `[{"version_type":"beta","date_published":"2026-12-12T00:00:00Z","files":%s},{"version_type":"release","date_published":"2026-10-01T00:00:00Z","files":%s},{"version_type":"release","date_published":"2026-11-20T00:00:00Z","files":%s}]`,
			f("voicechat-fabric-beta.jar"), f("voicechat-fabric-old.jar"), f("voicechat-fabric-new.jar"))
	})
	mux.HandleFunc("/jar", func(w http.ResponseWriter, r *http.Request) { w.Write(jar) })
	fabricMeta, modrinthAPI = srv.URL, srv.URL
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
		if err := install(app, quiet); err != nil {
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
	if o, _ := os.ReadFile(filepath.Join(game, "options.txt")); string(o) != "lang:en_us\n" {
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
	if err := install(app, quiet); err == nil {
		t.Fatal("해시가 다른데 설치됨")
	}
	if raw, _ := os.ReadFile(filepath.Join(mc, "launcher_profiles.json")); string(raw) != launcher {
		t.Fatal("실패했는데 런처 파일이 바뀜")
	}
	if _, err := os.Stat(filepath.Join(app, folderName)); err == nil {
		t.Fatal("실패했는데 폴더가 생김")
	}
	if err := install(t.TempDir(), quiet); err == nil || !strings.Contains(err.Error(), "찾지 못했어요") {
		t.Fatalf("런처 없음: %v", err)
	}
}

func TestBadFilenameStaysInside(t *testing.T) {
	if n := (modFile{Filename: `..\..\evil.jar`}).name(); n != "evil.jar" {
		t.Fatal(n)
	}
}
