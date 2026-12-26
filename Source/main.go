// SPDX-License-Identifier: MPL-2.0
package main

import (
	"archive/zip"
	"bytes"
	"crypto/sha256"
	"embed"
	"errors"
	"fmt"
	"io"
	"io/fs"
	"net/url"
	"os"
	"os/exec"
	"path/filepath"
	"regexp"
	"runtime"
	"strings"
	"time"
)

// Only assets embedded at build time are loaded as privileged browser code.
//
//go:embed ui Blatmetro.ico defaults.js
var assets embed.FS

const revision = "0.2.2-alpha.1"
const browserDoc = "chrome/browser/content/browser/browser.xhtml"
const boot = `
  <link rel="stylesheet" href="chrome://blatmetro/content/toolbar.css"/>
  <script src="chrome://blatmetro/content/providers.js"></script>
  <script src="chrome://blatmetro/content/common.js"></script>
  <script src="chrome://blatmetro/content/errors.js"></script>
  <script src="chrome://blatmetro/content/window.js"></script>
`

func iniSection(path, name string) (map[string]string, error) {
	raw, e := os.ReadFile(path)
	if e != nil {
		return nil, e
	}
	fields := map[string]string{}
	active := false
	for _, line := range strings.Split(strings.TrimPrefix(string(raw), "\ufeff"), "\n") {
		line = strings.TrimSpace(line)
		if strings.HasPrefix(line, "[") {
			active = line == "["+name+"]"
		} else if k, v, ok := strings.Cut(line, "="); active && ok {
			fields[strings.TrimSpace(k)] = strings.TrimSpace(v)
		}
	}
	return fields, nil
}

var (
	versionRE = regexp.MustCompile(`^([0-9]{2,3}\.[0-9]+)(?:\.[0-9]+)?(?:[ab][0-9]+)?$`)
	buildRE   = regexp.MustCompile(`^[0-9]{14}$`)
)

func appIni(root string) ([]byte, error) {
	app, e := iniSection(filepath.Join(root, "application.ini"), "App")
	if e != nil {
		return nil, e
	}
	ver, id := app["Version"], app["BuildID"]
	// Gecko checks the version of the loaded platform. During a Firefox
	// update it can be newer than the application's metadata on disk.
	platform, e := iniSection(filepath.Join(root, "platform.ini"), "Build")
	if e == nil {
		ver, id = platform["Milestone"], platform["BuildID"]
	} else if !errors.Is(e, os.ErrNotExist) {
		return nil, e
	}
	fx, gecko := versionRE.FindStringSubmatch(app["Version"]), versionRE.FindStringSubmatch(ver)
	if fx == nil || gecko == nil || !buildRE.MatchString(id) || !buildRE.MatchString(app["BuildID"]) {
		return nil, errors.New("Не удалось прочитать версию Firefox и Gecko. Дождись завершения обновления и снова открой Blatmetro.")
	}
	max := ver
	if strings.ContainsAny(ver+app["Version"], "ab") {
		if ver != app["Version"] {
			return nil, errors.New("Не совпадают тестовые версии Firefox и Gecko. Заверши обновление Firefox.")
		}
	} else if fx[1] != gecko[1] {
		return nil, fmt.Errorf("Версии Firefox %s и Gecko %s относятся к разным выпускам. Заверши обновление Firefox и перезапусти Blatmetro.", app["Version"], ver)
	} else {
		// A patch can land between preparing this file and loading libxul.
		// Accept only forward patches within this exact major.minor line.
		max = gecko[1] + ".*"
	}
	return []byte(fmt.Sprintf(`[App]
Vendor=Blatmetro
Name=Blatmetro
RemotingName=blatmetro-gecko
Version=%s
BuildID=%s
ID={ec8030f7-c20a-464f-9b0e-13a3a9e97384}

[Gecko]
MinVersion=%s
MaxVersion=%s
`, ver, id, ver, max)), nil
}

func readPart(f *zip.File) ([]byte, error) {
	r, e := f.Open()
	if e != nil {
		return nil, e
	}
	defer r.Close()
	return io.ReadAll(r)
}

func transform(w io.Writer, src *zip.Reader) error {
	z := zip.NewWriter(w)
	add := func(path string, data []byte) error {
		out, e := z.CreateHeader(&zip.FileHeader{Name: path, Method: zip.Store})
		if e != nil {
			return e
		}
		_, e = out.Write(data)
		return e
	}
	seen := map[string]bool{}
	for _, f := range src.File {
		n := f.Name
		branding := strings.HasSuffix(n, "/branding/brand.ftl") || strings.HasSuffix(n, "/branding/brand.properties")
		logo := strings.HasPrefix(n, "chrome/browser/content/branding/icon") && strings.HasSuffix(n, ".png")
		if n != browserDoc && n != "chrome.manifest" && n != "defaults/preferences/firefox.js" && !branding && !logo {
			if e := z.Copy(f); e != nil {
				return e
			}
			continue
		}
		seen[n] = true
		data, e := readPart(f)
		if e != nil {
			return e
		}
		switch n {
		case browserDoc:
			if bytes.Count(data, []byte("</head>")) != 1 {
				return errors.New("Структура окна Gecko изменилась. Попробуй Firefox ESR.")
			}
			data = bytes.Replace(data, []byte("</head>"), []byte(boot+"</head>"), 1)
		case "chrome.manifest":
			data = append(data, []byte("\ncontent blatmetro blatmetro/\n")...)
		case "defaults/preferences/firefox.js":
			prefs, _ := assets.ReadFile("defaults.js")
			data = append(append(data, '\n'), prefs...)
		default:
			if logo {
				data, _ = assets.ReadFile("ui/logo.png")
			} else {
				lines := strings.Split(string(data), "\n")
				for j, line := range lines {
					k, _, ok := strings.Cut(line, "=")
					if ok && (strings.HasPrefix(k, "-brand-") || strings.HasPrefix(k, "brand")) {
						lines[j] = k + "= Blatmetro Browser"
					}
					if ok && strings.TrimSpace(k) == "-vendor-short-name" {
						lines[j] = k + "= Blatmetro"
					}
				}
				data = []byte(strings.Join(lines, "\n"))
			}
		}
		if e = add(n, data); e != nil {
			return e
		}
	}
	if !seen[browserDoc] || !seen["chrome.manifest"] || !seen["defaults/preferences/firefox.js"] {
		return errors.New("Несовместимый набор компонентов Firefox")
	}
	e := fs.WalkDir(assets, "ui", func(p string, d fs.DirEntry, err error) error {
		if err != nil || d.IsDir() {
			return err
		}
		b, err := assets.ReadFile(p)
		if err != nil {
			return err
		}
		return add("blatmetro/"+strings.TrimPrefix(p, "ui/"), b)
	})
	if e != nil {
		return e
	}
	return z.Close()
}

func prepare(root, base string) (string, error) {
	for attempt := 0; attempt < 3; attempt++ {
		ini, e := appIni(root)
		if e != nil {
			return "", e
		}
		result, err := prepareFor(root, base, ini)
		current, e := appIni(root)
		if e != nil {
			return "", e
		}
		if bytes.Equal(ini, current) {
			return result, err
		}
	}
	return "", errors.New("Firefox обновляется. После завершения обновления снова открой Blatmetro.")
}

func prepareFor(root, base string, ini []byte) (string, error) {
	original := filepath.Join(root, "browser", "omni.ja")
	input, e := os.Open(original)
	if e != nil {
		return "", e
	}
	defer input.Close()
	hash := sha256.New()
	hash.Write(ini)
	hash.Write([]byte(revision + boot))
	size, e := io.Copy(hash, input)
	if e != nil {
		return "", e
	}
	fs.WalkDir(assets, ".", func(p string, d fs.DirEntry, e error) error {
		if e == nil && !d.IsDir() {
			b, _ := assets.ReadFile(p)
			hash.Write([]byte(p))
			hash.Write(b)
		}
		return e
	})
	dir := filepath.Join(base, fmt.Sprintf("app-%x", hash.Sum(nil)[:10]))
	result := filepath.Join(dir, "application.ini")
	validCache := func() bool {
		cached, err := os.ReadFile(result)
		return err == nil && bytes.Equal(cached, ini) && exists(filepath.Join(dir, "omni.ja"))
	}
	if validCache() {
		return result, nil
	}
	tmp, e := os.MkdirTemp(base, "prepare-")
	if e != nil {
		return "", e
	}
	defer os.RemoveAll(tmp)
	// Use the very same file that was hashed, even if an updater swaps it.
	z, e := zip.NewReader(input, size)
	if e != nil {
		return "", e
	}
	out, e := os.Create(filepath.Join(tmp, "omni.ja"))
	if e != nil {
		return "", e
	}
	e = transform(out, z)
	ce := out.Close()
	if e != nil {
		return "", e
	}
	if ce != nil {
		return "", ce
	}
	if e = os.WriteFile(filepath.Join(tmp, "application.ini"), ini, 0600); e != nil {
		return "", e
	}
	icons := filepath.Join(tmp, "chrome", "icons", "default")
	if e = os.MkdirAll(icons, 0700); e != nil {
		return "", e
	}
	ico, _ := assets.ReadFile("Blatmetro.ico")
	for _, name := range []string{"default", "main-window"} {
		if e = os.WriteFile(filepath.Join(icons, name+".ico"), ico, 0600); e != nil {
			return "", e
		}
	}
	if e = os.Rename(tmp, dir); e != nil && !validCache() {
		return "", e
	}
	return result, nil
}

func exists(p string) bool { i, e := os.Stat(p); return e == nil && i.Mode().IsRegular() }
func engine(here string) (string, error) {
	list := []string{filepath.Join(here, "runtime")}
	if runtime.GOOS == "windows" {
		for _, v := range []string{"ProgramFiles", "ProgramW6432", "ProgramFiles(x86)", "LOCALAPPDATA"} {
			if s := os.Getenv(v); filepath.IsAbs(s) {
				list = append(list, filepath.Join(s, "Mozilla Firefox"), filepath.Join(s, "Mozilla Firefox ESR"), filepath.Join(s, "Programs", "Mozilla Firefox"))
			}
		}
	} else {
		list = append(list, "/usr/lib/firefox", "/usr/lib/firefox-esr")
	}
	for _, p := range list {
		for _, exe := range []string{"firefox.exe", "firefox", "firefox-esr"} {
			if runtime.GOOS == "windows" && exe != "firefox.exe" {
				continue
			}
			f := filepath.Join(p, exe)
			if exists(f) && exists(filepath.Join(p, "application.ini")) && exists(filepath.Join(p, "browser", "omni.ja")) {
				return f, nil
			}
		}
	}
	return "", errors.New("Gecko не найден. Установи Firefox для компьютера или запусти Get-Gecko.cmd рядом с Blatmetro.exe. Затем снова открой Blatmetro.")
}
func allowedURL(s string) bool {
	u, e := url.Parse(s)
	return e == nil && (u.Scheme == "http" || u.Scheme == "https") && u.Hostname() != "" && u.User == nil && !strings.ContainsAny(s, "\"\r\n\t \\")
}
func run() error {
	self, e := os.Executable()
	if e != nil {
		return e
	}
	here := filepath.Dir(self)
	if len(os.Args) == 2 && (os.Args[1] == "--register" || os.Args[1] == "--unregister") {
		return register(self, os.Args[1] == "--register")
	}
	fx, e := engine(here)
	if e != nil {
		return e
	}
	cache, e := os.UserCacheDir()
	if e != nil {
		return e
	}
	base := filepath.Join(cache, "Blatmetro", "Gecko-02")
	profile := filepath.Join(base, "profile")
	if e = os.MkdirAll(profile, 0700); e != nil {
		return e
	}
	// A repeated shortcut click on a slow disk shouldn't start another window.
	// URL requests must always reach Gecko, even during startup.
	var release func()
	if len(os.Args) == 1 {
		release, e = startupGuard()
		if e != nil || release == nil {
			return e
		}
		defer release()
	}
	ini, e := prepare(filepath.Dir(fx), base)
	if e != nil {
		return e
	}
	args := []string{"-app", ini, "-profile", profile}
	if len(os.Args) == 3 && os.Args[1] == "--url" && allowedURL(os.Args[2]) {
		args = append(args, "-url", os.Args[2])
	}
	os.Unsetenv("XUL_APP_FILE")
	os.Setenv("BLATMETRO_LAUNCHER", self)
	cmd := exec.Command(fx, args...)
	// Keep Firefox from applying a pending update in the middle of this
	// custom -app launch. Ordinary Firefox starts and settings are unaffected.
	cmd.Env = append(os.Environ(), "MOZ_DISABLE_UPDATE_PROCESSING=1")
	cmd.Dir = filepath.Dir(fx)
	cmd.Stdout = os.Stdout
	cmd.Stderr = os.Stderr
	if e = cmd.Start(); e != nil {
		return e
	}
	if release != nil {
		timer := time.AfterFunc(5*time.Second, release)
		defer timer.Stop()
	}
	return cmd.Wait()
}
func main() {
	if e := run(); e != nil {
		showError(e)
		os.Exit(1)
	}
}
