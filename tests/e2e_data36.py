"""آزمون نسخه‌ی ۳.۶: بسته‌ی داده‌ی واقعی (دسته‌ها، برندها، خدمات، پکیج‌ها و محصولات روغن موتور از فایل‌های پنل).

- نصب تازه: کاشت خودکار فهرست مرجع و محصولات؛ خدمات، پکیج‌ها و درخت دسته‌ها از فایل‌های ساخته‌شده؛
- درستی داده: برند ← دسته، محصول ← برند، دسته، سازگاری و تصویر؛ ستون‌های پنل و ستون‌های نگه‌داشته از تعریف قبلی؛
- جایگزینی روی داده‌ی موجود: داده‌ی قبلی این بخش‌ها حذف، پشتیبان خودکار، تغییرهای رابط پاک؛
- دسترسی و MCP.

اجرا: python tests/e2e_data36.py [پوشه‌ی داده]
"""
from __future__ import annotations

import json
import os
import shutil
import sys
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DATA = Path(sys.argv[1] if len(sys.argv) > 1 else "/tmp/cs-data36").resolve()
if DATA.exists():
    shutil.rmtree(DATA)
(DATA / "models").mkdir(parents=True)
os.environ.pop("CATALOG_STUDIO_DATAPACK", None)  # کاشت خودکار نصب تازه روشن
os.environ.update({"CATALOG_STUDIO_DATA": str(DATA), "CATALOG_STUDIO_ALLOWED_HOSTS": "testserver"})
sys.path.insert(0, str(ROOT))

from starlette.testclient import TestClient  # noqa: E402

from studio.api import create_app  # noqa: E402

APP = create_app()
c = TestClient(APP)
c.headers["X-Studio-Client"] = "ui"
PACK = ROOT / "studio" / "datapack"


def ok(cond, msg):
    print(("  ✔ " if cond else "  ✘ ") + msg)
    if not cond:
        raise SystemExit(1)


def j(r):
    if r.status_code >= 400:
        print(r.text)
    r.raise_for_status()
    return r.json()


print("۱) نصب تازه: کاشت خودکار")
t0 = time.time()
while time.time() - t0 < 300 and not j(c.get("/api/v3/datapack")).get("seeded"):
    time.sleep(1)
st = j(c.get("/api/v3/datapack"))
ok(st.get("seeded"), f"کاشت خودکار تمام شد ({round(time.time() - t0)} ثانیه)")
cur, pk = st["current"], st["pack"]
ok(pk["categories"] == {"service": 46, "product": 149, "package": 8} and pk["brands"] == 682 and pk["services"] == 178 and pk["packages"] == 72
   and pk["products"] == 27, "محتوای بسته: ۲۰۳ دسته، ۶۸۲ برند، ۱۷۸ خدمت، ۷۲ پکیج، ۲۷ محصول")
ok(cur["ref_categories"] == 149 and cur["ref_brands"] == 682, "فهرست مرجع: ۱۴۹ دسته‌ی کالا و ۶۸۲ برند")
ok(cur["services"] == 178 and cur["packages"] == 72, "۱۷۸ خدمت و ۷۲ پکیج")
ok(cur["products"] == 27 and cur["banks"] == 1 and cur["catalogs"] == 1 and cur["datasets"] == 1, "۲۷ محصول در بانک تمیز، کاتالوگ و داده‌ی خام")

print("۲) درستی داده")
cats = {x["slug"]: x for x in j(c.get("/api/ref/category"))}
ok(cats["engine-oil"]["name"] == "روغن موتور" and cats["engine-oil"]["parent_id"] == cats["oils-fluids"]["id"], "دسته‌ی روغن موتور زیر «روغن، سیالات و مکمل»")
brands = {x["slug"]: x for x in j(c.get("/api/ref/brand"))}
ok(cats["engine-oil"]["id"] in brands["castrol"]["category_ids"] and brands["castrol"]["name"] == "کاسترول", "برند کاسترول با دسته‌هایش")
inactive = sum(1 for x in brands.values() if not x["active"])
ok(inactive == 3, "سه برند غیرفعال فایل غیرفعال‌اند")
src = json.loads((PACK / "products" / "engine-oil-r7" / "products.json").read_text(encoding="utf-8"))
rows = j(c.get("/api/wb/products", params={"size": 100, "full": "1"}))["rows"]
by = {r["slug"]: r for r in rows}
ok(set(by) == {x["slug"] for x in src}, "همه‌ی محصولات انتشار با همان اسلاگ")
x0 = next(x for x in src if not x["compatible_vehicles"].get("all"))
p0 = j(c.get(f"/api/wb/products/{by[x0['slug']]['id']}"))
ok(p0["brand"]["slug"] == "castrol" and p0["category"]["slug"] == "engine-oil" and p0["status"] == "approved", "محصول: برند، دسته و وضعیت تأییدشده")
ok(not p0["compat_info"]["all"] and len(p0["compat_info"]["items"]) == len(x0["compatible_vehicles"]["vehicles"]), "سازگاری از بانک خودروها (همه‌ی خودروهای فایل پیدا شدند)")
ok(p0["v"]["short_description"] == x0["short_description"] and p0["v"]["user_dos_donts_description"]["dos"] == x0["user_dos_donts_description"]["dos"],
   "توضیحات و بایدها از انتشار")
ok(len(p0["v"]["specifications"]) == len(x0["specifications"]), "مشخصات فنی")
ok(p0["images"] and c.get(f"/api/v3/wbimg/{p0['id']}/{p0['images'][0]['id']}/final").status_code == 200, "تصویر شاخص محصول")
ok(c.get("/api/v3/datapack/file/" + x0["featured_images"]).status_code == 200 and c.get("/api/v3/datapack/file/../manifest.json").status_code == 404,
   "فایل تصویر بسته (بیرون از پوشه رد می‌شود)")
svc = j(c.get("/api/v3/catalog/service/engine-oil-change"))
ok(svc["final"]["sku"] == "MSS-2665519290" and svc["final"]["service_scope_in_description"].startswith("تخلیه روغن کارکرده"), "خدمت: ستون‌های پنل (SKU، شامل)")
ok("category_slug" in svc["final"]["_kept_from_previous"] and svc["summary"]["category"], "خدمت: دسته از تعریف قبلی هم‌اسلاگ (برچسب‌دار)")
wv = j(c.get("/api/v3/catalog/package/wash-and-vacuum"))
ok(wv["final"]["services"] and "services" in wv["final"]["_kept_from_previous"] and wv["final"]["sku"], "پکیج: اجزا از تعریف قبلی، مشخصات از پنل")
op = j(c.get("/api/v3/catalog/package/oil-change-package"))
ok(op["final"]["status"] == "active" and op["final"]["services"] == [] and "_kept_from_previous" not in op["final"], "پکیج تازه‌ی پنل بی‌جزء (برای تکمیل)")
tree = {(n["kind"], n["slug"]): n for n in j(c.get("/api/v3/taxonomy"))}
ok(("pcat", "car-tires") in tree and ("group", "parts") not in tree and ("pcat", "passenger-tires") not in tree, "درخت: دسته‌ی تازه و حذف دسته‌های قدیمی")
ok(tree[("group", "auto-service")]["name"] == "اتوسرویس، رینگ و لاستیک", "نام گروه از فایل پنل")
adm = TestClient(APP)
adm.headers["X-Studio-Client"] = "ui"
j(adm.post("/api/v3/auth/login", json={"un": "admin", "pw": "admin"}))
djs = adm.get("/v3/data.js").text
ok("engine-oil-castrol-mgnatk-10w40-sn-4-l" in djs and "car-tires" in djs and "ia-explorer" not in djs, "data.js رابط تازه: محصولات و درخت تازه")

print("۳) جایگزینی روی داده‌ی موجود")
j(c.post("/api/ref/brand", json={"name": "برند آزمایشی قدیمی", "name_en": "Old Test Brand"}))
j(c.post("/api/v3/catalog/service", json={"title": "خدمت آزمایشی قدیمی", "slug": "old-test-service"}))
from studio import db  # noqa: E402
db.ex("INSERT OR REPLACE INTO u3_kv(key, value, seq, updated_by, actor, updated_at) VALUES('col:services', ?, 99999, 'u1', 'ui', ?)",
      [json.dumps({"u": {"svc-2": {"title": "ویرایش قدیمی رابط"}}, "a": [], "d": []}), db.now()])
n_bk = len(list((DATA / "backups").glob("*.zip"))) if (DATA / "backups").exists() else 0
res = j(c.post("/api/v3/datapack/apply", json={}))
ok(res.get("backup") and len(list((DATA / "backups").glob("*.zip"))) == n_bk + 1, "پیش از جایگزینی پشتیبان کامل ساخته شد")
ok(res["refs"]["removed"]["brand"] == 683 and res["catalog3"]["removed"]["service"] == 179, "داده‌ی قبلی (همراه موارد آزمایشی) حذف شد")
ok(not any(b["name"] == "برند آزمایشی قدیمی" for b in j(c.get("/api/ref/brand"))), "برند قدیمی دیگر نیست")
ok(c.get("/api/v3/catalog/service/old-test-service").status_code in (400, 404), "خدمت قدیمی دیگر نیست")
ok(not db.q1("SELECT 1 FROM u3_kv WHERE key='col:services'") and db.q1("SELECT 1 FROM u3_kv WHERE key='datapack'"), "تغییرهای رابط پاک و نشانه‌ی بارگذاری دوباره ثبت شد")
cur = j(c.get("/api/v3/datapack"))["current"]
ok(cur["products"] == 27 and cur["banks"] == 1 and cur["services"] == 178 and cur["ref_brands"] == 682, "پس از جایگزینی دوباره همان داده‌ی بسته")
revs = j(c.get("/api/revisions", params={"entity": "c3_service", "entity_id": svc["record"]["id"]}))
ok(any(r["action"] == "delete" for r in revs), "حذف رکوردهای قبلی با ریویژن (برگشت‌پذیر)")
ok(j(c.get("/api/v3/datapack"))["applied"]["parts"] == ["products", "refs", "taxonomy", "catalog3", "ui"], "زمان و بخش‌های آخرین اعمال ثبت شد")
r = c.post("/api/v3/datapack/apply", json={"parts": ["refs"]})
ok(r.status_code == 400, "فهرست مرجع بدون محصولات جایگزین نمی‌شود (محصولات به آن وصل‌اند)")

print("۴) دسترسی و MCP")
role = j(adm.post("/api/v3/auth/roles", json={"n": "اپراتور", "d": "", "lv": {"products": "edit", "settings": "view"}}))
j(adm.post("/api/v3/auth/users", json={"name": "اپراتور", "un": "op36", "role": role["id"], "pw": "Op36-Strong-Pass-1"}))
u = TestClient(APP)
u.headers["X-Studio-Client"] = "ui"
j(u.post("/api/v3/auth/login", json={"un": "op36", "pw": "Op36-Strong-Pass-1"}))
ok(u.post("/api/v3/datapack/apply", json={}).status_code == 403, "جایگزینی بدون «دسترسی کامل» به تنظیمات رد می‌شود")
ok(u.get("/api/v3/datapack/file/" + x0["featured_images"]).status_code == 200, "نقش محصولات تصویر بسته را می‌بیند")
from studio import mcp_core, mcp_v3  # noqa: E402,F401
names = {t["name"] for t in mcp_core.list_tools()} if hasattr(mcp_core, "list_tools") else set(mcp_core.TOOLS)
ok({"datapack_status", "datapack_apply"} <= names, "ابزارهای MCP بسته‌ی داده")
print("همه‌ی آزمون‌ها موفق بود ✅")
