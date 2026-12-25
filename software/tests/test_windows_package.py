"""Windows package checks: timezone fallback, sync bundle, clean main UI."""
import os, sys, tempfile, unittest
sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))
from app.core import DB, dhaka_now, hash_secret, now_iso, DEFAULT_PERMISSIONS
import json
from app.sync import export_bundle, import_bundle, device_id

ROOT = os.path.join(os.path.dirname(__file__), "..")


def make_shop(path):
    db = DB(path)
    with db.conn:
        db.x("INSERT INTO branches(name,prefix) VALUES('Main Branch','MAIN')")
        uid = db.x("INSERT INTO users(username,name,designation,role,branch_id,password_hash,permissions,created_at)"
                   " VALUES('admin','Admin','Owner / Admin','admin',1,?,?,?)",
                   (hash_secret("admin123"), json.dumps(DEFAULT_PERMISSIONS["admin"]), now_iso()))
        db.set_setting("shop_name", "Test Shop")
        db.set_setting("recovery_hash", "SECRET-MUST-NOT-TRAVEL")
        pid = db.x("INSERT INTO products(name,category,unit,barcode,cost_paisa,retail_paisa,wholesale_paisa,"
                   "stock_milli,branch_id,created_at) VALUES('Rice','Grocery','pcs','8941000000001',42000,48500,46100,9000,1,?)",
                   (now_iso(),))
        cid = db.x("INSERT INTO customers(name,type,phone,due_paisa,created_at) VALUES('Karim','dealer','01700000000',261000,?)",
                   (now_iso(),))
        sid = db.x("INSERT INTO sales(invoice_no,branch_id,user_id,customer_id,sale_type,subtotal_paisa,grand_paisa,"
                   "paid_paisa,due_paisa,profit_paisa,status,created_at,business_date)"
                   " VALUES('MAIN-1001',1,?,?,'wholesale',461000,461000,200000,261000,41000,'due',?,date('now'))",
                   (uid, cid, now_iso()))
        db.x("INSERT INTO sale_items(sale_id,product_id,name,qty_milli,unit_paisa,cost_paisa,net_paisa)"
             " VALUES(?,?, 'Rice',10000,46100,42000,461000)", (sid, pid))
    return db, db.one("SELECT * FROM users WHERE id=?", (uid,))


class TestWindowsPackage(unittest.TestCase):
    def test_dhaka_time_works_without_tzdata(self):
        self.assertEqual(dhaka_now().utcoffset().total_seconds(), 6 * 3600)

    def test_sync_bundle_roundtrip_and_dedupe(self):
        with tempfile.TemporaryDirectory() as td:
            db1, _ = make_shop(os.path.join(td, "a.db"))
            bundle = export_bundle(db1)
            self.assertTrue(bundle["device_id"].startswith("PC-"))
            self.assertEqual(bundle["branch_prefixes"], ["MAIN"])
            self.assertNotIn("recovery_hash", json.dumps(bundle))
            db2, admin2 = make_shop(os.path.join(td, "b.db"))
            # Remove shop data so import must recreate it (keep admin/branch).
            with db2.conn:
                for t in ("sale_items", "sales", "customers", "products"):
                    db2.x(f"DELETE FROM {t}")
            result = import_bundle(db2, admin2, bundle)
            self.assertEqual(result["added"]["products"], 1)
            self.assertEqual(result["added"]["sales"], 1)
            self.assertEqual(db2.one("SELECT due_paisa FROM customers")["due_paisa"], 261000)
            again = import_bundle(db2, admin2, bundle)
            self.assertEqual(again["added"]["sales"], 0)
            self.assertEqual(again["skipped"]["sales"], 1)
            bad = json.loads(json.dumps(bundle)); bad["data"]["products"][0]["name"] = "Tampered"
            with self.assertRaises(Exception):
                import_bundle(db2, admin2, bad)

    def test_no_offline_or_cloud_banner_on_main_screens(self):
        with open(os.path.join(ROOT, "app", "static", "app.js"), encoding="utf-8") as f:
            js = f.read()
        self.assertNotIn("offline", js.lower())
        settings_at = js.index("async function pageSettings")
        billing_at = js.index("Billing Panel (NO sidebar")
        # Cloud wording lives only inside Settings (between pageSettings and Billing Panel).
        for i, line in enumerate(js.splitlines()):
            if "cloud" in line.lower():
                pos = js.index(line)
                self.assertTrue(settings_at < pos < billing_at, f"cloud text outside Settings: {line}")

    def test_windows_launcher_and_runtime_present(self):
        with open(os.path.join(ROOT, "Start Universal Retail POS.bat"), encoding="utf-8") as f:
            bat = f.read()
        self.assertIn("runtime\\python-x64\\python.exe", bat)
        self.assertIn("--lan --open-browser", bat)
        for arch in ("python-x64", "python-x86"):
            self.assertTrue(os.path.exists(os.path.join(ROOT, "runtime", arch, "python.exe")))
            self.assertTrue(os.path.exists(os.path.join(ROOT, "runtime", arch, "sqlite3.dll")))


if __name__ == "__main__":
    unittest.main()
