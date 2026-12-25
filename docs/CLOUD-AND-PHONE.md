# Phone use + future cloud arrangement

## Phone (works now)
The Windows PC is the server. The launcher binds the local network, so a phone
on the same Wi-Fi opens `http://<pc-ip>:8765` (exact address in
Settings > Phone Use), logs in with its own account, and gets the same
server-side permissions: cashier = Bill + own history only, no Admin option.
A PWA manifest + icons are served locally for Add to Home Screen. Note: over
plain HTTP on a LAN, some phones limit full PWA install; the browser shortcut
still works. HTTPS/cloud will remove that limit later.

## Cloud (arranged now, off by default)
Nothing is uploaded. Settings > Connection & Cloud (Future) already stores:
cloud server URL, account, workspace/shop ID, device name, stable device ID.
The server forces cloud_sync=off until a real cloud service exists, so it can
never silently turn on.

Design that avoids a rebuild later:
- Branch invoice prefixes (MAIN-1001, BR2-1001) prevent bill-number clashes
  between PCs/branches.
- `app/sync.py` defines the sync bundle format (schema version, device ID,
  branch prefixes, counts, SHA-256 checksum, records). Export/Import works
  today as a file between PCs; later the same bundle can be POSTed to the
  cloud server URL instead.
- Import is merge-only: products by barcode, customers by phone/name, bills
  by invoice number are skipped if present, never overwritten/deleted.
  Secrets (passwords, Recovery Key hash) never travel in a bundle.
- Money is integer paisa and bills are atomic in SQLite WAL, so a future
  sync queue can replay completed transactions safely.

Future cloud work (not in this package): cloud server + accounts, HTTPS,
sync queue with conflict rules, stock ledger for multi-branch stock,
encrypted backup. The local app keeps working without internet either way.
