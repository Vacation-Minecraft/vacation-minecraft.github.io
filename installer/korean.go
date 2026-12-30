package main

import (
	"archive/zip"
	"bytes"
	_ "embed"
	"encoding/json"
	"os"
	"path/filepath"
	"strings"
)

// 음성채팅 모드의 한국어 번역에 빠져 있거나 뜻이 어색한 문장입니다. 나머지는 모드에 든 번역을 그대로 씁니다.
//
//go:embed ko_kr.json
var koreanTexts []byte

const koreanPack = "vacation-voicechat-korean.zip"

// writeKorean은 번역을 리소스팩으로 넣고 켭니다. 게임 언어가 영어면 처음 한 번만 한국어로 바꿉니다.
// 그 뒤에 게임에서 직접 고른 언어는 다시 설치해도 건드리지 않습니다.
func writeKorean(game string) error {
	pack := filepath.Join(game, "resourcepacks", koreanPack)
	_, err := os.Stat(pack)
	first := err != nil
	opts := filepath.Join(game, "options.txt")
	raw, err := os.ReadFile(opts)
	if err != nil {
		return err
	}
	if err := writeFile(opts, []byte(koreanOptions(string(raw), first))); err != nil {
		return err
	}
	data, err := koreanZip()
	if err != nil {
		return err
	}
	if err := os.MkdirAll(filepath.Dir(pack), 0o755); err != nil {
		return err
	}
	return writeFile(pack, data)
}

func koreanZip() ([]byte, error) {
	var b bytes.Buffer
	z := zip.NewWriter(&b)
	for _, f := range []struct {
		name string
		data []byte
	}{
		{"pack.mcmeta", []byte(`{"pack":{"description":"음성채팅 한국어 보충","min_format":100,"max_format":999}}`)},
		{"assets/voicechat/lang/ko_kr.json", koreanTexts},
	} {
		w, err := z.Create(f.name)
		if err != nil {
			return nil, err
		}
		if _, err := w.Write(f.data); err != nil {
			return nil, err
		}
	}
	err := z.Close()
	return b.Bytes(), err
}

func koreanOptions(text string, setLang bool) string {
	nl := "\n"
	if strings.Contains(text, "\r\n") {
		nl = "\r\n"
	}
	var out []string
	hasLang, hasPacks := false, false
	for _, l := range strings.Split(strings.ReplaceAll(text, "\r\n", "\n"), "\n") {
		if l == "" {
			continue
		}
		if lang, ok := strings.CutPrefix(l, "lang:"); ok {
			hasLang = true
			if setLang && strings.HasPrefix(lang, "en_") {
				l = "lang:ko_kr"
			}
		}
		if list, ok := strings.CutPrefix(l, "resourcePacks:"); ok {
			hasPacks = true
			l = "resourcePacks:" + addPack(list)
		}
		out = append(out, l)
	}
	if !hasLang {
		out = append(out, "lang:ko_kr")
	}
	if !hasPacks {
		out = append(out, "resourcePacks:"+addPack("[]"))
	}
	return strings.Join(out, nl) + nl
}

// addPack은 켜 둔 리소스팩 목록 끝에 번역을 더합니다. 원래 켜 둔 것은 그대로 둡니다.
func addPack(list string) string {
	var packs []string
	if json.Unmarshal([]byte(list), &packs) != nil {
		packs = nil // 게임도 읽지 못하는 값
	}
	if len(packs) == 0 {
		packs = []string{"vanilla"}
	}
	for _, p := range packs {
		if p == "file/"+koreanPack {
			return list
		}
	}
	raw, err := encode(append(packs, "file/"+koreanPack), "")
	if err != nil {
		return list
	}
	return strings.TrimSpace(string(raw))
}
