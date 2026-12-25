"""Future-cloud sync bundle: export/import design, ready now.

Cloud sync itself is OFF and no data is uploaded anywhere. This module is the
arrangement made in advance so the software can become cloud-based later
without a rebuild:

- Every installed PC gets a stable ``device_id`` (Settings).
- Invoice numbers already carry a branch prefix (MAIN-1001, BR2-1001...), so
  bills made on different PCs/branches do not clash when merged.
- A sync bundle is one JSON file: manifest (schema version, device, branch
  prefixes, export time, counts, SHA-256 checksum) + records.
- Import is merge-only and non-destructive: existing products (by barcode),
  customers (by phone/name) and bills (by invoice number) are skipped, never
  overwritten or deleted. Imported bills are records; local stock/due stays
  the authority on this PC (a future cloud version will use a stock ledger).
- Later, the same bundle format can be sent to a cloud server URL from
  Settings instead of a file -- the record format does not change.
"""
import hashlib, json, secrets

from .core import DomainError, now_iso

SCHEMA_VERSION = 1
TABLES = ("branches", "lookups", "products", "customers", "sales",
          "sale_items", "payments", "expenses", "recurring", "loans")
# Settings that may travel in a bundle. Secrets never travel.
SAFE_SETTINGS = ("shop_name", "shop_address", "shop_phone", "receipt_footer")


def device_id(db):
    did = db.setting("device_id")
    if not did:
        did = "PC-" + secrets.token_hex(4).upper()
        with db.conn:
            db.set_setting("device_id", did)
    return did


def _checksum(payload):
    raw = json.dumps(payload, sort_keys=True, ensure_ascii=False).encode()
    return hashlib.sha256(raw).hexdigest()


def export_bundle(db):
    data = {t: db.q(f"SELECT * FROM {t} ORDER BY id") for t in TABLES}
    data["settings"] = {k: db.setting(k) for k in SAFE_SETTINGS}
    bundle = {
        "app": "universal-retail-pos",
        "schema_version": SCHEMA_VERSION,
        "exported_at": now_iso(),
        "device_id": device_id(db),
        "branch_prefixes": [b["prefix"] for b in data["branches"]],
        "counts": {t: len(data[t]) for t in TABLES},
        "data": data,
    }
    bundle["checksum"] = _checksum(data)
    return bundle


def import_bundle(db, user, bundle):
    if not isinstance(bundle, dict) or bundle.get("app") != "universal-retail-pos":
        raise DomainError("This is not a Universal Retail POS sync bundle.")
    if bundle.get("schema_version") != SCHEMA_VERSION:
        raise DomainError("Sync bundle version does not match this software version.")
    data = bundle.get("data") or {}
    if bundle.get("checksum") != _checksum(data):
        raise DomainError("Sync bundle is damaged (checksum does not match). Nothing was imported.")
    added = {t: 0 for t in TABLES}
    skipped = {t: 0 for t in TABLES}
    with db.conn:
        # Branches matched by invoice prefix -> local id map.
        branch_map = {}
        for b in data.get("branches", []):
            row = db.one("SELECT id FROM branches WHERE prefix=?", (b["prefix"],))
            if row:
                branch_map[b["id"]] = row["id"]; skipped["branches"] += 1
            else:
                branch_map[b["id"]] = db.x("INSERT INTO branches(name,prefix,active) VALUES(?,?,1)",
                                           (b["name"], b["prefix"]))
                added["branches"] += 1
        default_branch = user["branch_id"] or (next(iter(branch_map.values()), 1))
        for l in data.get("lookups", []):
            before = db.one("SELECT id FROM lookups WHERE kind=? AND name=?", (l["kind"], l["name"]))
            db.ensure_lookup(l["kind"], l["name"])
            added["lookups" if not before else "lookups"] += 0 if before else 1
            if before: skipped["lookups"] += 1
        product_map = {}
        for p in data.get("products", []):
            row = db.one("SELECT id FROM products WHERE barcode=?", (p["barcode"],))
            if row:
                product_map[p["id"]] = row["id"]; skipped["products"] += 1; continue
            product_map[p["id"]] = db.x(
                "INSERT INTO products(name,category,brand,unit,supplier,barcode,cost_paisa,retail_paisa,"
                "wholesale_paisa,stock_milli,reorder_milli,expiry,branch_id,active,created_at)"
                " VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
                (p["name"], p.get("category", ""), p.get("brand", ""), p.get("unit") or "pcs",
                 p.get("supplier", ""), p["barcode"], p.get("cost_paisa", 0), p.get("retail_paisa", 0),
                 p.get("wholesale_paisa", 0), p.get("stock_milli", 0), p.get("reorder_milli", 0),
                 p.get("expiry", ""), branch_map.get(p.get("branch_id"), default_branch),
                 p.get("active", 1), p.get("created_at") or now_iso()))
            added["products"] += 1
        customer_map = {}
        for c in data.get("customers", []):
            row = None
            if c.get("phone"):
                row = db.one("SELECT id FROM customers WHERE phone=?", (c["phone"],))
            if not row:
                row = db.one("SELECT id FROM customers WHERE name=? AND type=?", (c["name"], c.get("type", "retail")))
            if row:
                customer_map[c["id"]] = row["id"]; skipped["customers"] += 1; continue
            customer_map[c["id"]] = db.x(
                "INSERT INTO customers(name,type,phone,bkash,address,credit_limit_paisa,due_paisa,created_at)"
                " VALUES(?,?,?,?,?,?,?,?)",
                (c["name"], c.get("type", "retail"), c.get("phone", ""), c.get("bkash", ""),
                 c.get("address", ""), c.get("credit_limit_paisa", 0), c.get("due_paisa", 0),
                 c.get("created_at") or now_iso()))
            added["customers"] += 1
        sale_map = {}
        for s in data.get("sales", []):
            row = db.one("SELECT id FROM sales WHERE invoice_no=?", (s["invoice_no"],))
            if row:
                sale_map[s["id"]] = row["id"]; skipped["sales"] += 1; continue
            sale_map[s["id"]] = db.x(
                "INSERT INTO sales(invoice_no,branch_id,user_id,customer_id,sale_type,subtotal_paisa,"
                "discount_paisa,vat_paisa,grand_paisa,paid_paisa,change_paisa,due_paisa,profit_paisa,"
                "status,note,created_at,business_date) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
                (s["invoice_no"], branch_map.get(s.get("branch_id"), default_branch), user["id"],
                 customer_map.get(s.get("customer_id")), s.get("sale_type", "retail"),
                 s.get("subtotal_paisa", 0), s.get("discount_paisa", 0), s.get("vat_paisa", 0),
                 s.get("grand_paisa", 0), s.get("paid_paisa", 0), s.get("change_paisa", 0),
                 s.get("due_paisa", 0), s.get("profit_paisa", 0), s.get("status", "paid"),
                 ((s.get("note") or "") + " | imported sync bundle").strip(" |"),
                 s.get("created_at") or now_iso(), s.get("business_date")))
            added["sales"] += 1
        for it in data.get("sale_items", []):
            sid = sale_map.get(it.get("sale_id"))
            if not sid or db.one("SELECT id FROM sale_items WHERE sale_id=? AND name=? AND qty_milli=? AND net_paisa=?",
                                 (sid, it.get("name"), it.get("qty_milli"), it.get("net_paisa"))):
                skipped["sale_items"] += 1; continue
            db.x("INSERT INTO sale_items(sale_id,product_id,name,qty_milli,unit_paisa,cost_paisa,discount_paisa,net_paisa)"
                 " VALUES(?,?,?,?,?,?,?,?)",
                 (sid, product_map.get(it.get("product_id")), it.get("name"), it.get("qty_milli"),
                  it.get("unit_paisa"), it.get("cost_paisa"), it.get("discount_paisa", 0), it.get("net_paisa")))
            added["sale_items"] += 1
        for pay in data.get("payments", []):
            sid = sale_map.get(pay.get("sale_id")) if pay.get("sale_id") else None
            if db.one("SELECT id FROM payments WHERE sale_id IS ? AND method=? AND amount_paisa=? AND created_at=?",
                      (sid, pay.get("method"), pay.get("amount_paisa"), pay.get("created_at"))):
                skipped["payments"] += 1; continue
            db.x("INSERT INTO payments(sale_id,customer_id,method,amount_paisa,kind,created_at,business_date,user_id)"
                 " VALUES(?,?,?,?,?,?,?,?)",
                 (sid, customer_map.get(pay.get("customer_id")), pay.get("method", "Cash"),
                  pay.get("amount_paisa", 0), pay.get("kind", "sale"), pay.get("created_at") or now_iso(),
                  pay.get("business_date"), user["id"]))
            added["payments"] += 1
        for e in data.get("expenses", []):
            if db.one("SELECT id FROM expenses WHERE kind=? AND category=? AND amount_paisa=? AND business_date=? AND created_at=?",
                      (e.get("kind"), e.get("category"), e.get("amount_paisa"), e.get("business_date"), e.get("created_at"))):
                skipped["expenses"] += 1; continue
            db.x("INSERT INTO expenses(kind,category,amount_paisa,method,note,business_date,branch_id,user_id,created_at,archived)"
                 " VALUES(?,?,?,?,?,?,?,?,?,?)",
                 (e.get("kind", "shop"), e.get("category"), e.get("amount_paisa", 0), e.get("method", "Cash"),
                  e.get("note", ""), e.get("business_date"), branch_map.get(e.get("branch_id"), default_branch),
                  user["id"], e.get("created_at") or now_iso(), e.get("archived", 0)))
            added["expenses"] += 1
        for r in data.get("recurring", []):
            if db.one("SELECT id FROM recurring WHERE name=? AND amount_paisa=?", (r.get("name"), r.get("amount_paisa"))):
                skipped["recurring"] += 1; continue
            db.x("INSERT INTO recurring(name,category,amount_paisa,due_day,kind,active,last_paid_month) VALUES(?,?,?,?,?,?,?)",
                 (r.get("name"), r.get("category"), r.get("amount_paisa", 0), r.get("due_day", 1),
                  r.get("kind", "shop"), r.get("active", 1), r.get("last_paid_month", "")))
            added["recurring"] += 1
        for l in data.get("loans", []):
            if db.one("SELECT id FROM loans WHERE lender=? AND total_paisa=? AND created_at=?",
                      (l.get("lender"), l.get("total_paisa"), l.get("created_at"))):
                skipped["loans"] += 1; continue
            db.x("INSERT INTO loans(lender,total_paisa,paid_paisa,installment_paisa,due_day,note,created_at)"
                 " VALUES(?,?,?,?,?,?,?)",
                 (l.get("lender"), l.get("total_paisa", 0), l.get("paid_paisa", 0),
                  l.get("installment_paisa", 0), l.get("due_day", 1), l.get("note", ""),
                  l.get("created_at") or now_iso()))
            added["loans"] += 1
        db.audit(user["id"], "sync_import",
                 f"from {bundle.get('device_id')} added={sum(added.values())} skipped={sum(skipped.values())}")
    return {"added": added, "skipped": skipped, "from_device": bundle.get("device_id")}
