"""آزمون نسخه‌ی ۳.۸: بخش محصولات رابط تازه کاملاً قابل کلیک، دانلود ZIP انتشار، صفحه‌های تکمیل‌شده و واکنش‌گرایی (نوار پایین موبایل، جدول کارتی).

با بسته‌ی داده‌ی واقعی (۲۷ محصول): انتشار کاتالوگ ← دانلود ZIP و هر فایل ← بانک خام با زبانه‌ها و پنل کالا ← کاتالوگ ← انتشار ←
پیوند محصول ← صفحه‌ی محصول؛ صف، بازبینی، تکراری‌ها، پردازش پوشه؛ کارت به‌روزرسانی تنظیمات؛ موبایل و تبلت بدون سرریز افقی.

اجرا: python tests/e2e_ui38.py [پوشه‌ی داده] — استودیو روی پورت 8798.
"""
from __future__ import annotations

import io
import os
import shutil
import subprocess
import sys
import time
import zipfile
from pathlib import Path

import requests
from playwright.sync_api import sync_playwright

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from studio.config import VERSION  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
DATA = Path(sys.argv[1] if len(sys.argv) > 1 else "/tmp/cs-ui38").resolve()
if DATA.exists():
    shutil.rmtree(DATA)
(DATA / "models").mkdir(parents=True)
for m in (ROOT / "data" / "models").glob("*.onnx"):
    os.symlink(m, DATA / "models" / m.name)
PORT = 8798
B = f"http://127.0.0.1:{PORT}"
errors: list[str] = []


def ok(cond, msg):
    print(("  ✔ " if cond else "  ✘ ") + msg)
    if not cond:
        raise SystemExit(1)


def wait_for(fn, timeout=60.0, step=0.5):
    end = time.time() + timeout
    while time.time() < end:
        try:
            v = fn()
            if v:
                return v
        except Exception:
            pass
        time.sleep(step)
    return None


env = {**os.environ, "CATALOG_STUDIO_DATA": str(DATA), "CATALOG_STUDIO_PORT": str(PORT), "PYTHONUTF8": "1"}
env.pop("CATALOG_STUDIO_DATAPACK", None)
log = open(DATA / "server.log", "w")
srv = subprocess.Popen([sys.executable, "-m", "studio", "--no-browser"], cwd=ROOT, env=env, stdout=log, stderr=subprocess.STDOUT)
(DATA / "server.pid").write_text(str(srv.pid))
try:
    def _up():
        global B
        import re
        m = re.search(r"http://127\.0\.0\.1:(\d+)", (DATA / "server.log").read_text(encoding="utf-8", errors="ignore"))
        if m:
            B = f"http://127.0.0.1:{m.group(1)}"  # اگر پورت هنوز در اختیار اجرای قبلی بود، پورت بعدی
            return requests.get(B + "/api/health", timeout=1).ok
    ok(wait_for(_up), "استودیو بالا آمد")
    s = requests.Session()
    s.headers["X-Studio-Client"] = "ui"
    s.post(B + "/api/v3/auth/login", json={"un": "admin", "pw": "admin"}).raise_for_status()
    ok(wait_for(lambda: s.get(B + "/api/v3/datapack").json().get("seeded"), 240), "بسته‌ی داده‌ی واقعی نشست")

    print("— انتشار و دانلود")
    cat = s.get(B + "/api/cat/catalogs").json()[0]
    s.post(B + f"/api/cat/catalogs/{cat['id']}/release", json={"wait": True}).raise_for_status()
    rel = wait_for(lambda: next((r for r in s.get(B + f"/api/cat/catalogs/{cat['id']}/releases").json() if r["status"] == "completed"), None), 300)
    ok(rel and (rel.get("stats") or {}).get("products") == 27, "انتشار با ۲۷ محصول ساخته شد")
    z = s.get(B + f"/api/cat/releases/{rel['id']}/download")
    ok(z.status_code == 200 and z.headers["content-type"].startswith("application/zip"), f"دانلود ZIP انتشار ({len(z.content) // 1024} KB)")
    names = zipfile.ZipFile(io.BytesIO(z.content)).namelist()
    one = next(n for n in names if n.endswith(".json"))
    f1 = s.get(B + f"/api/cat/releases/{rel['id']}/download", params={"path": one})
    ok(f1.status_code == 200 and f1.content, f"دانلود یک فایل انتشار ({one})")
    ok(s.get(B + f"/api/cat/releases/{rel['id']}/download", params={"path": "../../studio.db"}).status_code in (400, 404), "مسیر بیرون از انتشار رد شد")
    ok(s.get(B + "/api/cat/releases/99999/download").status_code == 404, "انتشار ناموجود: ۴۰۴")
    rd = s.get(B + f"/api/cat/releases/{rel['id']}").json()
    ok(rd.get("catalog_title"), "عنوان کاتالوگ در جزئیات انتشار")
    up = s.get(B + "/api/v3/system/upgrade").json()
    ok(up["app_version"] == up["data_version"] == VERSION and up["upgrades"], "وضعیت به‌روزرسانی از API")

    ds = s.get(B + "/api/datasets").json()[0]
    bank = s.get(B + "/api/wb/banks").json()[0]
    with sync_playwright() as pw:
        br = pw.chromium.launch()
        ctx = br.new_context(viewport={"width": 1440, "height": 900}, accept_downloads=True)
        pg = ctx.new_page()
        pg.on("console", lambda m: m.type == "error" and errors.append(m.text))
        pg.on("pageerror", lambda e: errors.append(str(e)))
        pg.goto(B + "/")
        pg.wait_for_selector("#lg-go")
        pg.fill("#lg-un", "admin"); pg.fill("#lg-pw", "admin"); pg.click("#lg-go")
        pg.wait_for_selector(".shell")

        print("— صفحه‌های بخش محصولات")
        pages = ["#/p/datasets", f"#/p/datasets/ds-{ds['id']}", f"#/p/datasets/ds-{ds['id']}/log", f"#/p/datasets/ds-{ds['id']}/err",
                 f"#/p/datasets/ds-{ds['id']}/out", f"#/p/datasets/ds-{ds['id']}/cfg", "#/p/clean", f"#/p/clean/wb-{bank['id']}",
                 "#/p/catalogs", f"#/p/catalogs/cat-{cat['id']}", f"#/p/releases/rel-{rel['id']}", f"#/p/releases/rel-{rel['id']}/items",
                 f"#/p/releases/rel-{rel['id']}/diff", "#/p/outputs", "#/p/queue", "#/p/review", "#/p/dupes", "#/media?tab=folder", "#/settings"]
        for h in pages:
            n0 = len(errors)
            pg.goto(B + "/" + h)
            pg.wait_for_timeout(1200)
            ok(len(errors) == n0 and "notReady" not in pg.content(), f"{h} بدون خطا")

        print("— پیوندها")
        pg.goto(B + "/#/p/datasets")
        pg.wait_for_timeout(1000)
        pg.click(f"a[href='#/p/datasets/ds-{ds['id']}'] >> nth=0")
        pg.wait_for_selector("[data-act=open]")
        ok(pg.locator("[data-act=open]").count() >= 20, "کالاهای بانک خام فهرست شدند")
        pg.click("[data-act=open] >> nth=0")
        pg.wait_for_selector(".drawer [data-act=dsave]", timeout=10000)
        ok(pg.locator(".drawer").inner_text().strip() != "", "پنل کالای خام باز شد")
        pg.keyboard.press("Escape")
        pg.goto(B + f"/#/p/catalogs/cat-{cat['id']}")
        pg.wait_for_selector(f"a[href='#/p/releases/rel-{rel['id']}']")
        pg.click(f"a[href='#/p/releases/rel-{rel['id']}'] >> nth=0")
        pg.wait_for_selector("[data-act=zip], a[href*='/download']")
        with pg.expect_download() as dl:
            pg.click("[data-act=zip], a[href$='/download'] >> nth=0")
        ok(dl.value.suggested_filename.endswith(".zip"), f"دکمه‌ی «دانلود ZIP» فایل داد ({dl.value.suggested_filename})")
        pg.goto(B + f"/#/p/releases/rel-{rel['id']}/items")
        pg.wait_for_selector("a[href^='#/p/product/']")
        pg.click("a[href^='#/p/product/'] >> nth=0")
        ok(wait_for(lambda: "وضعیت عرضه" in pg.inner_text(".content") and "بانک‌های تمیز" in pg.inner_text(".content"), 10),
           "محصول انتشار صفحه‌ی محصول بانک تمیز را باز کرد")
        pg.goto(B + "/#/settings")
        pg.wait_for_selector("#upbox .kv", timeout=10000)
        ok(VERSION in pg.inner_text("#upbox"), "کارت «اجرا»: نسخه‌ی داده و ارتقاها")

        print("— واکنش‌گرایی")
        for w, h in ((390, 844), (820, 1180), (1280, 800)):
            mp = br.new_context(viewport={"width": w, "height": h}).new_page()
            mp.on("pageerror", lambda e: errors.append(str(e)))
            mp.goto(B + "/")
            mp.wait_for_selector("#lg-go")
            mp.fill("#lg-un", "admin"); mp.fill("#lg-pw", "admin"); mp.click("#lg-go")
            mp.wait_for_selector(".shell")
            bad = []
            for hh in ["#/", "#/catalog/services", "#/vehicles", f"#/p/datasets/ds-{ds['id']}", f"#/p/releases/rel-{rel['id']}", f"#/p/clean/wb-{bank['id']}", "#/settings"]:
                mp.goto(B + "/" + hh)
                mp.wait_for_timeout(1000)
                if mp.evaluate("() => document.documentElement.scrollWidth") > w + 2:
                    bad.append(hh)
            ok(not bad, f"عرض {w}: بدون سرریز افقی {bad or ''}")
            ok(not [x for x in ["#/p/catalogs/cat-" + str(cat["id"]), "#/c/product", "#/workflows"] if (mp.goto(B + "/" + x), mp.wait_for_timeout(900), mp.evaluate("() => document.documentElement.scrollWidth"))[2] > w + 2], f"عرض {w}: کاتالوگ، محصولات و جریان‌ها بدون سرریز")
            if w < 860:
                mp.click(".nav-burger")
                mp.wait_for_timeout(300)
                ok("nav-open" in (mp.get_attribute("body", "class") or ""), "منوی کشویی موبایل باز شد")
                mp.keyboard.press("Escape")
                mp.goto(B + "/#/")
                mp.wait_for_selector(".bnav a")
                labels = [x.strip() for x in mp.locator(".bnav a .bl").all_inner_texts()]
                ok(labels == ["پیشخوان", "خودروها", "کاتالوگ", "صف بازبینی", "بیشتر"] and mp.locator(".bnav a.on[data-k=dash]").count() == 1,
                   f"نوار پایین: {'، '.join(labels)}")
                mp.click(".bnav a[data-k=vehicles]")
                ok(wait_for(lambda: "#/vehicles" in mp.url and mp.locator(".bnav a.on[data-k=vehicles]").count() == 1, 5), "نوار پایین: رفتن به خودروها و نشانه‌ی فعال")
                mp.click(".bnav a[data-k=catalog]")
                mp.wait_for_selector(".bnav-sheet a")
                mp.click(".bnav-sheet a[href='#/c/service']")
                ok(wait_for(lambda: "#/c/service" in mp.url and mp.locator(".bnav-sheet").count() == 0, 5), "برگه‌ی کاتالوگ: خدمات باز شد")
                mp.click(".bnav a[data-k=more]")
                mp.wait_for_timeout(300)
                ok("nav-open" in (mp.get_attribute("body", "class") or ""), "دکمه‌ی «بیشتر» همه‌ی بخش‌ها را باز کرد")
                mp.keyboard.press("Escape")
                if w < 560:
                    mp.goto(B + f"/#/p/releases/rel-{rel['id']}")
                    mp.wait_for_timeout(1200)
                    ok(mp.locator("table.tcard td[data-l]").count() > 0 and not mp.locator("table.tcard thead").first.is_visible(), "جدول در موبایل کارتی شد")
            else:
                ok(not mp.locator(".bnav").first.is_visible() if mp.locator(".bnav").count() else True, "نوار پایین در صفحه‌ی بزرگ پنهان است")
        pp = br.new_context(viewport={"width": 390, "height": 844}).new_page()
        pp.goto((ROOT / "prototype" / "index.html").as_uri())
        pp.wait_for_selector("#lg-go")
        pp.fill("#lg-pw", "x"); pp.click("#lg-go")
        pp.wait_for_selector(".shell")
        pp.wait_for_timeout(1000)
        ok(pp.locator(".bnav a").count() == 5 and pp.locator(".nav-burger").count() == 1 and pp.evaluate("() => document.documentElement.scrollWidth") <= 392, "پروتوتایپ هم واکنش‌گراست (منو و نوار پایین)")
        br.close()
    ok(not errors, f"بدون خطای کنسول {errors[:3]}")
    print("همه‌ی آزمون‌ها موفق بود ✅")
finally:
    srv.terminate()
    try:
        srv.wait(15)
    except Exception:
        srv.kill()
