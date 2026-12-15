"""تست نسخه‌ی ۳.۴: موتور جریان کار روی داده‌ی واقعی (استخراج از فروشگاه آزمایشی، بانک تمیز، هوش مصنوعی، ارزیابی، شرط، تأیید،
انتشار کاتالوگ محصولات؛ خدمات با ارزیابی، بازبینی انسانی و انتشار؛ خودروها با پیشنهاد AI)، راه‌اندازها (زمان‌بندی، ورود داده‌ی خام،
ویرایش، تغییر مرحله، Webhook)، لغو، دسترسی و ابزارهای MCP؛ و ورود فایل و استخراج از رابط تازه (API آن).

اجرا: python tests/e2e_v34.py [پوشه‌ی داده]
"""
from __future__ import annotations

import base64
import json
import os
import shutil
import sys
import threading
import time
from datetime import datetime
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DATA = Path(sys.argv[1] if len(sys.argv) > 1 else "/tmp/cs-v34").resolve()
if DATA.exists():
    shutil.rmtree(DATA)
(DATA / "models").mkdir(parents=True)
for m in (ROOT / "data" / "models").glob("*.onnx"):
    os.symlink(m, DATA / "models" / m.name)
os.environ.update({"CATALOG_STUDIO_DATA": str(DATA), "CATALOG_STUDIO_ALLOWED_HOSTS": "testserver"})
sys.path.insert(0, str(ROOT))
sys.path.insert(0, str(ROOT / "tests"))

import fixture_site  # noqa: E402
from starlette.testclient import TestClient  # noqa: E402

from studio.api import create_app  # noqa: E402

threading.Thread(target=fixture_site.serve, args=(8899,), daemon=True).start()
time.sleep(0.4)
APP = create_app()
c = TestClient(APP)
c.headers["X-Studio-Client"] = "ui"
FX = "http://127.0.0.1:8899"


def ok(cond, msg):
    print(("  ✔ " if cond else "  ✘ ") + msg)
    if not cond:
        raise SystemExit(1)


def j(r):
    if r.status_code >= 400:
        print(r.text)
    r.raise_for_status()
    return r.json()


def wait_run(rid, until=("done", "failed", "cancelled", "waiting"), t=240):
    t0 = time.time()
    while time.time() - t0 < t:
        r = j(c.get(f"/api/v3/workflows/runs/{rid}"))
        if r["status"] in until:
            return r
        time.sleep(0.5)
    print(json.dumps(r["log"][-8:], ensure_ascii=False, indent=1))
    raise SystemExit(f"run timeout {r['status']}")


def logtext(r):
    return "\n".join(f"{x['n']}: {x.get('rec', '')} {x['msg']}" for x in r["log"])


j(c.put("/api/settings", json={"delay_min_ms": 10, "delay_max_ms": 20, "output_root": str(DATA / "output"), "queue_enabled": False}))
prov = j(c.post("/api/ai/providers", json={"name": "mock", "kind": "openai", "base_url": FX + "/ai/openai/v1", "api_key": "test-key",
                                          "text_model": "mock-text", "image_model": "mock-image", "image_mode": "images_api", "timeout_s": 30}))
j(c.put("/api/settings", json={"ai_default_provider_id": prov["id"]}))
src = j(c.post("/api/sources", json={"config": {
    "key": "fixture-shop", "name": "فروشگاه آزمایشی", "domains": ["127.0.0.1"], "product_id_pattern": r"/product/p-(\d+)",
    "listing": {"mode": "http", "link_pattern": r"/product/p-\d+", "pagination": {"type": "param", "param": "page"}},
    "product": {"mode": "http"}}}))

j(c.post("/api/ref/brand", json={"name": "کاسپین", "name_en": "Caspian", "aliases": ["caspian oil"]}))
_root = j(c.post("/api/ref/category", json={"name": "روانکارها", "name_en": "Lubricants"}))
j(c.post("/api/ref/category", json={"name": "روغن موتور", "name_en": "Engine Oil", "parent_id": _root["id"]}))

print("۱) تعریف جریان‌ها")
wfs = {w["id"]: w for w in j(c.get("/api/v3/workflows"))}
ok({"wf1", "wf2", "wf3", "wf4"} <= set(wfs) and all("hook_path" in w for w in wfs.values()), "جریان‌های آغازین از سرور با نشانی Webhook")
types = j(c.get("/api/v3/workflows/node-types"))
ok({"extract", "bank", "catalog", "add_release", "human"} <= set(types["nodes"]), "گام‌های اجرایی سرور")
r = c.post("/api/v3/workflows", json={"n": "بد", "kind": "service", "nodes": [{"id": "a", "type": "nope"}], "edges": []})
ok(r.status_code == 400, "گام ناشناخته رد می‌شود")

print("۲) محصول خام تا کاتالوگ (استخراج، بانک تمیز، AI، ارزیابی، شرط، تأیید، انتشار)")
N = lambda i, t, cfg=None: {"id": i, "type": t, "x": 0, "y": 0, "cfg": cfg or {}}  # noqa: E731
prod = j(c.post("/api/v3/workflows", json={
    "n": "آزمون محصول تا کاتالوگ", "kind": "product", "on": False,
    "nodes": [N("t", "trig_manual"), N("x", "extract"), N("b", "bank", {"rembg": "0"}), N("a", "ai_fill", {"fields": "short_description"}),
              N("e", "evaluate", {"fw": "none"}), N("c", "cond", {"expr": "score >= 0 and not blocked"}), N("s", "stage", {"stage": "ready"}),
              N("h", "human", {"role": "بازبین"}), N("k", "catalog")],
    "edges": [["t", "x"], ["x", "b"], ["b", "a"], ["a", "e"], ["e", "c"], ["c", "s", "yes"], ["c", "h", "no"], ["h", "s"], ["s", "k"]]}))
run = j(c.post(f"/api/v3/workflows/{prod['id']}/run", json={"url": FX + "/category/oils", "limit": 4}))
run = wait_run(run["id"], t=400)
lt = logtext(run)
ok(run["status"] == "done", f"اجرا تمام شد ({run['status']}; {run['stats']})" + ("" if run["status"] == "done" else "\n" + lt[-1500:]))
ok(run["ctx"].get("dataset_id") and run["ctx"].get("items") == 4, "استخراج: بانک داده‌ی خام با ۴ محصول")
ok(run["ctx"].get("bank_id") and run["stats"]["total"] == 4 and run["stats"]["ok"] == 4, "بانک تمیز و اجرای رکوردی روی ۴ محصول")
prods = j(c.get(f"/api/wb/products?bank_id={run['ctx']['bank_id']}&full=1"))["rows"]
ok(all(p.get("status") == "approved" for p in prods) or sum(1 for p in prods if p.get("status") == "approved") >= 1,
   f"تأیید خودکار ({sum(1 for p in prods if p.get('status') == 'approved')} محصول)")
ok("تولید شد" in lt, "تکمیل با AI روی محصولات")
ok(run["ctx"].get("release_id"), "انتشار کاتالوگ محصولات ساخته شد")
rel = j(c.get(f"/api/cat/releases/{run['ctx']['release_id']}"))
ok(rel["status"] == "completed", "انتشار کاتالوگ کامل است")

print("۳) خدمات: ارزیابی، بازبینی انسانی، انتشار")
svc = j(c.post("/api/v3/workflows", json={
    "n": "آزمون خدمت", "kind": "service", "on": False,
    "nodes": [N("t", "trig_manual"), N("e", "evaluate", {"fw": "fw-service"}), N("c", "cond", {"expr": "score >= 0"}),
              N("h", "human", {"role": "بازبین"}), N("f", "setfield", {"field": "vendor_description", "value": "شرح تأییدشده برای کسب‌وکار"}),
              N("r", "add_release")],
    "edges": [["t", "e"], ["e", "c"], ["c", "h", "yes"], ["h", "f"], ["f", "r"]]}))
ids = [x["id"] for x in j(c.get("/api/v3/catalog/service", params={"limit": 3}))["items"]][:2]
run = wait_run(j(c.post(f"/api/v3/workflows/{svc['id']}/run", json={"record_ids": ids}))["id"])
ok(run["status"] == "waiting" and run["stats"]["waiting"] == 2, "اجرا منتظر دو تصمیم بازبینی")
tasks = [t for t in j(c.get("/api/v3/workflows/tasks")) if t["run_id"] == run["id"]]
ok(len(tasks) == 2, "دو وظیفه در صف بازبینی")
j(c.post(f"/api/v3/workflows/tasks/{tasks[0]['id']}", json={"decision": "reject", "note": "ناقص است"}))
j(c.post(f"/api/v3/workflows/tasks/{tasks[1]['id']}", json={"decision": "approve"}))
run = wait_run(run["id"], until=("done", "failed"))
rid_ok = json.loads(tasks[1]["subject"])
rec = j(c.get(f"/api/v3/catalog/service/{rid_ok}"))["record"]
ok(rec["values"].get("vendor_description") == "شرح تأییدشده برای کسب‌وکار", "پس از تأیید، مسیر رکورد ادامه یافت (تنظیم فیلد)")
ok("انتشار r" in logtext(run) or "آماده‌ی انتشار نشد" in logtext(run), "گام انتشار پس از بازبینی اجرا شد")
revs = j(c.get("/api/revisions", params={"entity": "c3_service", "entity_id": rid_ok}))
ok(any(r.get("actor") == "workflow" for r in revs), "تغییرهای جریان کار با کانال «workflow» در ریویژن")
ok(c.post(f"/api/v3/workflows/tasks/{tasks[0]['id']}", json={"decision": "approve"}).status_code == 400, "وظیفه‌ی تصمیم‌گرفته دوباره تصمیم نمی‌گیرد")

print("۴) خودروها: پیشنهاد ویژگی با AI (مقدار «پیشنهادی»)")
veh = j(c.post("/api/v3/workflows", json={"n": "آزمون خودرو", "kind": "vehicle", "on": False,
                                         "nodes": [N("t", "trig_manual"), N("a", "ai_fill", {"fields": "fuel", "limit": "2"})], "edges": [["t", "a"]]}))
run = wait_run(j(c.post(f"/api/v3/workflows/{veh['id']}/run", json={}))["id"])
ok(run["status"] == "done" and run["stats"]["total"] == 2, f"اجرا روی ۲ خودروی ناقص ({run['stats']})")
from studio import db  # noqa: E402
ok(all(r["status"] == "proposed" for r in db.q("SELECT status FROM vsp_values WHERE source='ai'")), "مقدارهای AI خودرو «پیشنهادی»اند")

print("۵) راه‌اندازها")
from studio.modules.workflows import engine  # noqa: E402
ok(engine.cron_match("*/15 2 * * 1-5", datetime(2026, 12, 15, 2, 30)) and not engine.cron_match("0 3 * * *", datetime(2026, 12, 15, 2, 30)),
   "تطبیق cron")
cron_wf = j(c.post("/api/v3/workflows", json={"n": "آزمون زمان‌بندی", "kind": "service", "on": True,
                                             "nodes": [N("t", "trig_cron", {"cron": "* * * * *", "stage": "review"}), N("n", "notify", {"to": "مدیر"})],
                                             "edges": [["t", "n"]]}))
engine._seen["minute"] = None  # noqa: SLF001
started = engine.tick(datetime.now())
cr = [j(c.get(f"/api/v3/workflows/runs/{x}")) for x in started]
ok(any(x["wf_id"] == cron_wf["id"] and x["trigger"] == "cron" for x in cr), "زمان‌بندی جریان روشن را اجرا کرد")
j(c.post("/api/v3/workflows", json={"id": cron_wf["id"], "on": False}))
edit_wf = j(c.post("/api/v3/workflows", json={"n": "آزمون ویرایش", "kind": "service", "on": True,
                                             "nodes": [N("t", "trig_edit"), N("e", "evaluate", {"fw": "fw-service"})], "edges": [["t", "e"]]}))
before = len(j(c.get("/api/v3/workflows/runs", params={"wf": edit_wf["id"]})))
j(c.patch(f"/api/v3/catalog/service/{ids[0]}", json={"title": "عنوان ویرایش‌شده برای راه‌انداز"}))
time.sleep(1.5)
after = j(c.get("/api/v3/workflows/runs", params={"wf": edit_wf["id"]}))
ok(len(after) == before + 1 and after[0]["trigger"] == "edit", "ویرایش رکورد جریان «ویرایش رکورد» را اجرا کرد")
j(c.post("/api/v3/workflows", json={"id": edit_wf["id"], "on": False}))
imp_wf = j(c.post("/api/v3/workflows", json={"n": "آزمون ورود خام", "kind": "service", "on": True,
                                            "nodes": [N("t", "trig_import"), N("s", "stage", {"stage": "work"})], "edges": [["t", "s"]]}))
j(c.post("/api/v3/catalog/service/raw", json={"source": "mcp", "items": [{"title": "خدمت تازه از ایجنت", "slug": "agent-new-service"}]}))
started = engine.tick()
ok(any(j(c.get(f"/api/v3/workflows/runs/{x}"))["wf_id"] == imp_wf["id"] for x in started), "ورود داده‌ی خام جریان «ورود داده‌ی خام» را اجرا کرد")
j(c.post("/api/v3/workflows", json={"id": imp_wf["id"], "on": False}))
hook_wf = j(c.post("/api/v3/workflows", json={"n": "آزمون وب‌هوک", "kind": "service", "on": True,
                                             "nodes": [N("t", "trig_hook"), N("n", "notify")], "edges": [["t", "n"]]}))
hp = next(w for w in j(c.get("/api/v3/workflows")) if w["id"] == hook_wf["id"])["hook_path"]
anon = TestClient(APP)
ok(anon.post(hp.split("?")[0] + "?token=bad", json={}).status_code == 401, "Webhook با توکن نادرست رد می‌شود")
hr = anon.post(hp, json={"record_ids": [ids[0]]})
ok(hr.status_code == 200 and wait_run(hr.json()["id"])["status"] == "done", "Webhook ورودی جریان را اجرا کرد")

print("۶) لغو و MCP")
slow = j(c.post("/api/v3/workflows", json={"n": "آزمون لغو", "kind": "service", "on": False,
                                          "nodes": [N("t", "trig_manual"), N("w", "wait", {"seconds": "30"})], "edges": [["t", "w"]]}))
rr = j(c.post(f"/api/v3/workflows/{slow['id']}/run", json={}))
time.sleep(1.2)
j(c.post(f"/api/v3/workflows/runs/{rr['id']}/cancel", json={}))
ok(wait_run(rr["id"], until=("cancelled",), t=20)["status"] == "cancelled", "لغو اجرای در حال انجام")
from studio import mcp_core  # noqa: E402


class _TCApi(mcp_core.StudioAPI):
    def __init__(self):
        super().__init__("http://testserver")
        self.base, self._checked = "", True

    def call(self, method, path, body=None, params=None, timeout=600):
        r = c.request(method, path, json=body, params=params, headers={"X-Studio-Client": "mcp"})
        data = r.json()
        if r.status_code >= 400:
            raise mcp_core.ToolError(data.get("error"))
        return data


srv = mcp_core.Server(_TCApi())


def mcp(t, **a):
    r = srv.call_tool(t, a)
    ok(not r.get("isError"), f"MCP {t}")
    return json.loads(r["content"][0]["text"])


ok(len(mcp("workflow_list")) >= 4, "MCP: فهرست جریان‌ها")
mr = mcp("workflow_run", id=svc["id"], record_ids=[ids[1]])
mcp("workflow_runs", id=mr["id"])
mcp("workflow_tasks")

print("۷) ورود فایل و استخراج از رابط تازه")
rows = [{"title": "خدمت از فایل یک", "slug": "file-service-one"}, {"title": "خدمت از فایل دو", "slug": "file-service-two"}]
du = "data:application/json;base64," + base64.b64encode(json.dumps(rows, ensure_ascii=False).encode()).decode()
an = j(c.post("/api/v3/io/import", json={"key": "services", "data_url": du, "name": "s.json", "dry_run": True}))
ok(an["rows"] == 2 and an["new"] == 2 and not an.get("applied"), "پیش‌نمایش ورود فایل خدمات (۲ تازه)")
ap = j(c.post("/api/v3/io/import", json={"key": "services", "data_url": du, "name": "s.json"}))
ok(ap["applied"] and ap["created"] == 2, "ورود فایل خدمات به لایه‌ی خام")
prows = [{"title": "فیلتر روغن آزمایشی از فایل", "price": "385000", "category": "oil-filter"}]
pdu = "data:application/json;base64," + base64.b64encode(json.dumps(prows, ensure_ascii=False).encode()).decode()
pp = j(c.post("/api/v3/io/import", json={"key": "products", "data_url": pdu, "name": "p.json"}))
ok(pp["applied"] and pp.get("dataset_id"), "ورود فایل محصولات ← بانک داده‌ی خام")
vrows = [{"id": "vs-file", "name": "گروه از فایل", "rule": {"mode": "all"}}]
vdu = "data:application/json;base64," + base64.b64encode(json.dumps(vrows, ensure_ascii=False).encode()).decode()
vv = j(c.post("/api/v3/io/import", json={"key": "vsets", "data_url": vdu, "name": "v.json"}))
ok(vv["applied"] and vv["created"] == 1 and any(s["name"] == "گروه از فایل" for s in j(c.get("/api/v3/vehicle-sets"))), "ورود فایل گروه‌های خودرو")
r = c.post("/api/v3/io/import", json={"key": "services", "data_url": "data:application/json;base64," + base64.b64encode(b'[{"slug":"x"}]').decode(),
                                      "name": "bad.json", "dry_run": True}).json()
ok(r["errors"] and r["new"] == 0, "ردیف بدون ستون اجباری گزارش می‌شود")
ds = j(c.post("/api/v3/scrape/start", json={"source_id": src["id"], "url": FX + "/category/oils", "limit": 2}))
ok(ds.get("id"), "شروع استخراج از رابط تازه")
t0 = time.time()
while time.time() - t0 < 120 and j(c.get(f"/api/datasets/{ds['id']}"))["status"] not in ("completed", "error"):
    time.sleep(0.5)
ov = j(c.get("/api/v3/scrape/overview"))
ok(any(d["id"] == ds["id"] and d["status"] == "completed" for d in ov["datasets"]) and "banks" in ov and "catalogs" in ov,
   "نمای کلی داده‌ی خام، بانک‌های تمیز و کاتالوگ‌ها برای رابط تازه")

print("همه‌ی آزمون‌ها موفق بود ✅")
