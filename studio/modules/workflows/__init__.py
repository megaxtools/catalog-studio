"""ماژول «جریان کار» (نسخه‌ی ۳.۴): اجرای خودکار جریان‌های طراحی‌شده در رابط روی داده‌ی واقعی — از استخراج محصول و ساخت بانک
داده‌ی خام و تمیز تا هوش مصنوعی، ارزیابی، بازبینی انسانی و انتشار کاتالوگ — با راه‌اندازهای دستی، زمان‌بندی، ورود داده، ویرایش، تغییر
مرحله و Webhook. جزئیات در engine.py و docs/engineering/15-workflows.md."""
from __future__ import annotations

from starlette.concurrency import run_in_threadpool
from starlette.responses import JSONResponse

from ...web import actor_of, route
from .. import Module
from . import engine

MIGRATIONS = [(1, """
CREATE TABLE IF NOT EXISTS wf_runs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    wf_id TEXT NOT NULL,
    wf_name TEXT NOT NULL DEFAULT '',
    kind TEXT NOT NULL DEFAULT '',
    trigger TEXT NOT NULL DEFAULT 'manual',
    status TEXT NOT NULL DEFAULT 'queued',
    actor TEXT NOT NULL DEFAULT '',
    user_id TEXT NOT NULL DEFAULT '',
    params TEXT NOT NULL DEFAULT '{}',
    ctx TEXT NOT NULL DEFAULT '{}',
    log TEXT NOT NULL DEFAULT '[]',
    stats TEXT NOT NULL DEFAULT '{}',
    definition TEXT NOT NULL DEFAULT '{}',
    error TEXT NOT NULL DEFAULT '',
    started_at TEXT NOT NULL,
    finished_at TEXT,
    updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_wf_runs_wf ON wf_runs(wf_id, id);
CREATE TABLE IF NOT EXISTS wf_tasks (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    run_id INTEGER NOT NULL,
    wf_id TEXT NOT NULL,
    node_id TEXT NOT NULL,
    next_node TEXT NOT NULL DEFAULT '',
    subject TEXT NOT NULL DEFAULT 'null',
    title TEXT NOT NULL DEFAULT '',
    role TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'open',
    note TEXT NOT NULL DEFAULT '',
    decided_by TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL,
    decided_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_wf_tasks_status ON wf_tasks(status, id)
"""), (2, """
CREATE TABLE IF NOT EXISTS wf_state (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
)
""")]

MODULE = Module(
    id="workflows", name="جریان کار", version="3.4.0", requires=("ui3",),
    description="اجرای خودکار جریان‌های کار روی داده‌ی واقعی: استخراج، بانک داده، AI، ارزیابی، بازبینی انسانی و انتشار.",
    migrations=MIGRATIONS, init=lambda: engine.install(), tables=["wf_runs", "wf_tasks", "wf_state"],
)
M = "workflows"


def _user(request):
    from ..ui3 import current_user
    return current_user(request)


def _wf_out(w: dict, with_hook: bool) -> dict:
    last = engine.list_runs(w["id"], limit=1)
    out = {**w, "last_run": last[0] if last else None,
           "runs": engine.db.val("SELECT COUNT(*) FROM wf_runs WHERE wf_id=?", [w["id"]]) or 0}
    if with_hook:
        out["hook_path"] = f"/api/v3/workflows/{w['id']}/hook?token={engine.hook_token(w['id'])}"
    return out


@route("/api/v3/workflows", methods=("GET", "POST"), module=M)
async def wf_list(request, body):
    """جریان‌ها (آغازین + ساخته‌شده) با آخرین اجرا. POST: ساخت یا ویرایش تعریف {id?, n, kind, on, desc, nodes, edges}."""
    if request.method == "POST":
        return engine.save_workflow(body, _user(request))
    return [_wf_out(w, True) for w in engine.workflows()]


@route("/api/v3/workflows/node-types", module=M)
async def wf_node_types(request, body):
    return {"nodes": engine.NODE_INFO, "batch": sorted(engine.JOIN_NODES), "record": sorted(engine.RECORD_NODES),
            "vars": ["score", "blocked", "images", "compat", "price", "short_len", "long_len", "has_cat", "count", "items", "approved", "total", "failed"]}


@route("/api/v3/workflows/runs", module=M)
async def wf_runs(request, body):
    qp = request.query_params
    return engine.list_runs(qp.get("wf") or None, qp.get("active") == "1", int(qp.get("limit") or 50))


@route("/api/v3/workflows/runs/{rid:int}", module=M)
async def wf_run(request, body):
    return engine.get_run(request.path_params["rid"])


@route("/api/v3/workflows/runs/{rid:int}/cancel", methods=("POST",), module=M)
async def wf_cancel(request, body):
    return engine.RUNNER.cancel(request.path_params["rid"])


@route("/api/v3/workflows/tasks", module=M)
async def wf_tasks(request, body):
    """صف بازبینی جریان‌ها (گام «بازبینی انسانی»)."""
    return engine.tasks(request.query_params.get("status", "open"))


@route("/api/v3/workflows/tasks/{tid:int}", methods=("POST",), module=M)
async def wf_task_decide(request, body):
    """تصمیم بازبینی: {decision: approve|reject, note}. تأیید، مسیر همان رکورد را از گام بعد ادامه می‌دهد."""
    return engine.decide(request.path_params["tid"], body.get("decision") or "", body.get("note") or "", _user(request))


@route("/api/v3/workflows/{wid:str}/run", methods=("POST",), module=M)
async def wf_run_start(request, body):
    """اجرای جریان. پارامترها: record_ids، stage، limit؛ برای محصولات url، source_id، dataset_id، bank_id. wait=true تا پایان صبر می‌کند."""
    params = {k: v for k, v in body.items() if k != "wait"}
    return await run_in_threadpool(engine.RUNNER.start, request.path_params["wid"], "manual", params, actor_of(request), _user(request),
                                   bool(body.get("wait")))


@route("/api/v3/workflows/{wid:str}/hook", methods=("POST",), module=M)
async def wf_hook(request, body):
    """Webhook ورودی (بدون ورود، با توکن هر جریان). بدنه به‌عنوان پارامتر اجرا می‌رسد."""
    import hmac
    wid = request.path_params["wid"]
    tok = request.query_params.get("token") or request.headers.get("x-hook-token") or ""
    if not hmac.compare_digest(tok, engine.hook_token(wid)):
        return JSONResponse({"error": "توکن Webhook نادرست است."}, status_code=401)
    w = engine.get_workflow(wid)
    if not w.get("on"):
        return JSONResponse({"error": "این جریان خاموش است."}, status_code=409)
    node = next((n for n in w.get("nodes") or [] if n["type"] == "trig_hook"), None)
    params = {k: v for k, v in (body or {}).items() if k in ("record_ids", "stage", "limit", "url", "source_id", "dataset_id", "bank_id")}
    if node:
        params["trigger_node"] = node["id"]
    return engine.RUNNER.start(wid, "hook", params, "api")
