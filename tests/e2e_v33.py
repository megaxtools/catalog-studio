"""تست نسخه‌ی ۳.۳: حالت سرور (ورود، رمز آغازین، قفل، سرآیندها، CSRF، محدودیت نرخ، کارهای بسته‌ی محلی)، نقش‌ها با سطح هر بخش
(API، ذخیره‌ی مشترک رابط، خواندن فیلترشده)، کلید API و MCP با سطح نقش، گروه‌های تودرتوی خودرو و سازگاری چندگروهی، و سیاست اسکرپ
(استراحت پس از 429، قطع‌کن، سقف حجم، جلوگیری از SSRF).

اجرا: python tests/e2e_v33.py [پوشه‌ی داده]
"""
from __future__ import annotations

import os
os.environ.setdefault("CATALOG_STUDIO_DATAPACK", "off")  # کاشت خودکار بسته‌ی داده در نصب تازه کنار گذاشته می‌شود
import shutil
import sys
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DATA = Path(sys.argv[1] if len(sys.argv) > 1 else "/tmp/cs-v33").resolve()
if DATA.exists():
    shutil.rmtree(DATA)
DATA.mkdir(parents=True)
ADMIN_PW = "Admin-Strong-Pass-33"
os.environ.update({"CATALOG_STUDIO_DATA": str(DATA), "CATALOG_STUDIO_MODE": "server", "CATALOG_STUDIO_ADMIN_PASSWORD": ADMIN_PW,
                   "CATALOG_STUDIO_ALLOWED_HOSTS": "testserver", "CATALOG_STUDIO_RATE_LIMIT": "100000",
                   "CATALOG_STUDIO_SCRAPE_ALLOW_HOSTS": "localhost", "CATALOG_STUDIO_PUBLIC_URL": "https://testserver"})
sys.path.insert(0, str(ROOT))

from starlette.testclient import TestClient  # noqa: E402

from studio import config  # noqa: E402
from studio.api import create_app  # noqa: E402

APP = create_app()
H = {"X-Studio-Client": "ui"}


def ok(cond, msg):
    print(("  ✔ " if cond else "  ✘ ") + msg)
    if not cond:
        raise SystemExit(1)


def client() -> TestClient:
    return TestClient(APP)


def login(un, pw) -> TestClient:
    c = client()
    r = c.post("/api/v3/auth/login", json={"un": un, "pw": pw}, headers=H)
    assert r.status_code == 200, r.text
    c.headers.update(H)
    return c


print("۱) حالت سرور و ورود")
ok(config.SERVER and config.MIN_PASSWORD == 10, "حالت سرور با کمینه‌ی رمز ۱۰ نویسه")
anon = client()
ok(anon.get("/api/settings").status_code == 401, "API بدون ورود بسته است")
ok(anon.get("/api/v3/catalog/service").status_code == 401, "API نسخه‌ی ۳ بدون ورود بسته است")
ok(anon.get("/legacy", follow_redirects=False).status_code == 303, "رابط پیشین بدون ورود به صفحه‌ی ورود می‌رود")
ok('"auth": false' in anon.get("/v3/boot.js").text and "kv" not in anon.get("/v3/boot.js").text, "boot بدون ورود داده‌ای نمی‌دهد")
ok(anon.get("/v3/data.js").text.strip() == "window.MC=null;", "داده‌ی مرجع بدون ورود فرستاده نمی‌شود")
ok(anon.get("/").status_code == 200 and anon.get("/api/health").status_code == 200, "صفحه‌ی ورود و سلامت باز است")
ok(anon.post("/api/v3/auth/login", json={"un": "admin", "pw": "admin"}, headers=H).status_code == 401, "رمز پیش‌فرض admin روی سرور پذیرفته نمی‌شود")
r = anon.post("/api/v3/auth/login", json={"un": "admin", "pw": ADMIN_PW}, headers=H)
ok(r.status_code == 200 and "samesite=strict" in r.headers.get("set-cookie", "").lower() and "httponly" in r.headers.get("set-cookie", "").lower(),
   "ورود مدیر با رمز محیط؛ کوکی HttpOnly و SameSite=Strict")
adm = login("admin", ADMIN_PW)
h = adm.get("/api/health").headers
ok(h.get("x-frame-options") == "DENY" and "nosniff" in h.get("x-content-type-options", "") and "frame-ancestors 'none'" in h.get("content-security-policy", ""),
   "سرآیندهای امنیتی")
ok("'unsafe-inline'" not in adm.get("/").headers.get("content-security-policy", "").split("script-src")[1], "CSP سخت برای رابط نسخه‌ی ۳")
ok(adm.post("/api/open-folder", json={"path": "/"}).status_code == 403, "باز کردن پوشه روی سرور بسته است")
ok(adm.get("/api/file", params={"path": "/etc/passwd", "any": "1"}).status_code == 403, "خواندن فایل بیرون از پوشه‌ی داده بسته است")

print("۲) CSRF و محدودیت نرخ")
raw = client()
raw.post("/api/v3/auth/login", json={"un": "admin", "pw": ADMIN_PW}, headers=H)
ok(raw.post("/api/v3/ui/ops", json={"ops": []}).status_code == 403, "نوشتن با کوکی بدون سرآیند استودیو رد می‌شود")
ok(raw.post("/api/v3/ui/ops", json={"ops": []}, headers={**H, "Origin": "https://evil.example"}).status_code == 403, "Origin بیگانه رد می‌شود")
ok(raw.post("/api/v3/ui/ops", json={"ops": []}, headers={**H, "Origin": "http://testserver"}).status_code == 200, "Origin هم‌میزبان پذیرفته می‌شود")
old = config.RATE_LIMIT_PER_MIN
config.RATE_LIMIT_PER_MIN = 3
from studio import security  # noqa: E402
security._hits.clear()  # noqa: SLF001
codes = [anon.get("/api/health").status_code for _ in range(5)]
config.RATE_LIMIT_PER_MIN = old
security._hits.clear()  # noqa: SLF001
ok(codes[-1] == 429, f"محدودیت نرخ هر IP ({codes})")

print("۳) نقش‌ها با سطح هر بخش")
roles = adm.get("/api/v3/auth/roles").json()
ok(len(roles["sections"]) >= 30 and [x["key"] for x in roles["levels"]] == ["none", "view", "edit", "full"], "فهرست همه‌ی بخش‌ها و چهار سطح")
role = adm.post("/api/v3/auth/roles", json={"n": "ویراستار خدمات", "d": "فقط خدمات را ویرایش می‌کند",
                                             "lv": {"services": "edit", "vehicles": "view", "vsets": "view"}}).json()
ok(role["lv"]["services"] == "edit" and role["lv"]["packages"] == "none" and role["lv"]["dash"] == "view", "نقش تازه با عنوان، تعریف و سطح‌ها")
ok(adm.post("/api/v3/auth/roles", json={"id": "admin", "lv": {"services": "none"}}).status_code == 400, "نقش مدیر کل قفل است")
ok(adm.post("/api/v3/auth/users", json={"name": "علی", "un": "ali", "role": role["id"], "pw": "short"}).status_code == 400, "رمز کوتاه رد می‌شود")
ali_u = adm.post("/api/v3/auth/users", json={"name": "علی", "un": "ali", "role": role["id"], "pw": "Ali-Strong-Pass-1"}).json()
ok(ali_u["role"] == role["id"], "کاربر تازه با نقش")
ok(adm.delete(f"/api/v3/auth/roles/{role['id']}").status_code == 400, "نقشی که کاربر دارد حذف نمی‌شود")
ali = login("ali", "Ali-Strong-Pass-1")
ok(ali.get("/api/v3/catalog/service", params={"limit": 1}).status_code == 200, "مشاهده‌ی خدمات")
ok(ali.get("/api/v3/catalog/package", params={"limit": 1}).status_code == 403, "بخش بدون دسترسی: پکیج‌ها")
ok(ali.get("/api/settings").status_code == 403 and ali.get("/legacy", follow_redirects=False).status_code == 403, "تنظیمات و رابط پیشین بسته")
ok(ali.patch("/api/v3/catalog/service/1", json={"title": "سرویس کامل خودرو (علی)"}).status_code == 200, "ویرایش خدمت با سطح «ویرایش»")
ok(ali.delete("/api/v3/catalog/service/1").status_code == 403, "حذف خدمت «دسترسی کامل» می‌خواهد")
ok(ali.post("/api/v3/catalog/service/stage", json={"ids": [1], "stage": "ready"}).status_code == 403, "تغییر مرحله «دسترسی کامل» می‌خواهد")
ok(ali.post("/api/v3/vehicle-sets", json={"name": "x", "rule": {"mode": "all"}}).status_code == 403, "گروه‌های خودرو فقط مشاهده")
ok(ali.post("/api/v3/ui/ops", json={"ops": [{"k": "col:packages", "op": "col", "u": {"pkg-x": {"title": "y"}}}]}).status_code == 403,
   "ذخیره‌ی مشترک: نوشتن در بخش بی‌دسترسی رد می‌شود")
ok(ali.post("/api/v3/ui/ops", json={"ops": [{"k": "col:services", "op": "col", "d": ["svc-1"]}]}).status_code == 403,
   "ذخیره‌ی مشترک: حذف رکورد «دسترسی کامل» می‌خواهد")
ok(ali.post("/api/v3/ui/ops", json={"ops": [{"k": "col:services", "op": "col", "u": {"svc-2": {"short": "از رابط"}}}]}).status_code == 200,
   "ذخیره‌ی مشترک: ویرایش رکورد مجاز")
ok(ali.post("/api/v3/ui/ops", json={"ops": [{"k": "col:roles", "op": "col", "u": {role["id"]: {"lv": {"settings": "full"}}}}]}).status_code == 403,
   "کاربر نمی‌تواند سطح نقش خودش را بالا ببرد")
ok(ali.post("/api/v3/auth/users", json={"id": ali_u["id"], "role": "admin"}).status_code == 403, "کاربر نمی‌تواند نقش خودش را عوض کند")
kv = ali.get("/api/v3/ui/kv").json()["kv"]
ok("col:services" in kv and "col:packages" not in kv and "col:roles" not in kv, "خواندن ذخیره‌ی مشترک فقط بخش‌های مجاز")
ok(ali.post("/api/v3/auth/password", json={"pw": "Ali-New-Pass-22"}).status_code == 403, "تغییر رمز خود بدون رمز فعلی رد می‌شود")
ok(ali.post("/api/v3/auth/password", json={"pw": "Ali-New-Pass-22", "current": "Ali-Strong-Pass-1"}).status_code == 200, "تغییر رمز خود با رمز فعلی")
adm.post("/api/v3/auth/roles", json={"id": role["id"], "lv": {"packages": "view"}})
ok(ali.get("/api/v3/catalog/package", params={"limit": 1}).status_code == 200, "تغییر سطح نقش فوراً اثر دارد")

print("۴) قفل ورود")
for _ in range(5):
    anon.post("/api/v3/auth/login", json={"un": "ali", "pw": "wrong-password"}, headers=H)
r = anon.post("/api/v3/auth/login", json={"un": "ali", "pw": "Ali-New-Pass-22"}, headers=H)
ok(r.status_code == 401 and "قفل" in r.json()["error"], "پس از ۵ تلاش ناموفق قفل")
from studio import db  # noqa: E402
ok(bool(db.q("SELECT id FROM logs WHERE message LIKE ?", ["%ورود ناموفق%"])), "ورود ناموفق در گزارش")

print("۵) کلید API و MCP")
tok = ali.post("/api/v3/auth/my-tokens", json={"name": "ایجنت آزمون", "days": 30}).json()
ok(tok["token"].startswith("mcs_"), "کلید API ساخته شد (فقط یک بار نمایش)")
bearer = client()
bearer.headers.update({"Authorization": "Bearer " + tok["token"], "X-Studio-Client": "api"})
ok(bearer.get("/api/v3/catalog/service", params={"limit": 1}).status_code == 200, "کلید API: مشاهده با سطح نقش")
ok(bearer.delete("/api/v3/catalog/service/1").status_code == 403, "کلید API: همان محدودیت نقش")
ok(bearer.post("/api/v3/auth/my-tokens", json={"name": "x"}).status_code == 403, "با کلید API کلید تازه ساخته نمی‌شود")
ok(client().get("/api/v3/catalog/service", headers={"Authorization": "Bearer mcs_wrong"}).status_code == 401, "کلید نادرست رد می‌شود")

from studio import mcp_core  # noqa: E402


class _TCApi(mcp_core.StudioAPI):
    def __init__(self, c):
        super().__init__("http://testserver")
        self.c, self.base, self._checked = c, "", True

    def call(self, method, path, body=None, params=None, timeout=600):
        r = self.c.request(method, path, json=body, params=params, headers={"X-Studio-Client": "mcp"})
        data = r.json() if r.headers.get("content-type", "").startswith("application/json") else {"raw": len(r.content)}
        if r.status_code >= 400:
            raise mcp_core.ToolError(data.get("error"))
        return data


srv_ali = mcp_core.Server(_TCApi(bearer))
res = srv_ali.call_tool("catalog_list", {"kind": "service", "limit": 2})
ok(not res.get("isError"), "MCP با کلید API: خواندن")
res = srv_ali.call_tool("role_save", {"n": "نقش نفوذی", "lv": {"settings": "full"}})
ok(res.get("isError") and "دسترسی" in res["content"][0]["text"], "MCP با کلید API: سطح نقش اعمال می‌شود")
admin_tok = adm.post("/api/v3/auth/my-tokens", json={"name": "مدیر"}).json()["token"]
abear = client()
abear.headers.update({"Authorization": "Bearer " + admin_tok})
srv_adm = mcp_core.Server(_TCApi(abear))
ok(not srv_adm.call_tool("role_list", {}).get("isError") and not srv_adm.call_tool("user_list", {}).get("isError"), "MCP: role_list و user_list")
ok(client().post("/mcp", json={"jsonrpc": "2.0", "id": 1, "method": "tools/list"}).status_code == 401, "/mcp بدون کلید روی سرور بسته است")
r = client().post("/mcp", json={"jsonrpc": "2.0", "id": 1, "method": "tools/list"}, headers={"Authorization": "Bearer " + admin_tok})
ok(r.status_code == 200 and len(r.json()["result"]["tools"]) > 150, "/mcp با کلید API")
tid = ali.get("/api/v3/auth/my-tokens").json()[0]["id"]
ok(ali.delete(f"/api/v3/auth/my-tokens/{tid}").status_code == 200 and bearer.get("/api/v3/catalog/service").status_code == 401, "ابطال کلید")
adm.post("/api/v3/auth/users", json={"id": ali_u["id"], "on": False})
ok(ali.get("/api/v3/catalog/service").status_code == 401, "غیرفعال کردن کاربر نشست‌هایش را می‌بندد")

print("۶) گروه‌های تودرتوی خودرو")
a = adm.post("/api/v3/vehicle-sets", json={"name": "وانت‌ها", "rule": {"mode": "rules", "groups": [[{"t": "dim", "k": "body", "v": ["pick-up"]}]]}}).json()
b = adm.post("/api/v3/vehicle-sets", json={"name": "ون‌ها", "rule": {"mode": "rules", "groups": [[{"t": "dim", "k": "body", "v": ["van"]}]]}}).json()
g = adm.post("/api/v3/vehicle-sets", json={"name": "خودروهای سنگین", "rule": {"mode": "set", "set_ids": [a["id"], b["id"]]}}).json()
ok(g["count"] == a["count"] + b["count"] and g["children"] == sorted([a["id"], b["id"]]), f"گروه از گروه‌ها ({g['count']} خودرو)")
gg = adm.post("/api/v3/vehicle-sets", json={"name": "سنگین بدون ون", "rule": {"mode": "rules", "groups": [[{"t": "set", "v": [g["id"]]}]],
                                                                               "exclude": [{"t": "set", "v": [b["id"]]}]}}).json()
ok(gg["count"] == a["count"], "شرط «گروه» با استثنای گروه دیگر")
r = adm.put(f"/api/v3/vehicle-sets/{a['id']}", json={"rule": {"mode": "set", "set_ids": [gg["id"]]}})
ok(r.status_code == 400 and "دور" in r.json()["error"], "ارجاع دوری رد می‌شود")
ok(adm.patch("/api/v3/catalog/service/3", json={"compat": {"mode": "set", "set_ids": [a["id"], b["id"]]}}).status_code == 200, "سازگاری خدمت با دو گروه")
ok(adm.get("/api/v3/catalog/service/3/compat").json()["count"] == g["count"], "تعداد خودروهای سازگار برابر اجتماع گروه‌ها")
u = adm.get(f"/api/v3/vehicle-sets/{a['id']}").json()["usage"]
ok(g["id"] in u["parents"] and any(x["id"] == 3 for x in u["records"]), "کاربرد گروه: گروه والد و رکورد کاتالوگ")
ok(adm.delete(f"/api/v3/vehicle-sets/{a['id']}").status_code == 400, "گروهِ در حال استفاده بدون force حذف نمی‌شود")
graph = adm.get("/api/v3/vehicle-sets/graph").json()["sets"]
ok(any(s["id"] == g["id"] and set(s["children"]) == {a["id"], b["id"]} for s in graph), "گراف گروه‌ها")
res = srv_adm.call_tool("vehicle_sets", {"id": g["id"], "usage": True})
ok(not res.get("isError") and "usage" in res["content"][0]["text"], "MCP: کاربرد گروه")

print("۷) سیاست اسکرپ")
hits = {"n": 0}


class Src(BaseHTTPRequestHandler):
    def log_message(self, *a):  # noqa: D401
        pass

    def do_GET(self):  # noqa: N802
        if self.path.startswith("/limited"):
            hits["n"] += 1
            if hits["n"] == 1:
                self.send_response(429)
                self.send_header("Retry-After", "1")
                self.end_headers()
                return
            body = b"<html><body><h1>ok</h1></body></html>"
        elif self.path.startswith("/forbidden"):
            self.send_response(403)
            self.end_headers()
            return
        elif self.path.startswith("/big"):
            body = b"x" * (2 * 1024 * 1024)
        else:
            body = b"<html><body>hello</body></html>"
        self.send_response(200)
        self.send_header("Content-Type", "text/html")
        self.end_headers()
        self.wfile.write(body)


httpd = ThreadingHTTPServer(("127.0.0.1", 0), Src)
port = httpd.server_address[1]
threading.Thread(target=httpd.serve_forever, daemon=True).start()
from studio.engine.errors import ScrapeError  # noqa: E402
from studio.engine.fetcher import HttpFetcher  # noqa: E402
from studio.engine.policy import GOVERNOR, guard_url  # noqa: E402

st = {"scrape_circuit_after": 2, "scrape_circuit_minutes": 5, "scrape_backoff_max_s": 2, "scrape_max_mb": 1, "scrape_rotate_ua": True}
f = HttpFetcher(st, {})
t0 = time.time()
html, resp = f.get(f"http://localhost:{port}/limited")
ok("ok" in html and hits["n"] == 2 and time.time() - t0 >= 0.9, "پس از 429، استراحت با Retry-After و تلاش دوباره")
for path in ("/forbidden", "/forbidden"):
    try:
        f.get(f"http://localhost:{port}{path}")
    except ScrapeError:
        pass
try:
    f.get(f"http://localhost:{port}/ok")
    circuit = False
except ScrapeError as e:
    circuit = e.kind == "blocked" and "کنار گذاشته" in e.message
ok(circuit, "قطع‌کن: پس از مسدودی‌های پیاپی دامنه کنار گذاشته می‌شود")
GOVERNOR.reset("localhost")
try:
    f.get(f"http://localhost:{port}/big")
    big = False
except ScrapeError as e:
    big = "سقف" in e.message
ok(big, "سقف حجم پاسخ")
blocked = []
for u in ("http://127.0.0.1:1/", "http://169.254.169.254/latest/meta-data", "http://10.0.0.1/", "file:///etc/passwd"):
    try:
        guard_url(u)
    except ScrapeError:
        blocked.append(u)
ok(len(blocked) == 4, "جلوگیری از SSRF: نشانی‌های داخلی و غیر http رد می‌شوند")
pol = adm.post("/api/v3/scrape-policy", json={"respect_robots": True, "scrape_max_per_domain": 1}).json()
ok(pol["settings"]["respect_robots"] is True and pol["ssrf_guard"] is True and any(d["host"] == "localhost" for d in pol["domains"]),
   "API سیاست اسکرپ: تنظیم و وضعیت دامنه‌ها")
res = srv_adm.call_tool("scrape_policy", {})
ok(not res.get("isError"), "MCP: scrape_policy")
httpd.shutdown()

print("همه‌ی آزمون‌ها موفق بود ✅")
