package main

import (
	"fmt"
	"os"
	"os/exec"
	"path/filepath"
	"sync"
	"syscall"
	"unsafe"
)

// The named handle lives in this Windows session and disappears on exit.
// No lock files or permanent registration are required.
func startupGuard() (func(), error) {
	name, _ := syscall.UTF16PtrFromString(`Local\Blatmetro.Browser.Gecko.Launch`)
	create := syscall.NewLazyDLL("kernel32.dll").NewProc("CreateMutexW")
	h, _, err := create.Call(0, 0, uintptr(unsafe.Pointer(name)))
	if h == 0 {
		return nil, err
	}
	closeHandle := sync.OnceFunc(func() { syscall.CloseHandle(syscall.Handle(h)) })
	if err == syscall.ERROR_ALREADY_EXISTS {
		closeHandle()
		return nil, nil
	}
	return closeHandle, nil
}

func showError(e error) {
	p, _ := syscall.UTF16PtrFromString("Не удалось запустить Blatmetro Browser.\n\n" + e.Error())
	t, _ := syscall.UTF16PtrFromString("Blatmetro Browser")
	syscall.NewLazyDLL("user32.dll").NewProc("MessageBoxW").Call(0, uintptr(unsafe.Pointer(p)), uintptr(unsafe.Pointer(t)), 0x10)
}

// The user still chooses a handler in Windows. Never write UserChoice.
func register(self string, on bool) error {
	dir := filepath.Join(os.Getenv("SystemRoot"), "System32")
	reg := func(args ...string) error {
		c := exec.Command(filepath.Join(dir, "reg.exe"), args...)
		c.SysProcAttr = &syscall.SysProcAttr{HideWindow: true}
		return c.Run()
	}
	const app = `HKCU\Software\Blatmetro\Gecko\Capabilities`
	const prog = `HKCU\Software\Classes\Blatmetro.GeckoURL`
	const apps = `HKCU\Software\RegisteredApplications`
	if !on {
		reg("delete", apps, "/v", "Blatmetro Browser Gecko", "/f")
		reg("delete", app, "/f")
		reg("delete", prog, "/f")
		return nil
	}
	for _, v := range [][3]string{
		{prog, "", "Blatmetro URL"}, {prog, "URL Protocol", ""},
		{prog + `\DefaultIcon`, "", `"` + self + `",0`},
		{prog + `\shell\open\command`, "", `"` + self + `" --url "%1"`},
		{app, "ApplicationName", "Blatmetro Browser Gecko"},
		{app, "ApplicationDescription", "Blatmetro Browser на Gecko"},
		{app, "ApplicationIcon", `"` + self + `",0`},
		{app + `\URLAssociations`, "http", "Blatmetro.GeckoURL"}, {app + `\URLAssociations`, "https", "Blatmetro.GeckoURL"},
		{apps, "Blatmetro Browser Gecko", app[5:]},
	} {
		args := []string{"add", v[0], "/f", "/t", "REG_SZ", "/d", v[2]}
		if v[1] == "" {
			args = append(args, "/ve")
		} else {
			args = append(args, "/v", v[1])
		}
		if e := reg(args...); e != nil {
			return fmt.Errorf("Регистрация в Windows: %w", e)
		}
	}
	return exec.Command(filepath.Join(os.Getenv("SystemRoot"), "explorer.exe"), "ms-settings:defaultapps").Start()
}
