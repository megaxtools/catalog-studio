"""تست رابط نسخه‌ی ۳.۲ (همان رابط پروتوتایپ ۳.۲ روی سرور) با Playwright:
ورود و قفل پس از تلاش ناموفق، همه‌ی صفحه‌های منو بدون خطای کنسول، ماندگاری ویرایش پس از بارگذاری دوباره، همگام‌سازی دو کاربر،
پل داده‌ی رابط و ماژول‌های دامنه در هر دو جهت (کاتالوگ، خودروها، مجموعه‌ها)، انتشار واقعی از رابط و رابط نسخه‌ی پیشین در /legacy.

اجرا: python tests/e2e_ui32.py [پوشه‌ی داده] — استودیو روی پورت 8781 بالا می‌آید و با pid خودش بسته می‌شود.
"""
from __future__ import annotations

import io
import json
import os
os.environ.setdefault("CATALOG_STUDIO_DATAPACK", "off")  # کاشت خودکار بسته‌ی داده در نصب تازه کنار گذاشته می‌شود
import re
import shutil
import sqlite3
import subprocess
import sys
import time
import zipfile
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
H = {"X-Studio-Client": "ui"}


def ok(cond, msg):
    print(("  ✔ " if cond else "  ✘ ") + msg)
    if not cond:
        raise SystemExit(1)


def dbq(sql, args=()):
    c = sqlite3.connect(f"file:{DATA / 'studio.db'}?mode=ro", uri=True)
    c.row_factory = sqlite3.Row
    try:
        return [dict(r) for r in c.execute(sql, args).fetchall()]
    finally:
        c.close()


def wait_for(fn, timeout=15.0, step=0.3):
    t = time.time()
    while time.time() - t < timeout:
        v = fn()
        if v:
            return v
        time.sleep(step)
    return fn()


env = {**os.environ, "CATALOG_STUDIO_DATA": str(DATA), "CATALOG_STUDIO_PORT": str(PORT), "PYTHONUTF8": "1"}
proc = subprocess.Popen([sys.executable, "-m", "studio", "--no-browser"], cwd=ROOT, env=env, stdout=open(DATA / "server.log", "w"), stderr=subprocess.STDOUT)
(DATA / "server.pid").write_text(str(proc.pid))
try:
    for _ in range(240):  # اگر پورت اشغال باشد، استودیو پورت بعدی را برمی‌دارد؛ نشانی واقعی را از گزارش بخوان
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

    print("ورود و رمز")
    ok("lg-go" in requests.get(BASE + "/").text or "/v3/boot.js" in requests.get(BASE + "/").text, "صفحه‌ی اصلی رابط نسخه‌ی ۳ است")
    ok("/legacy" in BASE + "/legacy" and requests.get(BASE + "/legacy").ok and "/v3/boot.js" not in requests.get(BASE + "/legacy").text,
       "رابط نسخه‌ی پیشین در /legacy باز می‌شود")
    ok(requests.post(BASE + "/api/v3/ui/ops", json={"ops": []}, headers=H).status_code == 403, "ذخیره‌ی مشترک بدون ورود بسته است")
    ok(requests.post(BASE + "/api/v3/auth/login", json={"un": "admin", "pw": "x"}, headers=H).status_code == 401, "رمز نادرست رد می‌شود")
    adm = requests.Session()
    adm.headers.update(H)
    r = adm.post(BASE + "/api/v3/auth/login", json={"un": "admin", "pw": "admin"})
    ok(r.ok and r.json()["me"]["must_change"], "ورود مدیر با رمز پیش‌فرض و هشدار تغییر رمز")
    FATI = adm.post(BASE + "/api/v3/auth/users", json={"name": "طراح آزمون", "un": "fati", "role": "designer", "pw": "fati-pass-1"}).json()["id"]
    ZARI = adm.post(BASE + "/api/v3/auth/users", json={"name": "ویراستار آزمون", "un": "zari", "role": "editor", "pw": "zari-pass-1"}).json()["id"]
    ok(FATI and ZARI, "مدیر کاربر با نقش و رمز می‌سازد")
    ok(adm.post(BASE + "/api/v3/auth/password", json={"user_id": FATI, "pw": "fati-pass-1"}).ok, "مدیر برای کاربر دیگر رمز تعیین می‌کند")
    for _ in range(5):
        requests.post(BASE + "/api/v3/auth/login", json={"un": "zari", "pw": "bad"}, headers=H)
    r = requests.post(BASE + "/api/v3/auth/login", json={"un": "zari", "pw": "zari-pass-1"}, headers=H)
    ok(r.status_code == 401 and "قفل" in r.json().get("error", ""), "پس از ۵ تلاش ناموفق، ورود قفل می‌شود")
    fs = requests.Session()
    fs.headers.update(H)
    r = fs.post(BASE + "/api/v3/auth/login", json={"un": "fati", "pw": "fati-pass-1"})
    ok(r.ok and r.json()["me"]["id"] == FATI, "ورود کاربر دوم با رمز خودش")
    ok(fs.post(BASE + "/api/v3/auth/password", json={"user_id": "u1", "pw": "hacked-pw"}).status_code == 403, "کاربر عادی رمز دیگران را عوض نمی‌کند")
    ok(fs.post(BASE + "/api/v3/ui/ops", json={"ops": [{"k": "user:u1:vview", "op": "set", "v": "x"}]}).status_code == 403,
       "کلید شخصی کاربر دیگر نوشتنی نیست")

    with sync_playwright() as pw:
        b = pw.chromium.launch()
        ctx = b.new_context(viewport={"width": 1440, "height": 900}, bypass_csp=True)  # wait_for_function از eval استفاده می‌کند و CSP سخت رابط آن را می‌بندد
        pg = ctx.new_page()
        pg.on("console", lambda m: m.type == "error" and errors.append(f"{pg.url} {m.text}"))
        pg.on("pageerror", lambda e: errors.append(f"{pg.url} {e}"))
        pg.goto(BASE + "/")
        pg.wait_for_selector("#lg-go", timeout=60000)
        pg.fill("#lg-un", "admin")
        pg.fill("#lg-pw", "wrong")
        pg.click("#lg-go")
        pg.wait_for_timeout(800)
        ok(pg.query_selector(".shell") is None, "رابط: رمز نادرست وارد نمی‌کند")
        ok(pg.query_selector(".quick") is None and "نقش‌های نمونه" not in pg.inner_text("body"), "صفحه‌ی ورود نقش‌های نمونه ندارد")
        errors.clear()  # پاسخ ۴۰۱ همین تلاش نادرست در کنسول ثبت می‌شود و خطا نیست
        pg.fill("#lg-pw", "admin")
        pg.click("#lg-go")
        pg.wait_for_selector(".shell", timeout=60000)
        pg.wait_for_timeout(1500)
        pg.screenshot(path=str(SHOTS / "01-dashboard.png"))
        ok("مدیر سیستم" in pg.inner_text("body"), "رابط: ورود مدیر و نمایش پیشخوان")

        print("همه‌ی صفحه‌های منو")
        routes = pg.evaluate("NAV.filter(n => n[3]).map(n => n[3])")
        ok(len(routes) >= 25, f"{len(routes)} صفحه در منو")
        for h in routes:
            n0 = len(errors)
            pg.goto(BASE + "/" + h)
            pg.wait_for_timeout(500)
            ok(len(errors) == n0, f"صفحه‌ی {h} بدون خطای کنسول")
        for h in ("#/r/svc-2", "#/r/svc-2/compat", "#/r/svc-2/price", "#/r/svc-2/diff", "#/outputs?wizard=1"):
            n0 = len(errors)
            pg.goto(BASE + "/" + h)
            pg.wait_for_timeout(700)
            ok(len(errors) == n0, f"صفحه‌ی {h} بدون خطای کنسول")
        pg.screenshot(path=str(SHOTS / "02-record.png"))
        sysinfo = pg.evaluate("Sync.boot.sys")
        ok(any(m["id"] == "catalog3" for m in sysinfo["modules"]) and sysinfo["mcp_tools"] > 100, "ماژول‌ها و ابزارهای MCP واقعی در رابط")
        ok(pg.evaluate("DB.backups.length") == len(adm.get(BASE + "/api/backups").json()["backups"]), "فهرست پشتیبان‌ها واقعی است")
        ok(not pg.evaluate("DB.products.all().some((r) => r.demo)"), "محصول نمونه‌ی ساختگی ساخته نمی‌شود")

        print("پل داده: رابط ← دامنه")
        pg.goto(BASE + "/#/c/service")
        pg.wait_for_timeout(500)
        pg.evaluate("""async () => { const r = DB.services.get('svc-2'); saveRecord(r, { title: 'تعویض روغن موتور (آزمون رابط)', short: 'توضیح کوتاه از رابط' }, 'آزمون');
                       await Sync.flush(); }""")
        rec = wait_for(lambda: (lambda d: d if d["title"].endswith("(آزمون رابط)") else None)(adm.get(BASE + "/api/v3/catalog/service/1").json()["record"]))
        ok(rec and rec["values"].get("short_description") == "توضیح کوتاه از رابط", "ویرایش رابط در رکورد کاتالوگ ۳ ثبت شد")
        ok(dbq("SELECT COUNT(*) AS n FROM revisions WHERE entity='c3_service' AND entity_id=1")[0]["n"] >= 2, "ویرایش رابط ریویژن دارد")
        pg.reload()
        pg.wait_for_selector(".shell", timeout=60000)
        ok(pg.evaluate("DB.services.get('svc-2').title") == "تعویض روغن موتور (آزمون رابط)", "ویرایش پس از بارگذاری دوباره می‌ماند")

        u1 = pg.evaluate("DB.units.all()[0].id")
        pg.evaluate(f"async () => {{ Veh.setAttr('unit', '{u1}', 'fuel', 'بنزین', 'manual'); await Sync.flush(); }}")
        ok(wait_for(lambda: dbq("SELECT * FROM vsp_values WHERE key='fuel' AND value='بنزین'")), "ویژگی خودرو از رابط در بانک مشخصات ثبت شد")
        pg.evaluate("""async () => { DB.vsets.add({ id: 'vs-test', n: 'مجموعه‌ی آزمون رابط', rule: { mode: 'rules', groups: [[{ t: 'dim', k: 'body', v: ['وانت'] }]], exclude: [] }, ref: [] });
                       await Sync.flush(); }""")
        st = wait_for(lambda: [s for s in adm.get(BASE + "/api/v3/vehicle-sets").json() if s["name"] == "مجموعه‌ی آزمون رابط"])
        ok(st and st[0]["count"] > 0, "مجموعه‌ی خودروی رابط در دامنه ساخته شد و خودرو دارد")

        print("ویرایش و حذف طبقه‌ها و ویژگی‌های فنی")
        pg.goto(BASE + "/#/vehicle-attrs?d=economic")
        pg.wait_for_selector("[data-act=editdim]", timeout=20000)
        ok(pg.query_selector("[data-act=deldim]") and pg.query_selector("[data-act=editv]") and pg.query_selector("[data-act=delv]"),
           "دکمه‌های ویرایش و حذف طبقه و مقدار هست")
        econ = dbq("SELECT * FROM vsp_dim_values WHERE attr_key='economic' AND merged_into IS NULL AND deleted=0 ORDER BY sort, id")
        i0 = pg.evaluate(f"DB.dims.get('economic').v.findIndex((v) => v.s === '{econ[0]['slug']}')")
        pg.click(f"[data-act=editv][data-i='{i0}'] >> nth=0")
        pg.fill("#vn", "رده‌ی ویرایش‌شده")
        pg.fill("#ve", "Edited class")
        pg.click(".modal-f .btn.primary")
        pg.evaluate("Sync.flush()")
        ok(wait_for(lambda: dbq("SELECT * FROM vsp_dim_values WHERE id=? AND name='رده‌ی ویرایش‌شده' AND name_en='Edited class'", (econ[0]["id"],))),
           "ویرایش نام و نام انگلیسی مقدار در بانک خودرو ثبت شد")
        it, tslug = pg.evaluate("(() => { const v = DB.dims.get('economic').v; const i = v.map((x, j) => [x, j]).filter(([x]) => !x.del).pop()[1]; return [i, v[i].s]; })()")
        tgt = dbq("SELECT * FROM vsp_dim_values WHERE attr_key='economic' AND slug=?", (tslug,))[0]
        pg.click(f"[data-act=delv][data-i='{it}']")
        pg.click(".modal-f .btn.danger, .modal-f .btn.primary")
        pg.wait_for_timeout(400)
        ok(pg.query_selector(f"[data-act=delv][data-i='{it}']") is None, "مقدار حذف‌شده از فهرست رفت")
        pg.evaluate("Sync.flush()")
        ok(wait_for(lambda: dbq("SELECT * FROM vsp_dim_values WHERE id=? AND deleted=1", (tgt["id"],))), "حذف مقدار در بانک خودرو ثبت شد")
        ok(not dbq("SELECT * FROM vsp_values WHERE key='economic' AND value=?", (tgt["slug"],)), "خودروهای آن مقدار خالی شدند")
        pg.click("[data-act=editdim]")
        pg.fill("#dn", "رده‌ی اقتصادی (ویرایش)")
        pg.click(".modal-f .btn.primary")
        pg.evaluate("Sync.flush()")
        ok(wait_for(lambda: dbq("SELECT * FROM vsp_attrs WHERE key='economic' AND name='رده‌ی اقتصادی (ویرایش)'")), "نام طبقه ویرایش شد")
        pg.click("[data-act=deldim]")
        pg.click(".modal-f .btn.danger, .modal-f .btn.primary")
        pg.wait_for_timeout(400)
        ok(not pg.evaluate("DB.dims.all().some((d) => d.id === 'economic')"), "طبقه‌ی حذف‌شده در رابط نیست")
        pg.evaluate("Sync.flush()")
        ok(wait_for(lambda: dbq("SELECT * FROM vsp_attrs WHERE key='economic' AND active=0")), "حذف طبقه در بانک خودرو ثبت شد")
        pg.goto(BASE + "/#/vehicles")
        pg.wait_for_timeout(600)
        pg.goto(BASE + "/#/vehicle-attrs?tab=attrs")
        pg.wait_for_selector("[data-act=newattr]", timeout=20000)
        pg.click("[data-act=newattr]")
        pg.fill("#n", "نوع ترمز")
        pg.fill("#k", "brake_type")
        pg.select_option("#t", "enum")
        pg.fill("#o", "دیسکی، کاسه‌ای")
        pg.click(".modal-f .btn.primary")
        pg.evaluate("Sync.flush()")
        ok(wait_for(lambda: dbq("SELECT * FROM vsp_attrs WHERE key='brake_type' AND kind='attr' AND active=1")), "ویژگی تازه در بانک خودرو ساخته شد")
        pg.click("[data-act=editattr][data-id=brake_type]")
        pg.fill("#n", "نوع ترمز جلو")
        pg.click(".modal-f .btn.primary")
        pg.evaluate("Sync.flush()")
        ok(wait_for(lambda: dbq("SELECT * FROM vsp_attrs WHERE key='brake_type' AND name='نوع ترمز جلو'")), "ویرایش ویژگی ثبت شد")
        pg.click("[data-act=delattr][data-id=brake_type]")
        pg.click(".modal-f .btn.danger, .modal-f .btn.primary")
        pg.wait_for_timeout(400)
        ok(pg.query_selector("[data-act=delattr][data-id=brake_type]") is None, "ویژگی حذف‌شده از فهرست رفت")
        pg.evaluate("Sync.flush()")
        ok(wait_for(lambda: dbq("SELECT * FROM vsp_attrs WHERE key='brake_type' AND active=0")), "حذف ویژگی در بانک خودرو ثبت شد")
        pg.reload()
        pg.wait_for_selector(".shell", timeout=60000)
        pg.goto(BASE + "/#/vehicle-attrs?tab=attrs")
        pg.wait_for_timeout(600)
        ok(pg.query_selector("[data-act=delattr][data-id=brake_type]") is None and not pg.evaluate("DB.dims.all().some((d) => d.id === 'economic')"),
           "حذف‌ها پس از بارگذاری دوباره می‌مانند")
        pg.screenshot(path=str(SHOTS / "05-vehicle-attrs.png"))

        print("۳.۳: گروه‌های تودرتو، ویرایشگر بصری، نقش‌ها")
        pg.goto(BASE + "/#/vsets")
        pg.wait_for_timeout(500)
        pg.evaluate("""async () => {
          DB.vsets.add({ id: 'vs-pk', n: 'وانت (آزمون)', rule: { mode: 'rules', groups: [[{ t: 'dim', k: 'body', v: ['وانت'] }]], exclude: [] }, ref: [] });
          DB.vsets.add({ id: 'vs-vn', n: 'ون (آزمون)', rule: { mode: 'rules', groups: [[{ t: 'dim', k: 'body', v: ['ون'] }]], exclude: [] }, ref: [] });
          DB.vsets.add({ id: 'vs-hv', n: 'سنگین (آزمون)', rule: { mode: 'set', set: 'vs-pk', sets: ['vs-pk', 'vs-vn'], groups: [], exclude: [] }, ref: [] });
          await Sync.flush(); }""")
        n_pk, n_vn, n_hv = pg.evaluate("[Compat.setUnits('vs-pk').size, Compat.setUnits('vs-vn').size, Compat.setUnits('vs-hv').size]")
        ok(n_hv == n_pk + n_vn and n_hv > 0, f"رابط: گروه از گروه‌ها ({n_hv} خودرو)")
        ok(pg.evaluate("Compat.wouldCycle('vs-pk', { mode: 'set', sets: ['vs-hv'] })"), "رابط: تشخیص ارجاع دوری")
        dom = wait_for(lambda: [x for x in adm.get(BASE + "/api/v3/vehicle-sets").json() if x["name"] == "سنگین (آزمون)" and x["count"] == n_hv])
        ok(dom and len(dom[0]["children"]) == 2, "گروهِ گروه‌ها در دامنه با همان تعداد خودرو")
        pg.goto(BASE + "/#/vsets")
        pg.wait_for_timeout(600)
        ok("ساخته‌شده از" in pg.inner_text("#app") and pg.query_selector("[data-act=compose]"), "صفحه‌ی گروه‌ها با ستون‌های ترکیب و دکمه‌ی «گروه از گروه‌ها»")
        pg.screenshot(path=str(SHOTS / "06-vsets.png"))
        pg.goto(BASE + "/#/visual?focus=svc-2")
        pg.wait_for_selector("#vcv .cv-node", timeout=20000)
        pg.evaluate("document.querySelector('[data-in=vq]').value = 'سنگین (آزمون)'; document.querySelector('[data-in=vq]').dispatchEvent(new Event('input', { bubbles: true }))")
        pg.wait_for_timeout(500)
        pg.click("#vres [data-id='vs-hv']")
        pg.wait_for_selector("[data-node='vs-hv']", timeout=10000)
        pg.click("[data-act=layout]")
        pg.wait_for_timeout(600)
        src = pg.locator("[data-node='svc-2'] [data-out]").bounding_box()
        dst = pg.locator("[data-node='vs-hv'] [data-in]").bounding_box()
        pg.mouse.move(src["x"] + src["width"] / 2, src["y"] + src["height"] / 2)
        pg.mouse.down()
        pg.mouse.move(dst["x"] + dst["width"] / 2, dst["y"] + dst["height"] / 2, steps=8)
        pg.mouse.up()
        pg.wait_for_timeout(800)
        ok(pg.evaluate("Compat.setRefs(DB.services.get('svc-2').compat).has('vs-hv')"), "ویرایشگر بصری: کشیدن خدمت ← گروه، سازگاری می‌سازد")
        pg.evaluate("Sync.flush()")
        ok(wait_for(lambda: adm.get(BASE + "/api/v3/catalog/service/1/compat").json().get("count") == n_hv), "سازگاری ساخته‌شده در ویرایشگر بصری در دامنه")
        pg.screenshot(path=str(SHOTS / "07-visual.png"))
        pg.goto(BASE + "/#/users?tab=roles")
        pg.wait_for_selector("[data-act=lv]", timeout=20000)
        ok(len(pg.query_selector_all("[data-act=lv]")) >= 4 * 30, "جدول نقش: چهار سطح برای همه‌ی بخش‌ها")
        pg.click("[data-act=lv][data-s='pricing'][data-lv='full']")
        ok(wait_for(lambda: next((r for r in adm.get(BASE + "/api/v3/auth/roles").json()["roles"] if r["id"] == pg.evaluate("DB.roles.all().find(r => !r.lock).id")), {}).get("lv", {}).get("pricing") == "full"),
           "تغییر سطح یک بخش در جدول نقش روی سرور ثبت شد")
        pg.screenshot(path=str(SHOTS / "08-roles.png"))

        print("همگام‌سازی دو کاربر و دامنه ← رابط")
        ctx2 = b.new_context(viewport={"width": 1280, "height": 800}, bypass_csp=True)
        pg2 = ctx2.new_page()
        pg2.on("pageerror", lambda e: errors.append(f"[u2] {e}"))
        pg2.goto(BASE + "/")
        pg2.wait_for_selector("#lg-go", timeout=60000)
        pg2.fill("#lg-un", "fati")
        pg2.fill("#lg-pw", "fati-pass-1")
        pg2.click("#lg-go")
        pg2.wait_for_selector(".shell", timeout=60000)
        ok(pg2.evaluate("Auth.user.id") == FATI, "کاربر دوم وارد شد")
        ok(pg2.evaluate("DB.services.get('svc-2').title") == "تعویض روغن موتور (آزمون رابط)", "کاربر دوم ویرایش کاربر اول را می‌بیند")
        pg.evaluate("async () => { saveRecord(DB.services.get('svc-3'), { title: 'ویرایش هم‌زمان کاربر اول' }, 'آزمون'); await Sync.flush(); }")
        pg2.wait_for_function("DB.services.get('svc-3').title === 'ویرایش هم‌زمان کاربر اول'", timeout=20000)
        ok(True, "تغییر کاربر اول بدون بارگذاری دوباره به کاربر دوم رسید")
        api = requests.patch(BASE + "/api/v3/catalog/service/3", json={"title": "ویرایش از API"}, headers={"X-Studio-Client": "api"})
        ok(api.ok, "ویرایش از API")
        sid3 = "svc-" + str(adm.get(BASE + "/api/v3/catalog/service/3").json()["record"]["values"]["id"])
        pg2.wait_for_function(f"DB.services.get('{sid3}').title === 'ویرایش از API'", timeout=20000)
        ok(True, "ویرایش API و MCP در رابط دیده می‌شود")

        print("انتشار واقعی از رابط")
        res = pg.evaluate("""async () => { const r = DB.services.get('svc-2'); setStage(r, 'ready', 'آزمون'); await Sync.flush();
                             return await Sync.api('/api/v3/ui/release', { body: { ids: ['svc-2'], title: 'انتشار آزمون رابط' } }); }""")
        rel = res["releases"][0]
        ok(rel["kind"] == "service" and rel["number"] >= 2, f"انتشار r{rel['number']} خدمات ساخته شد")
        z = adm.get(BASE + rel["files"]["zip"])
        ok(z.ok, "ZIP انتشار دانلود می‌شود")
        names = zipfile.ZipFile(io.BytesIO(z.content)).namelist()
        sj = next(n for n in names if n.endswith("services.json"))
        data = json.loads(zipfile.ZipFile(io.BytesIO(z.content)).read(sj))
        ok(any(x.get("title") == "تعویض روغن موتور (آزمون رابط)" for x in data), "ویرایش رابط در JSON پنل انتشار آمده است")
        ok(adm.get(BASE + "/api/v3/catalog/service/1").json()["record"]["stage"] == "catalog", "رکورد منتشرشده «در کاتالوگ» است")
        pg.wait_for_function("DB.services.get('svc-2').stage === 'live'", timeout=20000)
        ok(True, "مرحله‌ی «منتشرشده» در رابط هم دیده می‌شود")

        pg.goto(BASE + "/#/outputs?wizard=1")
        pg.wait_for_timeout(800)
        pg.screenshot(path=str(SHOTS / "03-outputs.png"))
        pg.goto(BASE + "/#/modules")
        pg.wait_for_timeout(600)
        pg.screenshot(path=str(SHOTS / "04-modules.png"))
        b.close()
    ok(not errors, "بدون خطای کنسول" + ("" if not errors else ": " + " | ".join(errors[:5])))
    print("همه‌ی آزمون‌ها موفق بود ✅")
finally:
    try:
        os.kill(int((DATA / "server.pid").read_text()), 15)
        proc.wait(20)
    except Exception:  # noqa: BLE001
        pass
