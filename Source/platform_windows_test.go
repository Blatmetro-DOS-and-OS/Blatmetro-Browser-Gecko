package main

import "testing"

func TestInitialDoubleClick(t *testing.T) {
	closeFirst, err := startupGuard()
	if err != nil || closeFirst == nil {
		t.Fatalf("first start %v", err)
	}
	defer closeFirst()
	second, err := startupGuard()
	if err != nil || second != nil {
		t.Fatalf("second start %v", err)
	}
	closeFirst()
	third, err := startupGuard()
	if err != nil || third == nil {
		t.Fatalf("new launch %v", err)
	}
	third()
}
