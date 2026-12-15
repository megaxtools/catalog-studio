"""موتور اجرای جریان کار (نسخه‌ی ۳.۴).

جریان همان گرافی است که در «پردازش ← جریان‌های کار» طراحی می‌شود (گره و پیوند). موتور آن را روی سرور و روی داده‌ی واقعی اجرا می‌کند.

## حالت‌های اجرا

- **دسته‌ای (batch):** گام‌هایی که یک بار برای کل اجرا انجام می‌شوند: استخراج از منبع (`extract`)، ساخت بانک تمیز (`bank`)، ساخت انتشار
  کاتالوگ محصولات (`catalog`)، انتشار خدمات و پکیج‌ها (`add_release`)، اعلان، Webhook و انتظار.
- **رکوردی (fan-out):** گامی که روی تک‌تک رکوردها کار می‌کند (هوش مصنوعی، تصویر، ارزیابی، شرط، تغییر مرحله، بازبینی انسانی…) وقتی در حالت
  دسته‌ای برسد، اجرا را برای هر رکورد جدا ادامه می‌دهد: محصولات بانک تمیز، خدمات یا پکیج‌های انتخاب‌شده، یا خودروهای ناقص.
- **پیوستن (join):** وقتی مسیر یک رکورد به گام دسته‌ای برسد، آن رکورد آن‌جا منتظر می‌ماند؛ پس از پایان همه‌ی رکوردها، آن گام یک بار برای
  همه‌ی رکوردهای رسیده اجرا می‌شود (مثلاً یک انتشار برای همه‌ی خدمات آماده).
- **بازبینی انسانی (`human`):** برای هر رکورد یک «وظیفه» در صف بازبینی ساخته می‌شود و مسیر آن رکورد منتظر تصمیم می‌ماند؛ با «تأیید» از گام بعد ادامه
  پیدا می‌کند و با «رد» متوقف می‌شود.

## راه‌اندازها

`trig_manual` (رابط، API، MCP)، `trig_cron` (زمان‌بندی cron)، `trig_import` (پایان استخراج یک بانک داده‌ی خام یا ورود داده‌ی خام خدمات و
پکیج‌ها)، `trig_edit` (ذخیره‌ی پیش‌نویس رکورد)، `trig_stage` (رفتن رکورد به یک مرحله) و `trig_hook` (Webhook ورودی با توکن). فقط جریان‌های
«روشن» خودکار اجرا می‌شوند.

همه‌ی کارها از همان مسیرهای عادی استودیو انجام می‌شوند (اعتبارسنجی، ریویژن، کیفیت، ثبت فعالیت با کانال «workflow»).
"""
from __future__ import annotations

import ast
import asyncio
import hashlib
import hmac
import json
import re
import secrets
import threading
import time
import traceback
from datetime import datetime

from ... import db

STAGE_UI2DOM = {"raw": "raw", "work": "editing", "editing": "editing", "review": "review", "fix": "fix", "ready": "ready"}
STAGE_UI2WB = {"raw": "draft", "work": "draft", "editing": "draft", "review": "review", "fix": "draft", "ready": "approved", "live": "approved"}
JOIN_NODES = {"extract", "bank", "catalog", "add_release", "recompute", "price"}
RECORD_NODES = {"ai_fill", "gen_image", "rembg", "compat_sug", "setfield", "stage", "evaluate", "human", "foreach"}
TRIGGERS = {"trig_import", "trig_edit", "trig_stage", "trig_cron", "trig_hook", "trig_manual"}
NODE_INFO = {
    "trig_manual": "اجرای دستی", "trig_import": "ورود داده‌ی خام", "trig_edit": "ویرایش رکورد", "trig_stage": "تغییر مرحله",
    "trig_cron": "زمان‌بندی", "trig_hook": "Webhook ورودی", "extract": "استخراج از منبع", "bank": "ساخت بانک تمیز",
    "ai_fill": "تکمیل با AI", "gen_image": "تولید تصویر", "rembg": "حذف پس‌زمینه و هم‌ترازی", "compat_sug": "پیشنهاد سازگاری",
    "price": "محاسبه‌ی قیمت", "setfield": "تنظیم فیلد", "stage": "تغییر مرحله", "recompute": "بازمحاسبه‌ی سازگاری",
    "add_release": "انتشار خدمات/پکیج‌ها", "catalog": "انتشار کاتالوگ محصولات", "hook_out": "فراخوانی Webhook", "notify": "اعلان",
    "cond": "شرط", "evaluate": "ارزیابی با چارچوب", "foreach": "برای هر مورد", "wait": "انتظار", "human": "بازبینی انسانی",
}
MAX_LOG = 600
MAX_STEPS = 400


class StepError(Exception):
    pass


class Cancelled(Exception):
    pass


def _now():
    return db.now()


# ---------------------------------------------------------------------------
# فراخوانی درون‌برنامه‌ای API استودیو (همان اعتبارسنجی، ریویژن و ثبت فعالیت)
# ---------------------------------------------------------------------------

APP: dict = {"app": None}


def api(method: str, path: str, body=None, params: dict | None = None) -> tuple[int, object]:
    """درخواست ASGI به خود برنامه با توکن داخلی (دسترسی کامل) و کانال «workflow»."""
    from ... import security
    app = APP["app"]
    if app is None:
        raise StepError("برنامه هنوز آماده نیست.")
    from urllib.parse import urlencode
    raw = json.dumps(body, ensure_ascii=False).encode("utf-8") if body is not None else b""
    qs = urlencode({k: v for k, v in (params or {}).items() if v is not None}).encode()
    scope = {"type": "http", "asgi": {"version": "3.0"}, "http_version": "1.1", "method": method.upper(), "scheme": "http",
             "path": path, "raw_path": path.encode(), "query_string": qs, "root_path": "", "server": ("127.0.0.1", 80),
             "client": ("127.0.0.1", 0),
             "headers": [(b"host", b"127.0.0.1"), (b"content-type", b"application/json"), (b"content-length", str(len(raw)).encode()),
                         (b"x-studio-internal", security.INTERNAL_TOKEN.encode()), (b"x-studio-client", b"workflow")]}
    out = {"status": 500, "body": b""}
    sent = {"done": False}

    async def receive():
        if sent["done"]:
            await asyncio.sleep(3600)
        sent["done"] = True
        return {"type": "http.request", "body": raw, "more_body": False}

    async def send(msg):
        if msg["type"] == "http.response.start":
            out["status"] = msg["status"]
        elif msg["type"] == "http.response.body":
            out["body"] += msg.get("body", b"")

    loop = asyncio.new_event_loop()
    try:
        loop.run_until_complete(app(scope, receive, send))
    finally:
        loop.close()
    try:
        data = json.loads(out["body"] or b"null")
    except ValueError:
        data = {"raw": len(out["body"])}
    return out["status"], data


def call(method, path, body=None, params=None):
    st, data = api(method, path, body, params)
    if st >= 400:
        raise StepError((data or {}).get("error") if isinstance(data, dict) else f"HTTP {st}")
    return data


# ---------------------------------------------------------------------------
# تعریف جریان‌ها و چارچوب‌ها (آغازین + تغییرهای رابط)
# ---------------------------------------------------------------------------

def _overlay(seed: list, key: str) -> list[dict]:
    from ..ui3 import service as ui
    ov = ui.get_key(key) or {"u": {}, "a": [], "d": []}
    dead = set(ov.get("d") or [])
    out = []
    for r in list(seed) + list(ov.get("a") or []):
        if r.get("id") in dead:
            continue
        out.append({**r, **((ov.get("u") or {}).get(r["id"]) or {})})
    return out


def workflows() -> list[dict]:
    from . import seed
    out = []
    for w in _overlay(seed.WORKFLOWS, "col:workflows"):
        w = dict(w)
        w["edges"] = [_edge(e) for e in w.get("edges") or []]
        out.append(w)
    return out


def _edge(e) -> dict:
    if isinstance(e, dict):
        return {"from": e.get("from"), "to": e.get("to"), "port": e.get("port") or e.get("fp") or "out"}
    return {"from": e[0], "to": e[1], "port": (e[2] if len(e) > 2 and e[2] else "out")}


def get_workflow(wid: str) -> dict:
    w = next((x for x in workflows() if x["id"] == wid), None)
    if not w:
        raise ValueError("جریان پیدا نشد.")
    return w


def frameworks() -> list[dict]:
    from . import seed
    return _overlay(seed.FRAMEWORKS, "col:frameworks")


def save_workflow(data: dict, user: dict | None) -> dict:
    """ساخت یا ویرایش تعریف جریان (همان مجموعه‌ی col:workflows رابط)."""
    from ..ui3 import service as ui
    known = {w["id"] for w in workflows()}
    wid = str(data.get("id") or "") or "wf" + secrets.token_hex(3)
    rec = {k: data[k] for k in ("n", "kind", "on", "trigger", "desc", "nodes", "edges") if k in data}
    if "nodes" in rec:
        bad = [n.get("type") for n in rec["nodes"] if n.get("type") not in NODE_INFO]
        if bad:
            raise ValueError("نوع گام ناشناخته: " + "، ".join(map(str, bad)))
        if not any(n.get("type") in TRIGGERS for n in rec["nodes"]):
            raise ValueError("جریان دست‌کم یک گام شروع لازم دارد.")
    if "edges" in rec:
        rec["edges"] = [[e["from"], e["to"]] + ([e["port"]] if e.get("port") not in (None, "out") else []) for e in map(_edge, rec["edges"])]
    if "kind" in rec and rec["kind"] not in ("product", "service", "package", "vehicle"):
        raise ValueError("بخش جریان باید product، service، package یا vehicle باشد.")
    if wid in known:
        cur = ((ui.get_key("col:workflows") or {}).get("u") or {}).get(wid) or {}
        ui.apply_ops([{"k": "col:workflows", "op": "col", "u": {wid: {**cur, **rec}}}], "api", user)
    else:
        if not rec.get("n") or not rec.get("nodes"):
            raise ValueError("نام و گام‌های جریان لازم است.")
        ui.apply_ops([{"k": "col:workflows", "op": "col", "a": [{"id": wid, "kind": "service", "on": False, "trigger": "اجرای دستی",
                                                                    "desc": "", "edges": [], **rec}]}], "api", user)
    return get_workflow(wid)


def state(key: str, default=None):
    r = db.q1("SELECT value FROM wf_state WHERE key=?", [key])
    return json.loads(r["value"]) if r else default


def set_state(key: str, value) -> None:
    db.ex("INSERT INTO wf_state(key, value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value", [key, json.dumps(value)])


def hook_token(wid: str) -> str:
    sec = state("hook_secret")
    if not sec:
        sec = secrets.token_hex(24)
        set_state("hook_secret", sec)
    return hmac.new(sec.encode(), wid.encode(), hashlib.sha256).hexdigest()[:32]


# ---------------------------------------------------------------------------
# ارزیابی و متغیرهای شرط
# ---------------------------------------------------------------------------

def _strip(s) -> str:
    return re.sub(r"<[^>]+>", "", str(s or "")).strip()


def view_c3(rec: dict) -> dict:
    """رکورد کاتالوگ ۳ به شکل فیلدهای چارچوب ارزیابی رابط (title، short، long، inc، udo، comps، cat، images، price، compat)."""
    from ..catalog3 import service as c3
    v = rec.get("values") or {}
    svc = rec["kind"] == "service"
    udo = v.get("user_do_and_donts_description") if svc else (v.get("user_dos_donts") or {}).get("do")
    if isinstance(udo, str):
        udo = re.findall(r"<li[^>]*>(.*?)</li>", udo) or ([udo] if _strip(udo) else [])
    try:
        inc = (c3.ia_extra(rec["id"]) or {}).get("i") or []
    except Exception:  # noqa: BLE001
        inc = []
    return {"id": rec["id"], "kind": rec["kind"], "title": rec["title"],
            "short": v.get("short_description") if svc else v.get("short"), "long": v.get("long_description") if svc else v.get("description"),
            "inc": inc, "udo": udo or [], "comps": (rec.get("components") or {}).get("services") or [],
            "cat": rec.get("category_id") if svc else rec.get("group_id"), "images": rec.get("images") or [],
            "specs": v.get("specifications") or [], "price_on": bool((rec.get("price") or {}).get("items")),
            "compat": len(c3.compat_units(rec)), "stage": rec.get("stage")}


def view_wb(p: dict) -> dict:
    v = p.get("v") or p.get("values") or {}
    comp = p.get("compat") or {}
    return {"id": p["id"], "kind": "product", "title": p.get("title"), "short": v.get("short_description"),
            "long": v.get("long_description") or v.get("description"), "images": p.get("images") or [], "cat": p.get("category_id"),
            "brand": p.get("brand_id"), "specs": v.get("specifications") or v.get("specs") or [],
            "compat": 1 if (comp.get("all") or comp.get("items")) else 0, "price_on": bool(v.get("price") or v.get("price_guide")),
            "stage": p.get("status"), "quality": p.get("quality")}


def evaluate(view: dict, fw: dict | None) -> dict:
    if not fw:
        q = view.get("quality")
        return {"score": int(q if isinstance(q, (int, float)) else 100), "blocked": False, "results": []}
    res = []
    for c in fw.get("crit") or []:
        f = c.get("field")
        val = view.get(f) if f else None
        t = c.get("type")
        if t == "filled":
            ok = bool(val) if isinstance(val, list) else bool(_strip(val))
        elif t == "minlen":
            ok = len(_strip(val)) >= int(c.get("n") or 1)
        elif t == "mincount":
            ok = len(val or []) >= int(c.get("n") or 1)
        elif t == "compat":
            ok = (view.get("compat") or 0) >= int(c.get("n") or 1)
        elif t == "price":
            ok = bool(view.get("price_on"))
        elif t == "cat":
            ok = bool(view.get("cat"))
        elif t == "img":
            ok = len(view.get("images") or []) >= int(c.get("n") or 1)
        elif t == "imgok":
            ok = any((i or {}).get("ok", True) for i in view.get("images") or [])
        elif t == "forbidden":
            text = " ".join(_strip(view.get(k)) for k in ("title", "short", "long"))
            ok = not any(w in text for w in c.get("words") or [])
        elif t in ("dim", "attr"):
            ok = bool((view.get("values") or {}).get(f))
        else:
            ok = True
        res.append({"n": str(c.get("label") or c.get("n") or ""), "ok": ok, "req": bool(c.get("req")), "w": float(c.get("w") or 0)})
    tw = sum(r["w"] for r in res) or 1
    pw = sum(r["w"] for r in res if r["ok"])
    return {"score": round(pw * 100 / tw), "blocked": any(r["req"] and not r["ok"] for r in res), "results": res}


_ALLOWED = (ast.Expression, ast.BoolOp, ast.And, ast.Or, ast.UnaryOp, ast.Not, ast.Compare, ast.Name, ast.Load, ast.Constant,
            ast.Gt, ast.GtE, ast.Lt, ast.LtE, ast.Eq, ast.NotEq, ast.BinOp, ast.Add, ast.Sub)


def safe_expr(expr: str, vars_: dict) -> bool:
    """عبارت شرط امن: فقط نام متغیر، عدد، مقایسه، and/or/not."""
    s = str(expr or "").strip() or "True"
    s = s.replace("&&", " and ").replace("||", " or ").replace("!", " not ").replace(" not =", "!=")
    tree = ast.parse(s, mode="eval")
    for nd in ast.walk(tree):
        if not isinstance(nd, _ALLOWED):
            raise StepError(f"عبارت شرط مجاز نیست: {expr}")
        if isinstance(nd, ast.Name) and nd.id not in vars_ and nd.id not in ("True", "False"):
            raise StepError(f"متغیر «{nd.id}» در شرط شناخته نشد. متغیرها: {', '.join(sorted(vars_))}")
    return bool(eval(compile(tree, "<cond>", "eval"), {"__builtins__": {}}, dict(vars_)))  # noqa: S307 — درخت بالا فقط عملگرهای امن دارد


# ---------------------------------------------------------------------------
# اجرای یک جریان
# ---------------------------------------------------------------------------

class Run:
    def __init__(self, rid: int):
        self.id = rid
        r = db.q1("SELECT * FROM wf_runs WHERE id=?", [rid])
        self.row = dict(r)
        self.wf = json.loads(r["definition"])
        self.params = db.jload(r["params"], {}) or {}
        self.ctx = db.jload(r["ctx"], {}) or {}
        self.log = db.jload(r["log"], []) or []
        self.stats = db.jload(r["stats"], {}) or {"total": 0, "ok": 0, "fail": 0, "waiting": 0, "skipped": 0}
        self.nodes = {n["id"]: n for n in self.wf.get("nodes") or []}
        self.edges = [_edge(e) for e in self.wf.get("edges") or []]
        self.cancel = threading.Event()
        self.kind = self.wf.get("kind") or "service"
        self.fw_cache: dict = {}

    # --- ثبت ---
    def note(self, node: str | None, msg: str, level: str = "info", subj: str = ""):
        n = self.nodes.get(node) if node else None
        self.log.append({"ts": int(time.time() * 1000), "node": node, "n": NODE_INFO.get(n["type"], n["type"]) if n else "", "rec": subj,
                         "msg": str(msg)[:500], "level": level})
        if len(self.log) > MAX_LOG:
            self.log = self.log[-MAX_LOG:]
        self.save()

    def save(self, **kw):
        db.update("wf_runs", self.id, log=json.dumps(self.log, ensure_ascii=False), stats=json.dumps(self.stats, ensure_ascii=False),
                  ctx=json.dumps(self.ctx, ensure_ascii=False), updated_at=_now(), **kw)

    def check(self):
        if self.cancel.is_set() or (db.q1("SELECT status FROM wf_runs WHERE id=?", [self.id]) or {}).get("status") == "cancelling":
            raise Cancelled()

    def sleep(self, sec: float):
        end = time.time() + sec
        while time.time() < end:
            self.check()
            time.sleep(min(1.0, max(0.0, end - time.time())))

    # --- گراف ---
    def next(self, nid: str, port: str = "out") -> str | None:
        e = next((x for x in self.edges if x["from"] == nid and x["port"] == port), None)
        if not e and port == "out":
            e = next((x for x in self.edges if x["from"] == nid), None)
        return e["to"] if e else None

    def start_node(self) -> str | None:
        tr = self.params.get("trigger_node")
        if tr and tr in self.nodes:
            return tr
        for n in self.wf.get("nodes") or []:
            if n["type"] in TRIGGERS:
                return n["id"]
        targets = {e["to"] for e in self.edges}
        return next((n["id"] for n in self.wf.get("nodes") or [] if n["id"] not in targets), None)

    def fw(self, node) -> dict | None:
        fid = (node.get("cfg") or {}).get("fw")
        if fid == "none":
            return None  # بدون چارچوب: امتیاز کیفیت خود محصول
        fws = frameworks()
        return next((f for f in fws if f["id"] == fid), None) or next((f for f in fws if f.get("kind") == self.kind), None)

    # --- رکوردها ---
    def subjects(self) -> list:
        if self.kind in ("service", "package"):
            from ..catalog3 import service as c3
            ids = self.params.get("record_ids") or self.ctx.get("record_ids")
            if ids:
                return [int(i) for i in ids]
            stages = self.params.get("stages") or ([self.params["stage"]] if self.params.get("stage") else ["raw", "editing", "review", "fix"])
            stages = [STAGE_UI2DOM.get(s, s) for s in stages]
            rows = db.q(f"SELECT id FROM c3_records WHERE kind=? AND deleted=0 AND stage IN ({','.join('?' * len(stages))}) ORDER BY id LIMIT ?",
                        [self.kind, *stages, int(self.params.get("limit") or 50)])
            _ = c3
            return [r["id"] for r in rows]
        if self.kind == "product":
            bid = self.ctx.get("bank_id") or self.params.get("bank_id")
            if not bid:
                raise StepError("پیش از گام‌های محصول، بانک تمیز لازم است (گام «ساخت بانک تمیز» یا پارامتر bank_id).")
            ids = self.params.get("record_ids")
            if ids:
                return [int(i) for i in ids]
            rows = db.q("SELECT id FROM wb_products WHERE bank_id=? AND status IN ('draft','review','approved') ORDER BY seq LIMIT ?",
                        [int(bid), int(self.params.get("limit") or 500)])
            return [r["id"] for r in rows]
        # خودروها: واحدهایی که ویژگی‌های گام هوش مصنوعی را ندارند
        from ..vehicle_specs import service as vsp
        keys = [k.strip() for k in str(self._first_cfg("ai_fill", "fields") or "fuel,transmission").split(",") if k.strip()]
        out = []
        for u in vsp.index()["units"]:
            if u["generic"]:
                continue
            if any(vsp.value_of(u, k, include_proposed=True) in (None, "") for k in keys):
                out.append(u["key"])
            if len(out) >= int(self._first_cfg("ai_fill", "limit") or self.params.get("limit") or 20):
                break
        return out

    def _first_cfg(self, ntype: str, key: str):
        n = next((x for x in self.nodes.values() if x["type"] == ntype), None)
        return (n or {}).get("cfg", {}).get(key)

    def title_of(self, s) -> str:
        try:
            if self.kind in ("service", "package"):
                return (db.q1("SELECT title FROM c3_records WHERE id=?", [s]) or {}).get("title", str(s))
            if self.kind == "product":
                return (db.q1("SELECT title FROM wb_products WHERE id=?", [s]) or {}).get("title", str(s))
            from ..vehicle_specs import service as vsp
            return vsp.unit(s)["title"]
        except Exception:  # noqa: BLE001
            return str(s)

    def view(self, s) -> dict:
        if self.kind in ("service", "package"):
            from ..catalog3 import service as c3
            return view_c3(c3.get(self.kind, s))
        if self.kind == "product":
            return view_wb(call("GET", f"/api/wb/products/{s}"))
        from ..vehicle_specs import service as vsp
        u = vsp.unit(s)
        return {"id": s, "title": u["title"], "values": {k: vsp.value_of(u, k) for k in (u.get("values") or {})}}

    def vars_for(self, s=None) -> dict:
        v = {"count": len(self.ctx.get("subjects") or []), "items": int(self.ctx.get("items") or 0), "failed": int(self.stats.get("fail") or 0),
             "approved": int(self.ctx.get("approved") or 0), "total": int(self.ctx.get("total") or 0),
             "score": int(self.ctx.get("score", 100)), "blocked": bool(self.ctx.get("blocked", False)),
             "images": int(self.ctx.get("images") or 0), "compat": int(self.ctx.get("compat") or 0), "price": bool(self.ctx.get("price", True))}
        if s is not None:
            vw = self.view(s)
            ev = (self.ctx.get("eval") or {}).get(str(s)) or {}
            v.update(images=len(vw.get("images") or []), compat=int(vw.get("compat") or 0), price=bool(vw.get("price_on")),
                     short_len=len(_strip(vw.get("short"))), long_len=len(_strip(vw.get("long"))), has_cat=bool(vw.get("cat")),
                     score=int(ev.get("score", 100)), blocked=bool(ev.get("blocked", False)))
        return v

    # --- پیمایش ---
    def walk(self, nid: str | None, subj=None, joins: dict | None = None) -> str:
        """از گره nid پیش می‌رود. subj=None یعنی حالت دسته‌ای. خروجی: done | waiting | failed | joined."""
        steps = 0
        while nid:
            self.check()
            steps += 1
            if steps > MAX_STEPS:
                raise StepError("جریان بیش از حد مجاز گام برداشت (حلقه؟).")
            node = self.nodes.get(nid)
            if not node:
                return "done"
            t = node["type"]
            if subj is not None and t in JOIN_NODES:
                joins.setdefault(nid, []).append(subj)
                return "joined"
            if subj is None and t in RECORD_NODES:
                return self.fan_out(nid)
            try:
                port = self.step(node, subj)
            except Cancelled:
                raise
            except Exception as e:  # noqa: BLE001 — خطای یک گام فقط همان مسیر را متوقف می‌کند
                if not isinstance(e, StepError):
                    traceback.print_exc()
                self.note(nid, getattr(e, "message", None) or str(e), "error", self.title_of(subj) if subj is not None else "")
                return "failed"
            if port == "wait":
                return "waiting"
            if port == "stop":
                return "done"
            nid = self.next(nid, port)
        return "done"

    def fan_out(self, nid: str) -> str:
        subs = self.subjects()
        self.ctx["subjects"] = subs
        self.stats["total"] = len(subs)
        self.note(nid, f"اجرا روی {len(subs)} مورد", "info")
        joins: dict = {}
        any_wait = False
        for s in subs:
            self.check()
            st = self.walk(nid, s, joins)
            if st == "failed":
                self.stats["fail"] += 1
            elif st == "waiting":
                self.stats["waiting"] += 1
                any_wait = True
            else:
                self.stats["ok"] += 1
            self.save()
        result = "waiting" if any_wait else "done"
        for jn, subs_ in joins.items():
            self.ctx["joined"] = subs_
            r = self.walk(jn, None)
            if r == "failed":
                result = "failed"
            elif r == "waiting":
                result = "waiting"
        return result

    # --- گام‌ها ---
    def step(self, node: dict, subj) -> str:
        t, cfg, nid = node["type"], node.get("cfg") or {}, node["id"]
        title = self.title_of(subj) if subj is not None else ""
        if t in TRIGGERS or t == "foreach":
            return "out"
        if t == "cond":
            ok = safe_expr(cfg.get("expr"), self.vars_for(subj))
            self.note(nid, f"{cfg.get('expr') or 'True'} ← {'بله' if ok else 'خیر'}", "info", title)
            return "yes" if ok else "no"
        if t == "wait":
            sec = min(3600, max(0, int(float(cfg.get("seconds") or cfg.get("sec") or 5))))
            self.note(nid, f"انتظار {sec} ثانیه", "info", title)
            self.sleep(sec)
            return "out"
        if t == "notify":
            msg = f"جریان «{self.wf.get('n')}»: {cfg.get('msg') or 'رسید به اعلان'} (به {cfg.get('to') or 'مدیر'})"
            db.log("system", None, msg, level="info")
            self.note(nid, msg, "ok", title)
            return "out"
        if t == "hook_out":
            return self.do_hook(node, subj)
        if t == "human":
            return self.do_human(node, subj)
        h = getattr(self, f"do_{t}", None)
        if not h:
            self.note(nid, "این گام اجرای سمت سرور ندارد؛ رد شد.", "warn", title)
            return "out"
        return h(node, subj) or "out"

    # دسته‌ای ----------------------------------------------------------------
    def do_extract(self, node, subj):
        cfg = node.get("cfg") or {}
        if self.kind != "product":
            self.note(node["id"], "داده‌ی خام این بخش از فایل، API یا MCP وارد می‌شود؛ گامی لازم نیست.", "info")
            return "out"
        did = self.ctx.get("dataset_id") or self.params.get("dataset_id")
        url = self.params.get("url") or cfg.get("url")
        if not did:
            if not url:
                raise StepError("برای استخراج، نشانی صفحه‌ی دسته‌بندی (url) یا بانک داده‌ی خام (dataset_id) لازم است.")
            body = {"category_url": url, "limit": self.params.get("limit") or cfg.get("limit") or None,
                    "source_id": self.params.get("source_id") or cfg.get("source_id") or None, "schema_id": cfg.get("schema_id") or None}
            ds = call("POST", "/api/datasets", body)
            did = ds["id"]
            self.note(node["id"], f"استخراج «{ds.get('title') or url}» شروع شد (بانک داده‌ی {did}).", "info")
        else:
            d = call("GET", f"/api/datasets/{did}")
            if d["status"] not in ("completed",):
                call("POST", f"/api/datasets/{did}/do/resume", {})
        self.ctx["dataset_id"] = did
        d = self._wait(f"/api/datasets/{did}", ("completed", "error", "paused", "stopped"), node, int(cfg.get("timeout_min") or 360))
        items = db.val("SELECT COUNT(*) FROM items WHERE dataset_id=? AND status IN ('done','partial')", [did]) or 0
        self.ctx["items"] = items
        if d["status"] != "completed" and not items:
            raise StepError(f"استخراج با وضعیت «{d['status']}» تمام شد: {d.get('step') or ''}")
        self.note(node["id"], f"استخراج تمام شد: {items} محصول خام.", "ok")
        return "out"

    def do_bank(self, node, subj):
        cfg = node.get("cfg") or {}
        did = self.ctx.get("dataset_id") or self.params.get("dataset_id")
        if self.ctx.get("bank_id") or self.params.get("bank_id"):
            self.ctx["bank_id"] = self.ctx.get("bank_id") or self.params.get("bank_id")
            self.note(node["id"], f"بانک تمیز {self.ctx['bank_id']} از قبل هست.", "info")
            return "out"
        if not did:
            raise StepError("برای ساخت بانک تمیز، بانک داده‌ی خام لازم است (گام «استخراج» یا پارامتر dataset_id).")
        body = {"dataset_ids": [did], "title": cfg.get("title") or None, "schema_id": cfg.get("schema_id") or None,
                "rembg": str(cfg.get("rembg", "1")) in ("1", "true", "True"), "images": str(cfg.get("images", "1")) in ("1", "true", "True")}
        b = call("POST", "/api/wb/banks", body)
        self.ctx["bank_id"] = b["id"]
        self.note(node["id"], f"ساخت بانک تمیز «{b.get('title')}» شروع شد.", "info")
        b = self._wait(f"/api/wb/banks/{b['id']}", ("completed", "error", "paused"), node, int(cfg.get("timeout_min") or 360))
        self.ctx["total"] = (b.get("counts") or {}).get("total", 0) if isinstance(b.get("counts"), dict) else 0
        if b["status"] != "completed":
            raise StepError(f"ساخت بانک تمیز با وضعیت «{b['status']}» تمام شد.")
        self.note(node["id"], f"بانک تمیز آماده شد: {self.ctx['total']} محصول.", "ok")
        return "out"

    def do_catalog(self, node, subj):
        cfg = node.get("cfg") or {}
        bid = self.ctx.get("bank_id") or self.params.get("bank_id")
        cid = cfg.get("catalog_id") or self.params.get("catalog_id")
        if not cid:
            if not bid:
                raise StepError("برای ساخت کاتالوگ، بانک تمیز یا catalog_id لازم است.")
            tid = cfg.get("template_id")
            if not tid:
                tpls = call("GET", "/api/cat/templates")
                tpls = tpls if isinstance(tpls, list) else tpls.get("templates", [])
                tid = (next((t for t in tpls if t.get("is_default")), None) or (tpls[0] if tpls else {})).get("id")
            if not tid:
                raise StepError("هیچ الگوی خروجی کاتالوگی تعریف نشده است.")
            stamp = datetime.now().strftime("%Y%m%d-%H%M%S")
            cat = call("POST", "/api/cat/catalogs", {"title": f"{self.wf.get('n')} — {stamp}", "slug": f"wf-{self.wf.get('id')}-{stamp}",
                                                    "template_id": tid, "selection": {"bank_ids": [int(bid)], "statuses": ["approved"], "min_quality": 0}})
            cid = cat["id"]
            self.note(node["id"], f"کاتالوگ «{cat.get('title')}» ساخته شد.", "info")
        rel = call("POST", f"/api/cat/catalogs/{cid}/release", {"note": f"جریان کار «{self.wf.get('n')}» (اجرای {self.id})"})
        rel = self._wait(f"/api/cat/releases/{rel['id']}", ("completed", "error"), node, int(cfg.get("timeout_min") or 120))
        self.ctx["catalog_id"], self.ctx["release_id"] = cid, rel["id"]
        if rel["status"] != "completed":
            raise StepError(f"انتشار کاتالوگ خطا داد: {rel.get('error') or ''}")
        self.note(node["id"], f"انتشار r{rel.get('number')} کاتالوگ ساخته شد ({(rel.get('stats') or {}).get('count', '?') if isinstance(rel.get('stats'), dict) else '?'} محصول).", "ok")
        return "out"

    def do_add_release(self, node, subj):
        from ..catalog3 import service as c3
        kinds = [self.kind] if self.kind in ("service", "package") else []
        if not kinds:
            return self.do_catalog(node, subj)
        ids = [int(x) for x in (self.ctx.get("joined") or [])]
        if ids:
            res = c3.set_stage(self.kind, ids, "ready", "workflow")
            for e in res.get("errors") or []:
                self.note(node["id"], f"رکورد {e['id']} آماده‌ی انتشار نشد: {e['error']}", "warn")
        ready = db.val("SELECT COUNT(*) FROM c3_records WHERE kind=? AND stage='ready' AND deleted=0", [self.kind])
        if not ready:
            self.note(node["id"], "رکورد «آماده‌ی انتشار»ی نبود؛ انتشار ساخته نشد.", "warn")
            return "out"
        r = c3.build_release(self.kind, f"جریان کار «{self.wf.get('n')}»", "workflow", f"اجرای {self.id}")
        self.ctx["release"] = {"kind": self.kind, "number": r["number"], "count": r["count"]}
        self.note(node["id"], f"انتشار r{r['number']} ساخته شد ({r['count']} رکورد؛ {len(r.get('added') or [])} تازه، {len(r.get('changed') or [])} تغییر).", "ok")
        return "out"

    def do_recompute(self, node, subj):
        from ..vehicle_specs import service as vsp
        vsp._bump()  # noqa: SLF001
        self.note(node["id"], "سازگاری‌ها از نو محاسبه می‌شوند (کش پاک شد).", "ok")
        return "out"

    def do_price(self, node, subj):
        self.note(node["id"], "قیمت پکیج‌ها هنگام خواندن از اجزا محاسبه می‌شود؛ گام جدایی لازم نیست.", "info")
        return "out"

    def do_hook(self, node, subj):
        import requests

        from ...engine.policy import guard_url
        url = (node.get("cfg") or {}).get("url")
        if not url:
            raise StepError("نشانی Webhook خالی است.")
        guard_url(url)
        payload = {"workflow": self.wf.get("id"), "name": self.wf.get("n"), "run": self.id, "kind": self.kind,
                   "record": subj, "ctx": {k: v for k, v in self.ctx.items() if k not in ("eval", "subjects")}, "ts": _now()}
        try:
            r = requests.post(url, json=payload, timeout=20)
            self.note(node["id"], f"Webhook ← HTTP {r.status_code}", "ok" if r.status_code < 400 else "warn", self.title_of(subj) if subj else "")
        except requests.RequestException as e:
            raise StepError(f"Webhook ناموفق: {e}") from e
        return "out"

    def do_human(self, node, subj):
        cfg = node.get("cfg") or {}
        title = self.title_of(subj) if subj is not None else self.wf.get("n")
        nxt = self.next(node["id"])
        db.ex("INSERT INTO wf_tasks(run_id, wf_id, node_id, next_node, subject, title, role, status, note, created_at) VALUES(?,?,?,?,?,?,?,?,?,?)",
              [self.id, self.wf.get("id"), node["id"], nxt or "", json.dumps(subj), title, cfg.get("role") or "بازبین", "open", "", _now()])
        self.note(node["id"], f"به صف «{cfg.get('role') or 'بازبین'}» رفت و منتظر تصمیم است.", "info", title if subj is not None else "")
        return "wait"

    # رکوردی ------------------------------------------------------------------
    def do_evaluate(self, node, subj):
        ev = evaluate(self.view(subj), self.fw(node))
        self.ctx.setdefault("eval", {})[str(subj)] = {"score": ev["score"], "blocked": ev["blocked"]}
        bad = [r["n"] for r in ev["results"] if not r["ok"]]
        self.note(node["id"], f"امتیاز {ev['score']}{'، خطای اجباری' if ev['blocked'] else ''}" + (f" — کم: {'، '.join(bad[:4])}" if bad else ""),
                  "warn" if ev["blocked"] else "ok", self.title_of(subj))
        return "out"

    def do_stage(self, node, subj):
        stage = (node.get("cfg") or {}).get("stage") or "review"
        title = self.title_of(subj)
        if self.kind in ("service", "package"):
            from ..catalog3 import service as c3
            dst = STAGE_UI2DOM.get(stage)
            if not dst:
                self.note(node["id"], "«منتشرشده» فقط با گام انتشار.", "warn", title)
                return "out"
            res = c3.set_stage(self.kind, [subj], dst, "workflow")
            if res.get("errors"):
                self.note(node["id"], res["errors"][0]["error"], "warn", title)
            else:
                self.note(node["id"], f"← {stage}", "ok", title)
        elif self.kind == "product":
            st = STAGE_UI2WB.get(stage, "review")
            s_, d = api("PUT", f"/api/wb/products/{subj}", {"status": st, "_note": "جریان کار"})
            if s_ >= 400:
                self.note(node["id"], f"تأیید نشد: {(d or {}).get('error')}", "warn", title)
            else:
                self.ctx["approved"] = int(self.ctx.get("approved") or 0) + (1 if st == "approved" else 0)
                self.note(node["id"], f"← {st}", "ok", title)
        else:
            self.note(node["id"], "مرحله برای خودروها معنا ندارد.", "info", title)
        return "out"

    def do_setfield(self, node, subj):
        cfg = node.get("cfg") or {}
        f, val = (cfg.get("field") or "").strip(), cfg.get("value")
        if not f:
            raise StepError("نام فیلد خالی است.")
        if self.kind in ("service", "package"):
            from ..catalog3 import service as c3
            if f == "title":
                c3.update(self.kind, subj, {"title": val}, "workflow", "جریان کار")
            else:
                c3.update(self.kind, subj, {"values": {f: val}}, "workflow", "جریان کار")
        elif self.kind == "product":
            call("PUT", f"/api/wb/products/{subj}", {"values": {f: val}, "_note": "جریان کار"} if f != "title" else {"title": val})
        self.note(node["id"], f"{f} = {str(val)[:60]}", "ok", self.title_of(subj))
        return "out"

    def _ai_ready(self) -> bool:
        return bool(db.q1("SELECT id FROM ai_providers LIMIT 1"))

    def do_ai_fill(self, node, subj):
        cfg = node.get("cfg") or {}
        title = self.title_of(subj)
        if not self._ai_ready():
            self.note(node["id"], "اتصال هوش مصنوعی تعریف نشده؛ این گام رد شد.", "warn", title)
            return "out"
        fields = [x.strip() for x in str(cfg.get("fields") or "").split(",") if x.strip()]
        mode = cfg.get("mode") or "fill"
        if self.kind == "product":
            cols = [{"key": k, "mode": "overwrite" if mode == "overwrite" else "fill"} for k in (fields or ["short_description", "long_description"])]
            r = call("POST", f"/api/wb/products/{subj}/ai", {"columns": cols})
            if not r.get("ok"):
                raise StepError(r.get("error") or "تولید ناموفق")
            self.note(node["id"], f"تولید شد: {'، '.join(r.get('generated') or []) or '—'}", "ok", title)
            return "out"
        from ... import ai, ai_studio
        if self.kind in ("service", "package"):
            from ..catalog3 import service as c3
            rec = c3.get(self.kind, subj)
            vals = rec.get("values") or {}
            keys = fields or (["short_description", "long_description"] if self.kind == "service" else ["short", "description"])
            upd = {}
            for k in keys:
                if mode != "overwrite" and _strip(vals.get(k)):
                    continue
                ai.set_context(purpose="workflow_ai_fill", ref=f"{self.kind}:{subj}")
                out = ai_studio.assist("text", {"label": k, "page": "جریان کار", "context": {"title": rec["title"], "kind": self.kind},
                                                "current": vals.get(k) or "",
                                                "instruction": (cfg.get("prompt") or "یک متن دقیق و حرفه‌ای برای این فیلد بنویس.") +
                                                " مشخصه‌ی فنی، عدد یا استانداردی از خودت نساز. «کسب‌وکار» بنویس، نه «شعبه». نام یا قیمت فروشگاه دیگری نیاور."})
                if out.get("value"):
                    upd[k] = out["value"]
            if upd:
                c3.update(self.kind, subj, {"values": upd}, "workflow", "جریان کار: تکمیل با AI")
            self.note(node["id"], f"تولید شد: {'، '.join(upd) or 'چیزی خالی نبود'}", "ok", title)
            return "out"
        # خودرو: مقدار «پیشنهادی» تا تأیید کارشناس
        from ..vehicle_specs import service as vsp
        u = vsp.unit(subj)
        made = []
        for k in fields or ["fuel", "transmission"]:
            try:
                a = vsp.attribute(k)
            except ValueError:
                continue
            if vsp.value_of(u, k, include_proposed=True) not in (None, ""):
                continue
            ai.set_context(purpose="workflow_vehicle_attr", ref=f"vehicle:{subj}")
            out = ai_studio.assist("text", {"label": a["name"], "page": "جریان کار", "context": {"vehicle": u["title"], "options": a.get("options")},
                                            "instruction": f"مقدار «{a['name']}» برای خودروی «{u['title']}» را فقط اگر از منبع رسمی مطمئنی بنویس"
                                                           + (f"؛ فقط یکی از: {', '.join(a['options'])}" if a.get("options") else "")
                                                           + ". اگر مطمئن نیستی رشته‌ی خالی برگردان."})
            v = str(out.get("value") or "").strip()
            if v and (not a.get("options") or v in a["options"]):
                lv, eid = ("trim", u["trim_id"]) if u.get("trim_id") else ("model", u["model_id"])
                try:
                    vsp.set_values(lv, eid, {k: v}, "ai", "ai", "جریان کار", "low", "proposed")
                    made.append(k)
                except ValueError:
                    pass
        self.note(node["id"], f"{len(made)} پیشنهاد (در انتظار تأیید)", "ok", u["title"])
        return "out"

    def do_rembg(self, node, subj):
        if self.kind != "product":
            self.note(node["id"], "حذف پس‌زمینه فقط برای تصاویر محصولات بانک تمیز است.", "info", self.title_of(subj))
            return "out"
        p = call("GET", f"/api/wb/products/{subj}")
        if not p.get("images"):
            self.note(node["id"], "تصویری ندارد.", "warn", self.title_of(subj))
            return "out"
        call("POST", f"/api/wb/products/{subj}/images/reprocess", {"all": True, "redo_rembg": True, "image_id": p["images"][0]["id"]})
        self.note(node["id"], f"{len(p['images'])} تصویر پردازش شد.", "ok", self.title_of(subj))
        return "out"

    def do_gen_image(self, node, subj):
        cfg = node.get("cfg") or {}
        title = self.title_of(subj)
        if self.kind != "product":
            self.note(node["id"], "تولید تصویر خدمات و پکیج‌ها در استودیوی تصویر انجام می‌شود؛ رد شد.", "warn", title)
            return "out"
        if not db.q1("SELECT id FROM ai_providers WHERE image_mode<>'none' AND image_model<>'' LIMIT 1"):
            self.note(node["id"], "اتصال تولید تصویر تعریف نشده؛ رد شد.", "warn", title)
            return "out"
        n = max(1, min(4, int(cfg.get("count") or 1)))
        for _ in range(n):
            call("POST", f"/api/wb/products/{subj}/images/generate", {"prompt": cfg.get("prompt") or ""})
        self.note(node["id"], f"{n} تصویر تولید شد.", "ok", title)
        return "out"

    def do_compat_sug(self, node, subj):
        title = self.title_of(subj)
        if self.kind == "product":
            r = call("POST", f"/api/wb/products/{subj}/compat-suggest", {})
            sug = r.get("value") or r.get("suggestion")
            if sug and not (sug.get("all") and (node.get("cfg") or {}).get("skip_all") == "1"):
                call("PUT", f"/api/wb/products/{subj}", {"compat": sug, "_note": "جریان کار: پیشنهاد سازگاری"})
                self.note(node["id"], "سازگاری پیشنهادی ثبت شد.", "ok", title)
            else:
                self.note(node["id"], "پیشنهادی پیدا نشد.", "info", title)
            return "out"
        self.note(node["id"], "پیشنهاد سازگاری خدمات در ویرایشگر سازگاری است؛ رد شد.", "info", title)
        return "out"

    # کمکی ---------------------------------------------------------------------
    def _wait(self, path: str, until: tuple, node: dict, timeout_min: int) -> dict:
        end = time.time() + timeout_min * 60
        last = None
        while time.time() < end:
            self.check()
            d = call("GET", path)
            if d.get("status") in until:
                return d
            step = d.get("step") or d.get("status")
            if step != last:
                self.note(node["id"], f"… {step}", "info")
                last = step
            time.sleep(1.5)
        raise StepError(f"زمان گام «{NODE_INFO.get(node['type'])}» تمام شد.")


# ---------------------------------------------------------------------------
# مدیر اجراها
# ---------------------------------------------------------------------------

class Runner:
    def __init__(self):
        self.lock = threading.Lock()
        self.live: dict[int, Run] = {}
        self.sem = threading.BoundedSemaphore(3)

    def start(self, wid: str, trigger: str = "manual", params: dict | None = None, actor: str = "ui", user: dict | None = None,
              wait: bool = False) -> dict:
        wf = get_workflow(wid)
        params = dict(params or {})
        rid = db.ex("INSERT INTO wf_runs(wf_id, wf_name, kind, trigger, status, actor, user_id, params, ctx, log, stats, definition, started_at, updated_at) "
                    "VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
                    [wid, wf.get("n") or wid, wf.get("kind") or "service", trigger, "queued", actor, (user or {}).get("id") or "",
                     json.dumps(params, ensure_ascii=False), "{}", "[]", json.dumps({"total": 0, "ok": 0, "fail": 0, "waiting": 0}),
                     json.dumps(wf, ensure_ascii=False), _now(), _now()])
        th = threading.Thread(target=self._exec, args=(rid, None), daemon=True)
        th.start()
        if wait:
            th.join(timeout=float(params.get("wait_s") or 600))
        return get_run(rid)

    def resume(self, rid: int, node_id: str | None, subj) -> None:
        threading.Thread(target=self._exec, args=(rid, (node_id, subj)), daemon=True).start()

    def _exec(self, rid: int, resume=None):
        with self.sem:
            run = Run(rid)
            with self.lock:
                self.live[rid] = run
            db.update("wf_runs", rid, status="running", updated_at=_now())
            status, err = "done", ""
            try:
                if resume:
                    nid, subj = resume
                    joins: dict = {}
                    st = run.walk(nid, subj, joins) if nid else "done"
                    for jn, subs in joins.items():
                        run.ctx["joined"] = subs
                        run.walk(jn, None)
                    if st == "failed":
                        run.stats["fail"] += 1
                    elif st == "waiting":
                        run.stats["waiting"] += 1
                    else:
                        run.stats["ok"] += 1
                else:
                    run.note(None, f"شروع اجرای «{run.wf.get('n')}» ({run.row['trigger']})", "info")
                    st = run.walk(run.start_node(), None)
                    if st == "failed":
                        status = "failed"
                open_tasks = db.val("SELECT COUNT(*) FROM wf_tasks WHERE run_id=? AND status='open'", [rid]) or 0
                if status != "failed":
                    status = "waiting" if open_tasks else ("failed" if run.stats.get("fail") and not run.stats.get("ok") else "done")
                run.note(None, {"done": "اجرا تمام شد.", "waiting": f"اجرا منتظر {open_tasks} تصمیم بازبینی است.",
                                "failed": "اجرا با خطا تمام شد."}[status], "ok" if status == "done" else "warn")
            except Cancelled:
                status = "cancelled"
                run.note(None, "اجرا لغو شد.", "warn")
            except Exception as exc:  # noqa: BLE001
                status, err = "failed", f"{type(exc).__name__}: {exc}"
                traceback.print_exc()
                run.note(None, f"خطا: {err}", "error")
            finally:
                run.save(status=status, error=err[:500], finished_at=_now() if status != "waiting" else None)
                with self.lock:
                    self.live.pop(rid, None)
                db.log("system", None, f"جریان کار «{run.wf.get('n')}» (اجرای {rid}): {status}", level="success" if status == "done" else "warning")

    def cancel(self, rid: int) -> dict:
        r = get_run(rid)
        if r["status"] in ("done", "failed", "cancelled"):
            return r
        with self.lock:
            run = self.live.get(rid)
        if run:
            run.cancel.set()
            db.update("wf_runs", rid, status="cancelling", updated_at=_now())
        else:
            db.update("wf_runs", rid, status="cancelled", finished_at=_now(), updated_at=_now())
            db.ex("UPDATE wf_tasks SET status='cancelled' WHERE run_id=? AND status='open'", [rid])
        return get_run(rid)

    def recover(self):
        db.ex("UPDATE wf_runs SET status='failed', error='استودیو در میانه‌ی اجرا بسته شد.', finished_at=? WHERE status IN ('queued','running','cancelling')",
              [_now()])


RUNNER = Runner()


def get_run(rid: int, full: bool = True) -> dict:
    r = db.q1("SELECT * FROM wf_runs WHERE id=?", [rid])
    if not r:
        raise ValueError("اجرا پیدا نشد.")
    out = {k: r[k] for k in ("id", "wf_id", "wf_name", "kind", "trigger", "status", "actor", "user_id", "started_at", "finished_at", "error")}
    out["stats"] = db.jload(r["stats"], {}) or {}
    out["params"] = db.jload(r["params"], {}) or {}
    ctx = db.jload(r["ctx"], {}) or {}
    out["ctx"] = {k: v for k, v in ctx.items() if k not in ("eval", "subjects", "joined")}
    if full:
        out["log"] = db.jload(r["log"], []) or []
        out["tasks"] = [dict(t) for t in db.q("SELECT id, node_id, title, role, status, note, decided_by, decided_at FROM wf_tasks WHERE run_id=?", [rid])]
    return out


def list_runs(wid: str | None = None, active: bool = False, limit: int = 50) -> list[dict]:
    where, args = [], []
    if wid:
        where.append("wf_id=?")
        args.append(wid)
    if active:
        where.append("status IN ('queued','running','waiting','cancelling')")
    sql = "SELECT id FROM wf_runs" + (" WHERE " + " AND ".join(where) if where else "") + " ORDER BY id DESC LIMIT ?"
    return [get_run(r["id"], full=False) for r in db.q(sql, [*args, int(limit)])]


def tasks(status: str = "open", limit: int = 200) -> list[dict]:
    sql = "SELECT * FROM wf_tasks" + (" WHERE status=?" if status else "") + " ORDER BY id DESC LIMIT ?"
    return [dict(t) for t in db.q(sql, ([status] if status else []) + [int(limit)])]


def decide(tid: int, decision: str, note: str, user: dict | None) -> dict:
    t = db.q1("SELECT * FROM wf_tasks WHERE id=?", [tid])
    if not t:
        raise ValueError("وظیفه پیدا نشد.")
    if t["status"] != "open":
        raise ValueError("این وظیفه قبلاً تصمیم گرفته شده است.")
    if decision not in ("approve", "reject"):
        raise ValueError("تصمیم باید approve یا reject باشد.")
    db.update("wf_tasks", tid, status="approved" if decision == "approve" else "rejected", note=note or "", decided_by=(user or {}).get("name") or "",
              decided_at=_now())
    r = db.q1("SELECT * FROM wf_runs WHERE id=?", [t["run_id"]])
    log = db.jload(r["log"], []) or []
    log.append({"ts": int(time.time() * 1000), "node": t["node_id"], "n": "بازبینی انسانی", "rec": t["title"],
                "msg": f"{'تأیید' if decision == 'approve' else 'رد'} توسط {(user or {}).get('name', '')}" + (f": {note}" if note else ""),
                "level": "ok" if decision == "approve" else "warn"})
    stats = db.jload(r["stats"], {}) or {}
    stats["waiting"] = max(0, int(stats.get("waiting") or 0) - 1)
    if decision == "reject":
        stats["fail"] = int(stats.get("fail") or 0) + 1
    db.update("wf_runs", r["id"], log=json.dumps(log[-MAX_LOG:], ensure_ascii=False), stats=json.dumps(stats), updated_at=_now())
    if decision == "approve" and t["next_node"]:
        RUNNER.resume(r["id"], t["next_node"], json.loads(t["subject"] or "null"))
    else:
        left = db.val("SELECT COUNT(*) FROM wf_tasks WHERE run_id=? AND status='open'", [r["id"]]) or 0
        if not left and r["status"] == "waiting":
            db.update("wf_runs", r["id"], status="done", finished_at=_now())
    return dict(db.q1("SELECT * FROM wf_tasks WHERE id=?", [tid]))


# ---------------------------------------------------------------------------
# راه‌اندازها
# ---------------------------------------------------------------------------

def _cron_field(spec: str, val: int, lo: int, hi: int) -> bool:
    for part in spec.split(","):
        step = 1
        if "/" in part:
            part, s = part.split("/", 1)
            step = int(s)
        if part in ("*", ""):
            a, b = lo, hi
        elif "-" in part:
            a, b = map(int, part.split("-", 1))
        else:
            a = b = int(part)
        if a <= val <= b and (val - a) % step == 0:
            return True
    return False


def cron_match(expr: str, dt: datetime) -> bool:
    """cron پنج‌بخشی: دقیقه ساعت روز-ماه ماه روز-هفته (۰ = یکشنبه)."""
    f = (expr or "").split()
    if len(f) != 5:
        return False
    try:
        return (_cron_field(f[0], dt.minute, 0, 59) and _cron_field(f[1], dt.hour, 0, 23) and _cron_field(f[2], dt.day, 1, 31)
                and _cron_field(f[3], dt.month, 1, 12) and _cron_field(f[4], (dt.weekday() + 1) % 7, 0, 6))
    except ValueError:
        return False


def _triggered(trigger_type: str, kind: str | None = None) -> list[tuple[dict, dict]]:
    out = []
    for w in workflows():
        if not w.get("on"):
            continue
        if kind and w.get("kind") != kind:
            continue
        for n in w.get("nodes") or []:
            if n["type"] == trigger_type:
                out.append((w, n))
    return out


_seen = {"minute": None}


def tick(now: datetime | None = None) -> list[int]:
    """هر دقیقه: cron و ورود داده‌ی خام تازه. شناسه‌ی اجراهای شروع‌شده را برمی‌گرداند."""
    now = now or datetime.now()
    started = []
    key = now.strftime("%Y%m%d%H%M")
    if _seen["minute"] != key:
        _seen["minute"] = key
        for w, n in _triggered("trig_cron"):
            if cron_match((n.get("cfg") or {}).get("cron") or "", now):
                p = {"trigger_node": n["id"]}
                if (n.get("cfg") or {}).get("stage"):
                    p["stage"] = n["cfg"]["stage"]
                started.append(RUNNER.start(w["id"], "cron", p, "workflow")["id"])
    # بانک‌های داده‌ی خام تازه‌تمام‌شده ← جریان‌های محصول با «ورود داده‌ی خام»
    last_ds = int(state("seen_dataset", 0) or 0)
    rows = db.q("SELECT id FROM datasets WHERE status='completed' AND id>? ORDER BY id", [last_ds])
    if rows:
        set_state("seen_dataset", rows[-1]["id"])
        for r in rows:
            for w, n in _triggered("trig_import", "product"):
                started.append(RUNNER.start(w["id"], "import", {"trigger_node": n["id"], "dataset_id": r["id"]}, "workflow")["id"])
    last_raw = int(state("seen_c3raw", 0) or 0)
    try:
        raws = db.q("SELECT id, kind, record_id FROM c3_raw WHERE id>? ORDER BY id", [last_raw])
    except Exception:  # noqa: BLE001
        raws = []
    if raws:
        set_state("seen_c3raw", raws[-1]["id"])
        for kind in ("service", "package"):
            ids = sorted({r["record_id"] for r in raws if r["kind"] == kind and r["record_id"]})
            if ids:
                for w, n in _triggered("trig_import", kind):
                    started.append(RUNNER.start(w["id"], "import", {"trigger_node": n["id"], "record_ids": ids}, "workflow")["id"])
    return started


def on_record_saved(kind: str, rid: int, actor: str, fields: set) -> None:
    """شنونده‌ی catalog3: «ویرایش رکورد» و «تغییر مرحله». ذخیره‌های خود جریان کار دوباره راه‌انداز نمی‌شوند."""
    if actor in ("workflow", "system") or "release" in (fields or ()):
        return
    try:
        stage = (db.q1("SELECT stage FROM c3_records WHERE id=?", [rid]) or {}).get("stage")
        if fields - {"stage"}:
            for w, n in _triggered("trig_edit", kind):
                RUNNER.start(w["id"], "edit", {"trigger_node": n["id"], "record_ids": [rid]}, "workflow")
        if "stage" in fields:
            for w, n in _triggered("trig_stage", kind):
                want = STAGE_UI2DOM.get((n.get("cfg") or {}).get("stage") or "", (n.get("cfg") or {}).get("stage"))
                if not want or want == stage:
                    RUNNER.start(w["id"], "stage", {"trigger_node": n["id"], "record_ids": [rid]}, "workflow")
    except Exception:  # noqa: BLE001
        traceback.print_exc()


def _scheduler():
    while True:
        try:
            tick()
        except Exception:  # noqa: BLE001
            traceback.print_exc()
        time.sleep(20)


def install(app=None) -> None:
    if app is not None:
        APP["app"] = app
    if getattr(install, "_done", False):
        return
    install._done = True
    RUNNER.recover()
    try:
        from ..catalog3 import service as c3
        if on_record_saved not in c3.LISTENERS:
            c3.LISTENERS.append(on_record_saved)
    except Exception:  # noqa: BLE001
        pass
    # از این لحظه به بعد: بانک‌ها و ورودهای قدیمی‌تر جریان‌ها را راه نمی‌اندازند
    if state("seen_dataset") is None:
        set_state("seen_dataset", db.val("SELECT COALESCE(MAX(id),0) FROM datasets") or 0)
    if state("seen_c3raw") is None:
        try:
            set_state("seen_c3raw", db.val("SELECT COALESCE(MAX(id),0) FROM c3_raw") or 0)
        except Exception:  # noqa: BLE001
            pass
    threading.Thread(target=_scheduler, daemon=True, name="wf-scheduler").start()
