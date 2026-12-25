# Universal Retail POS by Minhajul Islam Tanvir

**Your shop. Your data. Your control.**

A minimal, Apple-style **POS + accounting** system for retail and wholesale
(paikari) shops in Bangladesh. It runs on your own PC — that PC is the
server — works fully offline, keeps every taka of hisab on your own storage,
and is **open source** so anyone can use it, even on a low-end PC.

> No AI. No tracking. No cloud by default. Your privacy stays with you.

---

## 🎬 Watch the videos

| Video | What it shows |
| --- | --- |
| ▶️ [Universal Retail POS — Feature Ad](video/Universal%20Retail%20POS%20-%20Feature%20Ad.mp4) | Every feature working, Apple-style animated motion (2:26, English voice) |
| ▶️ [How to Use Software](video/How%20to%20Use%20Software.mp4) | Step-by-step how to use the software (English voice) |

Scripts and subtitles are in [`video/`](video/), together with the full
[Remotion](https://www.remotion.dev/) source used to render them.

---

## ✨ Features

- **Retail + wholesale (paikari)** — walk-in MRP billing and dealer price,
  bulk quantity, credit limit, baki/due ledger, partial payment collection,
  delivery challan, invoice history
- **Admin Panel and Billing Panel are fully separate** — the Billing Panel has
  no sidebar and **no Admin option at all**, only *Bill* + *My Billing
  History*. Cashiers see only their own branch and their own history, never
  today's total, profit, or cost price
- **First-run Admin sign up** on your own PC/server, with a **Recovery Key**
  if the Admin password is ever lost. Employees, designations, branches and
  permissions are all created from the Admin Panel
- **Fast keyboard billing** — product search on top, Arrow Up/Down to select,
  Enter step-by-step: Product → Payment Method (Cash by default, no popup) →
  Amount → Received (green) → Change → Done. Numpad +/− for quantity,
  editable Tran. Qty / M.R.P / Adjust M.R.P (scales with quantity) / Discount
- **Inventory entry for any product** with full details and **custom / add-new
  everywhere** — category, brand, unit, supplier, payment method, designation.
  Truly universal for any shop
- **Barcode** — scan to bill; if a product has no barcode, one is
  **auto-generated**, with label printing
- **Receipt** shows Grand Total, Paid Amount and Change Back, with invoice
  number — branch/floor/cashier stay off the bill paper
- **Accounting** — sales, gross/net profit, cash, shop expenses, personal
  expenses (cha-nasta kept separate), recurring rent/bills, loan
  paid/remaining, month-close, day/month Excel export
- **Records** — every invoice number searchable; cancelled bills, returns and
  delivery challans are kept as records, never silently erased
- **Daily smart alerts** calculated locally (no AI): low stock, near expiry,
  fast-moving and slow-moving products, reorder suggestions
- **Power-cut protection** — autosave drafts and immediate atomic commits.
  Current gele data harabe na: reopen and continue exactly where you left off
- **Phone use** — same Wi-Fi, open the PC's address on the phone and bill
  from there, with the same permissions
- **Future cloud, arranged now** — cloud sync lives in *Settings* and is
  **OFF by default**; sync bundle export/import and branch invoice prefixes
  are already in place, so going cloud later needs no rebuild
- **Privacy first** — data on your computer/server only, no AI, no tracking,
  no external requests, encrypted-backup design, Admin full freedom to
  export/delete his own data
- **Low-end PC friendly** — lightweight, offline-first, Performance Mode
- **Minimal Apple-style UI** — clean, calm, green selection, smooth button
  float, English interface, Bangladesh (Asia/Dhaka) date/time

---

## 🪟 Use it on Windows (app)

1. Download the customer app ZIP from **Releases** (to be uploaded as a
   release asset: `Universal-Retail-POS-App.zip`, ~53 MB — it contains the
   exe, bundled runtime, both videos and the Bangla README).
2. Unzip it, then double-click **`Universal Retail POS.exe`** — direct app,
   nothing else to install. Keep the black window open; it is the server.
3. First run opens **Admin Sign Up**. Save/print your **Recovery Key** in
   two safe places.
4. Everything else — employees, branches, products, categories, settings —
   is created from the Admin Panel.

The launchers are also in [`release/`](release/) in this repo
(`Universal Retail POS.exe` and a 32-bit build for old Windows). The exe
needs the full app folder around it, so for customers always share the
release ZIP, not the exe alone.

> Windows may show a SmartScreen warning ("Windows protected your PC")
> because the exe is not code-signed yet: **More info → Run anyway**.
> The app sends your data nowhere.

## 🇧🇩 বাংলায় শুরু করুন (Bangla quick start)

1. ZIP ফাইলটি Extract করুন, তারপর **`Universal Retail POS.exe`**-তে
   ডাবল ক্লিক করুন। আলাদা কিছু ইনস্টল করতে হবে না।
2. প্রথমবার **Admin Sign Up** আসবে — দোকানের নাম, আপনার নাম, Username,
   Password দিন। **Recovery Key** প্রিন্ট করে ২টা নিরাপদ জায়গায় রাখুন।
3. Admin Panel থেকে employee, branch, category, product — সব add করুন।
   Product-এর barcode না থাকলে নিজে নিজে তৈরি হয়ে যাবে।
4. Bill করতে product-এর নাম লিখুন, Arrow key দিয়ে select করুন, Enter
   চাপতে চাপতে Payment → Amount → Received → Change → Done।
5. পাইকারি bill-এ dealer price, বাকি/due আর partial payment-ও হবে।
6. ফোন থেকে ব্যবহার করতে একই Wi-Fi-তে Settings-এ দেখানো ঠিকানাটা
   ফোনের browser-এ খুলুন।
7. কারেন্ট গেলেও data হারাবে না — আবার খুললে যেখানে ছিলেন,
   সেখান থেকেই শুরু হবে।

পুরো বাংলা গাইড: [`docs/README-Bangla.md`](docs/README-Bangla.md)

## 💻 Run from source

Requirements: Python 3.11+ (standard library only — nothing to install).

```bash
cd software
python3 run.py              # first run -> Admin Sign Up, http://127.0.0.1:8765
python3 run.py --lan        # also reachable from phone/other devices on shop LAN
python3 -m unittest discover -s tests -v
```

The database is created at `software/data/pos.db` on your own machine
(SQLite, WAL mode). The Windows launcher source is in
[`software/launcher/`](software/launcher/) (Go, cross-compiled).

## 🎥 Re-render the videos

```bash
cd video
npm install
npx remotion render src/index.ts FeatureAd "Universal Retail POS - Feature Ad.mp4"
```

See [`video/README.md`](video/README.md) for details.

## 📁 Repository structure

```
software/   POS + accounting source (Python stdlib + SQLite, Go launcher, tests)
video/      Feature ad + how-to videos, scripts, subtitles, Remotion source
release/    Windows .exe launchers (share the release ZIP with customers)
docs/       Bangla guide, cloud & phone design notes
```

## 🔒 Privacy & data ownership

Your shop data belongs to you. It is stored on your own PC/server, cloud is
off by default, there is no AI and no tracking, and there is no seller
backdoor or license lock. Export or delete everything from the Admin Panel
at any time.

## 📄 License

[MIT](LICENSE) — free for anyone to use.

## 👤 Author

**Minhajul Islam Tanvir**
