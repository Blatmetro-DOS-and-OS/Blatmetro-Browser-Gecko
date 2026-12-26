package main

import (
	"archive/zip"
	"fmt"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

func TestLinks(t *testing.T) {
	for _, s := range []string{"file:///abc", "about:config", "-profile", "http://", "https://a.com --pref", "http://abc@b/", "javascript:alert(1)"} {
		if allowedURL(s) {
			t.Error(s)
		}
	}
	for _, s := range []string{"https://пример.рф", "http://localhost:9000/a", "https://a.org/?q=a%20b"} {
		if !allowedURL(s) {
			t.Error(s)
		}
	}
}
func TestRuntime(t *testing.T) {
	root := os.Getenv("TEST_GECKO")
	if root == "" {
		t.Skip("Set TEST_GECKO")
	}
	base := os.Getenv("TEST_DEST")
	if base == "" {
		base = t.TempDir()
	}
	os.MkdirAll(base, 0700)
	ini, err := prepare(root, base)
	if err != nil {
		t.Fatal(err)
	}
	fmt.Println("APPINI=" + ini)
	result, e := zip.OpenReader(filepath.Join(filepath.Dir(ini), "omni.ja"))
	if e != nil {
		t.Fatal(e)
	}
	defer result.Close()
	for _, f := range result.File {
		b, e := readPart(f)
		if e != nil {
			t.Fatal(f.Name, e)
		}
		if f.Name == browserDoc && !strings.Contains(string(b), "blatmetro/content/window.js") {
			t.Fatal("Missing entrypoint")
		}
	}
}
