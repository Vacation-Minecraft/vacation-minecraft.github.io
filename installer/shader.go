// BSL 쉐이더 설치: Sodium, Iris, BSL을 Modrinth에서 받아 넣고 바로 켜진 상태로 만듭니다.
// BSL은 다시 배포할 수 없는 파일이라 설치기에 넣지 않고, 설치할 때마다 공식 배포처에서 받습니다.
package main

import (
	"archive/zip"
	"bytes"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"os"
	"path/filepath"
	"regexp"
	"sort"
	"strings"
)

const sodiumID = "AANobbMI" // Modrinth의 Sodium 프로젝트

type download struct {
	name string
	data []byte
}
type shaderSet struct {
	mods    []download // sodium, iris
	pack    download   // BSL zip
	options []byte     // 고른 품질. 읽지 못했으면 nil이고 BSL 기본값을 씀
}

// fetchShaders는 필요한 파일을 모두 받기만 하고 디스크에는 쓰지 않습니다.
func fetchShaders(profile string, report step) (*shaderSet, error) {
	report(48, "쉐이더 모드를 찾고 있어요")
	iris, err := latest("iris", "fabric", ".jar")
	if err != nil {
		return nil, err
	}
	// Iris는 맞는 Sodium 버전을 지정해 둡니다. 최신판끼리 짝이 안 맞을 수 있어 지정된 것을 받습니다.
	var sodium release
	for _, d := range iris.Dependencies {
		if d.Project == sodiumID && d.Version != "" && d.Type == "required" {
			if sodium, err = byID(d.Version, ".jar"); err != nil {
				return nil, err
			}
		}
	}
	if sodium.File.URL == "" {
		if sodium, err = latest("sodium", "fabric", ".jar"); err != nil {
			return nil, err
		}
	}
	bsl, err := latest("bsl-shaders", "iris", ".zip")
	if err != nil {
		return nil, err
	}
	set := &shaderSet{}
	for i, f := range []modFile{sodium.File, iris.File, bsl.File} {
		report(54+i*7, []string{"Sodium을 내려받고 있어요", "Iris를 내려받고 있어요", "BSL 쉐이더를 내려받고 있어요"}[i])
		data, err := fetchFile(f)
		if err != nil {
			return nil, err
		}
		if d := (download{f.name(), data}); i < 2 {
			set.mods = append(set.mods, d)
		} else {
			set.pack = d
		}
	}
	set.options, err = packOptions(set.pack.data, profile)
	if err != nil {
		return nil, err
	}
	return set, nil
}

func (s *shaderSet) write(game string) error {
	mods, packs, config := filepath.Join(game, "mods"), filepath.Join(game, "shaderpacks"), filepath.Join(game, "config")
	for _, d := range []string{mods, packs, config} {
		if err := os.MkdirAll(d, 0o755); err != nil {
			return err
		}
	}
	for i, m := range s.mods {
		if err := replaceMod(mods, []string{"sodium-fabric-*.jar", "iris-fabric-*.jar"}[i], m); err != nil {
			return err
		}
	}
	if err := writeFile(filepath.Join(packs, s.pack.name), s.pack.data); err != nil {
		return err
	}
	// 게임에서 직접 바꾼 품질은 그대로 둡니다.
	if txt := filepath.Join(packs, s.pack.name+".txt"); s.options != nil {
		if _, err := os.Stat(txt); errors.Is(err, os.ErrNotExist) {
			if err := writeFile(txt, s.options); err != nil {
				return err
			}
		}
	}
	return selectPack(filepath.Join(config, "iris.properties"), s.pack.name)
}

// selectPack은 게임을 켜면 BSL이 바로 적용되게 합니다. 다른 쉐이더팩을 골라 쓰고 있었다면 그대로 둡니다.
func selectPack(path, name string) error {
	raw, err := os.ReadFile(path)
	if err != nil && !errors.Is(err, os.ErrNotExist) {
		return err
	}
	var out []string
	for _, l := range strings.Split(strings.ReplaceAll(string(raw), "\r\n", "\n"), "\n") {
		k, v, _ := strings.Cut(l, "=")
		switch strings.TrimSpace(k) {
		case "shaderPack":
			if v = strings.TrimSpace(v); v != "" && v != "(internal)" && !strings.HasPrefix(v, "BSL") {
				return nil
			}
		case "enableShaders", "":
		default:
			out = append(out, l)
		}
	}
	out = append(out, "shaderPack="+escapeProperty(name), "enableShaders=true", "")
	return writeFile(path, []byte(strings.Join(out, "\n")))
}

// 자바 properties 형식에서 특별한 뜻이 있는 글자를 풀어 씁니다.
func escapeProperty(s string) string {
	var b strings.Builder
	for _, r := range s {
		switch {
		case strings.ContainsRune(`\:=#! `, r):
			b.WriteString(`\` + string(r))
		case r > 126 && r < 0x10000:
			fmt.Fprintf(&b, `\u%04x`, r)
		default:
			b.WriteRune(r)
		}
	}
	return b.String()
}

// packOptions는 쉐이더팩 안에 적힌 품질 묶음(profile.HIGH 등)을 Iris 설정 파일 내용으로 바꿉니다.
func packOptions(pack []byte, profile string) ([]byte, error) {
	z, err := zip.NewReader(bytes.NewReader(pack), int64(len(pack)))
	if err != nil {
		return nil, userError{"내려받은 쉐이더 파일이 열리지 않아요.\n잠시 뒤 다시 눌러 주세요."}
	}
	for _, f := range z.File {
		if f.Name != "shaders/shaders.properties" {
			continue
		}
		r, err := f.Open()
		if err != nil {
			return nil, err
		}
		raw, err := io.ReadAll(io.LimitReader(r, 4<<20))
		r.Close()
		if err != nil {
			return nil, err
		}
		values := map[string]string{}
		if !readProfile(profiles(string(raw)), profile, values, map[string]bool{}) || len(values) == 0 {
			return nil, nil
		}
		keys := make([]string, 0, len(values))
		for k := range values {
			keys = append(keys, k)
		}
		sort.Strings(keys)
		var b strings.Builder
		for _, k := range keys {
			b.WriteString(k + "=" + values[k] + "\n")
		}
		return []byte(b.String()), nil
	}
	return nil, nil
}

func profiles(text string) map[string][]string {
	text = strings.ReplaceAll(strings.ReplaceAll(text, "\r\n", "\n"), "\\\n", " ")
	out := map[string][]string{}
	for _, l := range strings.Split(text, "\n") {
		k, v, ok := strings.Cut(strings.TrimSpace(l), "=")
		if name, is := strings.CutPrefix(strings.TrimSpace(k), "profile."); ok && is && name != "comment" {
			out[name] = strings.Fields(v)
		}
	}
	return out
}

var optionName = regexp.MustCompile(`^[A-Za-z_][A-Za-z0-9_]*$`)

// readProfile: Iris의 ProfileSet과 같은 규칙. 다른 묶음을 불러온 뒤 자기 값으로 덮어씁니다.
func readProfile(all map[string][]string, name string, out map[string]string, seen map[string]bool) bool {
	list, ok := all[name]
	if !ok || seen[name] {
		return false
	}
	seen[name] = true
	for _, o := range list {
		if strings.HasPrefix(o, "!program.") {
			continue
		}
		if dep, is := strings.CutPrefix(o, "profile."); is {
			if !readProfile(all, dep, out, seen) {
				return false
			}
			continue
		}
		k, v := o, "true"
		if i := strings.IndexAny(o, "=:"); i > 0 {
			k, v = o[:i], o[i+1:]
		} else if strings.HasPrefix(o, "!") {
			k, v = o[1:], "false"
		}
		if !optionName.MatchString(k) || strings.ContainsAny(v, "\\\n") {
			return false
		}
		out[k] = v
	}
	return true
}

// dropOldShaderMods는 서버가 26.3이던 때 넣은 쉐이더 모드를 지웁니다. 남아 있으면 새 버전에서 게임이 켜지지 않습니다.
func dropOldShaderMods(mods string) error {
	for _, n := range []string{"sodium-fabric-*+mc26.3*.jar", "iris-fabric-*+mc26.3*.jar"} {
		old, _ := filepath.Glob(filepath.Join(mods, n))
		for _, p := range old {
			if err := os.Remove(p); err != nil {
				return err
			}
		}
	}
	return nil
}

func removeShaders(game string) error {
	for _, p := range []string{"BSL_*.zip", "BSL_*.zip.txt"} {
		list, _ := filepath.Glob(filepath.Join(game, "shaderpacks", p))
		for _, f := range list {
			if err := os.Remove(f); err != nil {
				return err
			}
		}
	}
	for _, n := range []string{"iris.properties", "iris-excluded.json", "sodium-options.json", "sodium-mixins.properties"} {
		if err := os.Remove(filepath.Join(game, "config", n)); err != nil && !errors.Is(err, os.ErrNotExist) {
			return err
		}
	}
	os.Remove(filepath.Join(game, "shaderpacks")) // 다른 쉐이더팩이 있으면 남음
	return nil
}

func byID(id, ext string) (release, error) {
	raw, err := get(modrinthAPI + "/v2/version/" + id)
	if err != nil {
		return release{}, err
	}
	var v release
	if err := json.Unmarshal(raw, &v); err != nil {
		return release{}, err
	}
	err = v.pick(ext)
	return v, err
}
