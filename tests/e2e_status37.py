"""آزمون نسخه‌ی ۳.۷: وضعیت عرضه‌ی خدمات، پکیج‌ها و محصولات (فعال، پیش‌نویس، غیرفعال، نیازمند ویرایش، مسدود، بایگانی).

API و قواعد (دلیل اجباری، نگاشت status پنل، فیلتر، ریویژن، کنار ماندن محصول غیرفعال از انتشار، دسترسی نقش‌ها)، MCP، و رابط تازه
(صفحه‌ی رکورد، فهرست با فیلتر و تغییر گروهی، صفحه‌ی محصول بانک تمیز) با پل داده به سرور.

اجرا: python tests/e2e_status37.py [پوشه‌ی داده] — استودیو روی پورت 8789.
"""
from __future__ import annotations

import os
import re
import shutil
import subprocess
import sys
import time
from pathlib import Path

import requests
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
DATA = Path(sys.argv[1] if len(sys.argv) > 1 else "/tmp/cs-status37").resolve()
if DATA.exists():
    shutil.rmtree(DATA)
(DATA / "models").mkdir(parents=True)
for m in (ROOT / "data" / "models").glob("*.onnx"):
    os.symlink(m, DATA / "models" / m.name)
PORT = 8789
BASE = f"http://127.0.0.1:{PORT}"
H = {"X-Studio-Client": "ui"}
errors: list[str] = []


def ok(cond, msg):
    print(("  ✔ " if cond else "  ✘ ") + msg)
    if not cond:
        raise SystemExit(1)


def wait_for(fn, timeout=30.0, step=0.5):
    t = time.time()
    while time.time() - t < timeout:
        v = fn()
        if v:
            return v
        time.sleep(step)
    return fn()


env = {**os.environ, "CATALOG_STUDIO_DATA": str(DATA), "CATALOG_STUDIO_PORT": str(PORT), "PYTHONUTF8": "1"}
env.pop("CATALOG_STUDIO_DATAPACK", None)  # داده‌ی واقعی بسته در نصب تازه
proc = subprocess.Popen([sys.executable, "-m", "studio", "--no-browser"], cwd=ROOT, env=env, stdout=open(DATA / "server.log", "w"), stderr=subprocess.STDOUT)
(DATA / "server.pid").write_text(str(proc.pid))
try:
    for _ in range(240):
        m = re.search(r"http://127\.0\.0\.1:(\d+)", (DATA / "server.log").read_text(encoding="utf-8", errors="ignore"))
        if m:
            BASE = f"http://127.0.0.1:{m.group(1)}"
            try:
                if requests.get(BASE + "/api/health", timeout=1).ok:
                    break
            except requests.RequestException:
                pass
        time.sleep(0.5)
    a = requests.Session()
    a.headers.update(H)
    a.post(BASE + "/api/v3/auth/login", json={"un": "admin", "pw": "admin"}).raise_for_status()
    ok(wait_for(lambda: a.get(BASE + "/api/v3/datapack").json().get("seeded"), 300), "داده‌ی واقعی بسته بارگذاری شد")

    print("۱) خدمات و پکیج‌ها (API)")
    S = "engine-oil-change"
    r = a.post(BASE + "/api/v3/catalog/service/status", json={"ids": [S], "status": "needs_edit"})
    ok(r.status_code == 400 and "دلیل" in r.json()["error"], "«نیازمند ویرایش» بدون دلیل رد می‌شود")
    r = a.post(BASE + "/api/v3/catalog/service/status", json={"ids": [S], "status": "weird"})
    ok(r.status_code == 400, "وضعیت ناشناخته رد می‌شود")
    res = a.post(BASE + "/api/v3/catalog/service/status", json={"ids": [S], "status": "needs_edit", "reason": "حجم روغن نیامده"}).json()
    ok(res["updated"] == 1 and res["label"] == "نیازمند ویرایش", "وضعیت «نیازمند ویرایش» با دلیل")
    v = a.get(BASE + f"/api/v3/catalog/service/{S}").json()
    ok(v["summary"]["avail"] == "needs_edit" and v["summary"]["avail_reason"] == "حجم روغن نیامده", "خلاصه‌ی رکورد: وضعیت و دلیل")
    ok(v["draft"]["status"] == "draft" and "_avail" not in v["draft"], "JSON پنل: status=draft و جزئیات وضعیت بیرون از خروجی")
    lst = a.get(BASE + "/api/v3/catalog/service", params={"avail": "needs_edit", "size": 500}).json()
    ok(lst["total"] == 1 and lst["items"][0]["slug"] == S and lst["avail"]["needs_edit"] == 1, "فیلتر و شمارش بر اساس وضعیت")
    a.post(BASE + "/api/v3/catalog/service/status", json={"ids": [S], "status": "active"}).raise_for_status()
    ok(a.get(BASE + f"/api/v3/catalog/service/{S}").json()["draft"]["status"] == "active", "«فعال» ← status=active در پنل")
    revs = a.get(BASE + "/api/revisions", params={"entity": "c3_service", "entity_id": v["record"]["id"]}).json()
    ok(sum(1 for x in revs if "وضعیت" in (x.get("note") or "")) >= 2, "هر تغییر وضعیت یک ریویژن با یادداشت")
    res = a.post(BASE + "/api/v3/catalog/package/status", json={"ids": ["wash-and-vacuum", "oil-change-package"], "status": "blocked", "reason": "قیمت مصوب تازه نیامده"}).json()
    ok(res["updated"] == 2, "وضعیت گروهی پکیج‌ها (مسدود)")

    print("۲) محصولات (API) و انتشار کاتالوگ")
    rows = a.get(BASE + "/api/wb/products", params={"size": 100}).json()["rows"]
    pid = rows[0]["id"]
    ok(rows[0]["avail"] == "active", "محصول بی‌وضعیت = فعال")
    r = a.post(BASE + "/api/wb/products/status", json={"ids": [pid], "status": "blocked"})
    ok(r.status_code == 400, "«مسدود» بدون دلیل رد می‌شود")
    a.post(BASE + "/api/wb/products/status", json={"ids": [pid], "status": "blocked", "reason": "اصالت تأیید نشد"}).raise_for_status()
    p = a.get(BASE + f"/api/wb/products/{pid}").json()
    ok(p["avail"] == "blocked" and p["avail_reason"] == "اصالت تأیید نشد", "محصول «مسدود» با دلیل")
    ok(a.get(BASE + "/api/wb/products", params={"avail": "blocked"}).json()["total"] == 1, "فیلتر محصولات بر اساس وضعیت")
    cat = a.get(BASE + "/api/cat/catalogs").json()[0]
    pv = a.get(BASE + f"/api/cat/catalogs/{cat['id']}/preview").json()
    ok(pv["count"] == len(rows) - 1 and any("مسدود" in s["why"] for s in pv["skipped"]), "محصول غیرفعال‌شده از انتشار کاتالوگ کنار می‌ماند (با دلیل)")

    print("۳) دسترسی نقش‌ها و MCP")
    role = a.post(BASE + "/api/v3/auth/roles", json={"n": "ویراستار", "d": "", "lv": {"services": "edit", "products": "edit"}}).json()
    a.post(BASE + "/api/v3/auth/users", json={"name": "ویراستار", "un": "ed37", "role": role["id"], "pw": "Ed37-Strong-Pass-1"}).raise_for_status()
    e = requests.Session()
    e.headers.update(H)
    e.post(BASE + "/api/v3/auth/login", json={"un": "ed37", "pw": "Ed37-Strong-Pass-1"}).raise_for_status()
    ok(e.post(BASE + "/api/v3/catalog/service/status", json={"ids": [S], "status": "inactive"}).status_code == 200, "سطح «ویرایش»: غیرفعال کردن مجاز")
    ok(e.post(BASE + "/api/v3/catalog/service/status", json={"ids": [S], "status": "blocked", "reason": "x"}).status_code == 403, "سطح «ویرایش»: مسدود کردن مجاز نیست")
    ok(e.post(BASE + "/api/v3/catalog/service/status", json={"ids": [S], "status": "active"}).status_code == 403, "سطح «ویرایش»: فعال کردن مجاز نیست")
    ok(e.post(BASE + "/api/v3/pipe/wb/products/status", json={"ids": [pid], "status": "archived"}).status_code == 403, "محصولات: بایگانی با سطح «ویرایش» مجاز نیست")
    ok(e.post(BASE + "/api/v3/pipe/wb/products/status", json={"ids": [pid], "status": "needs_edit", "reason": "تصویر کم‌کیفیت"}).status_code == 200,
       "محصولات: «نیازمند ویرایش» با سطح «ویرایش»")
    sys.path.insert(0, str(ROOT))
    from studio import mcp_core, mcp_v3  # noqa: F401
    ok({"catalog_set_status", "product_set_status"} <= set(mcp_core.TOOLS), "ابزارهای MCP وضعیت")

    print("۴) رابط تازه")
    with sync_playwright() as pw:
        b = pw.chromium.launch()
        ctx = b.new_context(viewport={"width": 1440, "height": 900}, bypass_csp=True)
        pg = ctx.new_page()
        pg.on("console", lambda m: m.type == "error" and errors.append(f"{pg.url} {m.text}"))
        pg.on("pageerror", lambda x: errors.append(f"{pg.url} {x}"))
        pg.goto(BASE + "/")
        pg.wait_for_selector("#lg-go", timeout=60000)
        pg.fill("#lg-un", "admin")
        pg.fill("#lg-pw", "admin")
        pg.click("#lg-go")
        pg.wait_for_selector(".shell", timeout=60000)
        sid = "svc-" + str(a.get(BASE + "/api/v3/catalog/service/oil-filter-replacement").json()["record"]["values"]["id"])
        pg.goto(f"{BASE}/#/r/{sid}")
        pg.wait_for_selector("[data-act=avail]", timeout=15000)
        pg.click("[data-act=avail]")
        pg.check(".overlay input[value=blocked]")
        pg.fill("#avr", "شرح خدمت با پنل هم‌خوان نیست")
        pg.click(".overlay [data-act=ok]")
        ok(wait_for(lambda: a.get(BASE + "/api/v3/catalog/service/oil-filter-replacement").json()["summary"]["avail"] == "blocked", 20),
           "صفحه‌ی رکورد: «مسدود» از رابط به سرور رسید (پل داده)")
        pg.screenshot(path=str(DATA / "status-record.png"))
        pg.goto(BASE + "/#/c/service?view=table")
        pg.wait_for_selector("[data-ch=av]", timeout=15000)
        pg.select_option("[data-ch=av]", "blocked")
        pg.wait_for_timeout(500)
        ok(pg.locator("table tbody tr").count() == 1, "فهرست خدمات: فیلتر «مسدود»")
        pg.select_option("[data-ch=av]", "")
        pg.wait_for_timeout(500)
        boxes = pg.locator("table tbody input[type=checkbox]")
        boxes.nth(3).check()
        boxes.nth(4).check()
        pg.click("[data-act=bavail]")
        pg.check(".overlay input[value=inactive]")
        pg.click(".overlay [data-act=ok]")
        ok(wait_for(lambda: a.get(BASE + "/api/v3/catalog/service", params={"avail": "inactive"}).json()["total"] >= 2, 20), "تغییر گروهی وضعیت از فهرست")
        pg.screenshot(path=str(DATA / "status-list.png"))
        bid = a.get(BASE + "/api/wb/banks").json()[0]["id"]
        pid2 = rows[1]["id"]
        pg.goto(f"{BASE}/#/p/clean/wb-{bid}/p-{pid2}")
        pg.wait_for_selector("[data-act=avail]", timeout=15000)
        pg.click("[data-act=avail]")
        pg.check(".overlay input[value=archived]")
        pg.click(".overlay [data-act=ok]")
        ok(wait_for(lambda: a.get(BASE + f"/api/wb/products/{pid2}").json()["avail"] == "archived", 15), "صفحه‌ی محصول بانک تمیز: «بایگانی»")
        pg.wait_for_selector("text=وارد انتشار کاتالوگ نمی‌شود", timeout=10000)
        pg.screenshot(path=str(DATA / "status-product.png"))
        prd = "prd-" + rows[2]["slug"]
        pg.goto(f"{BASE}/#/r/{prd}")
        pg.wait_for_selector("[data-act=avail]", timeout=15000)
        pg.click("[data-act=avail]")
        pg.check(".overlay input[value=inactive]")
        pg.click(".overlay [data-act=ok]")
        ok(wait_for(lambda: a.get(BASE + f"/api/wb/products/{rows[2]['id']}").json()["avail"] == "inactive", 20), "محصول کاتالوگ رابط ← محصول هم‌اسلاگ بانک تمیز")
        for h in ("#/c/service?view=table", "#/c/package?view=table", "#/c/product?view=table", f"#/r/{sid}", f"#/p/clean/wb-{bid}"):
            n0 = len(errors)
            pg.goto(BASE + "/" + h)
            pg.wait_for_timeout(800)
            ok(len(errors) == n0, f"صفحه‌ی {h} بدون خطای کنسول")
        b.close()
    ok(not errors, "بدون خطای کنسول" + ("" if not errors else ": " + " | ".join(errors[:5])))
    print("همه‌ی آزمون‌ها موفق بود ✅")
finally:
    try:
        os.kill(int((DATA / "server.pid").read_text()), 15)
        proc.wait(20)
    except Exception:  # noqa: BLE001
        pass
