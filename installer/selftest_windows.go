//go:build selftest

// Store용 꾸러미 시험: 창 없이 설치만 하고 끝냅니다. 배포하는 exe에는 들어가지 않습니다.
package main

import (
	"fmt"
	"os"
)

func init() {
	_, err := install(os.Getenv("APPDATA"), "", func(p int, s string) {})
	if err != nil {
		fmt.Fprintln(os.Stderr, err)
		os.Exit(1)
	}
	os.Exit(0)
}
