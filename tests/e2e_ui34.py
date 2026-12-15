"""آزمون رابط نسخه‌ی ۳.۴: استخراج از رابط تازه، صفحه‌ی بانک داده‌ی خام، ساخت بانک تمیز، اجرای جریان کار با گزارش زنده،
فهرست جریان‌ها با آمار واقعی، ورود فایل واقعی (پیش‌نمایش و اعمال) و نبود خطای کنسول.

اجرا: python tests/e2e_ui34.py [پوشه‌ی داده] — استودیو روی پورت 8783 بالا می‌آید و با pid خودش بسته می‌شود؛ فروشگاه آزمایشی روی 8899.
"""
from __future__ import annotations

import os
import re
import shutil
import subprocess
import sys
import threading
import time
from pathlib import Path

import requests
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "tests"))
import fixture_site  # noqa: E402

DATA = Path(sys.argv[1] if len(sys.argv) > 1 else "/tmp/cs-ui34").resolve()
SHOTS = DATA / "shots"
if DATA.exists():
    shutil.rmtree(DATA)
SHOTS.mkdir(parents=True)
(DATA / "models").mkdir()
for m in (ROOT / "data" / "models").glob("*.onnx"):
    os.symlink(m, DATA / "models" / m.name)
PORT = 8783
BASE = f"http://127.0.0.1:{PORT}"
FX = "http://127.0.0.1:8899"
errors: list[str] = []
H = {"X-Studio-Client": "ui"}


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


threading.Thread(target=fixture_site.serve, args=(8899,), daemon=True).start()
env = {**os.environ, "CATALOG_STUDIO_DATA": str(DATA), "CATALOG_STUDIO_PORT": str(PORT), "PYTHONUTF8": "1"}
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
    ok(requests.get(BASE + "/api/health").ok, "استودیو بالا آمد")

    print("آماده‌سازی (API)")
    s = requests.Session()
    s.headers.update(H)
    s.put(BASE + "/api/settings", json={"delay_min_ms": 10, "delay_max_ms": 20, "queue_enabled": False}).raise_for_status()
    prov = s.post(BASE + "/api/ai/providers", json={"name": "mock", "kind": "openai", "base_url": FX + "/ai/openai/v1", "api_key": "test-key",
                                                    "text_model": "mock-text", "image_model": "mock-image", "image_mode": "images_api"}).json()
    s.put(BASE + "/api/settings", json={"ai_default_provider_id": prov["id"]}).raise_for_status()
    src = s.post(BASE + "/api/sources", json={"config": {
        "key": "fixture-shop", "name": "فروشگاه آزمایشی", "domains": ["127.0.0.1"], "product_id_pattern": r"/product/p-(\d+)",
        "listing": {"mode": "http", "link_pattern": r"/product/p-\d+", "pagination": {"type": "param", "param": "page"}},
        "product": {"mode": "http"}}}).json()
    s.post(BASE + "/api/ref/brand", json={"name": "کاسپین", "name_en": "Caspian", "aliases": ["caspian oil"]}).raise_for_status()
    root = s.post(BASE + "/api/ref/category", json={"name": "روانکارها", "name_en": "Lubricants"}).json()
    s.post(BASE + "/api/ref/category", json={"name": "روغن موتور", "name_en": "Engine Oil", "parent_id": root["id"]}).raise_for_status()
    ok(src.get("id"), "منبع آزمایشی ساخته شد")

    with sync_playwright() as pw:
        b = pw.chromium.launch()
        ctx = b.new_context(viewport={"width": 1440, "height": 900}, bypass_csp=True)
        pg = ctx.new_page()
        pg.on("console", lambda m: m.type == "error" and errors.append(f"{pg.url} {m.text}"))
        pg.on("pageerror", lambda e: errors.append(f"{pg.url} {e}"))
        pg.on("dialog", lambda d: d.accept(""))
        pg.goto(BASE + "/")
        pg.wait_for_selector("#lg-go", timeout=60000)
        pg.fill("#lg-un", "admin")
        pg.fill("#lg-pw", "admin")
        pg.click("#lg-go")
        pg.wait_for_selector(".shell", timeout=60000)

        print("۱) استخراج از رابط تازه")
        pg.goto(BASE + "/#/p/new")
        pg.wait_for_selector("#u", timeout=15000)
        ok("فروشگاه آزمایشی" in pg.inner_text("#s"), "منابع واقعی در فرم استخراج")
        pg.fill("#u", FX + "/category/oils")
        pg.select_option("#s", str(src["id"]))
        pg.fill("#lim", "3")
        pg.click("[data-act=go]")
        pg.wait_for_url(re.compile(r"#/p/datasets/ds-\d+"), timeout=15000)
        did = int(re.search(r"ds-(\d+)", pg.url).group(1))
        ok(did > 0, f"بانک داده‌ی خام ds-{did} ساخته شد و صفحه‌اش باز شد")
        ok(wait_for(lambda: s.get(f"{BASE}/api/datasets/{did}").json()["status"] == "completed", 120), "استخراج کامل شد")
        pg.wait_for_function("document.body.innerText.includes('تکمیل شد') && document.querySelectorAll('.card table tbody tr').length >= 3", timeout=20000)
        pg.wait_for_function("document.body.innerText.includes('کامل')", timeout=10000)
        pg.screenshot(path=str(SHOTS / "01-dataset.png"))
        ok(True, "وضعیت و ردیف‌های واقعی بانک در صفحه (به‌روزرسانی خودکار)")
        pg.goto(BASE + "/#/p/datasets")
        pg.wait_for_selector(f"a[href='#/p/datasets/ds-{did}']", timeout=15000)
        ok(True, "فهرست بانک‌های داده‌ی خام واقعی است")

        print("۲) ساخت بانک تمیز از رابط")
        pg.goto(f"{BASE}/#/p/datasets/ds-{did}")
        pg.wait_for_selector("[data-act=bank]:not([disabled])", timeout=15000)
        pg.click("[data-act=bank]")
        pg.wait_for_selector("#bt")
        pg.uncheck("#br")
        pg.click(".overlay .modal-f .btn.primary")
        pg.wait_for_url(re.compile(r"#/p/clean/wb-\d+"), timeout=15000)
        bid = int(re.search(r"wb-(\d+)", pg.url).group(1))
        ok(wait_for(lambda: s.get(f"{BASE}/api/wb/products?bank_id={bid}").json().get("total", 0) >= 3, 60), "بانک تمیز با محصولات ساخته شد")
        pg.reload()
        pg.wait_for_function("document.querySelectorAll('[data-ch=sel]').length >= 3", timeout=20000)
        pg.screenshot(path=str(SHOTS / "02-clean.png"))
        ok(True, "محصولات بانک تمیز در رابط تازه")
        pg.check("[data-ch=sel] >> nth=0")
        pg.click("[data-act=ok]")
        ok(wait_for(lambda: s.get(f"{BASE}/api/wb/products?bank_id={bid}&status=approved").json().get("total", 0) >= 1, 15), "تأیید محصول از رابط")

        print("۳) اجرای جریان کار از رابط با گزارش زنده")
        pg.goto(BASE + "/#/workflows")
        pg.wait_for_selector("[data-act=runw][data-id=wf2]", timeout=15000)
        pg.click("[data-act=runw][data-id=wf2]")
        pg.wait_for_selector("#rs", timeout=10000)
        pg.fill("#rl", "2")
        pg.click(".overlay [data-act=run]")
        pg.wait_for_selector(".drawer #rl", timeout=10000)
        pg.wait_for_function("/اجرا تمام شد|اجرا منتظر|اجرا با خطا/.test(document.querySelector('.drawer #rl').innerText)", timeout=90000)
        txt = pg.inner_text(".drawer #rl")
        pg.screenshot(path=str(SHOTS / "03-run.png"))
        ok("ارزیابی" in txt and ("تمام شد" in txt or "منتظر بازبینی" in txt), "اجرای واقعی جریان خدمات با گام‌های ثبت‌شده" + ("" if "تمام شد" in txt or "منتظر بازبینی" in txt else "\n" + txt[:1500]))
        runs = s.get(BASE + "/api/v3/workflows/runs?wf=wf2").json()
        ok(len(runs) == 1 and runs[0]["trigger"] == "manual", "اجرا در سرور ثبت شد")
        pg.goto(BASE + "/#/")
        pg.goto(BASE + "/#/workflows")
        pg.wait_for_function("document.body.innerText.includes('۱ اجرا')", timeout=20000)
        ok(True, "فهرست جریان‌ها آخرین اجرای واقعی را نشان می‌دهد")

        print("۴) اجرای جریان محصول روی بانک داده‌ی خام")
        flow = s.post(BASE + "/api/v3/workflows", json={"n": "آزمون رابط محصول", "kind": "product", "on": False,
                                                       "nodes": [{"id": "t", "type": "trig_manual", "x": 0, "y": 0, "cfg": {}},
                                                                 {"id": "b", "type": "bank", "x": 0, "y": 0, "cfg": {"rembg": "0"}},
                                                                 {"id": "e", "type": "evaluate", "x": 0, "y": 0, "cfg": {"fw": "none"}}],
                                                       "edges": [["t", "b"], ["b", "e"]]}).json()
        pg.goto(f"{BASE}/#/p/datasets/ds-{did}")
        pg.wait_for_selector("[data-act=wf]", timeout=15000)
        pg.click("[data-act=wf]")
        pg.wait_for_selector(".overlay [data-ch=w]", timeout=10000)
        pg.select_option(".overlay [data-ch=w]", flow["id"])
        pg.click(".overlay [data-act=run]")
        r = wait_for(lambda: next((x for x in s.get(BASE + f"/api/v3/workflows/runs?wf={flow['id']}").json() if x["status"] not in ("running", "pending", "queued", "cancelling")), None), 120)
        pg.wait_for_function("[...document.querySelectorAll('.drawer #rl')].some((x) => x.innerText.includes('آزمون رابط محصول') && x.innerText.includes('اجرا تمام شد'))", timeout=20000)
        ok(r["status"] == "done" and r["params"].get("dataset_id") == did, f"جریان محصول روی بانک ds-{did} اجرا شد ({r['status']})")

        print("۵) ورود فایل واقعی از رابط تازه")
        pg.goto(BASE + "/#/c/service")
        pg.wait_for_selector("[data-io=services][data-tab=import]", timeout=15000)
        pg.click("[data-io=services][data-tab=import]")
        pg.click("#io [data-act=fake]")
        pg.wait_for_selector("#io [data-act=go]", timeout=15000)
        ok("خوانده شد" in pg.inner_text("#io"), "پیش‌نمایش واقعی فایل (تحلیل سرور)")
        pg.click("#io [data-act=go]")
        pg.wait_for_function("document.body.innerText.includes('ورود انجام شد')", timeout=20000)
        logs = s.get(BASE + "/api/logs", params={"limit": 30}).json()
        ok("services" in str(logs) and "ورود فایل" in str(logs), "ورود فایل خدمات روی سرور اعمال و ثبت شد")

        print("۶) صفحه‌های تازه بدون خطای کنسول")
        for h in ("#/p/new", "#/p/datasets", f"#/p/datasets/ds-{did}", "#/p/clean", f"#/p/clean/wb-{bid}", "#/p/catalogs", "#/workflows",
                  "#/workflows/wf1", "#/review", "#/p/review", "#/sources"):
            n0 = len(errors)
            pg.goto(BASE + "/" + h)
            pg.wait_for_timeout(700)
            ok(len(errors) == n0, f"صفحه‌ی {h} بدون خطای کنسول")
        pg.screenshot(path=str(SHOTS / "04-sources.png"))
        b.close()
    ok(not errors, "بدون خطای کنسول" + ("" if not errors else ": " + " | ".join(errors[:5])))
    print("همه‌ی آزمون‌ها موفق بود ✅")
finally:
    try:
        os.kill(int((DATA / "server.pid").read_text()), 15)
        proc.wait(20)
    except Exception:  # noqa: BLE001
        pass
