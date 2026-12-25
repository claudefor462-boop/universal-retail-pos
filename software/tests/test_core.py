import json, os, sys, tempfile, unittest
sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))
from app.core import DB, DomainError, create_sale, cancel_sale, collect_due, dashboard, hash_secret, verify_secret, taka_to_paisa
from app.server import App

class PosTest(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.db_path = os.path.join(self.tmp.name, "pos.db")
        self.app = App(self.db_path); self.db = self.app.db
        self.admin_id, self.recovery = self.app.signup_admin(
            {"shop_name": "Test Shop", "admin_name": "Owner", "username": "admin", "password": "secret123"})
        self.admin = self.db.one("SELECT * FROM users WHERE id=?", (self.admin_id,))
        with self.db.conn:
            self.pid = self.db.x(
                "INSERT INTO products(name,category,unit,barcode,cost_paisa,retail_paisa,wholesale_paisa,stock_milli,branch_id,created_at)"
                " VALUES('Rice','Grocery','pcs',?,42000,48500,46100,64000,1,'2026-12-25')", (self.db.generate_barcode(),))
            self.cid = self.db.x("INSERT INTO customers(name,type,credit_limit_paisa) VALUES('Karim Traders','dealer',5000000)")
            self.cashier_id = self.db.x(
                "INSERT INTO users(username,name,designation,role,branch_id,password_hash,permissions) VALUES(?,?,?,?,?,?,?)",
                ("cashier", "Cashier One", "Cashier", "cashier", 1, hash_secret("cashier123"),
                 json.dumps({"billing": 1})))
        self.cashier = self.db.one("SELECT * FROM users WHERE id=?", (self.cashier_id,))

    def tearDown(self):
        self.db.conn.close(); self.tmp.cleanup()

    def test_money_and_password(self):
        self.assertEqual(taka_to_paisa("10.005"), 1001)
        self.assertTrue(verify_secret("x123456", hash_secret("x123456")))
        self.assertFalse(verify_secret("wrong", hash_secret("x123456")))

    def test_barcode_autogenerate_unique(self):
        codes = {self.db.generate_barcode() for _ in range(50)}
        self.assertEqual(len(codes), 50)

    def test_retail_bill_stock_profit_change(self):
        s = create_sale(self.db, self.admin, {"items": [{"product_id": self.pid, "qty_milli": 2000}],
                        "payments": [{"method": "Cash", "amount_paisa": 100000}]})
        self.assertEqual(s["grand_paisa"], 97000)
        self.assertEqual(s["change_paisa"], 3000)
        self.assertEqual(s["profit_paisa"], 13000)  # (485-420)*2
        self.assertEqual(self.db.one("SELECT stock_milli FROM products WHERE id=?", (self.pid,))["stock_milli"], 62000)
        self.assertTrue(s["invoice_no"].startswith("MAIN-"))

    def test_wholesale_partial_due_and_collect(self):
        s = create_sale(self.db, self.admin, {"sale_type": "wholesale", "customer_id": self.cid,
                        "items": [{"product_id": self.pid, "qty_milli": 10000}],
                        "payments": [{"method": "Cash", "amount_paisa": 200000}]})
        self.assertEqual(s["grand_paisa"], 461000)
        self.assertEqual(s["due_paisa"], 261000)
        self.assertEqual(s["status"], "due")
        out = collect_due(self.db, self.admin, self.cid, 261000, "bKash")
        self.assertEqual(out["due_paisa"], 0)
        self.assertEqual(self.db.one("SELECT status FROM sales WHERE id=?", (s["id"],))["status"], "paid")

    def test_insufficient_stock_human_error_and_no_half_bill(self):
        with self.assertRaises(DomainError) as cm:
            create_sale(self.db, self.admin, {"items": [{"product_id": self.pid, "qty_milli": 99000}],
                        "payments": [{"method": "Cash", "amount_paisa": 9999999}]})
        self.assertIn("in stock", str(cm.exception))
        self.assertEqual(self.db.one("SELECT COUNT(*) n FROM sales")["n"], 0)  # atomic: nothing saved

    def test_due_without_customer_blocked(self):
        with self.assertRaises(DomainError):
            create_sale(self.db, self.admin, {"items": [{"product_id": self.pid, "qty_milli": 1000}],
                        "payments": [{"method": "Cash", "amount_paisa": 100}]})

    def test_cancel_returns_stock_keeps_record(self):
        s = create_sale(self.db, self.cashier, {"items": [{"product_id": self.pid, "qty_milli": 1000}],
                        "payments": [{"method": "Cash", "amount_paisa": 48500}]})
        c = cancel_sale(self.db, self.admin, s["id"], "wrong bill")
        self.assertEqual(c["status"], "cancelled")
        self.assertEqual(self.db.one("SELECT stock_milli FROM products WHERE id=?", (self.pid,))["stock_milli"], 64000)
        self.assertEqual(self.db.one("SELECT COUNT(*) n FROM sales")["n"], 1)

    def test_draft_and_records_survive_restart(self):
        # Simulate power cut: save draft + a completed bill, close, reopen same DB file.
        with self.db.conn:
            self.db.x("INSERT INTO drafts(user_id,kind,payload,updated_at) VALUES(?,?,?,?)",
                      (self.admin_id, "pos", json.dumps({"cart": [{"product_id": self.pid, "qty_milli": 3000}]}), "now"))
        create_sale(self.db, self.admin, {"items": [{"product_id": self.pid, "qty_milli": 1000}],
                    "payments": [{"method": "Cash", "amount_paisa": 48500}]})
        self.db.conn.close()
        app2 = App(self.db_path)
        draft = app2.db.one("SELECT payload FROM drafts WHERE kind='pos'")
        self.assertIn(str(self.pid), draft["payload"])
        self.assertEqual(app2.db.one("SELECT COUNT(*) n FROM sales")["n"], 1)
        self.assertEqual(app2.db.one("PRAGMA journal_mode")["journal_mode"], "wal")
        app2.db.conn.close()
        self.db = DB(self.db_path)  # for tearDown

    def test_recovery_key_resets_admin(self):
        self.app.reset_with_recovery("admin", self.recovery, "newpass123")
        token, u = self.app.login("admin", "newpass123")
        self.assertEqual(u["role"], "admin")
        with self.assertRaises(DomainError):
            self.app.reset_with_recovery("admin", "WRONG-KEY", "another123")

    def test_dashboard_profit_minus_shop_expense(self):
        create_sale(self.db, self.admin, {"items": [{"product_id": self.pid, "qty_milli": 2000}],
                    "payments": [{"method": "Cash", "amount_paisa": 97000}]})
        with self.db.conn:
            self.db.x("INSERT INTO expenses(kind,category,amount_paisa,business_date) VALUES('shop','Rent',5000,date('now'))")
            self.db.x("INSERT INTO expenses(kind,category,amount_paisa,business_date) VALUES('personal','Cha-Nasta',1000,date('now'))")
        from app.core import dhaka_today
        d = dashboard(self.db, self.admin, dhaka_today(), dhaka_today())
        self.assertEqual(d["gross_profit_paisa"], 13000)
        self.assertEqual(d["net_profit_paisa"], 8000)  # personal expense does not cut shop profit

if __name__ == "__main__":
    unittest.main()
