// 우리가 만든 모드는 내려받지 않고 exe 안에 넣어 둡니다. 서버와 같은 파일이어야 합니다.
package main

import (
	"archive/zip"
	_ "embed"
	"encoding/json"
	"io"
	"os"
	"path/filepath"
	"strings"
)

//go:embed hanbok.jar
var hanbokJar []byte

//go:embed guide.jar
var guideJar []byte

//go:embed handy.jar
var handyJar []byte

const (
	hanbokName = "hanbok-2.0.0.jar"
	guideName  = "vacation-guide-1.1.0.jar"
	handyName  = "vacation-handy-1.0.0.jar"
)

// ours: 모드 id와 넣을 파일
var ours = []struct {
	id   string
	file download
}{
	{"hanbok", download{hanbokName, hanbokJar}},
	{"vacation_guide", download{guideName, guideJar}},
	{"vacation-handy", download{handyName, handyJar}},
}

// putOurs는 우리 모드를 넣고 예전 것을 지웁니다. 손으로 넣으면서 이름이 달라진 파일("hanbok-1.0.1 (1).jar", ".jar.old")도
// 겹치지 않게, 이름이 아니라 파일 안에 적힌 모드 id로 찾습니다. 다른 모드는 읽기만 합니다.
func putOurs(mods string) error {
	for _, m := range ours {
		if err := writeMod(filepath.Join(mods, m.file.name), m.file.data); err != nil {
			return err
		}
	}
	list, err := os.ReadDir(mods)
	if err != nil {
		return err
	}
	for _, e := range list {
		if e.IsDir() || !strings.Contains(strings.ToLower(e.Name()), ".jar") {
			continue
		}
		p := filepath.Join(mods, e.Name())
		for _, m := range ours {
			// Windows는 파일 이름의 대소문자를 구별하지 않습니다.
			if !strings.EqualFold(e.Name(), m.file.name) && modID(p) == m.id {
				if err := os.Remove(p); err != nil {
					return userError{gameOpen}
				}
			}
		}
	}
	return nil
}

const gameOpen = "모드 파일을 바꾸지 못했어요.\n마인크래프트 게임을 완전히 끄고 다시 눌러 주세요."

func writeMod(path string, data []byte) error {
	if err := writeFile(path, data); err != nil {
		return userError{gameOpen}
	}
	return nil
}

// modID는 Fabric 모드 파일의 id입니다. 모드가 아니거나 읽지 못하면 빈 글입니다.
func modID(path string) string {
	z, err := zip.OpenReader(path)
	if err != nil {
		return ""
	}
	defer z.Close()
	f, err := z.Open("fabric.mod.json")
	if err != nil {
		return ""
	}
	defer f.Close()
	raw, err := io.ReadAll(io.LimitReader(f, 1<<20))
	if err != nil {
		return ""
	}
	var m struct {
		ID string `json:"id"`
	}
	if json.Unmarshal(raw, &m) != nil {
		return ""
	}
	return m.ID
}
