package main

import (
	"archive/zip"
	"encoding/json"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

func TestKoreanOptions(t *testing.T) {
	const me = `"file/` + koreanPack + `"`
	for _, c := range []struct {
		in    string
		first bool
		want  string
	}{
		{"", true, "lang:ko_kr\nresourcePacks:[\"vanilla\"," + me + "]\n"},
		{"lang:en_us\n", true, "lang:ko_kr\nresourcePacks:[\"vanilla\"," + me + "]\n"},
		{"lang:en_us\n", false, "lang:en_us\nresourcePacks:[\"vanilla\"," + me + "]\n"},
		{"lang:ja_jp\n", true, "lang:ja_jp\nresourcePacks:[\"vanilla\"," + me + "]\n"},
		{"fov:0.5\r\nresourcePacks:[\"vanilla\",\"fabric\",\"file/내 팩 & 1.zip\"]\r\nlang:ko_kr\r\n", true, "fov:0.5\r\nresourcePacks:[\"vanilla\",\"fabric\",\"file/내 팩 & 1.zip\"," + me + "]\r\nlang:ko_kr\r\n"},
		{"resourcePacks:[" + me + ",\"vanilla\"]\nlang:ko_kr\n", true, "resourcePacks:[" + me + ",\"vanilla\"]\nlang:ko_kr\n"},
	} {
		if got := koreanOptions(c.in, c.first); got != c.want {
			t.Errorf("%q\n got %q\nwant %q", c.in, got, c.want)
		}
	}
}

func TestKoreanInstall(t *testing.T) {
	fake(t, false)
	app, _ := setup(t) // 원래 게임 언어가 영어
	game := filepath.Join(app, folderName)
	opts := filepath.Join(game, "options.txt")
	if _, err := install(app, "", quiet); err != nil {
		t.Fatal(err)
	}
	z, err := zip.OpenReader(filepath.Join(game, "resourcepacks", koreanPack))
	if err != nil {
		t.Fatal(err)
	}
	for _, f := range z.File {
		r, _ := f.Open()
		var v map[string]any
		if err := json.NewDecoder(r).Decode(&v); err != nil || len(v) == 0 {
			t.Fatal(f.Name, err)
		}
	}
	z.Close()
	// 게임에서 영어로 다시 바꾼 사람은 재설치해도 그대로
	raw, _ := os.ReadFile(opts)
	os.WriteFile(opts, []byte(strings.Replace(string(raw), "ko_kr", "en_us", 1)), 0o644)
	if _, err := install(app, "", quiet); err != nil {
		t.Fatal(err)
	}
	if o := read(t, game, "options.txt"); !strings.Contains(o, "lang:en_us") || strings.Count(o, koreanPack) != 1 {
		t.Fatal(o)
	}
	if err := remove(app, quiet); err != nil {
		t.Fatal(err)
	}
	if _, err := os.Stat(filepath.Join(game, "resourcepacks")); err == nil {
		t.Fatal("번역 리소스팩이 남음")
	}
}
