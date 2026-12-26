// SPDX-License-Identifier: MPL-2.0
package main

import (
	"bytes"
	"context"
	"fmt"
	"os"
	"os/exec"
	"path/filepath"
	"runtime"
	"strings"
	"testing"
	"time"
)

func put(t *testing.T, path, text string) {
	t.Helper()
	if err := os.WriteFile(path, []byte(text), 0600); err != nil {
		t.Fatal(err)
	}
}

func TestVersionSelection(t *testing.T) {
	for _, test := range []struct{ app, platform, want, max string }{
		{"162.0.1", "162.0.2", "162.0.2", "162.0.*"},
		{"162.0.1", "", "162.0.1", "162.0.*"},
		{"162.0", "162.0", "162.0", "162.0.*"},
		{"153.9.0", "153.9.1", "153.9.1", "153.9.*"},
		{"162.0b1", "162.0b1", "162.0b1", "162.0b1"},
		{"162.0b1", "162.0b2", "", ""},
		{"162.0.1", "163.0.0", "", ""},
		{"153.9.0", "153.10.0", "", ""},
		{"162.0.1", "162.0.*", "", ""},
		{"162.0.1", "invalid", "", ""},
	} {
		t.Run(test.app+"-to-"+test.platform, func(t *testing.T) {
			root := t.TempDir()
			put(t, filepath.Join(root, "application.ini"), "\ufeff[App]\r\nVersion="+test.app+"\r\nBuildID=20261201000000\r\n[Other]\r\nVersion=13.0\r\nBuildID=bad\r\n")
			id := "20261201000000"
			if test.platform != "" {
				id = "20261218144139"
				put(t, filepath.Join(root, "platform.ini"), "[Build]\nMilestone = "+test.platform+"\nBuildID="+id+"\n")
			}
			data, err := appIni(root)
			if test.want == "" {
				if err == nil {
					t.Fatalf("accepted incompatible runtime: %s", data)
				}
				return
			}
			if err != nil {
				t.Fatal(err)
			}
			for _, line := range []string{"Version=" + test.want, "BuildID=" + id, "MinVersion=" + test.want, "MaxVersion=" + test.max} {
				if !strings.Contains(string(data), "\n"+line+"\n") {
					t.Fatalf("missing %s in %s", line, data)
				}
			}
		})
	}
}

// Exercise a late 162.0.1 -> 162.0.2 update without changing Firefox.
// Only temporary Blatmetro INIs are used. The runtime really is 162.0.2.
func TestPatchRace(t *testing.T) {
	root := os.Getenv("TEST_PATCH_162")
	if runtime.GOOS != "linux" || root == "" {
		t.Skip("Set TEST_PATCH_162 to a Firefox 162.0.2 Linux directory")
	}
	root, err := filepath.Abs(root)
	if err != nil {
		t.Fatal(err)
	}
	meta, err := appIni(root)
	if err != nil || !bytes.Contains(meta, []byte("\nMinVersion=162.0.2\n")) {
		t.Fatal("Requires Firefox 162.0.2")
	}
	base := t.TempDir()
	fake := t.TempDir()
	put(t, filepath.Join(fake, "application.ini"), "[App]\nVersion=162.0.1\nBuildID=20261201000000\n")
	data, err := appIni(fake)
	if err != nil {
		t.Fatal(err)
	}
	ini, err := prepareFor(root, base, data)
	if err != nil {
		t.Fatal(err)
	}
	for _, old := range []bool{true, false} {
		wd := t.TempDir()
		trial := data
		if old {
			trial = bytes.Replace(data, []byte("MaxVersion=162.0.*"), []byte("MaxVersion=162.0.1"), 1)
		}
		put(t, ini, string(trial))
		profile := filepath.Join(wd, "profile")
		if err := os.Mkdir(profile, 0700); err != nil {
			t.Fatal(err)
		}
		png := filepath.Join(wd, "shot.png")
		ctx, cancel := context.WithTimeout(context.Background(), 25*time.Second)
		cmd := exec.CommandContext(ctx, filepath.Join(root, "firefox"), "-app", ini, "-profile", profile, "--screenshot", png, "about:blank")
		cmd.Env = append(os.Environ(), "HOME="+wd, "MOZ_HEADLESS=1", "MOZ_DISABLE_UPDATE_PROCESSING=1")
		out, e := cmd.CombinedOutput()
		cancel()
		if old {
			if e == nil || !bytes.Contains(out, []byte("Platform version '162.0.2' is not compatible")) {
				t.Fatalf("expected rejection: %v %s", e, out)
			}
			fmt.Println("Reproduced original rejection of 162.0.2")
		} else if e != nil || !exists(png) {
			t.Fatalf("patch upgrade launch failed: %v %s", e, out)
		} else {
			fmt.Println("New launch accepts 162.0.2 after 162.0.1")
		}
	}
	current, err := prepare(root, base)
	if err != nil || current == ini {
		t.Fatalf("wrong cache after update: %v", err)
	}
	again, err := prepare(root, base)
	if err != nil || again != current {
		t.Fatalf("cache not reused: %v", err)
	}
}
