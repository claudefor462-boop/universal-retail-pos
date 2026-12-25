// Universal Retail POS - Windows app launcher.
// Double-click the .exe: it starts the local server from the bundled
// runtime in the same folder and opens the app in the default browser.
// Data stays in the folder's data/ directory on this PC. No internet,
// no AI, no tracking.
package main

import (
	"bufio"
	"fmt"
	"net"
	"os"
	"os/exec"
	"os/signal"
	"path/filepath"
	"strings"
	"syscall"
	"time"
	"unsafe"
)

const port = "8765"
const appURL = "http://127.0.0.1:" + port

// Python bootstrap: run the compiled app package (runtime-app/app/*.pyc)
// so the customer package needs no visible source folder. Falls back to
// run.py when present (source/development package).
const bootstrap = `
import os, sys, urllib.request, webbrowser
home = os.environ["POS_HOME"]
compiled = os.path.join(home, "runtime-app")
if os.path.isdir(os.path.join(compiled, "app")):
    sys.path.insert(0, compiled)
else:
    sys.path.insert(0, home)
try:
    urllib.request.urlopen("http://127.0.0.1:8765/api/status", timeout=1)
    print("Universal Retail POS is already running - opening it in your browser.")
    webbrowser.open("http://127.0.0.1:8765")
    raise SystemExit(0)
except SystemExit:
    raise
except Exception:
    pass
from app.server import serve
serve(os.path.join(home, "data", "pos.db"), host="0.0.0.0", port=8765, open_browser=False)
`

func setTitle(title string) {
	kernel32 := syscall.NewLazyDLL("kernel32.dll")
	proc := kernel32.NewProc("SetConsoleTitleW")
	p, err := syscall.UTF16PtrFromString(title)
	if err == nil {
		proc.Call(uintptr(unsafe.Pointer(p)))
	}
}

func serverRunning() bool {
	conn, err := net.DialTimeout("tcp", "127.0.0.1:"+port, 800*time.Millisecond)
	if err != nil {
		return false
	}
	defer conn.Close()
	_ = conn.SetDeadline(time.Now().Add(800 * time.Millisecond))
	fmt.Fprintf(conn, "GET /api/status HTTP/1.0\r\nHost: 127.0.0.1\r\n\r\n")
	line, err := bufio.NewReader(conn).ReadString('\n')
	return err == nil && strings.Contains(line, " 200")
}

func openBrowser() {
	// rundll32 is present on every Windows install; no shell quoting issues.
	cmd := exec.Command("rundll32", "url.dll,FileProtocolHandler", appURL)
	_ = cmd.Start()
}

func pause() {
	fmt.Println()
	fmt.Print("Press Enter to close this window...")
	var s string
	fmt.Scanln(&s)
}

func main() {
	setTitle("Universal Retail POS")
	fmt.Println("============================================")
	fmt.Println("  Universal Retail POS")
	fmt.Println("============================================")
	fmt.Println()

	exe, err := os.Executable()
	if err != nil {
		fmt.Println("Could not find the app folder:", err)
		pause()
		os.Exit(1)
	}
	home := filepath.Dir(exe)

	if serverRunning() {
		fmt.Println("Universal Retail POS is already running.")
		fmt.Println("Opening it in your browser...")
		openBrowser()
		time.Sleep(1200 * time.Millisecond)
		return
	}

	arch := strings.ToUpper(os.Getenv("PROCESSOR_ARCHITECTURE"))
	if arch == "X86" && strings.ToUpper(os.Getenv("PROCESSOR_ARCHITEW6432")) == "AMD64" {
		arch = "AMD64"
	}
	runtimeDir := "python-x86"
	if arch == "AMD64" || arch == "ARM64" {
		runtimeDir = "python-x64"
	}
	python := filepath.Join(home, "runtime", runtimeDir, "python.exe")
	if _, err := os.Stat(python); err != nil {
		// Fall back to the other bundled runtime if present.
		other := "python-x64"
		if runtimeDir == "python-x64" {
			other = "python-x86"
		}
		alt := filepath.Join(home, "runtime", other, "python.exe")
		if _, err2 := os.Stat(alt); err2 == nil {
			python = alt
		} else {
			fmt.Println("ERROR: the runtime folder is missing.")
			fmt.Println("Please unzip the full folder again and keep all files together.")
			fmt.Println("Do not move the .exe file alone to another place;")
			fmt.Println("make a desktop shortcut instead.")
			pause()
			os.Exit(1)
		}
	}
	if _, err := os.Stat(filepath.Join(home, "runtime-app", "app")); err != nil {
		if _, err2 := os.Stat(filepath.Join(home, "run.py")); err2 != nil {
			fmt.Println("ERROR: app files are missing from this folder.")
			fmt.Println("Please unzip the full folder again.")
			pause()
			os.Exit(1)
		}
	}
	_ = os.MkdirAll(filepath.Join(home, "data"), 0755)

	fmt.Println("Starting... your browser will open by itself.")
	fmt.Println("Keep this window open while you use the software.")
	fmt.Println("To stop, close this window or press Ctrl+C.")
	fmt.Println("Phone use: same Wi-Fi, then Settings > Phone Use address.")
	fmt.Println()

	cmd := exec.Command(python, "-u", "-c", bootstrap)
	cmd.Dir = home
	cmd.Env = append(os.Environ(), "POS_HOME="+home)
	cmd.Stdout = os.Stdout
	cmd.Stderr = os.Stderr
	cmd.Stdin = os.Stdin
	if err := cmd.Start(); err != nil {
		fmt.Println("Could not start:", err)
		pause()
		os.Exit(1)
	}

	// Let Python handle Ctrl+C and shut down cleanly; Go just waits.
	signal.Ignore(os.Interrupt)

	go func() {
		for i := 0; i < 60; i++ {
			if serverRunning() {
				openBrowser()
				return
			}
			time.Sleep(250 * time.Millisecond)
		}
		fmt.Println("The app is taking long to start. Open this address in your browser:")
		fmt.Println(" ", appURL)
	}()

	err = cmd.Wait()
	fmt.Println()
	if err != nil {
		fmt.Println("Universal Retail POS stopped with an error:", err)
		fmt.Println("Your saved data is safe in the data folder.")
		pause()
		os.Exit(1)
	}
	fmt.Println("Universal Retail POS stopped. All completed entries are already saved.")
	pause()
}
