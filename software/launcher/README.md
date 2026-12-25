# Windows launcher source

`main.go` builds `Universal Retail POS.exe` (double-click app launcher).
It starts the bundled Python runtime + compiled app (`runtime-app/`)
from the same folder and opens the browser. Data stays in `data/`.

Build (cross-compile from Linux/macOS/Windows with Go installed):

```bash
cd launcher
GOOS=windows GOARCH=amd64 go build -trimpath -ldflags "-s -w" -o "Universal Retail POS.exe" .
GOOS=windows GOARCH=386   go build -trimpath -ldflags "-s -w" -o "Universal Retail POS (32-bit).exe" .
```

Icon: `icon.ico` is embedded via a `.syso` resource generated with
`github.com/akavel/rsrc` before building (see build notes in repo history).
