"""آزمون رابط نسخه‌ی ۳.۵: ویرایش کامل محصول بانک تمیز در رابط تازه (فیلدها، برند، سازگاری، AI، نسخه‌ها و بازگردانی، داده‌ی خام)،
تصاویر (بارگذاری، ترتیب، ویرایشگر تصویر با برش و چرخش و رنگ) و ویرایشگر «استودیوی تصویر»؛ دسترسی نقش محصولات بدون رابط پیشین.

اجرا: python tests/e2e_ui35.py [پوشه‌ی داده] — استودیو روی پورت 8785 و فروشگاه آزمایشی روی 8899.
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

DATA = Path(sys.argv[1] if len(sys.argv) > 1 else "/tmp/cs-ui35").resolve()
SHOTS = DATA / "shots"
if DATA.exists():
    shutil.rmtree(DATA)
SHOTS.mkdir(parents=True)
(DATA / "models").mkdir()
for m in (ROOT / "data" / "models").glob("*.onnx"):
    os.symlink(m, DATA / "models" / m.name)
PORT = 8785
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

    ds = s.post(BASE + "/api/v3/scrape/start", json={"source_id": src["id"], "url": FX + "/category/oils", "limit": 3}).json()
    ok(wait_for(lambda: s.get(f"{BASE}/api/datasets/{ds['id']}").json()["status"] == "completed", 120), "استخراج آزمایشی کامل شد")
    bank = s.post(BASE + "/api/wb/banks", json={"dataset_ids": [ds["id"]], "title": "بانک آزمون", "rembg": False}).json()
    BID = bank["id"]
    ok(wait_for(lambda: s.get(f"{BASE}/api/wb/products?bank_id={BID}").json().get("total", 0) >= 3, 90), "بانک تمیز با ۳ محصول")
    rows = s.get(f"{BASE}/api/wb/products?bank_id={BID}").json()["rows"]
    PID = rows[0]["id"]
    P0 = s.get(f"{BASE}/api/wb/products/{PID}").json()
    ok(P0["images"], "محصول تصویر دارد")
    bank_cols = [c for c in s.get(f"{BASE}/api/wb/banks/{BID}").json()["columns"] if not c.get("role")]
    txt_col = next((c for c in bank_cols if (c.get("input") or "text") in ("text", "longtext") and c.get("kind") != "constant"), None)
    ok(txt_col, f"ستون متنی اسکیما برای ویرایش ({txt_col and txt_col['key']})")

    with sync_playwright() as pw:
        b = pw.chromium.launch()
        ctx = b.new_context(viewport={"width": 1440, "height": 900}, bypass_csp=True)
        pg = ctx.new_page()
        pg.on("console", lambda m: m.type == "error" and errors.append(f"{pg.url} {m.text}"))
        pg.on("pageerror", lambda e: errors.append(f"{pg.url} {e}"))
        pg.on("response", lambda r: r.status >= 400 and errors.append(f"HTTP {r.status} {r.request.method} {r.url}"))
        prompts = []
        pg.on("dialog", lambda d: d.accept(prompts.pop(0) if prompts else ""))
        pg.goto(BASE + "/")
        pg.wait_for_selector("#lg-go", timeout=60000)
        pg.fill("#lg-un", "admin")
        pg.fill("#lg-pw", "admin")
        pg.click("#lg-go")
        pg.wait_for_selector(".shell", timeout=60000)

        print("۱) از بانک تمیز به صفحه‌ی محصول")
        pg.goto(f"{BASE}/#/p/clean/wb-{BID}")
        pg.wait_for_selector(f"a[href='#/p/clean/wb-{BID}/p-{PID}']", timeout=20000)
        pg.click(f"a[href='#/p/clean/wb-{BID}/p-{PID}']")
        pg.wait_for_selector("[data-core=title]", timeout=15000)
        ok(pg.input_value("[data-core=title]") == P0["title"], "صفحه‌ی محصول با فیلدهای واقعی")
        ok(pg.query_selector("a[title='محصول بعدی']") is not None, "پیمایش محصول بعدی")
        pg.screenshot(path=str(SHOTS / "01-product.png"), full_page=True)

        print("۲) ویرایش فیلدها و ذخیره با ریویژن")
        pg.fill("[data-core=title]", "روغن موتور ویرایش‌شده از رابط تازه")
        pg.fill(f"[data-col='{txt_col['key']}'] [data-text]", "متن تازه برای کسب‌وکار")
        pg.click("[data-act=save]")
        ok(wait_for(lambda: s.get(f"{BASE}/api/wb/products/{PID}").json()["title"] == "روغن موتور ویرایش‌شده از رابط تازه", 10), "عنوان ذخیره شد")
        p1 = s.get(f"{BASE}/api/wb/products/{PID}").json()
        ok(p1["v"].get(txt_col["key"]) == "متن تازه برای کسب‌وکار" and p1["rev"] > P0["rev"], "فیلد اسکیما ذخیره شد و نسخه‌ی تازه ساخته شد")

        print("۳) برند از فهرست مرجع و سازگاری خودرو")
        pg.wait_for_selector("[data-act=pick][data-k=brand]")
        pg.click("[data-act=pick][data-k=brand]")
        pg.fill("#rq", "کاسپین")
        pg.wait_for_selector(".overlay [data-act=pick]", timeout=10000)
        pg.click(".overlay [data-act=pick] >> nth=0")
        ok(wait_for(lambda: (s.get(f"{BASE}/api/wb/products/{PID}").json().get("brand") or {}).get("name") == "کاسپین", 10), "برند از فهرست مرجع انتخاب شد")
        pg.wait_for_selector("[data-act=compat]")
        pg.click("[data-act=compat]")
        pg.uncheck(".overlay [data-ch=all]")
        pg.fill("#vq", "پژو")
        pg.wait_for_selector(".overlay [data-act=add]", timeout=10000)
        pg.click(".overlay [data-act=add] >> nth=0")
        pg.click(".overlay [data-act=ok]")
        ok(wait_for(lambda: not s.get(f"{BASE}/api/wb/products/{PID}").json()["compat_info"]["all"], 10), "سازگاری با خودروی مشخص ذخیره شد")

        print("۴) تولید فیلد با AI")
        prompts.append("")
        pg.wait_for_selector(f"[data-act=ai][data-k='{txt_col['key']}']")
        pg.click(f"[data-act=ai][data-k='{txt_col['key']}']")
        ok(wait_for(lambda: s.get(f"{BASE}/api/wb/products/{PID}").json()["v"].get(txt_col["key"]) != "متن تازه برای کسب‌وکار", 30), "فیلد با AI تولید و ذخیره شد")

        print("۵) ویرایشگر تصویر روی محصول")
        pg.goto(f"{BASE}/#/p/clean/wb-{BID}/p-{PID}/images")
        pg.wait_for_selector("[data-act=img][data-a=edit]", timeout=15000)
        n_img = len(s.get(f"{BASE}/api/wb/products/{PID}").json()["images"])
        png = DATA / "up.png"
        from PIL import Image
        Image.new("RGB", (300, 200), (200, 40, 40)).save(png)
        pg.set_input_files("input[data-ch=upload]", str(png))
        ok(wait_for(lambda: len(s.get(f"{BASE}/api/wb/products/{PID}").json()["images"]) == n_img + 1, 20), "بارگذاری تصویر تازه")
        pg.wait_for_selector(f"[data-act=img][data-a=make_feature]", timeout=10000)
        last = s.get(f"{BASE}/api/wb/products/{PID}").json()["images"][-1]["id"]
        pg.click(f"[data-act=img][data-a=make_feature][data-i='{last}']")
        ok(wait_for(lambda: s.get(f"{BASE}/api/wb/products/{PID}").json()["images"][0]["id"] == last, 15), "تصویر بارگذاری‌شده شاخص شد")
        pg.wait_for_selector(f"[data-act=img][data-a=edit][data-i='{last}']")
        pg.click(f"[data-act=img][data-a=edit][data-i='{last}']")
        pg.wait_for_function("(() => { const c = document.querySelector('.overlay #iec'); return c && c.width > 50; })()", timeout=15000)
        pg.click(".overlay [data-act=ierr]")
        pg.click(".overlay [data-act=ietool][data-v=crop]")
        box = pg.query_selector(".overlay #iec").bounding_box()
        pg.mouse.move(box["x"] + box["width"] * 0.2, box["y"] + box["height"] * 0.2)
        pg.mouse.down()
        pg.mouse.move(box["x"] + box["width"] * 0.8, box["y"] + box["height"] * 0.8, steps=6)
        pg.mouse.up()
        pg.eval_on_selector(".overlay input[data-k=brightness]", "(e) => { e.value = 140; e.dispatchEvent(new Event('input', { bubbles: true })); }")
        pg.screenshot(path=str(SHOTS / "02-image-editor.png"))
        pg.click(".overlay [data-act=iesave]")
        def edited():
            im = s.get(f"{BASE}/api/wb/products/{PID}").json()["images"][0]
            r = im.get("recipe") or {}
            return im["edited"] and r.get("rotate") == 90 and r.get("crop") and r["adjust"]["brightness"] == 140 and im
        im = wait_for(edited, 20)
        ok(im, "دستور ویرایش (چرخش، برش، روشنایی) روی سرور ذخیره شد")
        ok(abs(im["recipe"]["crop"]["w"] - 200 * 0.6) < 25 and abs(im["recipe"]["crop"]["h"] - 300 * 0.6) < 25, f"برش در مختصات تصویر چرخیده‌ی اصلی ({im['recipe']['crop']})")
        r = s.get(f"{BASE}/api/v3/wbimg/{PID}/{im['id']}/final")
        ok(r.status_code == 200 and r.headers["content-type"].startswith("image/"), "تصویر نهایی ویرایش‌شده از مسیر رابط تازه")
        pg.wait_for_selector(f"[data-act=img][data-a=reset_edit][data-i='{im['id']}']", timeout=10000)
        ok(True, "نشان «ویرایش‌شده» و دکمه‌ی برگرداندن ویرایش")

        print("۶) نسخه‌ها و بازگردانی، داده‌ی خام")
        pg.goto(f"{BASE}/#/p/clean/wb-{BID}/p-{PID}/revs")
        pg.wait_for_selector("[data-act=restore]", timeout=15000)
        revs = s.get(f"{BASE}/api/revisions", params={"entity": "product", "entity_id": PID}).json()
        r0 = min(r["rev"] for r in revs)
        pg.click(f"[data-act=restore][data-rev='{r0}']")
        ok(wait_for(lambda: s.get(f"{BASE}/api/wb/products/{PID}").json()["title"] == P0["title"], 15), "بازگردانی به نسخه‌ی اول (عنوان اصلی)")
        pg.goto(f"{BASE}/#/p/clean/wb-{BID}/p-{PID}/raw")
        pg.wait_for_selector("pre.code", timeout=15000)
        ok("http" in pg.inner_text("pre.code") or "title" in pg.inner_text("pre.code"), "داده‌ی خام محصول")

        print("۷) وضعیت: تأیید از صفحه‌ی محصول")
        pg.goto(f"{BASE}/#/p/clean/wb-{BID}/p-{PID}")
        pg.wait_for_selector("[data-act=st][data-s=approved]", timeout=15000)
        pg.click("[data-act=st][data-s=approved]")
        ok(wait_for(lambda: s.get(f"{BASE}/api/wb/products/{PID}").json()["status"] == "approved", 10), "محصول تأیید شد")

        print("۸) ویرایشگر «استودیوی تصویر»")
        pg.goto(BASE + "/#/media?tab=editor")
        pg.wait_for_function("(() => { const c = document.querySelector('#iec'); return c && c.width > 50; })()", timeout=20000)
        P2 = rows[1]["id"]
        pg.select_option("[data-ch=mp]", str(P2))
        pg.wait_for_function("(() => { const c = document.querySelector('#iec'); return c && c.width > 50; })()", timeout=20000)
        pg.click("[data-act=iefh]")
        pg.click("[data-act=iesave]")
        ok(wait_for(lambda: (s.get(f"{BASE}/api/wb/products/{P2}").json()["images"][0].get("recipe") or {}).get("flip_h") is True, 20), "ویرایش از استودیوی تصویر روی محصول دوم ذخیره شد")
        pg.screenshot(path=str(SHOTS / "03-media-editor.png"))

        print("۹) صفحه‌ها بدون خطای کنسول")
        for h in (f"#/p/clean/wb-{BID}/p-{PID}", f"#/p/clean/wb-{BID}/p-{PID}/images", f"#/p/clean/wb-{BID}/p-{PID}/revs", f"#/p/clean/wb-{BID}/p-{PID}/raw", "#/media?tab=editor", f"#/p/clean/wb-{BID}"):
            n0 = len(errors)
            pg.goto(BASE + "/" + h)
            pg.wait_for_timeout(900)
            ok(len(errors) == n0, f"صفحه‌ی {h} بدون خطای کنسول")
        b.close()

    print("۱۰) دسترسی نقش محصولات (بدون رابط پیشین)")
    adm = requests.Session()
    adm.headers.update(H)
    adm.post(BASE + "/api/v3/auth/login", json={"un": "admin", "pw": "admin"}).raise_for_status()
    role = adm.post(BASE + "/api/v3/auth/roles", json={"n": "اپراتور محصولات", "d": "ویرایش محصولات", "lv": {"products": "edit", "sources": "view"}}).json()
    adm.post(BASE + "/api/v3/auth/users", json={"name": "سارا", "un": "sara", "role": role["id"], "pw": "Sara-Strong-Pass-1"}).raise_for_status()
    role2 = adm.post(BASE + "/api/v3/auth/roles", json={"n": "فقط خدمات", "d": "", "lv": {"services": "edit"}}).json()
    adm.post(BASE + "/api/v3/auth/users", json={"name": "رضا", "un": "reza", "role": role2["id"], "pw": "Reza-Strong-Pass-1"}).raise_for_status()
    sara, reza = requests.Session(), requests.Session()
    sara.headers.update(H)
    reza.headers.update(H)
    sara.post(BASE + "/api/v3/auth/login", json={"un": "sara", "pw": "Sara-Strong-Pass-1"}).raise_for_status()
    reza.post(BASE + "/api/v3/auth/login", json={"un": "reza", "pw": "Reza-Strong-Pass-1"}).raise_for_status()
    IID = s.get(f"{BASE}/api/wb/products/{PID}").json()["images"][0]["id"]  # پس از بازگردانی، تصاویر نسخه‌ی اول
    ok(sara.get(f"{BASE}/api/v3/wbimg/{PID}/{IID}/final").status_code == 200, "نقش محصولات تصویر را می‌بیند")
    ok(sara.get(f"{BASE}/api/v3/pipe/wb/products/{PID}").status_code == 200, "نقش محصولات محصول را می‌خواند")
    ok(sara.put(f"{BASE}/api/v3/pipe/wb/products/{PID}", json={"note": "یادداشت اپراتور"}).status_code == 200, "نقش محصولات (ویرایش) ذخیره می‌کند")
    ok(sara.post(f"{BASE}/api/v3/pipe/revisions/restore", json={"entity": "product", "entity_id": PID, "rev": r0}).status_code == 403, "بازگردانی نسخه سطح «دسترسی کامل» می‌خواهد")
    ok(sara.get(f"{BASE}/api/v3/pipe/revisions", params={"entity": "c3_service", "entity_id": 1}).status_code == 403, "ریویژن موجودیت دیگر از دروازه بسته است")
    ok(sara.get(f"{BASE}/api/file", params={"path": "/etc/passwd"}).status_code == 403, "مسیر فایل عمومی برای این نقش بسته است")
    ok(reza.get(f"{BASE}/api/v3/wbimg/{PID}/{IID}/final").status_code == 403, "نقش بدون محصولات تصویر را نمی‌بیند")
    ok(reza.get(f"{BASE}/api/v3/pipe/wb/products/{PID}").status_code == 403, "نقش بدون محصولات محصول را نمی‌خواند")
    ok(not errors, "بدون خطای کنسول" + ("" if not errors else ": " + " | ".join(errors[:5])))
    print("همه‌ی آزمون‌ها موفق بود ✅")
finally:
    try:
        os.kill(int((DATA / "server.pid").read_text()), 15)
        proc.wait(20)
    except Exception:  # noqa: BLE001
        pass
