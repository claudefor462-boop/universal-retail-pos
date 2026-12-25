#!/usr/bin/env python3
"""Start Universal Retail POS. This PC becomes the server.

Usage:
  python3 run.py                 # http://127.0.0.1:8765 (this PC only)
  python3 run.py --lan           # also allow other devices on shop LAN
  python3 run.py --port 9000 --db data/pos.db
  python3 run.py --seed-demo     # OPTIONAL sample data (admin/admin123) for testing only
"""
import argparse, json, os, sys, urllib.request, webbrowser
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from app.server import App, serve
from app.core import hash_secret, now_iso, DEFAULT_PERMISSIONS

def seed_demo(db_path):
    app = App(db_path); db = app.db
    if not app.first_run():
        print("Database already has an Admin — seed skipped."); return
    uid, recovery = app.signup_admin({"shop_name": "Demo Retail Store", "admin_name": "Demo Admin",
        "username": "admin", "password": "admin123", "branch_name": "Main Branch"})
    print("DEMO ONLY — Admin: admin / admin123   Recovery Key:", recovery)
    with db.conn:
        for name, cat, cost, retail, whole, stock in [
            ("Miniket Rice 5kg", "Grocery", 42000, 48500, 46100, 64000),
            ("Fresh Sugar 1kg", "Grocery", 10500, 12500, 11800, 120000),
            ("Lux Soap", "Cosmetics", 5200, 6500, 6000, 200000),
        ]:
            db.ensure_lookup("category", cat)
            db.x("INSERT INTO products(name,category,unit,barcode,cost_paisa,retail_paisa,wholesale_paisa,stock_milli,reorder_milli,branch_id,created_at)"
                 " VALUES(?,?, 'pcs',?,?,?,?,?,10000,1,?)",
                 (name, cat, db.generate_barcode(), cost, retail, whole, stock, now_iso()))
        db.x("INSERT INTO customers(name,type,phone,credit_limit_paisa,created_at) VALUES('Karim Traders','dealer','01700000000',5000000,?)", (now_iso(),))
        db.x("INSERT INTO users(username,name,designation,role,branch_id,password_hash,permissions,created_at) VALUES(?,?,?,?,?,?,?,?)",
             ("cashier", "Demo Cashier", "Cashier", "cashier", 1, hash_secret("cashier123"),
              json.dumps(DEFAULT_PERMISSIONS["cashier"]), now_iso()))
    print("Demo cashier: cashier / cashier123")

if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--lan", action="store_true", help="allow other devices on the local network")
    ap.add_argument("--port", type=int, default=8765)
    ap.add_argument("--db", default=os.path.join(os.path.dirname(os.path.abspath(__file__)), "data", "pos.db"))
    ap.add_argument("--seed-demo", action="store_true")
    ap.add_argument("--open-browser", action="store_true", help="open the app in the default browser")
    a = ap.parse_args()
    if a.seed_demo:
        seed_demo(a.db)
    # Double-clicked twice? If already running, just open the browser.
    try:
        urllib.request.urlopen(f"http://127.0.0.1:{a.port}/api/status", timeout=1)
        print("Universal Retail POS is already running — opening it in your browser.")
        if a.open_browser: webbrowser.open(f"http://127.0.0.1:{a.port}")
        raise SystemExit(0)
    except SystemExit:
        raise
    except Exception:
        pass
    try:
        serve(a.db, host="0.0.0.0" if a.lan else "127.0.0.1", port=a.port, open_browser=a.open_browser)
    except OSError as e:
        print(f"Could not start: {e}")
        print("Another program may be using this port. Close it, or start with --port 8766.")
        raise SystemExit(1)
