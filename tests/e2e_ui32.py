"""تست رابط نسخه‌ی ۳.۲ با Playwright: صفحه‌های خودروها، پرونده‌ی خودرو، خدمات و پکیج‌ها (مرور گروهی، جدول، صفحه‌ی رکورد با
نسخه‌ی نهایی و کارگاه، ویرایشگر سازگاری)، دسته‌بندی‌ها، مجموعه‌ها و قیمت استانی؛ بدون خطای کنسول.

اجرا: python tests/e2e_ui32.py [پوشه‌ی داده] — استودیو روی پورت 8781 بالا می‌آید و با pid خودش بسته می‌شود.
"""
from __future__ import annotations

import os
import shutil
import subprocess
import sys
import time
from pathlib import Path

import requests
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
DATA = Path(sys.argv[1] if len(sys.argv) > 1 else "/tmp/cs-ui32").resolve()
SHOTS = DATA / "shots"
if DATA.exists():
    shutil.rmtree(DATA)
SHOTS.mkdir(parents=True)
PORT = 8781
BASE = f"http://127.0.0.1:{PORT}"
errors: list[str] = []


def ok(cond, msg):
    print(("  ✔ " if cond else "  ✘ ") + msg)
    if not cond:
        raise SystemExit(1)


env = {**os.environ, "CATALOG_STUDIO_DATA": str(DATA), "CATALOG_STUDIO_PORT": str(PORT), "PYTHONUTF8": "1"}
proc = subprocess.Popen([sys.executable, "-m", "studio", "--no-browser"], cwd=ROOT, env=env, stdout=open(DATA / "server.log", "w"), stderr=subprocess.STDOUT)
(DATA / "server.pid").write_text(str(proc.pid))
try:
    import re
    for _ in range(120):  # اگر پورت اشغال باشد، استودیو پورت بعدی را برمی‌دارد؛ نشانی واقعی را از گزارش بخوان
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
    requests.put(BASE + "/api/settings", json={"tour_done": True}, headers={"X-Studio-Client": "ui"})  # تور آشنایی در آزمون لازم نیست
    with sync_playwright() as pw:
        b = pw.chromium.launch()
        pg = b.new_page(viewport={"width": 1440, "height": 900})
        pg.on("console", lambda m: m.type == "error" and errors.append(m.text))
        pg.on("pageerror", lambda e: errors.append(str(e)))

        def visit(h, name, wait=".card"):
            pg.goto(BASE + "/" + h)
            pg.wait_for_selector(wait, timeout=20000)
            pg.wait_for_timeout(600)
            pg.screenshot(path=str(SHOTS / f"{name}.png"))
            return pg.inner_text("#view")

        t = visit("#/v3/vehicles", "vehicles", ".v3cols tbody tr")
        ok("واحد خودرو" in t and pg.locator(".v3cols tbody tr").count() > 10, "خودروها: سه ستون و جدول واحدها")
        pg.locator("[data-act=vs-brand]").first.click()
        pg.wait_for_timeout(700)
        ok(pg.locator("#vs-models .v3row").count() > 0, "انتخاب برند، مدل‌ها را نشان می‌دهد")
        pg.locator(".v3cols tbody tr").first.click()
        pg.wait_for_selector(".vgrid", timeout=20000)
        pg.wait_for_timeout(500)
        ok(pg.locator(".vcell").count() >= 16, "پرونده‌ی خودرو: کارت مشخصه‌ها با منبع")
        pg.screenshot(path=str(SHOTS / "vehicle.png"))
        pg.click("[data-act=vp-tab][data-k=service]")
        pg.wait_for_selector("[data-act=vp-rec]", timeout=20000)
        ok(pg.locator("[data-act=vp-rec]").count() > 20, "پرونده‌ی خودرو: خدمات سازگار با قیمت")
        pg.screenshot(path=str(SHOTS / "vehicle_services.png"))

        t = visit("#/v3/service", "services", ".gcard")
        ok(pg.locator(".gcard").count() == 9 and "در کاتالوگ" in t, "خدمات: مرور گروهی")
        pg.locator(".gcard").first.click()
        pg.wait_for_timeout(600)
        pg.locator(".gcard").first.click()
        pg.wait_for_selector("[data-act=c-open]", timeout=20000)
        ok(pg.locator("[data-act=c-open]").count() > 2, "گروه ← زیردسته ← رکوردها")
        pg.screenshot(path=str(SHOTS / "services_list.png"))
        pg.locator("[data-act=c-open]").first.click()
        pg.wait_for_selector(".finalcard", timeout=20000)
        ok(pg.locator(".jsonv").count() == 1 and pg.locator(".steps6").count() == 1, "صفحه‌ی رکورد با نسخه‌ی نهایی و JSON پنل باز می‌شود")
        pg.screenshot(path=str(SHOTS / "record_final.png"))
        pg.click("[data-act=r-view][data-k=workshop]")
        pg.wait_for_selector(".workshop", timeout=20000)
        pg.fill("[data-fk=short_description]", "توضیح ویرایش‌شده در کارگاه")
        pg.click("#ws-save")
        pg.wait_for_timeout(900)
        pg.click("[data-act=r-view][data-k=diff]")
        pg.wait_for_timeout(700)
        ok("short_description" in pg.inner_text("#view"), "ذخیره در کارگاه و دیدن تفاوت‌ها")
        pg.click("[data-act=r-view][data-k=final]")
        pg.wait_for_timeout(700)
        ok("تغییر منتشرنشده" in pg.inner_text("#view"), "نسخه‌ی نهایی هشدار تغییر منتشرنشده دارد")
        pg.click("[data-act=r-view][data-k=workshop]")
        pg.wait_for_selector(".workshop", timeout=20000)
        pg.click("[data-act=r-tab][data-k=compat]")
        pg.wait_for_selector("[data-act=r-compat]", timeout=20000)
        pg.click("[data-act=r-compat]")
        pg.wait_for_selector("[data-ce=example]", timeout=20000)
        pg.select_option("[data-ce=example]", "2")
        pg.wait_for_timeout(1200)
        ok("خودرو" in pg.inner_text(".modal") and pg.locator(".ce-group").count() >= 1, "ویرایشگر سازگاری با نمونه‌ی آماده و شمارش زنده")
        pg.screenshot(path=str(SHOTS / "compat_editor.png"))
        pg.click("[data-ce=save]")
        pg.wait_for_timeout(1000)
        ok("وانت" in pg.inner_text("#view"), "قاعده‌ی تازه در کارگاه ذخیره شد")
        pg.click("[data-act=r-tab][data-k=price]")
        pg.wait_for_timeout(700)
        pg.screenshot(path=str(SHOTS / "record_price.png"))
        ok(pg.locator("[data-act=r-prov]").count() >= 1, "زبانه‌ی قیمت با قیمت استانی")

        t = visit("#/v3/package/wash-and-vacuum", "package_final", ".finalcard")
        ok("روشویی و جارو" in t, "صفحه‌ی پکیج")
        pg.click("[data-act=r-view][data-k=workshop]")
        pg.wait_for_selector(".workshop", timeout=20000)
        pg.click("[data-act=r-tab][data-k=parts]")
        pg.wait_for_timeout(500)
        ok("خدمات" in pg.inner_text(".workshop"), "اجزای پکیج")

        visit("#/v3/package", "packages", ".gcard")
        pg.click("[data-act=c-view][data-k=table]")
        pg.wait_for_selector("[data-act=c-open]", timeout=20000)
        ok(pg.locator("[data-act=c-open]").count() == 50, "پکیج‌ها: نمای جدول")
        pg.click("[data-act=c-release]")
        pg.wait_for_selector(".modal [data-t]", timeout=20000)
        ok("r۲" in pg.inner_text(".modal"), "جادوی انتشار پیش‌نمایش می‌دهد")
        pg.keyboard.press("Escape")

        visit("#/v3/taxonomy", "taxonomy", ".tx-node")
        ok(pg.locator(".tx-node").count() >= 47, "دسته‌بندی‌ها: درخت گروه‌ها و زیردسته‌ها")
        pg.locator(".tx-node").nth(1).click()
        pg.wait_for_selector("[data-tf=name]", timeout=20000)
        ok(pg.locator("[data-act=t-merge]").count() == 1, "پنل گره با ادغام و حذف")
        visit("#/v3/vehicle-attrs", "attrs", "details")
        visit("#/v3/vsets", "vsets", ".card,.empty")
        visit("#/v3/provinces", "provinces", ".matrix")
        ok(pg.locator(".matrix tbody tr").count() >= 4, "ماتریس قیمت استانی")
        visit("#/", "home", ".card")
        ok(pg.locator(".nav a[href='#/v3/service']").count() == 1, "منوی «کاتالوگ حول محور خودرو»")
        b.close()
    ok(not errors, "خطای کنسول نبود" + ("" if not errors else ": " + " | ".join(errors[:3])))
finally:
    pid = int((DATA / "server.pid").read_text())
    try:
        os.kill(pid, 15)
    except OSError:
        pass
    proc.wait(timeout=20)
print("همه‌ی آزمون‌ها موفق بود ✅")
