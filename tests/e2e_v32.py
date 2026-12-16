"""تست نسخه‌ی ۳.۲: خودروها (طبقه‌بندی، ویژگی‌ها، ارث، منبع، پیشنهاد و تأیید، ادغام مقدار، مجموعه‌ها)، موتور قاعده‌ی سازگاری،
دسته‌بندی‌ها و روابط (جابه‌جایی، ادغام، حذف نرم)، کاتالوگ خدمات و پکیج‌ها (r1 دقیق، سه لایه، کارگاه، مراحل، انتشار، خروجی، قیمت
و قیمت استانی، سازگاری برگرفته از اجزا، داده‌ی خام)، پرونده‌ی خودرو، ریویژن و ابزارهای MCP."""
from __future__ import annotations

import io
import json
import os
os.environ.setdefault("CATALOG_STUDIO_DATAPACK", "off")  # کاشت خودکار بسته‌ی داده در نصب تازه کنار گذاشته می‌شود
import shutil
import sys
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DATA = Path(sys.argv[1] if len(sys.argv) > 1 else "/tmp/cs-v32").resolve()
if DATA.exists():
    shutil.rmtree(DATA)
DATA.mkdir(parents=True)
os.environ.update({"CATALOG_STUDIO_DATA": str(DATA), "CATALOG_STUDIO_ALLOWED_HOSTS": "testserver"})
sys.path.insert(0, str(ROOT))

from openpyxl import load_workbook  # noqa: E402
from starlette.testclient import TestClient  # noqa: E402

from studio.api import create_app  # noqa: E402

c = TestClient(create_app())
c.headers["X-Studio-Client"] = "ui"


def ok(cond, msg):
    print(("  ✔ " if cond else "  ✘ ") + msg)
    if not cond:
        raise SystemExit(1)


def j(r):
    if r.status_code >= 400:
        print(r.text)
    r.raise_for_status()
    return r.json()


print("ماژول‌ها")
mods = {m["id"]: m for m in j(c.get("/api/modules"))}
for mid in ("vehicle_specs", "taxonomy", "catalog3"):
    ok(mods[mid]["status"] == "ok" and mods[mid]["enabled"], f"ماژول {mid} سالم و فعال است")
ok(set(mods["catalog3"]["requires"]) == {"vehicle_specs", "taxonomy"}, "وابستگی‌های کاتالوگ ۳")

print("خودروها: طبقه‌بندی و ویژگی‌ها")
attrs = {a["key"]: a for a in j(c.get("/api/v3/vehicle-attributes"))}
ok(len([a for a in attrs.values() if a["kind"] == "dim"]) == 6 and len([a for a in attrs.values() if a["kind"] == "attr"]) == 10, "۶ طبقه و ۱۰ ویژگی فنی")
ok(len(attrs["body"]["values"]) == 9 and len(attrs["carwash"]["values"]) == 8, "۹ کلاس بدنه و ۸ تیپ کارواش")
ok(attrs["body"]["filled"] > 1900 and attrs["transmission"]["filled"] == 0, "طبقه‌ها از فایل پر شده‌اند و ویژگی فنی ساخته نشده")
q = j(c.get("/api/v3/vehicles/quality"))
ok(q["units"] == 2048 and q["review_models"] > 150, "۲٬۰۴۸ واحد خودرو و برگه‌ی بازبینی")
res = j(c.get("/api/v3/vehicles", params={"q": "206", "size": 100}))
ok(res["total"] > 3, "جست‌وجوی ۲۰۶")
u206 = next(u for u in res["items"] if u["trim_id"])
body = next(s for s in u206["spec"] if s["key"] == "body")
ok(body["source"] == "file" and "ردیف" in body["source_ref"], "منبع مقدار: فایل با شماره‌ی ردیف")
res_fa = j(c.get("/api/v3/vehicles", params={"q": "پژو ۲۰۶"}))
ok(res_fa["total"] >= 1, "جست‌وجوی فارسی با رقم فارسی")
pickup = j(c.get("/api/v3/vehicles", params={"dim.body": "pick-up", "size": 1}))["total"]
ok(pickup > 50, f"فیلتر بدنه = وانت ({pickup})")

print("قاعده‌ی سازگاری")
auto_rule = {"mode": "rules", "groups": [[{"t": "attr", "k": "transmission", "v": ["اتوماتیک", "CVT", "دوکلاچه"]}]], "exclude": []}
pv = j(c.post("/api/v3/compat/preview", json={"rule": auto_rule}))
ok(pv["count"] == 0 and pv["warnings"], "قاعده‌ی وابسته به ویژگی خالی: صفر خودرو با هشدار وابستگی")
pv_all = j(c.post("/api/v3/compat/preview", json={"rule": {"mode": "all"}}))
ok(pv_all["count"] < pv_all["total"], "مدل‌های «سایر مدل‌ها» در «همه» نمی‌آیند")
pv_pick = j(c.post("/api/v3/compat/preview", json={"rule": {"mode": "rules", "groups": [[{"t": "dim", "k": "body", "v": ["pick-up"]}]],
                                                                 "exclude": [{"t": "veh", "v": [{"l": "b", "id": u206["brand_id"]}]}]}}))
ok(pv_pick["count"] > 0 and "به‌جز" in pv_pick["text"], f"جمله‌ی خوانا: {pv_pick['text']}")
pv_slug = j(c.post("/api/v3/compat/preview", json={"rule": {"mode": "rules", "groups": [[{"t": "veh", "v": [{"l": "m", "slug": f"{u206['brand_slug']}/{u206['model_slug']}"}]}]]}}))
ok(pv_slug["count"] >= 1, "شرط خودروی مشخص با اسلاگ")
r = c.post("/api/v3/compat/preview", json={"rule": {"mode": "rules", "groups": [[{"t": "attr", "k": "nope", "v": ["x"]}]]}})
ok(r.status_code == 400, "مشخصه‌ی تعریف‌نشده رد می‌شود")

print("ویرایش ویژگی، ارث و پیشنهاد AI")
j(c.post(f"/api/v3/vehicles/model/{u206['model_id']}/attrs", json={"values": {"transmission": "دستی"}, "source_ref": "دفترچه"}))
j(c.post(f"/api/v3/vehicles/trim/{u206['trim_id']}/attrs", json={"values": {"transmission": "اتوماتیک"}}))
v = j(c.get(f"/api/v3/vehicles/{u206['key']}"))
tr = next(s for s in v["spec"] if s["key"] == "transmission")
ok(tr["value"] == "اتوماتیک" and tr["from"] == "trim", "مقدار تیپ بر ارث مدل مقدم است")
sib = next(s for s in v["siblings"] if s["key"] != u206["key"]) if len(v["siblings"]) > 1 else None
if sib:
    vs = j(c.get(f"/api/v3/vehicles/{sib['key']}"))
    ok(next(s for s in vs["spec"] if s["key"] == "transmission")["from"] == "model", "تیپ هم‌مدل از مدل ارث می‌برد")
ok(j(c.post("/api/v3/compat/preview", json={"rule": auto_rule}))["count"] >= 1, "پس از تعیین گیربکس، قاعده خودرو را می‌گیرد")
r = c.post(f"/api/v3/vehicles/trim/{u206['trim_id']}/attrs", json={"values": {"transmission": "پرنده"}})
ok(r.status_code == 400, "مقدار خارج از گزینه‌ها رد می‌شود")
j(c.post(f"/api/v3/vehicles/trim/{u206['trim_id']}/attrs", json={"values": {"fuel": "بنزین"}, "source": "ai", "status": "proposed", "confidence": "mid"}))
fuel_rule = {"mode": "rules", "groups": [[{"t": "attr", "k": "fuel", "v": ["بنزین"]}]]}
ok(j(c.post("/api/v3/compat/preview", json={"rule": fuel_rule}))["count"] == 0, "مقدار پیشنهادی AI پیش از تأیید در سازگاری نمی‌آید")
ok(any(p["key"] == "fuel" for p in j(c.get("/api/v3/vehicles/pending"))), "صف تأیید ویژگی‌ها")
ok(j(c.post("/api/v3/vehicles/approve", json={"items": [{"level": "trim", "id": u206["trim_id"], "key": "fuel"}]}))["approved"] == 1, "تأیید پیشنهاد")
ok(j(c.post("/api/v3/compat/preview", json={"rule": fuel_rule}))["count"] == 1, "پس از تأیید در سازگاری می‌آید")
revs = j(c.get("/api/revisions", params={"entity": "vspec_trim", "entity_id": u206["trim_id"]}))
ok(len(revs) >= 3, "هر تغییر مشخصه ریویژن دارد")

print("طبقه: افزودن و ادغام مقدار")
econ = attrs["economic"]
outlier = next((x for x in econ["values"] if x["review"]), None)
ok(outlier is not None, "مقدار پرت رده‌ی اقتصادی علامت بازبینی دارد")
lux = next(x for x in econ["values"] if x["slug"] == "luxury")
before = j(c.get("/api/v3/vehicles", params={"dim.economic": "luxury", "size": 1}))["total"]
m = j(c.post("/api/v3/vehicle-attributes/economic/values", json={"id": outlier["id"], "merge_into": lux["id"]}))
after = j(c.get("/api/v3/vehicles", params={"dim.economic": "luxury", "size": 1}))["total"]
ok(after == before + m["merged"], f"ادغام مقدار پرت در «لوکس» ({m['merged']} خودرو)")
j(c.post("/api/v3/vehicle-attributes", json={"key": "abs", "name": "ترمز ABS", "kind": "attr", "type": "bool"}))
ok(any(a["key"] == "abs" for a in j(c.get("/api/v3/vehicle-attributes"))), "ویژگی تازه بدون تغییر پایگاه داده")
j(c.post("/api/v3/vehicle-attributes", json={"key": "abs", "name": "ترمز ضدقفل ABS"}))
ok(next(a for a in j(c.get("/api/v3/vehicle-attributes")) if a["key"] == "abs")["name"] == "ترمز ضدقفل ABS", "ویرایش ویژگی")
ok(j(c.delete("/api/v3/vehicle-attributes/abs"))["deleted"] and not any(a["key"] == "abs" for a in j(c.get("/api/v3/vehicle-attributes"))),
   "حذف ویژگی")
lux_n = j(c.get("/api/v3/vehicles", params={"dim.economic": "luxury", "size": 1}))["total"]
d = j(c.post("/api/v3/vehicle-attributes/economic/values", json={"id": lux["id"], "delete": True}))
ok(d["deleted"] and j(c.get("/api/v3/vehicles", params={"dim.economic": "luxury", "size": 1}))["total"] == 0 and lux_n > 0,
   f"حذف مقدار طبقه و خالی شدن خودروها ({d['cleared']} ردیف)")
ok(not any(v["id"] == lux["id"] for v in next(a for a in j(c.get("/api/v3/vehicle-attributes")) if a["key"] == "economic")["values"]),
   "مقدار حذف‌شده در فهرست نیست")

print("مجموعه‌های خودرو")
sset = j(c.post("/api/v3/vehicle-sets", json={"name": "وانت و شاسی‌بلند", "rule": {"mode": "rules", "groups": [[{"t": "dim", "k": "body", "v": ["pick-up", "suv"]}]]}}))
ok(sset["count"] > pickup, "مجموعه‌ی وانت و شاسی‌بلند")
ok(j(c.post("/api/v3/compat/preview", json={"rule": {"mode": "set", "set_id": sset["id"]}}))["count"] == sset["count"], "قاعده با ارجاع به مجموعه")

print("دسته‌بندی‌ها و روابط")
biz = j(c.get("/api/v3/taxonomy/tree/business"))
IA = json.loads((ROOT / "studio/modules/taxonomy/data/ia-3.9.json").read_text(encoding="utf-8"))
NK = lambda k: sum(1 for n in IA["nodes"] if n["k"] == k)  # noqa: E731
ok(len(biz) == NK("group") == 8 and sum(len(g["children"]) for g in biz) == NK("category") == 38, "۸ گروه کسب‌وکاری و ۳۸ زیردسته (درخت پنل)")
prod = j(c.get("/api/v3/taxonomy/tree/product"))
ok(len(prod) == NK("pgroup") == 16 and sum(len(g["children"]) for g in prod) == NK("pcat") == 133, "۱۶ گروه کالا و ۱۳۳ دسته‌ی کالا")
ok(len(j(c.get("/api/v3/taxonomy/tree/seller"))) == 11, "۱۱ نوع فروشنده")
rtypes = {t["key"]: t for t in j(c.get("/api/v3/relation-types"))}
ok(rtypes["consumes"]["count"] > 0 and rtypes["consumes"]["logic"], "نوع رابطه با منطق و شمار نمونه")
g1 = biz[0]
oil = next(cn for cn in g1["children"] if cn["slug"] == "oil-change")
ok(oil["usage"].get("خدمات", 0) >= 5, "شمار خدمات هر زیردسته")
g2 = biz[1]
j(c.post(f"/api/v3/taxonomy/{oil['id']}/move", json={"parent_id": g2["id"]}))
svc_oil = j(c.get("/api/v3/catalog/service", params={"category_id": oil["id"]}))["items"]
ok(all(s["group"] == g2["name"] for s in svc_oil), "با جابه‌جایی زیردسته، گروه خدماتش هم عوض شد")
j(c.post(f"/api/v3/taxonomy/{oil['id']}/move", json={"parent_id": g1["id"]}))
r = c.post(f"/api/v3/taxonomy/{oil['id']}/move", json={"parent_id": prod[0]["id"]})
ok(r.status_code == 400, "جابه‌جایی به درخت نامربوط رد می‌شود")
new = j(c.post("/api/v3/taxonomy", json={"kind": "category", "name": "زیردسته‌ی آزمایشی", "slug": "test-cat", "parent_id": g1["id"]}))
j(c.request("PATCH", f"/api/v3/taxonomy/{new['id']}", json={"slug": "test-cat-2"}))
ok("test-cat" in j(c.get(f"/api/v3/taxonomy/{new['id']}"))["aliases"], "اسلاگ قدیمی نام دیگر می‌شود")
d = j(c.request("DELETE", f"/api/v3/taxonomy/{oil['id']}"))
ok(d["deleted"] is False and d["usage"], "حذف گره‌ی دارای رکورد بدون تأیید انجام نمی‌شود")
mg = j(c.post(f"/api/v3/taxonomy/{new['id']}/merge", json={"into": oil["id"]}))
ok(mg["merged_into"] == oil["id"] and "test-cat-2" in j(c.get(f"/api/v3/taxonomy/{oil['id']}"))["aliases"], "ادغام زیردسته")

print("کاتالوگ خدمات و پکیج‌ها: r1")
svc = j(c.get("/api/v3/catalog/service", params={"size": 500}))
pkg = j(c.get("/api/v3/catalog/package", params={"size": 500}))
src = json.loads((ROOT / "studio/modules/catalog3/data/services.json").read_text(encoding="utf-8"))
PK = json.loads((ROOT / "studio/modules/catalog3/data/service-packages.json").read_text(encoding="utf-8"))
NS, NP = len(src), sum(len(g["packages"]) for g in PK["groups"])
DRAFT = next(x["slug"] for x in src if x["status"] == "draft" and x.get("category_slug") and x["slug"] != "oil-filter-replacement")
W = next(x for x in src if x["status"] == "active" and x.get("category_slug"))
ok(svc["total"] == NS == 178 and pkg["total"] == NP == 72, "۱۷۸ خدمت و ۷۲ پکیج (فایل‌های پنل)")
ok(all(i["release"] == "r1" for i in svc["items"] + pkg["items"]), "همه در انتشار r1")
ok(not any(i["unpublished"] for i in svc["items"] + pkg["items"]), "تبدیل دقیق: پیش‌نویس همه‌ی رکوردها دقیقاً همان JSON منبع است")
v1 = j(c.get(f"/api/v3/catalog/service/{DRAFT}"))
ok(v1["final"] == next(x for x in src if x["slug"] == DRAFT), "نسخه‌ی نهایی = JSON فعلی پنل")
ok(v1["summary"]["stage"] == "editing" and svc["stages"]["catalog"] == sum(1 for x in src if x["status"] == "active"), "draft پنل ← در حال تکمیل، active ← در کاتالوگ")
br = j(c.get("/api/v3/catalog/service/browse"))
NOCAT = sum(1 for x in src if not x.get("category_slug"))
ok(len(br) == len(biz) + (1 if NOCAT else 0) and sum(g["total"] for g in br) == NS, f"مرور گروهی خدمات ({NOCAT} خدمت تازه‌ی بی‌دسته در «بدون دسته»)")
ok(len(j(c.get("/api/v3/catalog/package/browse"))) == len(PK["groups"]), "مرور پکیج‌ها از گروه‌های پنل")

print("کارگاه ویرایش و انتشار")
v2 = j(c.request("PATCH", f"/api/v3/catalog/service/{W['slug']}", json={"title": W["title"] + " (ویرایش)", "values": {"short_description": "متن تازه"}}))
ok(v2["final"]["title"] == W["title"] and v2["draft"]["title"] == W["title"] + " (ویرایش)", "ویرایش فقط پیش‌نویس را عوض می‌کند")
ok(v2["summary"]["unpublished"] and v2["summary"]["stage"] == "catalog" and any(d["field"] == "title" for d in v2["diff"]),
   "رکورد در کاتالوگ می‌ماند با نشان «تغییر منتشرنشده» و تفاوت‌ها")
prev = j(c.post("/api/v3/catalog/service/releases", json={"preview": True}))
ok(prev["next"] == 2 and not prev["changed"] and not prev["removed"], "ویرایش تأییدنشده در انتشار بعدی نمی‌آید و چیزی حذف نمی‌شود")
res = j(c.post("/api/v3/catalog/service/stage", json={"ids": [v2["record"]["id"], v1["record"]["id"]], "stage": "ready"}))
ok(res["updated"] == 2, "رفتن به «آماده‌ی انتشار» با شرط‌های کامل")
bad = j(c.post("/api/v3/catalog/service", json={"title": "خدمت ناقص", "slug": "incomplete-service"}))
res = j(c.post("/api/v3/catalog/service/stage", json={"ids": [bad["id"]], "stage": "ready"}))
ok(res["updated"] == 0 and "کامل نیست" in res["errors"][0]["error"], "رکورد ناقص آماده‌ی انتشار نمی‌شود")
r = c.post("/api/v3/catalog/service/stage", json={"ids": [bad["id"]], "stage": "catalog"})
ok(r.status_code == 400, "«در کاتالوگ» فقط با انتشار")
prev = j(c.post("/api/v3/catalog/service/releases", json={"preview": True}))
ok(prev["changed"] == [W["slug"]] and not prev["added"] and not prev["removed"] and "incomplete-service" in prev["not_ready"],
   "پیش‌نمایش انتشار: فقط رکورد تأییدشده‌ی تغییرکرده")
rel = j(c.post("/api/v3/catalog/service/releases", json={"title": "انتشار آزمایشی"}))
ok(rel["number"] == 2 and rel["changed"] == [W["slug"]] and rel["count"] == NS, "انتشار r2 با diff، همه‌ی خدمات")
v3 = j(c.get(f"/api/v3/catalog/service/{W['slug']}"))
ok(v3["final"]["title"] == W["title"] + " (ویرایش)" and not v3["summary"]["unpublished"] and v3["final_release"] == "r2", "نسخه‌ی کاتالوگ به‌روز شد")
ok(j(c.get(f"/api/v3/catalog/service/{DRAFT}"))["summary"]["stage"] == "catalog", "رکورد آماده پس از انتشار «در کاتالوگ» است")
r = c.get("/api/v3/catalog/service/releases/2/file")
z = zipfile.ZipFile(io.BytesIO(r.content))
names = z.namelist()
ok(any(n.endswith("services.json") for n in names) and any(n.endswith(".xlsx") for n in names) and any(n.endswith(".csv") for n in names),
   "بسته‌ی انتشار: JSON، CSV، Excel")
wb = load_workbook(io.BytesIO(z.read(next(n for n in names if n.endswith(".xlsx")))))
ok({"services", "specifications", "info"} <= set(wb.sheetnames), "برگه‌های Excel: ردیف‌ها، specifications، info")

print("خروجی تکی و گروهی")
r = c.get("/api/v3/catalog/service/export", params={"ids": str(v1["record"]["id"]), "format": "json", "layer": "final"})
ok(json.loads(r.content)[0]["slug"] == DRAFT, "خروجی تکی JSON")
r = c.post("/api/v3/catalog/package/export", json={"ids": None, "format": "xlsx", "layer": "draft", "compat_shape": "expanded"})
ok(r.status_code == 200 and r.content[:2] == b"PK", "خروجی گروهی Excel")
r = c.post("/api/v3/catalog/service/export", json={"format": "zip"})
ok(zipfile.ZipFile(io.BytesIO(r.content)).namelist(), "خروجی ZIP")

print("قیمت و قیمت استانی")
wash = j(c.get("/api/v3/catalog/package/wash-and-vacuum"))
appr = next(i for i in wash["record"]["price"]["items"] if i["role"] == "approved")
ok(appr["axis"] == "carwash" and all(r_["slug"] for r_ in appr["rows"]), "نرخ مصوب کارواش به طبقه‌ی «تیپ کارواش» وصل شد")
unit = next(u for u in j(c.get("/api/v3/vehicles", params={"dim.carwash": appr["rows"][2]["slug"], "size": 5}))["items"] if not u["generic"])
pr = j(c.get("/api/v3/catalog/package/wash-and-vacuum/price", params={"unit": unit["key"]}))
amount = next(x for x in pr["items"] if x["role"] == "approved")["amount"]
ok(amount == appr["rows"][2]["rate"], "قیمت مصوب برای تیپ کارواش همین خودرو")
j(c.post("/api/v3/catalog/package/wash-and-vacuum/province-price", json={"item_id": appr["id"], "province": "tehran", "mode": "percent", "percent": 10}))
pt = j(c.get("/api/v3/catalog/package/wash-and-vacuum/price", params={"unit": unit["key"], "province": "tehran"}))
pi = next(x for x in pt["items"] if x["role"] == "approved")
ok(pi["amount"] == round(amount * 1.1) and "تهران" in pi["source"], "قیمت استانی تهران ۱۰٪ بیشتر")
pf = j(c.get("/api/v3/catalog/package/wash-and-vacuum/price", params={"unit": unit["key"], "province": "fars"}))
ok(next(x for x in pf["items"] if x["role"] == "approved")["amount"] == amount, "استان بی‌جدول از سراسری ارث می‌برد")
wv = j(c.get("/api/v3/catalog/package/wash-and-vacuum"))
ok("tehran" in wv["draft"]["prices_by_province"], "prices_by_province در JSON پنل")
WV_T = next(x["name"] for g in PK["groups"] for x in g["packages"] if x["slug"] == "wash-and-vacuum")
ok(any(r_["title"] == WV_T for r_ in j(c.get("/api/v3/catalog/package/provinces"))["rows"]), "ماتریس قیمت استانی")
r = c.post("/api/v3/catalog/package/wash-and-vacuum/province-price", json={"item_id": appr["id"], "province": "atlantis", "mode": "copy"})
ok(r.status_code == 400, "استان ناشناخته رد می‌شود")

print("سازگاری پکیج برگرفته از اجزا")
oilpkg = j(c.get("/api/v3/catalog/package/oil-and-filters-package/compat"))
ok(oilpkg["rule"]["mode"] == "derived" and oilpkg["parts"], "پکیج: برگرفته از اجزا")
j(c.request("PATCH", "/api/v3/catalog/service/engine-oil-change", json={"compat": auto_rule}))
oilpkg2 = j(c.get("/api/v3/catalog/package/oil-and-filters-package/compat"))
ok(oilpkg2["count"] < oilpkg["count"] and oilpkg2["count"] >= 1, "محدود شدن یک جزء اجباری، سازگاری پکیج را محدود می‌کند")

print("پرونده‌ی خودرو")
prof = j(c.get(f"/api/v3/vehicles/{u206['key']}/profile"))
ok(any(s["slug"] == "engine-oil-change" for s in prof["services"]), "خدمت وابسته به گیربکس اتوماتیک در پرونده‌ی همین خودرو")
ok(len(prof["packages"]) > 10 and all(p_["price"] for p_ in prof["packages"]), "پکیج‌ها با قیمت")
prof2 = j(c.get(f"/api/v3/vehicles/{sib['key']}/profile")) if sib else prof
if sib:
    ok(not any(s["slug"] == "engine-oil-change" for s in prof2["services"]), "خودروی دستی آن خدمت را ندارد")
cnt = len(prof["services"])
ok(cnt > 150, f"خدمات قابل ارائه ({cnt})")

print("داده‌ی خام، ریویژن و بازگردانی")
raw = j(c.post("/api/v3/catalog/service/raw", json={"source": "scrape", "source_ref": "اسنپ کارفیکس", "items": [
    {"title": "تعویض تسمه تایم (خام)", "slug": "raw-timing-belt", "url": "https://example.com/x", "price": "۱٬۲۰۰٬۰۰۰"},
    {"title": "تعویض روغن (منبع دوم)", "slug": "engine-oil-change"}]}))
ok(raw == {"created": 1, "linked": 1}, "داده‌ی خام: یک رکورد تازه و یک پیوند به رکورد موجود")
vr = j(c.get("/api/v3/catalog/service/raw-timing-belt"))
ok(vr["summary"]["stage"] == "raw" and vr["raw"][0]["data"]["price"] == "۱٬۲۰۰٬۰۰۰" and vr["final"] is None, "رکورد خام بدون نسخه‌ی کاتالوگ")
ok(len(j(c.get("/api/v3/catalog/service/engine-oil-change"))["raw"]) == 1, "داده‌ی خام کنار نسخه‌ی کاتالوگ")
rid = v1["record"]["id"]
j(c.request("PATCH", f"/api/v3/catalog/service/{rid}", json={"title": "عنوان اشتباه"}))
revs = j(c.get("/api/revisions", params={"entity": "c3_service", "entity_id": rid}))
j(c.post("/api/revisions/restore", json={"entity": "c3_service", "entity_id": rid, "rev": revs[-1]["rev"]}))
ok(j(c.get(f"/api/v3/catalog/service/{rid}"))["record"]["title"] == next(x["title"] for x in src if x["slug"] == DRAFT), "بازگردانی ریویژن")

print("ابزارهای MCP")
from studio import mcp_core  # noqa: E402


class _TCApi(mcp_core.StudioAPI):
    def __init__(self):
        super().__init__("http://testserver")
        self.s, self.base, self._checked = c, "", True

    def call(self, method, path, body=None, params=None, timeout=600):
        r = c.request(method, path, json=body, params=params, headers={"X-Studio-Client": "mcp"})
        data = r.json() if r.headers.get("content-type", "").startswith("application/json") else {"raw": len(r.content)}
        if r.status_code >= 400:
            raise mcp_core.ToolError(data.get("error"))
        return data


srv = mcp_core.Server(_TCApi())


def mcp(_tool, **args):
    r = srv.call_tool(_tool, args)
    if r["isError"]:
        raise AssertionError(r["content"][0]["text"])
    t = r["content"][0]["text"]
    return json.loads(t) if t[:1] in "[{" else t


names = {t["name"] for t in srv.list_tools()} if hasattr(srv, "list_tools") else set(mcp_core.TOOLS)
for n in ("vehicles_search", "vehicle_profile", "compat_preview", "taxonomy_tree", "catalog_list", "catalog_get", "catalog_save",
          "catalog_release", "catalog_price", "catalog_province_price"):
    ok(n in names, f"ابزار {n}")
ok(mcp("vehicles_search", q="206")["total"] > 3, "vehicles_search")
mcp("vehicle_attribute_define", key="tmp_attr", name="آزمون", kind="attr", type="text")
ok(mcp("vehicle_attribute_delete", key="tmp_attr")["deleted"], "vehicle_attribute_delete")
ok(mcp("compat_preview", rule={"mode": "rules", "groups": [[{"t": "dim", "k": "body", "v": ["pick-up"]}]]})["count"] == pickup, "compat_preview")
ok(len(mcp("taxonomy_tree", tree="business")) == len(biz), "taxonomy_tree")
ok(mcp("catalog_list", kind="package", size=2)["total"] == NP, "catalog_list")
saved = mcp("catalog_save", kind="service", id="engine-oil-change", values={"vendor_description": "از راه MCP"}, note="MCP")
ok(saved["draft"]["vendor_description"] == "از راه MCP", "catalog_save از MCP")
revs = j(c.get("/api/revisions", params={"entity": "c3_service", "entity_id": saved["record"]["id"]}))
ok(revs[0]["actor"] == "mcp", "ریویژن با کانال MCP")
ok("engine-oil-change" in mcp("catalog_release", kind="service", preview=True)["not_ready"], "catalog_release preview")
ok(mcp("vehicle_profile", unit=u206["key"])["services"], "vehicle_profile")
j(c.put("/api/modules/catalog3", json={"enabled": False}))
ok(c.get("/api/v3/catalog/service").status_code == 503, "ماژول خاموش: مسیر ۵۰۳")
r = srv.call_tool("catalog_list", {"kind": "service"})
ok(r["isError"], "ماژول خاموش: ابزار MCP در دسترس نیست")
j(c.put("/api/modules/catalog3", json={"enabled": True}))
ok(c.get("/api/v3/catalog/service").status_code == 200, "روشن کردن دوباره")
print("همه‌ی آزمون‌ها موفق بود ✅")
