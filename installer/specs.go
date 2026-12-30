// 내 PC 사양 판단. 기준은 홈페이지의 js/pc.js 와 같습니다. 한쪽을 고치면 다른 쪽도 고쳐 주세요.
// (testdata/gpus.json 으로 두 쪽의 결과가 같은지 시험합니다.)
package main

import (
	"fmt"
	"regexp"
	"strconv"
	"strings"
)

// 등급: 0 마인크래프트 어려움, 1 마인크래프트만, 2 BSL 중간, 3 BSL 높음, -1 모름
type specs struct {
	gpus   []string
	ram    float64 // GB
	cores  int     // CPU 스레드
	pixels int
}
type verdict struct {
	tier int
	gpu  string
	why  string
}

var (
	reMark    = regexp.MustCompile(`(?i)\((R|TM)\)`)
	reSpace   = regexp.MustCompile(`\s+`)
	reRTX     = regexp.MustCompile(`(?i)RTX (\d)0(\d0)\b`)
	reRTXPro  = regexp.MustCompile(`(?i)RTX (PRO )?A?\d{4}`)
	reGTX     = regexp.MustCompile(`(?i)GTX (\d{3,4})( ?Ti)?(M)?\b`)
	reGFLow   = regexp.MustCompile(`(?i)GeForce (MX ?\d{3}|GT 10\d0|9[34]0M|8[34]0M)`)
	reGF      = regexp.MustCompile(`(?i)GeForce`)
	reVega    = regexp.MustCompile(`(?i)Vega (\d+)`)
	reVII     = regexp.MustCompile(`(?i)Radeon VII`)
	reRX4     = regexp.MustCompile(`(?i)RX (\d{4})`)
	reRX3     = regexp.MustCompile(`(?i)RX (\d{3})\b`)
	reRadInt  = regexp.MustCompile(`(?i)Radeon.* \d{3}M\b|Radeon R9|AMD Radeon Graphics`)
	reRadeon  = regexp.MustCompile(`(?i)Radeon`)
	reArc     = regexp.MustCompile(`(?i)Arc ([AB])(\d)\d0\b`)
	reArcInt  = regexp.MustCompile(`(?i)Arc|Iris Xe|Iris Plus`)
	reHD      = regexp.MustCompile(`(?i)(?:HD|Iris|Pro) Graphics (?:P)?(\d+)`)
	reHDOld   = regexp.MustCompile(`^[56]0[05]$`)
	reUHD     = regexp.MustCompile(`(?i)UHD Graphics`)
	reIntel   = regexp.MustCompile(`(?i)Intel`)
	reVirtual = regexp.MustCompile(`(?i)Basic Render|Basic Display|Remote|Virtual|Parsec|Meta |IddCx|Hyper-V|Citrix|DisplayLink|spacedesk`)
)

func num(s string) int { n, _ := strconv.Atoi(s); return n }
func pick(ok bool, a, b int) int {
	if ok {
		return a
	}
	return b
}

func gpuTier(name string) int {
	n := reSpace.ReplaceAllString(reMark.ReplaceAllString(name, " "), " ")
	if m := reRTX.FindStringSubmatch(n); m != nil {
		return pick(num(m[2]) >= 60 || num(m[1]) >= 4, 3, 2)
	}
	if reRTXPro.MatchString(n) {
		return 2
	}
	if m := reGTX.FindStringSubmatch(n); m != nil {
		v := num(m[1])
		if (v >= 1660 || v >= 1060 && v < 1100 || v >= 970 && v < 1000) && m[3] == "" {
			return 2
		}
		return pick(v >= 850 || v == 745 || v == 750, 1, 0)
	}
	if reGFLow.MatchString(n) {
		return 1
	}
	if reGF.MatchString(n) {
		return 0
	}
	if m := reVega.FindStringSubmatch(n); m != nil {
		return pick(num(m[1]) >= 56, 2, 1)
	}
	if reVII.MatchString(n) {
		return 3
	}
	if m := reRX4.FindStringSubmatch(n); m != nil {
		v := num(m[1])
		return pick(v >= 6650 || v >= 5700 && v < 6000, 3, pick(v >= 6600 || v >= 5600 && v < 6000, 2, 1))
	}
	if m := reRX3.FindStringSubmatch(n); m != nil {
		return pick(num(m[1])%100 >= 70, 2, 1)
	}
	if reRadInt.MatchString(n) {
		return 1
	}
	if reRadeon.MatchString(n) {
		return 0
	}
	if m := reArc.FindStringSubmatch(n); m != nil {
		return pick(strings.EqualFold(m[1], "B"), 3, pick(num(m[2]) >= 5, 2, 1))
	}
	if reArcInt.MatchString(n) {
		return 1
	}
	if m := reHD.FindStringSubmatch(n); m != nil {
		return pick(len(m[1]) == 3 && !reHDOld.MatchString(m[1]), 1, 0)
	}
	if reUHD.MatchString(n) {
		return 1
	}
	if reIntel.MatchString(n) {
		return 0
	}
	return -1
}

// judge는 그래픽카드가 여러 개면 가장 좋은 것으로 판단합니다.
func judge(s specs) verdict {
	v := verdict{tier: -1, gpu: "확인하지 못함"}
	for _, g := range s.gpus {
		if reVirtual.MatchString(g) {
			continue
		}
		if t := gpuTier(g); t > v.tier || v.gpu == "확인하지 못함" {
			v.tier, v.gpu = t, reSpace.ReplaceAllString(strings.TrimSpace(reMark.ReplaceAllString(g, "")), " ")
		}
	}
	switch {
	case s.ram > 0 && s.ram < 5: // 8GB 컴퓨터도 7.x로 보이므로 여유를 둠
		v.tier, v.why = 0, "메모리가 부족해요. 8GB 이상이어야 해요."
	case s.cores > 0 && s.cores < 4:
		v.tier, v.why = 0, "CPU 코어가 부족해요. 4코어 이상이어야 해요."
	case v.tier == 0:
		v.why = "그래픽카드가 오래돼서 최소 사양에 못 미쳐요."
	case v.tier > 1 && s.ram > 0 && s.ram < 7:
		v.tier, v.why = 1, "쉐이더를 쓰기에는 메모리가 부족해요."
	case v.tier > 1 && s.pixels > 7e6:
		v.tier-- // 4K 화면은 그래픽카드가 할 일이 많음
		if v.tier == 1 {
			v.why = "화면 해상도가 높아서 쉐이더까지는 버거워요."
		}
	}
	return v
}

func (v verdict) profile() string {
	if v.tier == 3 {
		return "HIGH"
	}
	return "MEDIUM"
}

func (s specs) lines(v verdict) string {
	ram, cpu := "알 수 없음", "알 수 없음"
	if s.ram > 0 {
		ram = fmt.Sprintf("%.0fGB", s.ram)
	}
	if s.cores > 0 {
		cpu = fmt.Sprintf("스레드 %d개", s.cores)
	}
	return "그래픽카드: " + v.gpu + "\n메모리: " + ram + "      CPU: " + cpu
}

func (v verdict) game() string {
	switch v.tier {
	case 0:
		return "마인크래프트: 사양이 부족해요. " + v.why
	case -1:
		return "마인크래프트: 처음 보는 그래픽카드라 판단하지 못했어요."
	}
	return "마인크래프트: 이 컴퓨터에서 할 수 있어요."
}

// shader는 쉐이더 안내와, 설치를 물어볼 때 미리 켜 둘지를 돌려줍니다.
func (v verdict) shader() (text string, suggested bool) {
	switch v.tier {
	case 3:
		return "BSL 쉐이더: 쓸 수 있어요. 품질은 ‘높음’으로 맞춰 드려요.", true
	case 2:
		return "BSL 쉐이더: 쓸 수 있어요. 품질은 ‘중간’으로 맞춰 드려요.", true
	case 1:
		if v.why != "" {
			return "BSL 쉐이더: " + v.why, false
		}
		return "BSL 쉐이더: 사양이 조금 부족해서 추천하지 않아요.", false
	case 0:
		return "BSL 쉐이더: 쓰기 어려워요.", false
	}
	return "BSL 쉐이더: 최근 그래픽카드라면 켜도 돼요.", false
}
