package main

import (
	"bytes"
	"encoding/binary"
	"os"
	"path/filepath"
	"testing"
)

func entry(name, ip string) []byte {
	b := []byte{1}
	b = append(append(b, nbtStr("acceptTextures")...), 1)
	b = append(append(append(b, 8), nbtStr("ip")...), nbtStr(ip)...)
	b = append(append(append(b, 8), nbtStr("name")...), nbtStr(name)...)
	return append(b, 0)
}

func list(extra []byte, entries ...[]byte) []byte {
	b := append([]byte{10, 0, 0, 9}, nbtStr("servers")...)
	b = binary.BigEndian.AppendUint32(append(b, 10), uint32(len(entries)))
	for _, e := range entries {
		b = append(b, e...)
	}
	return append(append(b, extra...), 0)
}

func TestServerList(t *testing.T) {
	a, z := entry("다른 서버", "a.example"), entry("또 다른 서버", "z.example:1")
	extra := append(append([]byte{3}, nbtStr("other")...), 0, 0, 0, 7)
	want := list(extra, ourServer(), a, z)
	for name, in := range map[string][]byte{
		"처음":     list(extra, a, z),
		"이미 있음":  want,
		"이름만 바꿈": list(extra, a, entry("내가 바꾼 이름", "VACMC.duckdns.org:28417"), z),
	} {
		if out, n, err := editServers(in, true); err != nil || n != 3 || !bytes.Equal(out, want) {
			t.Errorf("%s: %v %d %q", name, err, n, out)
		}
	}
	if out, n, err := editServers(want, false); err != nil || n != 2 || !bytes.Equal(out, list(extra, a, z)) {
		t.Errorf("빼기: %v %d %q", err, n, out)
	}
	empty := append(append([]byte{10, 0, 0, 9}, nbtStr("servers")...), 0, 0, 0, 0, 0, 0)
	if out, n, err := editServers(empty, true); err != nil || n != 1 || !bytes.Equal(out, list(nil, ourServer())) {
		t.Errorf("빈 목록: %v %d %q", err, n, out)
	}
	for i := range want { // 어디에서 잘려도 멈추지 않고 오류로 알림
		if _, _, err := editServers(append([]byte{}, want[:i]...), true); err == nil {
			t.Fatalf("%d바이트에서 잘린 파일을 읽음", i)
		}
	}
}

func TestServerInstallAndRemove(t *testing.T) {
	fake(t, false)
	app, _ := setup(t)
	file := filepath.Join(app, folderName, "servers.dat")
	for i := 0; i < 2; i++ {
		if _, err := install(app, "", quiet); err != nil {
			t.Fatal(err)
		}
	}
	if raw, _ := os.ReadFile(file); !bytes.Equal(raw, list(nil, ourServer())) {
		t.Fatalf("%q", raw)
	}
	if err := remove(app, quiet); err != nil {
		t.Fatal(err)
	}
	if _, err := os.Stat(file); err == nil {
		t.Fatal("빈 서버 목록이 남음")
	}
	broken := []byte("깨진 파일")
	os.MkdirAll(filepath.Dir(file), 0o755)
	os.WriteFile(file, broken, 0o644)
	if _, err := install(app, "", quiet); err != nil {
		t.Fatal(err)
	}
	if raw, _ := os.ReadFile(file); !bytes.Equal(raw, broken) {
		t.Fatal("읽을 수 없는 목록을 덮어씀")
	}
}
