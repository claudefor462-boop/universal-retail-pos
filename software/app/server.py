"""Local server for Universal Retail POS.

The PC where this is installed IS the server: it serves the app on the local
network/localhost and stores everything in a local SQLite database file.
No internet, no AI, no tracking. Other devices on the shop LAN can later
open http://<server-pc-ip>:8765 and log in with their own account.
"""
import csv, io, json, os, secrets, shutil, socket, sqlite3, threading, time, webbrowser
from datetime import datetime, timedelta, timezone
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlparse, parse_qs

from .sync import device_id, export_bundle, import_bundle
from .core import (DB, DomainError, can, cancel_sale, collect_due, create_sale,
                   dashboard, dhaka_today, get_sale,
                   hash_secret, make_recovery_key, normalize_recovery, now_iso,
                   public_user, smart_alerts, verify_secret, DEFAULT_PERMISSIONS)

STATIC_DIR = os.path.join(os.path.dirname(__file__), "static")
LOCK = threading.RLock()

class App:
    def __init__(self, db_path):
        self.db = DB(db_path)
        self.db_path = db_path
        self.port = 8765
        self.host = "127.0.0.1"
        self.backup_dir = os.path.join(os.path.dirname(os.path.abspath(db_path)), "backups")
        os.makedirs(self.backup_dir, exist_ok=True)
        self.auto_backup()

    def auto_backup(self):
        """Daily auto-backup of the database file (keeps last 14)."""
        try:
            stamp = dhaka_today()
            dest = os.path.join(self.backup_dir, f"pos-backup-{stamp}.db")
            if not os.path.exists(dest) and os.path.exists(self.db_path):
                with LOCK:
                    src = sqlite3.connect(self.db_path)
                    dst = sqlite3.connect(dest)
                    with dst:
                        src.backup(dst)
                    src.close(); dst.close()
            files = sorted([f for f in os.listdir(self.backup_dir) if f.startswith("pos-backup-")])
            for old in files[:-14]:
                os.remove(os.path.join(self.backup_dir, old))
        except Exception:
            pass  # backup failure must never block billing

    # ----- auth -----
    def first_run(self):
        return self.db.one("SELECT id FROM users LIMIT 1") is None

    def signup_admin(self, p):
        if not self.first_run():
            raise DomainError("Admin sign up is already done. Please log in.")
        shop = (p.get("shop_name") or "").strip()
        name = (p.get("admin_name") or "").strip()
        username = (p.get("username") or "").strip().lower()
        password = p.get("password") or ""
        branch_name = (p.get("branch_name") or "Main Branch").strip()
        if not shop or not name or not username:
            raise DomainError("Shop name, Admin name and username are required.")
        if len(password) < 6:
            raise DomainError("Password must be at least 6 characters.")
        recovery = make_recovery_key()
        with LOCK, self.db.conn:
            branch_id = self.db.x("INSERT INTO branches(name,prefix) VALUES(?,?)",
                                  (branch_name, (p.get("branch_prefix") or "MAIN").strip().upper()[:8] or "MAIN"))
            uid = self.db.x("INSERT INTO users(username,name,designation,role,branch_id,password_hash,permissions,created_at)"
                            " VALUES(?,?,?,?,?,?,?,?)",
                            (username, name, "Owner / Admin", "admin", branch_id,
                             hash_secret(password), json.dumps(DEFAULT_PERMISSIONS["admin"]), now_iso()))
            self.db.set_setting("shop_name", shop)
            self.db.set_setting("shop_address", p.get("shop_address", ""))
            self.db.set_setting("shop_phone", p.get("shop_phone", ""))
            self.db.set_setting("recovery_hash", hash_secret(normalize_recovery(recovery)))
            self.db.set_setting("cloud_sync", "off")
            self.db.set_setting("cloud_server_url", "")
            self.db.set_setting("cloud_account", "")
            self.db.set_setting("cloud_workspace", "")
            self.db.set_setting("device_name", "Main PC")
            self.db.set_setting("device_id", "PC-" + secrets.token_hex(4).upper())
            self.db.set_setting("performance_mode", "normal")
            for kind, names in {
                "category": ["Grocery", "General"], "unit": ["pcs", "kg", "litre", "packet", "carton", "dozen"],
                "payment_method": ["Cash", "bKash", "Nagad", "Card", "Bank", "Due"],
                "expense_category": ["Rent", "Electricity Bill", "Internet", "Salary", "Transport", "Cha-Nasta"],
                "designation": ["Manager", "Cashier", "Salesman", "Store Keeper"],
            }.items():
                for n in names:
                    self.db.ensure_lookup(kind, n)
            self.db.audit(uid, "admin_signup", shop)
        return uid, recovery

    def login(self, username, password):
        u = self.db.one("SELECT * FROM users WHERE username=? AND active=1", ((username or "").strip().lower(),))
        if not u or not verify_secret(password or "", u["password_hash"]):
            raise DomainError("Username or password is incorrect.")
        token = secrets.token_urlsafe(32)
        token_hash = __import__("hashlib").sha256(token.encode()).hexdigest()
        expires = (datetime.now(timezone.utc) + timedelta(days=7)).isoformat()
        with LOCK, self.db.conn:
            self.db.x("INSERT INTO sessions(token_hash,user_id,expires_at) VALUES(?,?,?)", (token_hash, u["id"], expires))
            self.db.audit(u["id"], "login", "")
        return token, u

    def user_for_token(self, token):
        if not token: return None
        th = __import__("hashlib").sha256(token.encode()).hexdigest()
        row = self.db.one("SELECT u.* FROM sessions s JOIN users u ON u.id=s.user_id "
                          "WHERE s.token_hash=? AND s.expires_at>? AND u.active=1",
                          (th, datetime.now(timezone.utc).isoformat()))
        return row

    def logout(self, token):
        if token:
            th = __import__("hashlib").sha256(token.encode()).hexdigest()
            with LOCK, self.db.conn:
                self.db.x("DELETE FROM sessions WHERE token_hash=?", (th,))

    def reset_with_recovery(self, username, recovery_key, new_password):
        u = self.db.one("SELECT * FROM users WHERE username=? AND role='admin'", ((username or "").strip().lower(),))
        stored = self.db.setting("recovery_hash")
        if not u or not stored or not verify_secret(normalize_recovery(recovery_key), stored):
            raise DomainError("Recovery Key is incorrect.")
        if len(new_password or "") < 6:
            raise DomainError("New password must be at least 6 characters.")
        with LOCK, self.db.conn:
            self.db.x("UPDATE users SET password_hash=? WHERE id=?", (hash_secret(new_password), u["id"]))
            self.db.x("DELETE FROM sessions WHERE user_id=?", (u["id"],))
            self.db.audit(u["id"], "password_recovery", "")


def make_handler(app):
    class H(BaseHTTPRequestHandler):
        protocol_version = "HTTP/1.1"
        def log_message(self, *a): pass

        # ---------- helpers ----------
        def send_json(self, obj, status=200, cookie=None):
            body = json.dumps(obj).encode()
            self.send_response(status)
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.send_header("Content-Length", str(len(body)))
            self.send_header("Cache-Control", "no-store")
            if cookie: self.send_header("Set-Cookie", cookie)
            self.end_headers()
            self.wfile.write(body)

        def send_bytes(self, body, ctype, filename=None):
            self.send_response(200)
            self.send_header("Content-Type", ctype)
            self.send_header("Content-Length", str(len(body)))
            if filename: self.send_header("Content-Disposition", f'attachment; filename="{filename}"')
            self.end_headers()
            self.wfile.write(body)

        def body_json(self):
            n = int(self.headers.get("Content-Length") or 0)
            raw = self.rfile.read(n) if n else b"{}"
            try: return json.loads(raw or b"{}")
            except Exception: raise DomainError("Invalid data sent.")

        def token(self):
            for part in (self.headers.get("Cookie") or "").split(";"):
                part = part.strip()
                if part.startswith("pos_session="):
                    return part.split("=", 1)[1]
            return None

        def require_user(self):
            u = app.user_for_token(self.token())
            if not u: raise PermissionError("Please log in.")
            return u

        def require(self, user, perm):
            if not can(user, perm):
                raise PermissionError("Access denied — ask Admin.")

        # ---------- routing ----------
        def do_GET(self):
            try: self.route_get()
            except PermissionError as e: self.send_json({"error": str(e)}, 403)
            except DomainError as e: self.send_json({"error": str(e)}, 400)
            except BrokenPipeError: pass
            except Exception as e: self.send_json({"error": f"Server error: {e}"}, 500)

        def do_POST(self):
            try: self.route_post()
            except PermissionError as e: self.send_json({"error": str(e)}, 403)
            except DomainError as e: self.send_json({"error": str(e)}, 400)
            except BrokenPipeError: pass
            except Exception as e: self.send_json({"error": f"Server error: {e}"}, 500)

        def route_get(self):
            url = urlparse(self.path); path = url.path
            qs = {k: v[0] for k, v in parse_qs(url.query).items()}
            db = app.db
            if path in ("/", "/index.html"):
                return self.static("index.html", "text/html; charset=utf-8")
            if path == "/styles.css": return self.static("styles.css", "text/css")
            if path == "/app.js": return self.static("app.js", "application/javascript")
            if path == "/manifest.webmanifest": return self.static("manifest.webmanifest", "application/manifest+json")
            if path == "/icon-192.png": return self.static("icon-192.png", "image/png")
            if path == "/icon-512.png": return self.static("icon-512.png", "image/png")
            if path == "/api/status":
                u = app.user_for_token(self.token())
                return self.send_json({"first_run": app.first_run(),
                    "shop_name": db.setting("shop_name", "Universal Retail Store"),
                    "user": public_user(u) if u else None,
                    "today": dhaka_today()})
            user = self.require_user()
            with LOCK:
                if path == "/api/me":
                    branch = db.one("SELECT * FROM branches WHERE id=?", (user["branch_id"],))
                    return self.send_json({"user": public_user(user), "branch": branch,
                        "shop": {k: db.setting(k) for k in ("shop_name","shop_address","shop_phone","performance_mode","cloud_sync","cloud_server_url","cloud_account","cloud_workspace","device_name","receipt_footer")},
                        "device_id": device_id(db) if can(user, "settings") else "", "port": app.port,
                        "lan_ips": lan_ips() if can(user, "settings") else [],
                        "today": dhaka_today()})
                if path == "/api/lookups":
                    out = {}
                    for r in db.q("SELECT kind,name FROM lookups ORDER BY kind,name"):
                        out.setdefault(r["kind"], []).append(r["name"])
                    out["branches"] = db.q("SELECT * FROM branches WHERE active=1")
                    return self.send_json(out)
                if path == "/api/products":
                    q = (qs.get("q") or "").strip()
                    if q:
                        rows = db.q("SELECT * FROM products WHERE active=1 AND (name LIKE ? OR barcode=? OR category LIKE ?) ORDER BY name LIMIT 50",
                                    (f"%{q}%", q, f"%{q}%"))
                    else:
                        rows = db.q("SELECT * FROM products WHERE active=1 ORDER BY name LIMIT 500")
                    if not can(user, "accounting") and user["role"] == "cashier":
                        for r in rows: r.pop("cost_paisa", None)
                    return self.send_json({"products": rows})
                if path == "/api/customers":
                    return self.send_json({"customers": db.q("SELECT * FROM customers ORDER BY name LIMIT 500")})
                if path == "/api/sales":
                    # Cashier/employee: only own history, own branch. Admin/manager per permission.
                    where, args = ["1=1"], []
                    if user["role"] == "cashier" or not can(user, "reports"):
                        where.append("s.user_id=?"); args.append(user["id"])
                    if not can(user, "all_branches"):
                        where.append("s.branch_id=?"); args.append(user["branch_id"])
                    if qs.get("q"):
                        where.append("(s.invoice_no LIKE ? OR c.name LIKE ?)"); args += [f"%{qs['q']}%", f"%{qs['q']}%"]
                    rows = db.q("SELECT s.*, c.name customer_name, u.name user_name FROM sales s "
                                "LEFT JOIN customers c ON c.id=s.customer_id LEFT JOIN users u ON u.id=s.user_id "
                                f"WHERE {' AND '.join(where)} ORDER BY s.id DESC LIMIT 200", args)
                    if user["role"] == "cashier":
                        for r in rows: r.pop("profit_paisa", None)
                    return self.send_json({"sales": rows})
                if path.startswith("/api/sales/"):
                    s = get_sale(db, int(path.split("/")[-1]))
                    if not s: raise DomainError("Bill not found.")
                    if user["role"] == "cashier" and s["user_id"] != user["id"]:
                        raise PermissionError("Access denied — ask Admin.")
                    if not can(user, "all_branches") and s["branch_id"] != user["branch_id"]:
                        raise PermissionError("Access denied — ask Admin.")
                    if user["role"] == "cashier": s.pop("profit_paisa", None)
                    return self.send_json({"sale": s})
                if path == "/api/dashboard":
                    self.require(user, "accounting")
                    frm = qs.get("from") or dhaka_today(); to = qs.get("to") or dhaka_today()
                    return self.send_json({"dashboard": dashboard(db, user, frm, to), "alerts": smart_alerts(db)})
                if path == "/api/expenses":
                    self.require(user, "accounting")
                    return self.send_json({"expenses": db.q("SELECT * FROM expenses WHERE archived=0 ORDER BY business_date DESC, id DESC LIMIT 300"),
                                           "recurring": db.q("SELECT * FROM recurring WHERE active=1"),
                                           "loans": db.q("SELECT * FROM loans ORDER BY id DESC")})
                if path == "/api/employees":
                    self.require(user, "employees")
                    rows = db.q("SELECT id,username,name,designation,role,branch_id,permissions,active FROM users ORDER BY id")
                    return self.send_json({"employees": rows, "branches": db.q("SELECT * FROM branches WHERE active=1")})
                if path == "/api/audit":
                    self.require(user, "settings")
                    return self.send_json({"audit": db.q("SELECT a.*, u.name user_name FROM audit_log a LEFT JOIN users u ON u.id=a.user_id ORDER BY a.id DESC LIMIT 200")})
                if path == "/api/draft":
                    kind = qs.get("kind") or "pos"
                    row = db.one("SELECT payload,updated_at FROM drafts WHERE user_id=? AND kind=?", (user["id"], kind))
                    return self.send_json({"draft": json.loads(row["payload"]) if row else None,
                                           "updated_at": row["updated_at"] if row else None})
                if path == "/api/export":
                    self.require(user, "delete_export")
                    return self.export(qs.get("kind") or "sales", qs)
                if path == "/api/sync/export":
                    self.require(user, "settings")
                    bundle = export_bundle(db)
                    with db.conn: db.audit(user["id"], "sync_export", bundle["device_id"])
                    return self.send_bytes(json.dumps(bundle, ensure_ascii=False, indent=1).encode(),
                                           "application/json", f"pos-sync-bundle-{dhaka_today()}.json")
                if path == "/api/backup":
                    self.require(user, "delete_export")
                    app.auto_backup()
                    with open(app.db_path, "rb") as f: data = f.read()
                    with db.conn: db.audit(user["id"], "backup_download", "")
                    return self.send_bytes(data, "application/octet-stream", f"pos-backup-{dhaka_today()}.db")
            raise DomainError("Not found.")

        def export(self, kind, qs):
            db = app.db
            frm, to = qs.get("from") or "0000-01-01", qs.get("to") or "9999-12-31"
            if kind == "sales":
                rows = db.q("SELECT invoice_no,business_date,sale_type,grand_paisa/100.0 grand_taka,paid_paisa/100.0 paid_taka,"
                            "due_paisa/100.0 due_taka,profit_paisa/100.0 profit_taka,status FROM sales "
                            "WHERE business_date BETWEEN ? AND ? ORDER BY id", (frm, to))
            elif kind == "expenses":
                rows = db.q("SELECT business_date,kind,category,amount_paisa/100.0 amount_taka,method,note FROM expenses "
                            "WHERE archived=0 AND business_date BETWEEN ? AND ? ORDER BY id", (frm, to))
            else:
                rows = db.q("SELECT name,category,brand,unit,barcode,cost_paisa/100.0 cost_taka,retail_paisa/100.0 retail_taka,"
                            "wholesale_paisa/100.0 wholesale_taka,stock_milli/1000.0 stock,expiry FROM products WHERE active=1 ORDER BY name")
            buf = io.StringIO()
            if rows:
                w = csv.DictWriter(buf, fieldnames=list(rows[0].keys())); w.writeheader(); w.writerows(rows)
            # .csv opens directly in Excel; UTF-8 BOM so Bangla/৳ show correctly.
            return self.send_bytes(b"\xef\xbb\xbf" + buf.getvalue().encode(),
                                   "text/csv; charset=utf-8", f"{kind}-{dhaka_today()}.csv")

        def static(self, name, ctype):
            p = os.path.join(STATIC_DIR, name)
            with open(p, "rb") as f: data = f.read()
            self.send_bytes(data, ctype)

        def route_post(self):
            path = urlparse(self.path).path
            p = self.body_json()
            db = app.db
            if path == "/api/signup":
                with LOCK:
                    uid, recovery = app.signup_admin(p)
                    token, u = app.login(p["username"], p["password"])
                cookie = f"pos_session={token}; HttpOnly; SameSite=Lax; Path=/; Max-Age=604800"
                return self.send_json({"user": public_user(u), "recovery_key": recovery}, cookie=cookie)
            if path == "/api/login":
                if app.first_run():
                    raise DomainError("First set up Admin sign up.")
                token, u = app.login(p.get("username"), p.get("password"))
                cookie = f"pos_session={token}; HttpOnly; SameSite=Lax; Path=/; Max-Age=604800"
                return self.send_json({"user": public_user(u)}, cookie=cookie)
            if path == "/api/recover":
                app.reset_with_recovery(p.get("username"), p.get("recovery_key"), p.get("new_password"))
                return self.send_json({"ok": True})
            user = self.require_user()
            with LOCK:
                if path == "/api/logout":
                    app.logout(self.token())
                    return self.send_json({"ok": True}, cookie="pos_session=; HttpOnly; Path=/; Max-Age=0")
                if path == "/api/draft":
                    kind = p.get("kind") or "pos"
                    if p.get("clear"):
                        with db.conn: db.x("DELETE FROM drafts WHERE user_id=? AND kind=?", (user["id"], kind))
                    else:
                        with db.conn:
                            db.x("INSERT INTO drafts(user_id,kind,payload,updated_at) VALUES(?,?,?,?) "
                                 "ON CONFLICT(user_id,kind) DO UPDATE SET payload=excluded.payload, updated_at=excluded.updated_at",
                                 (user["id"], kind, json.dumps(p.get("payload") or {}), now_iso()))
                    return self.send_json({"ok": True, "saved_at": now_iso()})
                if path == "/api/sales":
                    self.require(user, "billing")
                    sale = create_sale(db, user, p)
                    with db.conn: db.x("DELETE FROM drafts WHERE user_id=? AND kind='pos'", (user["id"],))
                    app.auto_backup()
                    if user["role"] == "cashier": sale.pop("profit_paisa", None)
                    return self.send_json({"sale": sale})
                if path.startswith("/api/sales/") and path.endswith("/cancel"):
                    self.require(user, "accounting")  # cashier cannot cancel alone
                    sale = cancel_sale(db, user, int(path.split("/")[-2]), p.get("reason", ""))
                    return self.send_json({"sale": sale})
                if path == "/api/products":
                    self.require(user, "inventory")
                    return self.send_json({"product": self.save_product(user, p)})
                if path == "/api/customers":
                    if not (can(user, "billing") or can(user, "accounting")):
                        raise PermissionError("Access denied — ask Admin.")
                    with db.conn:
                        db.ensure_lookup("customer_type", p.get("type") or "retail")
                        cid = db.x("INSERT INTO customers(name,type,phone,bkash,address,credit_limit_paisa,created_at)"
                                   " VALUES(?,?,?,?,?,?,?)",
                                   ((p.get("name") or "").strip(), p.get("type") or "retail", p.get("phone",""),
                                    p.get("bkash",""), p.get("address",""), int(p.get("credit_limit_paisa") or 0), now_iso()))
                        if not (p.get("name") or "").strip(): raise DomainError("Customer name is required.")
                        db.audit(user["id"], "customer_add", p.get("name"))
                    return self.send_json({"customer": db.one("SELECT * FROM customers WHERE id=?", (cid,))})
                if path == "/api/due/collect":
                    self.require(user, "accounting")
                    return self.send_json(collect_due(db, user, int(p["customer_id"]),
                                                      int(p.get("amount_paisa") or 0), p.get("method") or "Cash"))
                if path == "/api/expenses":
                    self.require(user, "accounting")
                    bdate = p.get("business_date") or dhaka_today()
                    if db.is_month_locked(bdate):
                        raise DomainError("This month is closed/locked by Admin.")
                    with db.conn:
                        cat = db.ensure_lookup("expense_category", p.get("category") or "General")
                        method = db.ensure_lookup("payment_method", p.get("method") or "Cash")
                        eid = db.x("INSERT INTO expenses(kind,category,amount_paisa,method,note,business_date,branch_id,user_id,created_at)"
                                   " VALUES(?,?,?,?,?,?,?,?,?)",
                                   (p.get("kind") if p.get("kind") in ("shop","personal") else "shop", cat,
                                    int(p.get("amount_paisa") or 0), method, p.get("note",""), bdate,
                                    user["branch_id"], user["id"], now_iso()))
                        db.x("DELETE FROM drafts WHERE user_id=? AND kind='expense'", (user["id"],))
                        db.audit(user["id"], "expense_add", f"{cat} {p.get('amount_paisa')}")
                    return self.send_json({"expense": db.one("SELECT * FROM expenses WHERE id=?", (eid,))})
                if path == "/api/recurring":
                    self.require(user, "accounting")
                    with db.conn:
                        rid = db.x("INSERT INTO recurring(name,category,amount_paisa,due_day,kind) VALUES(?,?,?,?,?)",
                                   (p.get("name"), db.ensure_lookup("expense_category", p.get("category") or p.get("name")),
                                    int(p.get("amount_paisa") or 0), int(p.get("due_day") or 1),
                                    p.get("kind") if p.get("kind") in ("shop","personal") else "shop"))
                    return self.send_json({"recurring": db.one("SELECT * FROM recurring WHERE id=?", (rid,))})
                if path.startswith("/api/recurring/") and path.endswith("/pay"):
                    self.require(user, "accounting")
                    r = db.one("SELECT * FROM recurring WHERE id=?", (int(path.split("/")[-2]),))
                    if not r: raise DomainError("Recurring expense not found.")
                    month = dhaka_today()[:7]
                    with db.conn:
                        db.x("INSERT INTO expenses(kind,category,amount_paisa,method,note,business_date,branch_id,user_id,recurring_id,created_at)"
                             " VALUES(?,?,?,'Cash',?,?,?,?,?,?)",
                             (r["kind"], r["category"], r["amount_paisa"], r["name"], dhaka_today(),
                              user["branch_id"], user["id"], r["id"], now_iso()))
                        db.x("UPDATE recurring SET last_paid_month=? WHERE id=?", (month, r["id"]))
                    return self.send_json({"ok": True})
                if path == "/api/loans":
                    self.require(user, "accounting")
                    with db.conn:
                        lid = db.x("INSERT INTO loans(lender,total_paisa,installment_paisa,due_day,note,created_at) VALUES(?,?,?,?,?,?)",
                                   (p.get("lender"), int(p.get("total_paisa") or 0),
                                    int(p.get("installment_paisa") or 0), int(p.get("due_day") or 1), p.get("note",""), now_iso()))
                    return self.send_json({"loan": db.one("SELECT * FROM loans WHERE id=?", (lid,))})
                if path.startswith("/api/loans/") and path.endswith("/pay"):
                    self.require(user, "accounting")
                    loan = db.one("SELECT * FROM loans WHERE id=?", (int(path.split("/")[-2]),))
                    if not loan: raise DomainError("Loan not found.")
                    amt = min(int(p.get("amount_paisa") or 0), loan["total_paisa"] - loan["paid_paisa"])
                    if amt <= 0: raise DomainError("Nothing left to pay on this loan.")
                    with db.conn:
                        db.x("UPDATE loans SET paid_paisa=paid_paisa+? WHERE id=?", (amt, loan["id"]))
                        db.audit(user["id"], "loan_pay", f"{loan['lender']} {amt}")
                    return self.send_json({"loan": db.one("SELECT * FROM loans WHERE id=?", (loan["id"],))})
                if path == "/api/employees":
                    self.require(user, "employees")
                    role = p.get("role") if p.get("role") in ("manager", "cashier") else "cashier"
                    if len(p.get("password") or "") < 6:
                        raise DomainError("Employee password must be at least 6 characters.")
                    perms = dict(DEFAULT_PERMISSIONS[role])
                    for k, v in (p.get("permissions") or {}).items():
                        if k in perms: perms[k] = 1 if v else 0
                    try:
                        with db.conn:
                            db.ensure_lookup("designation", p.get("designation") or "")
                            uid = db.x("INSERT INTO users(username,name,designation,role,branch_id,password_hash,permissions,created_at)"
                                       " VALUES(?,?,?,?,?,?,?,?)",
                                       ((p.get("username") or "").strip().lower(), (p.get("name") or "").strip(),
                                        p.get("designation",""), role, int(p.get("branch_id") or user["branch_id"] or 1),
                                        hash_secret(p["password"]), json.dumps(perms), now_iso()))
                            db.audit(user["id"], "employee_add", p.get("username"))
                    except sqlite3.IntegrityError:
                        raise DomainError("This username is already used. Give a different username.")
                    return self.send_json({"employee": db.one(
                        "SELECT id,username,name,designation,role,branch_id,permissions,active FROM users WHERE id=?", (uid,))})
                if path == "/api/branches":
                    self.require(user, "settings")
                    with db.conn:
                        bid = db.x("INSERT INTO branches(name,prefix) VALUES(?,?)",
                                   ((p.get("name") or "").strip(), (p.get("prefix") or "BR").strip().upper()[:8]))
                        db.audit(user["id"], "branch_add", p.get("name"))
                    return self.send_json({"branch": db.one("SELECT * FROM branches WHERE id=?", (bid,))})
                if path == "/api/lookups":
                    # Custom add-new everywhere (category/brand/unit/supplier/payment/designation...)
                    kind = (p.get("kind") or "").strip(); name = (p.get("name") or "").strip()
                    if not kind or not name: raise DomainError("Category name is required.")
                    with db.conn: db.ensure_lookup(kind, name)
                    return self.send_json({"ok": True, "kind": kind, "name": name})
                if path == "/api/settings":
                    self.require(user, "settings")
                    with db.conn:
                        for k in ("shop_name","shop_address","shop_phone","receipt_footer","performance_mode",
                                  "cloud_server_url","cloud_account","cloud_workspace","device_name"):
                            if k in p: db.set_setting(k, p[k])
                        # Future cloud is arranged but not live: never silently turn on.
                        db.set_setting("cloud_sync", "off")
                        db.audit(user["id"], "settings", ",".join(p.keys()))
                    return self.send_json({"ok": True})
                if path == "/api/sync/import":
                    self.require(user, "settings")
                    return self.send_json({"result": import_bundle(db, user, p.get("bundle") or p)})
                if path == "/api/month/close":
                    self.require(user, "settings")
                    month = p.get("month") or dhaka_today()[:7]
                    with db.conn:
                        db.x("INSERT OR IGNORE INTO month_locks(month,locked_by,locked_at) VALUES(?,?,?)",
                             (month, user["id"], now_iso()))
                        db.audit(user["id"], "month_close", month)
                    return self.send_json({"ok": True, "month": month})
                if path == "/api/month/unlock":
                    self.require(user, "settings")
                    with db.conn:
                        db.x("DELETE FROM month_locks WHERE month=?", (p.get("month"),))
                        db.audit(user["id"], "month_unlock", p.get("month"))
                    return self.send_json({"ok": True})
            raise DomainError("Not found.")

        def save_product(self, user, p):
            db = app.db
            name = (p.get("name") or "").strip()
            if not name: raise DomainError("Product name is required.")
            with db.conn:
                for kind, field in (("category","category"),("brand","brand"),("unit","unit"),("supplier","supplier")):
                    db.ensure_lookup(kind, p.get(field) or "")
                barcode = (p.get("barcode") or "").strip()
                pid = p.get("id")
                if pid:
                    old = db.one("SELECT * FROM products WHERE id=?", (int(pid),))
                    if not old: raise DomainError("Product not found.")
                    barcode = barcode or old["barcode"]
                    clash = db.one("SELECT id FROM products WHERE barcode=? AND id!=?", (barcode, int(pid)))
                    if clash: raise DomainError("This barcode is already used by another product.")
                    db.x("UPDATE products SET name=?,category=?,brand=?,unit=?,supplier=?,barcode=?,cost_paisa=?,"
                         "retail_paisa=?,wholesale_paisa=?,stock_milli=?,reorder_milli=?,expiry=? WHERE id=?",
                         (name, p.get("category",""), p.get("brand",""), p.get("unit") or "pcs", p.get("supplier",""),
                          barcode, int(p.get("cost_paisa") or 0), int(p.get("retail_paisa") or 0),
                          int(p.get("wholesale_paisa") or 0), int(p.get("stock_milli") or 0),
                          int(p.get("reorder_milli") or 0), p.get("expiry",""), int(pid)))
                    db.audit(user["id"], "product_update", name)
                    return db.one("SELECT * FROM products WHERE id=?", (int(pid),))
                if barcode and db.one("SELECT id FROM products WHERE barcode=?", (barcode,)):
                    raise DomainError("This barcode is already used by another product.")
                if not barcode:
                    barcode = db.generate_barcode()  # no barcode? auto-generate
                pid = db.x("INSERT INTO products(name,category,brand,unit,supplier,barcode,cost_paisa,retail_paisa,"
                           "wholesale_paisa,stock_milli,reorder_milli,expiry,branch_id,created_at)"
                           " VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
                           (name, p.get("category",""), p.get("brand",""), p.get("unit") or "pcs", p.get("supplier",""),
                            barcode, int(p.get("cost_paisa") or 0), int(p.get("retail_paisa") or 0),
                            int(p.get("wholesale_paisa") or 0), int(p.get("stock_milli") or 0),
                            int(p.get("reorder_milli") or 0), p.get("expiry",""), user["branch_id"], now_iso()))
                db.x("DELETE FROM drafts WHERE user_id=? AND kind='product'", (user["id"],))
                db.audit(user["id"], "product_add", f"{name} {barcode}")
                return db.one("SELECT * FROM products WHERE id=?", (pid,))
    return H

def lan_ips():
    ips = []
    try:
        for info in socket.getaddrinfo(socket.gethostname(), None, socket.AF_INET):
            ip = info[4][0]
            if ip not in ips and not ip.startswith("127."):
                ips.append(ip)
    except Exception:
        pass
    try:
        sock = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        sock.connect(("8.8.8.8", 80))  # route lookup only, sends no shop data
        ip = sock.getsockname()[0]
        sock.close()
        if ip not in ips and not ip.startswith("127."):
            ips.insert(0, ip)
    except Exception:
        pass
    return ips

def serve(db_path, host="127.0.0.1", port=8765, open_browser=False):
    app = App(db_path)
    app.host, app.port = host, port
    httpd = ThreadingHTTPServer((host, port), make_handler(app))
    print("Universal Retail POS is running. Keep this window open.")
    print(f"On this PC:  http://127.0.0.1:{port}")
    if host == "0.0.0.0":
        for ip in lan_ips():
            print(f"On phone (same Wi-Fi):  http://{ip}:{port}")
    print(f"Database: {db_path}")
    print("Close this window / press Ctrl+C to stop. Completed entries are already saved.")
    if open_browser:
        threading.Timer(1.0, lambda: webbrowser.open(f"http://127.0.0.1:{port}")).start()
    try:
        httpd.serve_forever()
    except KeyboardInterrupt:
        print("\nStopped. All completed entries are already saved.")
    return httpd
