//go:build store

package main

import (
	"os"
	"path/filepath"
)

// Store 앱이 AppData 바로 아래에 새로 만든 폴더는 앱 전용 공간으로 격리되어 게임이 읽지 못합니다.
// 이미 있는 .minecraft 안은 시험에서 격리되지 않아 그 안에 둡니다. 예전 설치기로 만든 폴더가 있으면 이어서 씁니다.
var folderName = pickFolder(os.Getenv("APPDATA"))

func pickFolder(appData string) string {
	const old = ".vacation-minecraft"
	if st, err := os.Stat(filepath.Join(appData, old)); err == nil && st.IsDir() {
		return old
	}
	return filepath.Join(".minecraft", "vacation-minecraft")
}
