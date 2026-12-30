// 내 PC 사양 읽기: 그래픽카드(DXGI), 메모리, CPU, 화면 크기. 읽기만 하고 어디에도 보내지 않습니다.
package main

import (
	"runtime"
	"syscall"
	"unsafe"
)

var (
	dxgi         = syscall.NewLazyDLL("dxgi.dll")
	pFactory     = dxgi.NewProc("CreateDXGIFactory1")
	pInstalled   = kernel32.NewProc("GetPhysicallyInstalledSystemMemory")
	pMemory      = kernel32.NewProc("GlobalMemoryStatusEx")
	pEnumDisplay = user32.NewProc("EnumDisplayDevicesW")
)

type adapterDesc struct {
	name                               [128]uint16
	vendor, device, subsys, revision   uint32
	videoMemory, systemMemory, sharedM uintptr
	luid                               [2]uint32
	flags                              uint32
}
type comObject struct{ table *[16]uintptr }

func (o *comObject) call(n int, args ...uintptr) uintptr {
	r, _, _ := syscall.SyscallN(o.table[n], append([]uintptr{uintptr(unsafe.Pointer(o))}, args...)...)
	return r
}

func readSpecs() specs {
	s := specs{gpus: gpuNames(), cores: runtime.NumCPU()}
	var kb uint64
	if pInstalled.Find() == nil {
		pInstalled.Call(uintptr(unsafe.Pointer(&kb)))
	}
	if kb == 0 {
		var m struct {
			length, load uint32
			total        uint64
			_            [6]uint64
		}
		m.length = uint32(unsafe.Sizeof(m))
		if r, _, _ := pMemory.Call(uintptr(unsafe.Pointer(&m))); r != 0 {
			kb = m.total >> 10
		}
	}
	s.ram = float64(kb) / (1 << 20)
	w, _, _ := pMetrics.Call(0)
	h, _, _ := pMetrics.Call(1)
	s.pixels = int(w) * int(h)
	return s
}

func gpuNames() (out []string) {
	add := func(n string) {
		for _, o := range out {
			if o == n {
				return
			}
		}
		if n != "" {
			out = append(out, n)
		}
	}
	iid := syscall.GUID{Data1: 0x770aae78, Data2: 0xf26f, Data3: 0x4dba, Data4: [8]byte{0xa8, 0x29, 0x25, 0x3c, 0x83, 0xd1, 0xb3, 0x87}}
	var factory *comObject
	if pFactory.Find() == nil {
		pFactory.Call(uintptr(unsafe.Pointer(&iid)), uintptr(unsafe.Pointer(&factory)))
	}
	if factory != nil {
		for i := uintptr(0); i < 16; i++ {
			var a *comObject
			if factory.call(12, i, uintptr(unsafe.Pointer(&a))) != 0 || a == nil { // EnumAdapters1
				break
			}
			var d adapterDesc
			if a.call(10, uintptr(unsafe.Pointer(&d))) == 0 && d.flags&2 == 0 { // GetDesc1, 2 = 소프트웨어 렌더러
				add(syscall.UTF16ToString(d.name[:]))
			}
			a.call(2) // Release
		}
		factory.call(2)
	}
	if len(out) > 0 {
		return out
	}
	// DXGI가 안 되면 화면에 연결된 장치 이름으로
	for i := uintptr(0); i < 16; i++ {
		var d struct {
			size    uint32
			name    [32]uint16
			text    [128]uint16
			flags   uint32
			id, key [128]uint16
		}
		d.size = uint32(unsafe.Sizeof(d))
		if r, _, _ := pEnumDisplay.Call(0, i, uintptr(unsafe.Pointer(&d)), 0); r == 0 {
			break
		}
		add(syscall.UTF16ToString(d.text[:]))
	}
	return out
}
