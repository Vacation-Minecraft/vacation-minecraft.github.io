// 게임의 멀티플레이 목록(servers.dat)에 우리 서버를 넣고 뺍니다. 다른 서버는 순서와 내용을 그대로 둡니다.
package main

import (
	"bytes"
	"encoding/binary"
	"errors"
	"os"
	"path/filepath"
	"strings"
)

// 주소가 바뀌면 여기를 고치고 예전 주소를 serverOld에 옮긴 뒤 설치기를 다시 만듭니다.
const (
	serverName = "새해 방학 마인크래프트"
	serverAddr = "vacmc.duckdns.org:28417"
)

var serverOld = []string{}

var errNBT = errors.New("서버 목록을 읽지 못함")

// NBT를 필요한 만큼만 읽습니다. 모르는 값은 길이만 재고 바이트 그대로 옮깁니다.
type nbt struct {
	b  []byte
	at int
}

func (r *nbt) take(n int) []byte {
	if n < 0 || n > len(r.b)-r.at {
		panic(errNBT)
	}
	r.at += n
	return r.b[r.at-n : r.at]
}
func (r *nbt) u8() byte    { return r.take(1)[0] }
func (r *nbt) i32() int    { return int(int32(binary.BigEndian.Uint32(r.take(4)))) }
func (r *nbt) str() string { return string(r.take(int(binary.BigEndian.Uint16(r.take(2))))) }

func (r *nbt) skip(kind byte, depth int) {
	if depth > 64 {
		panic(errNBT)
	}
	switch kind {
	case 1, 2, 3, 4, 5, 6:
		r.take([]int{0, 1, 2, 4, 8, 4, 8}[kind])
	case 7:
		r.take(r.i32())
	case 8:
		r.str()
	case 9:
		k, n := r.u8(), r.i32()
		if k == 0 && n > 0 {
			panic(errNBT)
		}
		for ; n > 0; n-- {
			r.skip(k, depth+1)
		}
	case 10:
		r.fields(depth, func(string, byte) bool { return false })
	case 11:
		r.take(r.i32() * 4)
	case 12:
		r.take(r.i32() * 8)
	default:
		panic(errNBT)
	}
}

// fields는 compound의 이름과 종류를 차례로 알려 줍니다. see가 값을 직접 읽었으면 true를 돌려줍니다.
func (r *nbt) fields(depth int, see func(name string, kind byte) bool) {
	for {
		kind := r.u8()
		if kind == 0 {
			return
		}
		if name := r.str(); !see(name, kind) {
			r.skip(kind, depth+1)
		}
	}
}

func nbtStr(s string) []byte {
	return append(binary.BigEndian.AppendUint16(nil, uint16(len(s))), s...)
}

func ourServer() []byte {
	var b bytes.Buffer
	for _, f := range [][2]string{{"name", serverName}, {"ip", serverAddr}} {
		b.WriteByte(8)
		b.Write(nbtStr(f[0]))
		b.Write(nbtStr(f[1]))
	}
	b.WriteByte(0)
	return b.Bytes()
}

func isOurs(ip string) bool {
	for _, a := range append([]string{serverAddr}, serverOld...) {
		if strings.EqualFold(strings.TrimSpace(ip), a) {
			return true
		}
	}
	return false
}

// editServers는 우리 서버를 맨 위에 넣거나(add) 뺀 결과와 남은 서버 수를 돌려줍니다.
func editServers(raw []byte, add bool) (out []byte, left int, err error) {
	defer func() {
		if e := recover(); e != nil {
			if e != errNBT {
				panic(e)
			}
			out, left, err = nil, 0, errNBT
		}
	}()
	var keep [][]byte
	var rest bytes.Buffer // 목록이 아닌 다른 값
	if raw != nil {
		r := &nbt{b: raw}
		if r.u8() != 10 {
			return nil, 0, errNBT
		}
		r.str()
		start := r.at
		r.fields(0, func(name string, kind byte) bool {
			head := start
			if name == "servers" && kind == 9 {
				k, n := r.u8(), r.i32()
				if n > 0 && k != 10 {
					panic(errNBT)
				}
				for ; n > 0; n-- {
					at, ours := r.at, false
					r.fields(1, func(f string, fk byte) bool {
						if f == "ip" && fk == 8 {
							ours = isOurs(r.str())
							return true
						}
						return false
					})
					if !ours {
						keep = append(keep, raw[at:r.at])
					}
				}
			} else {
				r.skip(kind, 1)
				rest.Write(raw[head:r.at])
			}
			start = r.at
			return true
		})
	}
	if add {
		keep = append([][]byte{ourServer()}, keep...)
	}
	var b bytes.Buffer
	b.Write([]byte{10, 0, 0, 9})
	b.Write(nbtStr("servers"))
	b.WriteByte(10)
	binary.Write(&b, binary.BigEndian, int32(len(keep)))
	for _, s := range keep {
		b.Write(s)
	}
	b.Write(rest.Bytes())
	b.WriteByte(0)
	return b.Bytes(), len(keep), nil
}

// setServer는 읽을 수 없는 목록은 건드리지 않고 넘어갑니다.
func setServer(game string, add bool) error {
	path := filepath.Join(game, "servers.dat")
	raw, err := os.ReadFile(path)
	if os.IsNotExist(err) {
		if !add {
			return nil
		}
		raw = nil
	} else if err != nil {
		return err
	}
	out, left, err := editServers(raw, add)
	if err != nil {
		return nil
	}
	if left == 0 {
		os.Remove(path + "_old")
		return os.Remove(path)
	}
	return writeFile(path, out)
}
