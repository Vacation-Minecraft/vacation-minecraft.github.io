// 설치 창. 외부 라이브러리 없이 Windows 기본 기능만 씁니다.
package main

import (
	"errors"
	"os"
	"path/filepath"
	"runtime"
	"strings"
	"sync"
	"syscall"
	"unsafe"
)

var (
	user32   = syscall.NewLazyDLL("user32.dll")
	gdi32    = syscall.NewLazyDLL("gdi32.dll")
	kernel32 = syscall.NewLazyDLL("kernel32.dll")
	comctl32 = syscall.NewLazyDLL("comctl32.dll")

	pRegister  = user32.NewProc("RegisterClassExW")
	pCreate    = user32.NewProc("CreateWindowExW")
	pDefProc   = user32.NewProc("DefWindowProcW")
	pGetMsg    = user32.NewProc("GetMessageW")
	pIsDialog  = user32.NewProc("IsDialogMessageW")
	pTranslate = user32.NewProc("TranslateMessage")
	pDispatch  = user32.NewProc("DispatchMessageW")
	pPost      = user32.NewProc("PostMessageW")
	pQuit      = user32.NewProc("PostQuitMessage")
	pDestroy   = user32.NewProc("DestroyWindow")
	pSend      = user32.NewProc("SendMessageW")
	pSetText   = user32.NewProc("SetWindowTextW")
	pEnable    = user32.NewProc("EnableWindow")
	pShow      = user32.NewProc("ShowWindow")
	pFocus     = user32.NewProc("SetFocus")
	pBox       = user32.NewProc("MessageBoxW")
	pCursor    = user32.NewProc("LoadCursorW")
	pIcon      = user32.NewProc("LoadIconW")
	pMetrics   = user32.NewProc("GetSystemMetrics")
	pDPI       = user32.NewProc("GetDpiForSystem")
	pAdjust    = user32.NewProc("AdjustWindowRectEx")
	pSysBrush  = user32.NewProc("GetSysColorBrush")
	pSysColor  = user32.NewProc("GetSysColor")
	pBkColor   = gdi32.NewProc("SetBkColor")
	pFont      = gdi32.NewProc("CreateFontW")
	pModule    = kernel32.NewProc("GetModuleHandleW")
	pDLLs      = kernel32.NewProc("SetDefaultDllDirectories")
	pCommon    = comctl32.NewProc("InitCommonControls")
)

const (
	wmDestroy, wmClose, wmSetFont, wmCommand = 0x0002, 0x0010, 0x0030, 0x0111
	wmProgress, wmDone, wmSpecs              = 0x8001, 0x8002, 0x8003
	bmGetCheck, bmSetCheck                   = 0x00F0, 0x00F1
	pbmSetPos                                = 0x0402
	wsChild, wsVisible, wsTabstop            = 0x40000000, 0x10000000, 0x00010000
	idInstall, idRemove, idShader, idClose   = 101, 102, 103, 2 // 2 = Esc
	mbYesNo, mbError, mbQuestion             = 0x04, 0x10, 0x20
)

type wndClass struct {
	size, style                        uint32
	proc                               uintptr
	clsExtra, wndExtra                 int32
	instance, icon, cursor, background uintptr
	menu, name                         *uint16
	iconSm                             uintptr
}
type winMsg struct {
	hwnd    uintptr
	message uint32
	wparam  uintptr
	lparam  uintptr
	time    uint32
	x, y    int32
	_       uint32
}
type winRect struct{ left, top, right, bottom int32 }

var ui struct {
	win, title, text, bar, install, remove, close uintptr
	specs, verdict, voice, bsl                    uintptr
	pc                                            specs
	shader                                        bool
	shaderErr                                     error
	busy                                          bool
	mu                                            sync.Mutex
	line                                          string
	err                                           error
	removing                                      bool
}

func w(s string) *uint16          { p, _ := syscall.UTF16PtrFromString(s); return p }
func ptr(s string) uintptr        { return uintptr(unsafe.Pointer(w(s))) }
func setText(h uintptr, s string) { pSetText.Call(h, ptr(strings.ReplaceAll(s, "\n", "\r\n"))) }
func enable(h uintptr, on bool) {
	v := uintptr(0)
	if on {
		v = 1
	}
	pEnable.Call(h, v)
}
func ask(s string, f uintptr) bool {
	r, _, _ := pBox.Call(ui.win, ptr(s), ptr(profileName), f)
	return r == 6
}

// launcherRunning: 런처가 켜져 있으면 닫힐 때 프로필 파일을 덮어쓰므로 먼저 닫아야 합니다.
func launcherRunning() bool {
	snap, err := syscall.CreateToolhelp32Snapshot(syscall.TH32CS_SNAPPROCESS, 0)
	if err != nil {
		return false
	}
	defer syscall.CloseHandle(snap)
	var e syscall.ProcessEntry32
	e.Size = uint32(unsafe.Sizeof(e))
	for err = syscall.Process32First(snap, &e); err == nil; err = syscall.Process32Next(snap, &e) {
		switch strings.ToLower(syscall.UTF16ToString(e.ExeFile[:])) {
		case "minecraftlauncher.exe", "minecraft.exe":
			return true
		}
	}
	return false
}

func start(removing bool) {
	if ui.busy {
		return
	}
	if launcherRunning() {
		setText(ui.text, "마인크래프트 런처가 켜져 있어요.\n런처를 닫고 다시 눌러 주세요.")
		return
	}
	if removing && !ask("음성채팅, 한복, 사용법, 편의 모드와 BSL 쉐이더, 프로필을 지울까요?\n스크린샷 같은 개인 파일은 남겨 둬요.", mbYesNo|mbQuestion) {
		return
	}
	ui.busy, ui.removing = true, removing
	r, _, _ := pSend.Call(ui.bsl, bmGetCheck, 0, 0)
	ui.shader = r == 1 && !removing
	profile := ""
	if ui.shader {
		profile = judge(ui.pc).profile()
	}
	for _, h := range []uintptr{ui.install, ui.remove, ui.close, ui.bsl} {
		enable(h, false)
	}
	pShow.Call(ui.bar, 5)
	go func() {
		report := func(p int, s string) {
			ui.mu.Lock()
			ui.line = s
			ui.mu.Unlock()
			pPost.Call(ui.win, wmProgress, uintptr(p), 0)
		}
		var err, shaderErr error
		if app := os.Getenv("APPDATA"); app == "" || !filepath.IsAbs(app) {
			err = userError{"Windows 사용자 폴더를 찾지 못했어요."}
		} else if removing {
			err = remove(app, report)
		} else {
			shaderErr, err = install(app, profile, report)
		}
		ui.mu.Lock()
		ui.err, ui.shaderErr = err, shaderErr
		ui.mu.Unlock()
		pPost.Call(ui.win, wmDone, 0, 0)
	}()
}

func done() {
	ui.mu.Lock()
	err, shaderErr := ui.err, ui.shaderErr
	ui.mu.Unlock()
	ui.busy = false
	enable(ui.install, true)
	enable(ui.remove, true)
	enable(ui.close, true)
	enable(ui.bsl, judge(ui.pc).tier != 0)
	var ue userError
	switch {
	case errors.As(err, &ue):
		setText(ui.title, "설치하지 못했어요")
		setText(ui.text, ue.msg)
	case err != nil:
		setText(ui.title, "끝내지 못했어요")
		setText(ui.text, "인터넷 연결을 확인하고 다시 눌러 주세요.\n계속 안 되면 이 창을 찍어 운영자에게 보내 주세요.\n"+err.Error())
	case ui.removing:
		setText(ui.title, "지웠어요")
		setText(ui.text, "음성채팅, 한복, 사용법, 편의 모드와 쉐이더, 프로필을 지웠어요.\n원래 쓰던 마인크래프트는 그대로예요.")
		setText(ui.install, "설치하기")
		pShow.Call(ui.bar, 0)
	default:
		setText(ui.title, "설치가 끝났어요")
		s := "런처에서 ‘" + profileName + "’으로 플레이한 뒤\n멀티플레이에서 ‘" + serverName + "’를 눌러 주세요.\n"
		switch {
		case ui.shader && shaderErr != nil:
			setText(ui.title, "쉐이더만 빼고 설치했어요")
			s = "BSL 쉐이더는 받지 못했어요. 인터넷을 확인하고 다시 눌러 주세요.\n음성채팅과 한복은 바로 쓸 수 있어요.\n" + strings.SplitN(shaderErr.Error(), "\n", 2)[0]
		case ui.shader:
			s += "쉐이더는 바로 켜져 있어요. K 키로 끄고 켤 수 있어요.\nV 키는 마이크 설정, H 키는 한복, U 키는 사용법, 왼쪽 Alt + 1~5는 장비 바꾸기예요."
		default:
			s += "게임 안에서 V 키는 마이크 설정, H 키는 한복, U 키는 사용법, 왼쪽 Alt + 1~5는 장비 바꾸기예요."
		}
		setText(ui.text, s)
		setText(ui.install, "다시 설치하기")
		pFocus.Call(ui.close)
	}
	if err != nil {
		pShow.Call(ui.bar, 0)
	}
}

func showSpecs() {
	v := judge(ui.pc)
	text, suggested := v.shader()
	setText(ui.title, "내 PC를 확인했어요")
	setText(ui.specs, ui.pc.lines(v))
	setText(ui.verdict, v.game()+"\n"+text)
	// 전에 쉐이더를 설치했다면 다시 설치할 때도 켜 둠
	old, _ := filepath.Glob(filepath.Join(os.Getenv("APPDATA"), folderName, "mods", "iris-fabric-*.jar"))
	on := uintptr(0)
	if v.tier != 0 && (suggested || len(old) > 0) {
		on = 1
	}
	pSend.Call(ui.bsl, bmSetCheck, on, 0)
	enable(ui.bsl, v.tier != 0)
	enable(ui.install, true)
	pFocus.Call(ui.install)
}

func proc(h, m, wp, lp uintptr) uintptr {
	switch m {
	case wmCommand:
		switch wp & 0xffff {
		case idInstall:
			start(false)
		case idRemove:
			start(true)
		case idClose:
			if !ui.busy {
				pDestroy.Call(h)
			}
		}
		return 0
	case 0x0138: // WM_CTLCOLORSTATIC: 글자 배경을 창과 같은 색으로
		c, _, _ := pSysColor.Call(5)
		pBkColor.Call(wp, c)
		b, _, _ := pSysBrush.Call(5)
		return b
	case wmProgress:
		ui.mu.Lock()
		s := ui.line
		ui.mu.Unlock()
		setText(ui.text, s)
		pSend.Call(ui.bar, pbmSetPos, wp, 0)
		return 0
	case wmSpecs:
		showSpecs()
		return 0
	case wmDone:
		done()
		return 0
	case wmClose:
		if !ui.busy {
			pDestroy.Call(h)
		}
		return 0
	case wmDestroy:
		pQuit.Call(0)
		return 0
	}
	r, _, _ := pDefProc.Call(h, m, wp, lp)
	return r
}

func main() {
	runtime.LockOSThread() // 창은 만든 스레드에서만 다룰 수 있음
	// DLL은 Windows 시스템 폴더에서만 읽음. 다운로드 폴더에 같은 이름의 가짜 DLL이 있어도 쓰지 않음. 다른 DLL을 부르기 전에 해야 함
	if pDLLs.Find() == nil {
		pDLLs.Call(0x800) // LOAD_LIBRARY_SEARCH_SYSTEM32
	}
	pCommon.Call()
	inst, _, _ := pModule.Call(0)
	dpi := uintptr(96)
	if pDPI.Find() == nil {
		dpi, _, _ = pDPI.Call()
	}
	px := func(v int) uintptr { return uintptr(v * int(dpi) / 96) }
	font := func(size, weight int) uintptr {
		h := int32(-size * int(dpi) / 96)
		f, _, _ := pFont.Call(uintptr(h), 0, 0, 0, uintptr(weight), 0, 0, 0, 1, 0, 0, 5, 0, ptr("Malgun Gothic"))
		return f
	}
	cur, _, _ := pCursor.Call(0, 32512)
	ico, _, _ := pIcon.Call(inst, 1)
	wc := wndClass{proc: syscall.NewCallback(proc), instance: inst, cursor: cur, icon: ico, iconSm: ico, background: 6, name: w("VacationVoice")}
	wc.size = uint32(unsafe.Sizeof(wc))
	pRegister.Call(uintptr(unsafe.Pointer(&wc)))

	const style = 0x00CA0000 // 제목 줄, 닫기, 최소화
	r := winRect{0, 0, int32(px(500)), int32(px(434))}
	pAdjust.Call(uintptr(unsafe.Pointer(&r)), style, 0, 0)
	cw, ch := uintptr(r.right-r.left), uintptr(r.bottom-r.top)
	sw, _, _ := pMetrics.Call(0)
	sh, _, _ := pMetrics.Call(1)
	ui.win, _, _ = pCreate.Call(0, ptr("VacationVoice"), ptr("Vacation Minecraft 설치"), style, (sw-cw)/2, (sh-ch)/2, cw, ch, 0, 0, inst, 0)

	big, normal := font(22, 700), font(15, 400)
	child := func(class, text string, st, x, y, cx, cy, id int, f uintptr) uintptr {
		h, _, _ := pCreate.Call(0, ptr(class), ptr(strings.ReplaceAll(text, "\n", "\r\n")), uintptr(wsChild|wsVisible|st), px(x), px(y), px(cx), px(cy), ui.win, uintptr(id), inst, 0)
		pSend.Call(h, wmSetFont, f, 1)
		return h
	}
	ui.title = child("STATIC", "내 PC를 확인하고 있어요", 0, 24, 18, 452, 34, 0, big)
	ui.specs = child("STATIC", "", 0, 24, 58, 452, 44, 0, normal)
	ui.verdict = child("STATIC", "", 0, 24, 108, 452, 70, 0, normal)
	const checkBox = 3 // BS_AUTOCHECKBOX
	ui.voice = child("BUTTON", "음성채팅과 한복 모드 (서버에 들어오려면 꼭 필요해요)", checkBox, 24, 190, 452, 26, 0, normal)
	pSend.Call(ui.voice, bmSetCheck, 1, 0)
	enable(ui.voice, false)
	ui.bsl = child("BUTTON", "BSL 쉐이더도 설치할까요? (빛과 그림자가 예뻐져요)", wsTabstop|checkBox, 24, 218, 452, 26, idShader, normal)
	enable(ui.bsl, false)
	ui.text = child("STATIC", "마인크래프트 "+gameVersion+" 전용 프로필을 새로 만들어요.\n원래 쓰던 설정과 월드는 건드리지 않아요.\nPC 사양은 이 창에만 보이고 어디에도 보내지 않아요.", 0, 24, 254, 452, 84, 0, normal)
	ui.bar = child("msctls_progress32", "", 0, 24, 344, 452, 16, 0, normal)
	pShow.Call(ui.bar, 0)
	ui.install = child("BUTTON", "설치하기", wsTabstop|1, 24, 374, 190, 40, idInstall, normal)
	enable(ui.install, false)
	ui.remove = child("BUTTON", "지우기", wsTabstop, 226, 374, 120, 40, idRemove, normal)
	ui.close = child("BUTTON", "닫기", wsTabstop, 358, 374, 118, 40, idClose, normal)
	go func() { ui.pc = readSpecs(); pPost.Call(ui.win, wmSpecs, 0, 0) }()
	pShow.Call(ui.win, 1)

	var m winMsg
	for {
		r, _, _ := pGetMsg.Call(uintptr(unsafe.Pointer(&m)), 0, 0, 0)
		if int32(r) <= 0 {
			return
		}
		if d, _, _ := pIsDialog.Call(ui.win, uintptr(unsafe.Pointer(&m))); d == 0 {
			pTranslate.Call(uintptr(unsafe.Pointer(&m)))
			pDispatch.Call(uintptr(unsafe.Pointer(&m)))
		}
	}
}
