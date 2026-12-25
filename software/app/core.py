"""Core domain + database for Universal Retail POS (Phase 1).

Stdlib only. Money is integer paisa (1 BDT = 100 paisa) everywhere in the
database and API, so hisab is exact -- no floating point money.
Quantities are integer thousandths (1000 = 1 unit) for loose/weight goods.
"""
import hashlib, hmac, json, os, secrets, sqlite3, string
from datetime import datetime, timezone, timedelta
try:
    from zoneinfo import ZoneInfo
    DHAKA = ZoneInfo("Asia/Dhaka")
except Exception:
    # Windows portable runtime has no tzdata; Bangladesh is fixed UTC+6.
    DHAKA = timezone(timedelta(hours=6), "Asia/Dhaka")

def now_iso():
    return datetime.now(timezone.utc).isoformat(timespec="seconds")

def dhaka_now():
    return datetime.now(DHAKA)

def dhaka_today():
    return dhaka_now().date().isoformat()

def taka_to_paisa(v):
    """Accept '123.45', 123.45, 123 -> integer paisa, rounding half-up."""
    from decimal import Decimal, ROUND_HALF_UP
    return int((Decimal(str(v)) * 100).quantize(Decimal("1"), rounding=ROUND_HALF_UP))

def qty_to_milli(v):
    from decimal import Decimal, ROUND_HALF_UP
    return int((Decimal(str(v)) * 1000).quantize(Decimal("1"), rounding=ROUND_HALF_UP))

def line_amount(qty_milli, unit_paisa):
    """qty (thousandths) * unit price (paisa) -> paisa, half-up."""
    return (qty_milli * unit_paisa + 500) // 1000

# ---------- passwords / recovery ----------
def hash_secret(secret, salt=None):
    salt = salt or secrets.token_bytes(16)
    dk = hashlib.pbkdf2_hmac("sha256", secret.encode(), salt, 310_000)
    return salt.hex() + "$" + dk.hex()

def verify_secret(secret, stored):
    try:
        salt_hex, _ = stored.split("$", 1)
        return hmac.compare_digest(hash_secret(secret, bytes.fromhex(salt_hex)), stored)
    except Exception:
        return False

def make_recovery_key():
    alphabet = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"  # no confusing 0/O/1/I/L
    groups = ["".join(secrets.choice(alphabet) for _ in range(4)) for _ in range(4)]
    return "-".join(groups)

def normalize_recovery(k):
    return "".join(c for c in (k or "").upper() if c.isalnum())

# ---------- database ----------
SCHEMA = """
PRAGMA journal_mode=WAL;
PRAGMA synchronous=FULL;
PRAGMA foreign_keys=ON;
CREATE TABLE IF NOT EXISTS settings(k TEXT PRIMARY KEY, v TEXT);
CREATE TABLE IF NOT EXISTS branches(id INTEGER PRIMARY KEY, name TEXT NOT NULL, prefix TEXT NOT NULL DEFAULT 'MAIN', active INTEGER DEFAULT 1);
CREATE TABLE IF NOT EXISTS users(
  id INTEGER PRIMARY KEY, username TEXT UNIQUE NOT NULL, name TEXT NOT NULL,
  designation TEXT DEFAULT '', role TEXT NOT NULL DEFAULT 'cashier',
  branch_id INTEGER REFERENCES branches(id), password_hash TEXT NOT NULL,
  permissions TEXT NOT NULL DEFAULT '{}', active INTEGER DEFAULT 1, created_at TEXT);
CREATE TABLE IF NOT EXISTS sessions(token_hash TEXT PRIMARY KEY, user_id INTEGER, expires_at TEXT);
CREATE TABLE IF NOT EXISTS lookups(id INTEGER PRIMARY KEY, kind TEXT NOT NULL, name TEXT NOT NULL, UNIQUE(kind,name));
CREATE TABLE IF NOT EXISTS products(
  id INTEGER PRIMARY KEY, name TEXT NOT NULL, category TEXT DEFAULT '', brand TEXT DEFAULT '',
  unit TEXT DEFAULT 'pcs', supplier TEXT DEFAULT '', barcode TEXT UNIQUE NOT NULL,
  cost_paisa INTEGER DEFAULT 0, retail_paisa INTEGER DEFAULT 0, wholesale_paisa INTEGER DEFAULT 0,
  stock_milli INTEGER DEFAULT 0, reorder_milli INTEGER DEFAULT 0, expiry TEXT DEFAULT '',
  branch_id INTEGER, active INTEGER DEFAULT 1, created_at TEXT);
CREATE TABLE IF NOT EXISTS customers(
  id INTEGER PRIMARY KEY, name TEXT NOT NULL, type TEXT DEFAULT 'retail', phone TEXT DEFAULT '',
  bkash TEXT DEFAULT '', address TEXT DEFAULT '', credit_limit_paisa INTEGER DEFAULT 0,
  due_paisa INTEGER DEFAULT 0, created_at TEXT);
CREATE TABLE IF NOT EXISTS sales(
  id INTEGER PRIMARY KEY, invoice_no TEXT UNIQUE NOT NULL, branch_id INTEGER, user_id INTEGER,
  customer_id INTEGER, sale_type TEXT DEFAULT 'retail', subtotal_paisa INTEGER, discount_paisa INTEGER DEFAULT 0,
  vat_paisa INTEGER DEFAULT 0, grand_paisa INTEGER, paid_paisa INTEGER DEFAULT 0,
  change_paisa INTEGER DEFAULT 0, due_paisa INTEGER DEFAULT 0, profit_paisa INTEGER DEFAULT 0,
  status TEXT DEFAULT 'paid', note TEXT DEFAULT '', created_at TEXT, business_date TEXT);
CREATE TABLE IF NOT EXISTS sale_items(
  id INTEGER PRIMARY KEY, sale_id INTEGER REFERENCES sales(id), product_id INTEGER, name TEXT,
  qty_milli INTEGER, unit_paisa INTEGER, cost_paisa INTEGER, discount_paisa INTEGER DEFAULT 0, net_paisa INTEGER);
CREATE TABLE IF NOT EXISTS payments(
  id INTEGER PRIMARY KEY, sale_id INTEGER, customer_id INTEGER, method TEXT, amount_paisa INTEGER,
  kind TEXT DEFAULT 'sale', created_at TEXT, business_date TEXT, user_id INTEGER);
CREATE TABLE IF NOT EXISTS expenses(
  id INTEGER PRIMARY KEY, kind TEXT DEFAULT 'shop', category TEXT, amount_paisa INTEGER,
  method TEXT DEFAULT 'Cash', note TEXT DEFAULT '', business_date TEXT, branch_id INTEGER,
  user_id INTEGER, recurring_id INTEGER, created_at TEXT, archived INTEGER DEFAULT 0);
CREATE TABLE IF NOT EXISTS recurring(
  id INTEGER PRIMARY KEY, name TEXT, category TEXT, amount_paisa INTEGER, due_day INTEGER DEFAULT 1,
  kind TEXT DEFAULT 'shop', active INTEGER DEFAULT 1, last_paid_month TEXT DEFAULT '');
CREATE TABLE IF NOT EXISTS loans(
  id INTEGER PRIMARY KEY, lender TEXT, total_paisa INTEGER, paid_paisa INTEGER DEFAULT 0,
  installment_paisa INTEGER DEFAULT 0, due_day INTEGER DEFAULT 1, note TEXT DEFAULT '', created_at TEXT);
CREATE TABLE IF NOT EXISTS month_locks(month TEXT PRIMARY KEY, locked_by INTEGER, locked_at TEXT);
CREATE TABLE IF NOT EXISTS counters(k TEXT PRIMARY KEY, v INTEGER);
CREATE TABLE IF NOT EXISTS audit_log(id INTEGER PRIMARY KEY, user_id INTEGER, action TEXT, detail TEXT, created_at TEXT);
"""

DEFAULT_PERMISSIONS = {
    "admin":   {"billing":1,"inventory":1,"accounting":1,"reports":1,"employees":1,"settings":1,"delete_export":1,"all_branches":1},
    "manager": {"billing":1,"inventory":1,"accounting":1,"reports":1,"employees":0,"settings":0,"delete_export":0,"all_branches":0},
    "cashier": {"billing":1,"inventory":0,"accounting":0,"reports":0,"employees":0,"settings":0,"delete_export":0,"all_branches":0},
}

class DB:
    def __init__(self, path):
        self.path = path
        os.makedirs(os.path.dirname(os.path.abspath(path)), exist_ok=True)
        self.conn = sqlite3.connect(path, check_same_thread=False)
        self.conn.row_factory = sqlite3.Row
        self.conn.executescript(SCHEMA)
        self.conn.execute("PRAGMA journal_mode=WAL")
        self.conn.execute("PRAGMA synchronous=FULL")
        self.conn.execute("""CREATE TABLE IF NOT EXISTS drafts(
          user_id INTEGER, kind TEXT, payload TEXT, updated_at TEXT,
          PRIMARY KEY(user_id,kind))""")
        self.conn.commit()
        self.conn.commit()

    def q(self, sql, args=()):
        return [dict(r) for r in self.conn.execute(sql, args).fetchall()]

    def one(self, sql, args=()):
        r = self.conn.execute(sql, args).fetchone()
        return dict(r) if r else None

    def x(self, sql, args=()):
        cur = self.conn.execute(sql, args)
        return cur.lastrowid

    def setting(self, k, default=""):
        r = self.one("SELECT v FROM settings WHERE k=?", (k,))
        return r["v"] if r else default

    def set_setting(self, k, v):
        self.x("INSERT INTO settings(k,v) VALUES(?,?) ON CONFLICT(k) DO UPDATE SET v=excluded.v", (k, str(v)))

    def audit(self, user_id, action, detail=""):
        self.x("INSERT INTO audit_log(user_id,action,detail,created_at) VALUES(?,?,?,?)",
               (user_id, action, str(detail)[:500], now_iso()))

    def ensure_lookup(self, kind, name):
        name = (name or "").strip()
        if name:
            self.x("INSERT OR IGNORE INTO lookups(kind,name) VALUES(?,?)", (kind, name))
        return name

    def next_counter(self, key):
        self.x("INSERT INTO counters(k,v) VALUES(?,1) ON CONFLICT(k) DO UPDATE SET v=v+1", (key,))
        return self.one("SELECT v FROM counters WHERE k=?", (key,))["v"]

    def generate_barcode(self):
        while True:
            n = self.next_counter("barcode")
            code = "8941" + str(n).zfill(9)  # 13-digit, shop prefix 8941
            if not self.one("SELECT id FROM products WHERE barcode=?", (code,)):
                return code

    def is_month_locked(self, business_date):
        return bool(self.one("SELECT month FROM month_locks WHERE month=?", (business_date[:7],)))

def public_user(u):
    if not u: return None
    perms = dict(DEFAULT_PERMISSIONS.get(u["role"], {}))
    try: perms.update(json.loads(u.get("permissions") or "{}"))
    except Exception: pass
    if u["role"] == "admin":
        perms = {k: 1 for k in DEFAULT_PERMISSIONS["admin"]}
    return {"id": u["id"], "username": u["username"], "name": u["name"],
            "designation": u["designation"], "role": u["role"],
            "branch_id": u["branch_id"], "permissions": perms}

def can(user, perm):
    return bool(public_user(user)["permissions"].get(perm))

# ---------- sale creation (atomic) ----------
class DomainError(Exception):
    pass

def create_sale(db, user, payload):
    """Create a sale atomically: stock, cash, due, profit snapshot, audit.
    payload items: [{product_id, qty_milli, unit_paisa, discount_paisa}]
    payments: [{method, amount_paisa}]  (amount customer gave, per method)
    """
    items = payload.get("items") or []
    if not items:
        raise DomainError("Bill is empty — add at least one product.")
    branch_id = user["branch_id"] or 1
    if payload.get("branch_id") and can(user, "all_branches"):
        branch_id = int(payload["branch_id"])
    sale_type = payload.get("sale_type") if payload.get("sale_type") in ("retail", "wholesale") else "retail"
    customer_id = payload.get("customer_id") or None
    bdate = dhaka_today()
    if db.is_month_locked(bdate):
        raise DomainError("This month is closed/locked by Admin. Bill cannot be added.")
    payments = payload.get("payments") or []
    paid = sum(int(p.get("amount_paisa") or 0) for p in payments)
    discount_total = int(payload.get("discount_paisa") or 0)
    vat = int(payload.get("vat_paisa") or 0)

    with db.conn:  # one transaction: all or nothing
        lines, subtotal, profit = [], 0, 0
        for it in items:
            p = db.one("SELECT * FROM products WHERE id=? AND active=1", (int(it["product_id"]),))
            if not p:
                raise DomainError("A product in this bill no longer exists.")
            qty = int(it["qty_milli"])
            if qty <= 0:
                raise DomainError(f"Quantity for {p['name']} must be more than 0.")
            if qty > p["stock_milli"]:
                have = p["stock_milli"] / 1000
                have = int(have) if have == int(have) else have
                raise DomainError(f"Only {have} {p['unit']} of {p['name']} in stock — cannot bill {qty/1000:g}.")
            unit = int(it.get("unit_paisa") or (p["wholesale_paisa"] if sale_type == "wholesale" and p["wholesale_paisa"] else p["retail_paisa"]))
            disc = int(it.get("discount_paisa") or 0)
            net = line_amount(qty, unit) - disc
            if net < 0: raise DomainError(f"Discount is more than the price of {p['name']}.")
            subtotal += line_amount(qty, unit)
            profit += net - line_amount(qty, p["cost_paisa"])
            lines.append((p, qty, unit, disc, net))
        grand = subtotal - sum(l[3] for l in lines) - discount_total + vat
        if grand < 0: raise DomainError("Discount is more than the bill total.")
        # Due (baki) is allowed only for a named customer, within credit limit.
        due = max(0, grand - paid)
        change = max(0, paid - grand)
        if due > 0:
            if not customer_id:
                raise DomainError("Customer gave less than the bill. Select a customer for baki/due, or take full payment.")
            cust = db.one("SELECT * FROM customers WHERE id=?", (int(customer_id),))
            if not cust: raise DomainError("Selected customer not found.")
            if cust["credit_limit_paisa"] and cust["due_paisa"] + due > cust["credit_limit_paisa"]:
                raise DomainError(f"Credit limit crossed for {cust['name']}. Due would be ৳{(cust['due_paisa']+due)/100:,.2f}.")
        branch = db.one("SELECT * FROM branches WHERE id=?", (branch_id,)) or {"prefix": "MAIN"}
        seq = db.next_counter(f"invoice:{branch_id}")
        invoice_no = f"{branch['prefix']}-{1000 + seq}"
        status = "due" if due > 0 else "paid"
        sale_id = db.x(
            "INSERT INTO sales(invoice_no,branch_id,user_id,customer_id,sale_type,subtotal_paisa,"
            "discount_paisa,vat_paisa,grand_paisa,paid_paisa,change_paisa,due_paisa,profit_paisa,"
            "status,note,created_at,business_date) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
            (invoice_no, branch_id, user["id"], customer_id, sale_type, subtotal,
             discount_total + sum(l[3] for l in lines), vat, grand, min(paid, grand), change, due,
             profit - discount_total, status, payload.get("note", ""), now_iso(), bdate))
        for p, qty, unit, disc, net in lines:
            db.x("INSERT INTO sale_items(sale_id,product_id,name,qty_milli,unit_paisa,cost_paisa,discount_paisa,net_paisa)"
                 " VALUES(?,?,?,?,?,?,?,?)", (sale_id, p["id"], p["name"], qty, unit, p["cost_paisa"], disc, net))
            db.x("UPDATE products SET stock_milli=stock_milli-? WHERE id=?", (qty, p["id"]))
        # Record money actually kept (paid capped at grand); change goes back.
        remaining = min(paid, grand)
        for pay in payments:
            amt = min(int(pay.get("amount_paisa") or 0), remaining)
            if amt <= 0: continue
            method = db.ensure_lookup("payment_method", pay.get("method") or "Cash")
            db.x("INSERT INTO payments(sale_id,customer_id,method,amount_paisa,kind,created_at,business_date,user_id)"
                 " VALUES(?,?,?,?,?,?,?,?)", (sale_id, customer_id, method, amt, "sale", now_iso(), bdate, user["id"]))
            remaining -= amt
        if customer_id and due > 0:
            db.x("UPDATE customers SET due_paisa=due_paisa+? WHERE id=?", (due, int(customer_id)))
        db.audit(user["id"], "sale", f"{invoice_no} grand={grand} due={due}")
    return get_sale(db, sale_id)

def get_sale(db, sale_id):
    s = db.one("SELECT s.*, c.name AS customer_name, u.name AS user_name, b.name AS branch_name "
               "FROM sales s LEFT JOIN customers c ON c.id=s.customer_id "
               "LEFT JOIN users u ON u.id=s.user_id LEFT JOIN branches b ON b.id=s.branch_id WHERE s.id=?", (sale_id,))
    if not s: return None
    s["items"] = db.q("SELECT * FROM sale_items WHERE sale_id=?", (sale_id,))
    s["payments"] = db.q("SELECT * FROM payments WHERE sale_id=? AND kind='sale'", (sale_id,))
    s["paid_given_paisa"] = s["paid_paisa"] + s["change_paisa"]
    return s

def cancel_sale(db, user, sale_id, reason):
    s = db.one("SELECT * FROM sales WHERE id=?", (sale_id,))
    if not s: raise DomainError("Bill not found.")
    if s["status"] == "cancelled": raise DomainError("This bill is already cancelled.")
    with db.conn:
        for it in db.q("SELECT * FROM sale_items WHERE sale_id=?", (sale_id,)):
            db.x("UPDATE products SET stock_milli=stock_milli+? WHERE id=?", (it["qty_milli"], it["product_id"]))
        if s["customer_id"] and s["due_paisa"]:
            db.x("UPDATE customers SET due_paisa=MAX(0,due_paisa-?) WHERE id=?", (s["due_paisa"], s["customer_id"]))
        db.x("UPDATE sales SET status='cancelled', note=? WHERE id=?",
             ((s["note"] + " | Cancelled: " + (reason or "")).strip(" |"), sale_id))
        db.audit(user["id"], "sale_cancel", f"{s['invoice_no']} {reason}")
    return get_sale(db, sale_id)

def collect_due(db, user, customer_id, amount_paisa, method):
    cust = db.one("SELECT * FROM customers WHERE id=?", (customer_id,))
    if not cust: raise DomainError("Customer not found.")
    if amount_paisa <= 0: raise DomainError("Amount must be more than 0.")
    amt = min(amount_paisa, cust["due_paisa"])
    with db.conn:
        db.x("UPDATE customers SET due_paisa=due_paisa-? WHERE id=?", (amt, customer_id))
        db.x("INSERT INTO payments(sale_id,customer_id,method,amount_paisa,kind,created_at,business_date,user_id)"
             " VALUES(NULL,?,?,?,?,?,?,?)",
             (customer_id, db.ensure_lookup("payment_method", method or "Cash"), amt, "due_collection",
              now_iso(), dhaka_today(), user["id"]))
        # Reduce oldest due sales first so records stay truthful.
        left = amt
        for s in db.q("SELECT * FROM sales WHERE customer_id=? AND due_paisa>0 AND status!='cancelled' ORDER BY id", (customer_id,)):
            if left <= 0: break
            take = min(left, s["due_paisa"])
            db.x("UPDATE sales SET due_paisa=due_paisa-?, paid_paisa=paid_paisa+?, "
                 "status=CASE WHEN due_paisa-?<=0 THEN 'paid' ELSE 'due' END WHERE id=?", (take, take, take, s["id"]))
            left -= take
        db.audit(user["id"], "due_collect", f"customer={customer_id} amount={amt}")
    return {"collected_paisa": amt, "due_paisa": cust["due_paisa"] - amt}

def dashboard(db, user, date_from, date_to):
    scope, args = "", [date_from, date_to]
    if not can(user, "all_branches"):
        scope, args = " AND branch_id=?", [date_from, date_to, user["branch_id"]]
    sales = db.one(f"SELECT COUNT(*) n, COALESCE(SUM(grand_paisa),0) grand, COALESCE(SUM(profit_paisa),0) profit, "
                   f"COALESCE(SUM(due_paisa),0) due FROM sales WHERE status!='cancelled' AND business_date BETWEEN ? AND ?{scope}", args)
    cash = db.one("SELECT COALESCE(SUM(amount_paisa),0) amt FROM payments WHERE business_date BETWEEN ? AND ?", [date_from, date_to])
    exp = db.q("SELECT kind, COALESCE(SUM(amount_paisa),0) amt FROM expenses WHERE archived=0 AND business_date BETWEEN ? AND ? GROUP BY kind",
               [date_from, date_to])
    shop_exp = next((e["amt"] for e in exp if e["kind"] == "shop"), 0)
    personal_exp = next((e["amt"] for e in exp if e["kind"] == "personal"), 0)
    stock = db.one("SELECT COUNT(*) n, COALESCE(SUM(stock_milli*cost_paisa/1000),0) value_paisa FROM products WHERE active=1")
    return {"bills": sales["n"], "sales_paisa": sales["grand"], "gross_profit_paisa": sales["profit"],
            "due_paisa": sales["due"], "cash_received_paisa": cash["amt"],
            "shop_expense_paisa": shop_exp, "personal_expense_paisa": personal_exp,
            "net_profit_paisa": sales["profit"] - shop_exp,
            "products": stock["n"], "stock_value_paisa": int(stock["value_paisa"])}

def smart_alerts(db):
    """Local rule-based alerts. No AI, no internet -- calculated on this computer."""
    alerts = []
    today = dhaka_now().date()
    for p in db.q("SELECT * FROM products WHERE active=1"):
        stock = p["stock_milli"] / 1000
        sold30 = db.one("SELECT COALESCE(SUM(qty_milli),0) q FROM sale_items si JOIN sales s ON s.id=si.sale_id "
                        "WHERE si.product_id=? AND s.status!='cancelled' AND s.business_date>=date(?, '-30 days')",
                        (p["id"], today.isoformat()))["q"] / 1000
        per_day = sold30 / 30
        if p["reorder_milli"] and p["stock_milli"] <= p["reorder_milli"]:
            alerts.append({"type": "low_stock", "product": p["name"],
                           "message": f"{p['name']} stock is low ({stock:g} {p['unit']} left)."})
        elif per_day > 0 and stock / per_day <= 7:
            alerts.append({"type": "finishing", "product": p["name"],
                           "message": f"{p['name']} will finish in about {max(1, round(stock/per_day))} days at current sales."})
        if p["expiry"]:
            try:
                days = (datetime.fromisoformat(p["expiry"]).date() - today).days
                if days < 0:
                    alerts.append({"type": "expired", "product": p["name"], "message": f"{p['name']} expired {-days} days ago."})
                elif days <= 30:
                    alerts.append({"type": "expiry", "product": p["name"], "message": f"{p['name']} expires in {days} days."})
            except Exception:
                pass
        if sold30 == 0 and p["stock_milli"] > 0:
            alerts.append({"type": "slow", "product": p["name"],
                           "message": f"{p['name']} had no sale in 30 days (slow product)."})
    fast = db.q("SELECT si.name, SUM(si.qty_milli) q FROM sale_items si JOIN sales s ON s.id=si.sale_id "
                "WHERE s.status!='cancelled' AND s.business_date>=date(?, '-30 days') GROUP BY si.product_id ORDER BY q DESC LIMIT 5",
                (today.isoformat(),))
    for f in fast:
        alerts.append({"type": "fast", "product": f["name"],
                       "message": f"{f['name']} is a fast product ({f['q']/1000:g} sold in 30 days)."})
    return alerts[:50]
