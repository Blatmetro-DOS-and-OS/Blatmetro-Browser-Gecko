package main

import (
	"fmt"
	"os"
)

func showError(e error)             { fmt.Fprintln(os.Stderr, e) }
func startupGuard() (func(), error) { return func() {}, nil }
func register(string, bool) error   { return fmt.Errorf("Только Windows") }
