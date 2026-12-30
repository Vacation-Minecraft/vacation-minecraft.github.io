// 설치 과정: Fabric 프로필과 Simple Voice Chat 모드, 고르면 BSL 쉐이더까지 별도 폴더에 준비합니다.
package main

import (
	"bytes"
	"crypto/sha512"
	_ "embed"
	"encoding/base64"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"os"
	"path/filepath"
	"strings"
	"time"
)

const (
	gameVersion = "26.4.1"
	profileKey  = "vacation-minecraft-voice"
	profileName = "Vacation Minecraft (음성채팅)"
	versionID   = versionName + gameVersion
	versionName = "vacation-minecraft-voice-"
	folderName  = ".vacation-minecraft" // %APPDATA% 아래의 전용 게임 폴더
	voiceMod    = "simple-voice-chat"
	userAgent   = "Vacation-Minecraft/voice-installer/1.3 (https://vacation-minecraft.github.io)"
)

// 테스트에서만 바꿔 쓰는 주소
var (
	fabricMeta  = "https://meta.fabricmc.net"
	modrinthAPI = "https://api.modrinth.com"
	modrinthCDN = "https://cdn.modrinth.com/"
)

//go:embed icon.png
var iconPNG []byte

var client = &http.Client{Timeout: 3 * time.Minute}

// userError는 화면에 그대로 보여 줄 안내입니다.
type userError struct{ msg string }

func (e userError) Error() string { return e.msg }

type step func(percent int, text string)

func get(u string) ([]byte, error) {
	var last error
	for try := 0; try < 3; try++ {
		if try > 0 {
			time.Sleep(time.Duration(try) * 800 * time.Millisecond)
		}
		body, retry, err := getOnce(u)
		if err == nil {
			return body, nil
		}
		last = err
		if !retry {
			break
		}
	}
	return nil, last
}

func getOnce(u string) (body []byte, retry bool, err error) {
	req, err := http.NewRequest("GET", u, nil)
	if err != nil {
		return nil, false, err
	}
	req.Header.Set("User-Agent", userAgent)
	res, err := client.Do(req)
	if err != nil {
		return nil, true, err
	}
	defer res.Body.Close()
	if res.StatusCode != 200 {
		return nil, res.StatusCode >= 500 || res.StatusCode == 429, fmt.Errorf("%s: %s", u, res.Status)
	}
	body, err = io.ReadAll(io.LimitReader(res.Body, 200<<20))
	return body, true, err
}

// launcherFiles는 설치된 런처의 프로필 파일을 찾습니다(일반판과 Microsoft Store판).
func launcherFiles(mc string) []string {
	var out []string
	for _, n := range []string{"launcher_profiles.json", "launcher_profiles_microsoft_store.json"} {
		p := filepath.Join(mc, n)
		if st, err := os.Stat(p); err == nil && !st.IsDir() {
			out = append(out, p)
		}
	}
	return out
}

// install의 shader가 비어 있으면 음성채팅만, "HIGH"나 "MEDIUM"이면 그 품질의 BSL 쉐이더도 설치합니다.
// 쉐이더만 실패하면 음성채팅은 끝까지 설치하고 shaderErr로 알려 줍니다.
func install(appData, shader string, report step) (shaderErr, err error) {
	mc, game := filepath.Join(appData, ".minecraft"), filepath.Join(appData, folderName)

	report(5, "마인크래프트를 찾고 있어요")
	files := launcherFiles(mc)
	if len(files) == 0 {
		return nil, userError{"마인크래프트 자바판을 찾지 못했어요.\n공식 런처를 설치해 한 번 실행한 뒤 다시 눌러 주세요."}
	}

	report(15, "모드를 실행할 Fabric 정보를 받고 있어요")
	profile, err := fabricProfile()
	if err != nil {
		return nil, fmt.Errorf("Fabric 정보를 받지 못했어요: %w", err)
	}

	report(25, "음성채팅 모드를 찾고 있어요")
	voice, err := latest(voiceMod, "fabric", ".jar")
	if err != nil {
		return nil, err
	}
	report(35, "음성채팅 모드를 내려받고 있어요")
	jar, err := fetchFile(voice.File)
	if err != nil {
		return nil, err
	}
	var shaders *shaderSet
	if shader != "" {
		shaders, shaderErr = fetchShaders(shader, report)
	}

	// 여기부터 파일을 씁니다. 필요한 것을 모두 받은 뒤라 중간에 끊겨도 반쪽 설치가 남지 않습니다.
	report(80, "파일을 넣고 있어요")
	mods := filepath.Join(game, "mods")
	if err := os.MkdirAll(mods, 0o755); err != nil {
		return nil, err
	}
	if err := replaceMod(mods, "voicechat-*.jar", download{voice.File.name(), jar}); err != nil {
		return nil, err
	}
	if shaders != nil {
		if err := shaders.write(game); err != nil {
			return nil, err
		}
	} else if err := dropOldShaderMods(mods); err != nil {
		return nil, err
	}
	if err := seedOptions(mc, game); err != nil {
		return nil, err
	}
	if err := writeKorean(game); err != nil {
		return nil, err
	}
	vdir := filepath.Join(mc, "versions", versionID)
	if err := os.MkdirAll(vdir, 0o755); err != nil {
		return nil, err
	}
	if err := writeFile(filepath.Join(vdir, versionID+".json"), profile); err != nil {
		return nil, err
	}

	report(92, "런처에 프로필을 추가하고 있어요")
	now := time.Now().UTC().Format("2006-01-02T15:04:05.000Z")
	entry := map[string]any{
		"name": profileName, "type": "custom", "created": now, "lastUsed": now,
		"icon":          "data:image/png;base64," + base64.StdEncoding.EncodeToString(iconPNG),
		"lastVersionId": versionID, "gameDir": game,
	}
	for _, f := range files {
		if err := editProfiles(f, func(p map[string]json.RawMessage) error {
			raw, err := encode(entry, "")
			p[profileKey] = raw
			return err
		}); err != nil {
			return nil, fmt.Errorf("런처 프로필을 추가하지 못했어요: %w", err)
		}
	}
	if err := dropVersions(mc, versionID); err != nil {
		return nil, err
	}
	report(100, "다 됐어요")
	return shaderErr, nil
}

// dropVersions는 이 설치기가 만든 버전 폴더 중 keep만 남기고 지웁니다. 서버 버전이 바뀌면 옛 폴더가 남기 때문입니다.
func dropVersions(mc, keep string) error {
	old, _ := filepath.Glob(filepath.Join(mc, "versions", versionName+"*"))
	for _, p := range old {
		if filepath.Base(p) != keep {
			if err := os.RemoveAll(p); err != nil {
				return err
			}
		}
	}
	return nil
}

func remove(appData string, report step) error {
	mc, game := filepath.Join(appData, ".minecraft"), filepath.Join(appData, folderName)
	report(20, "프로필을 지우고 있어요")
	for _, f := range launcherFiles(mc) {
		if err := editProfiles(f, func(p map[string]json.RawMessage) error { delete(p, profileKey); return nil }); err != nil {
			return err
		}
	}
	report(60, "모드를 지우고 있어요")
	if err := removeShaders(game); err != nil {
		return err
	}
	if err := dropVersions(mc, ""); err != nil {
		return err
	}
	for _, p := range []string{filepath.Join(game, "mods"), filepath.Join(game, ".fabric"), filepath.Join(game, "config", "voicechat"), filepath.Join(game, "resourcepacks", koreanPack)} {
		if err := os.RemoveAll(p); err != nil {
			return err
		}
	}
	// 스크린샷 같은 개인 파일은 남깁니다. 폴더가 비었을 때만 지워집니다.
	os.Remove(filepath.Join(game, "config"))
	os.Remove(filepath.Join(game, "resourcepacks"))
	os.Remove(game)
	report(100, "지웠어요")
	return nil
}

/* ---------- Fabric ---------- */

func fabricProfile() ([]byte, error) {
	raw, err := get(fabricMeta + "/v2/versions/loader/" + gameVersion)
	if err != nil {
		return nil, err
	}
	var list []struct {
		Loader struct {
			Version string `json:"version"`
			Stable  bool   `json:"stable"`
		} `json:"loader"`
	}
	if err := json.Unmarshal(raw, &list); err != nil {
		return nil, err
	}
	for _, l := range list {
		if !l.Loader.Stable {
			continue
		}
		raw, err := get(fabricMeta + "/v2/versions/loader/" + gameVersion + "/" + url.PathEscape(l.Loader.Version) + "/profile/json")
		if err != nil {
			return nil, err
		}
		var p map[string]json.RawMessage
		if err := json.Unmarshal(raw, &p); err != nil {
			return nil, err
		}
		if string(p["inheritsFrom"]) != `"`+gameVersion+`"` || p["mainClass"] == nil {
			return nil, errors.New("예상과 다른 응답")
		}
		// 유저가 따로 깐 Fabric과 겹치지 않도록 이름을 바꿉니다.
		p["id"] = json.RawMessage(`"` + versionID + `"`)
		return encode(p, "  ")
	}
	return nil, errors.New("안정 버전이 없음")
}

/* ---------- Modrinth ---------- */

type modFile struct {
	URL      string `json:"url"`
	Filename string `json:"filename"`
	Primary  bool   `json:"primary"`
	Hashes   struct {
		SHA512 string `json:"sha512"`
	} `json:"hashes"`
}

func (m modFile) name() string { return filepath.Base(strings.ReplaceAll(m.Filename, `\`, "/")) }

// pick은 여러 파일 중 대표 파일을 고르고 이름과 해시가 정상인지 봅니다.
func (v *release) pick(ext string) error {
	if len(v.Files) == 0 {
		return errors.New("파일이 없음")
	}
	v.File = v.Files[0]
	for _, c := range v.Files {
		if c.Primary {
			v.File = c
		}
	}
	if !strings.HasSuffix(v.File.name(), ext) || len(v.File.Hashes.SHA512) != 128 || !strings.HasPrefix(v.File.URL, modrinthCDN) {
		return errors.New("예상과 다른 파일")
	}
	return nil
}

type release struct {
	Type         string    `json:"version_type"`
	Date         time.Time `json:"date_published"`
	Files        []modFile `json:"files"`
	Dependencies []struct {
		Project string `json:"project_id"`
		Version string `json:"version_id"`
		Type    string `json:"dependency_type"`
	} `json:"dependencies"`
	File modFile `json:"-"`
}

var titles = map[string]string{voiceMod: "음성채팅 모드", "iris": "쉐이더 모드(Iris)", "sodium": "쉐이더 모드(Sodium)", "bsl-shaders": "BSL 쉐이더"}

// latest는 서버 버전에 맞는 파일 중 정식판을 먼저, 그 안에서 최신을 고릅니다.
func latest(project, loader, ext string) (release, error) {
	q := url.Values{"game_versions": {`["` + gameVersion + `"]`}, "loaders": {`["` + loader + `"]`}}
	raw, err := get(modrinthAPI + "/v2/project/" + project + "/version?" + q.Encode())
	if err != nil {
		return release{}, fmt.Errorf("%s 정보를 받지 못했어요: %w", titles[project], err)
	}
	var list []release
	if err := json.Unmarshal(raw, &list); err != nil {
		return release{}, err
	}
	best := -1
	for i, v := range list {
		if len(v.Files) == 0 {
			continue
		}
		if best < 0 || (v.Type == "release") != (list[best].Type == "release") && v.Type == "release" ||
			(v.Type == "release") == (list[best].Type == "release") && v.Date.After(list[best].Date) {
			best = i
		}
	}
	if best < 0 {
		return release{}, userError{"마인크래프트 " + gameVersion + "용 " + titles[project] + " 파일을 찾지 못했어요.\n서버 운영자에게 알려 주세요."}
	}
	v := list[best]
	err = v.pick(ext)
	return v, err
}

// fetchFile은 파일을 받고, Modrinth가 알려 준 원본과 같은지 확인합니다.
func fetchFile(f modFile) ([]byte, error) {
	data, err := get(f.URL)
	if err != nil {
		return nil, fmt.Errorf("%s 파일을 내려받지 못했어요: %w", f.name(), err)
	}
	if sum := sha512.Sum512(data); !strings.EqualFold(hex.EncodeToString(sum[:]), f.Hashes.SHA512) {
		return nil, userError{"내려받은 파일이 원본과 달라 설치를 멈췄어요.\n잠시 뒤 다시 눌러 주세요."}
	}
	return data, nil
}

// replaceMod는 새 모드를 넣고, 같은 모드의 옛 버전을 지웁니다.
func replaceMod(mods, pattern string, f download) error {
	old, _ := filepath.Glob(filepath.Join(mods, pattern))
	if err := writeFile(filepath.Join(mods, f.name), f.data); err != nil {
		return err
	}
	for _, p := range old {
		if filepath.Base(p) != f.name {
			if err := os.Remove(p); err != nil {
				return err
			}
		}
	}
	return nil
}

/* ---------- 파일 ---------- */

// editProfiles는 런처 파일에서 profiles만 고치고 나머지는 그대로 둡니다.
func editProfiles(path string, edit func(map[string]json.RawMessage) error) error {
	raw, err := os.ReadFile(path)
	if err != nil {
		return err
	}
	top := map[string]json.RawMessage{}
	if err := json.Unmarshal(bytes.TrimPrefix(raw, []byte("\xef\xbb\xbf")), &top); err != nil {
		return userError{"런처 설정 파일을 읽지 못했어요.\n마인크래프트 런처를 한 번 실행했다가 닫고 다시 눌러 주세요."}
	}
	profiles := map[string]json.RawMessage{}
	if p, ok := top["profiles"]; ok && string(p) != "null" {
		if err := json.Unmarshal(p, &profiles); err != nil {
			return err
		}
	}
	if err := edit(profiles); err != nil {
		return err
	}
	if top["profiles"], err = encode(profiles, ""); err != nil {
		return err
	}
	out, err := encode(top, "  ")
	if err != nil {
		return err
	}
	backup := path + ".vacation-backup"
	if _, err := os.Stat(backup); errors.Is(err, os.ErrNotExist) {
		if err := os.WriteFile(backup, raw, 0o644); err != nil {
			return err
		}
	}
	return writeFile(path, out)
}

func encode(v any, indent string) ([]byte, error) {
	var b bytes.Buffer
	e := json.NewEncoder(&b)
	e.SetEscapeHTML(false)
	e.SetIndent("", indent)
	err := e.Encode(v)
	return bytes.TrimSpace(b.Bytes()), err
}

// writeFile은 임시 파일에 다 쓴 뒤 바꿔 넣어, 중간에 꺼져도 원래 파일이 망가지지 않게 합니다.
func writeFile(path string, data []byte) error {
	tmp := path + ".tmp"
	if err := os.WriteFile(tmp, data, 0o644); err != nil {
		return err
	}
	if err := os.Rename(tmp, path); err != nil {
		os.Remove(tmp)
		return err
	}
	return nil
}

// seedOptions는 새 게임 폴더에 쓰던 언어만 옮깁니다. 이미 설정이 있으면 건드리지 않습니다.
func seedOptions(mc, game string) error {
	dst := filepath.Join(game, "options.txt")
	if _, err := os.Stat(dst); err == nil {
		return nil
	}
	lang := "lang:ko_kr"
	if raw, err := os.ReadFile(filepath.Join(mc, "options.txt")); err == nil {
		for _, l := range strings.Split(string(raw), "\n") {
			if l = strings.TrimSpace(l); strings.HasPrefix(l, "lang:") {
				lang = l
			}
		}
	}
	return os.WriteFile(dst, []byte(lang+"\n"), 0o644)
}
