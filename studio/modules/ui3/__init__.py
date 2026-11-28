"""ماژول «رابط نسخه‌ی ۳»: همان رابط پروتوتایپ ۳.۲ (مرجع قطعی رابط کاربری) که روی سرور اجرا می‌شود؛ ورود، ذخیره‌ی مشترک
وضعیت برای همه‌ی کاربران و داده‌ی مرجع. رابط نسخه‌ی پیشین در `/legacy` می‌ماند."""
from __future__ import annotations

import json

from starlette.responses import FileResponse, JSONResponse, Response

from ...web import actor_of, route
from .. import Module
from . import service

MIGRATIONS = [(1, """
CREATE TABLE IF NOT EXISTS u3_kv (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL,
    seq INTEGER NOT NULL,
    updated_by TEXT NOT NULL DEFAULT '',
    actor TEXT NOT NULL DEFAULT '',
    updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_u3_kv_seq ON u3_kv(seq);
CREATE TABLE IF NOT EXISTS u3_passwords (
    user_id TEXT PRIMARY KEY,
    hash TEXT NOT NULL,
    must_change INTEGER NOT NULL DEFAULT 0,
    updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS u3_sessions (
    token TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    created_at TEXT NOT NULL,
    expires_at REAL NOT NULL
)
"""), (2, """
CREATE TABLE IF NOT EXISTS u3_map (
    kind TEXT NOT NULL,
    ui_id TEXT NOT NULL,
    domain_id INTEGER NOT NULL,
    PRIMARY KEY (kind, ui_id)
)
""")]

def _init() -> None:
    from . import bridge
    service.ensure_admin()
    bridge.install()


MODULE = Module(
    id="ui3", name="رابط نسخه‌ی ۳", version="3.2.0", requires=("catalog3",),
    description="رابط کاربری نسخه‌ی ۳ (مطابق پروتوتایپ ۳.۲) با ورود، نقش‌ها و ذخیره‌ی مشترک روی سرور.",
    migrations=MIGRATIONS, init=_init, tables=["u3_kv", "u3_passwords", "u3_sessions", "u3_map"],
)
M = "ui3"


def current_user(request) -> dict | None:
    return service.session_user(request.cookies.get(service.COOKIE))


def _need(request) -> dict:
    u = current_user(request)
    if not u:
        raise PermissionError("ابتدا وارد شوید.")
    return u


@route("/v3/data.js", module=M)
async def u3_data(request, body):
    from starlette.concurrency import run_in_threadpool
    p = await run_in_threadpool(service.data_js)
    return FileResponse(p, media_type="application/javascript", headers={"Cache-Control": "no-cache"})


@route("/v3/boot.js", module=M)
async def u3_boot(request, body):
    """اسکریپت هم‌زمان پیش از برنامه: کاربر جاری و وضعیت ذخیره‌شده (تا Store.load هم‌زمان کار کند)."""
    u = current_user(request)
    boot = {"auth": bool(u), "me": u, "version": __import__("studio.config", fromlist=["VERSION"]).VERSION}
    if u:
        boot.update(service.snapshot(u["id"]))
        boot["sys"] = service.system_info()
    return Response("window.BOOT=" + json.dumps(boot, ensure_ascii=False) + ";", media_type="application/javascript",
                    headers={"Cache-Control": "no-store"})


@route("/api/v3/ui/ops", methods=("POST",), module=M)
async def u3_ops(request, body):
    u = _need(request)
    return service.apply_ops(body.get("ops") or [], actor_of(request), u)


@route("/api/v3/ui/changes", module=M)
async def u3_changes(request, body):
    u = _need(request)
    return service.changes(int(request.query_params.get("since") or 0), u["id"])


@route("/api/v3/ui/kv", module=M)
async def u3_kv(request, body):
    u = _need(request)
    return service.snapshot(u["id"])


@route("/api/v3/auth/login", methods=("POST",), module=M)
async def u3_login(request, body):
    try:
        token, u = service.login(body.get("un") or "", body.get("pw") or "")
    except PermissionError as exc:
        return JSONResponse({"error": str(exc)}, status_code=401)
    res = JSONResponse({"ok": True, "me": u})
    res.set_cookie(service.COOKIE, token, httponly=True, samesite="lax", max_age=service.SESSION_HOURS * 3600)
    return res


@route("/api/v3/auth/logout", methods=("POST",), module=M)
async def u3_logout(request, body):
    service.logout(request.cookies.get(service.COOKIE))
    res = JSONResponse({"ok": True})
    res.delete_cookie(service.COOKIE)
    return res


@route("/api/v3/auth/me", module=M)
async def u3_me(request, body):
    return {"me": current_user(request)}


@route("/api/v3/auth/password", methods=("POST",), module=M)
async def u3_password(request, body):
    u = _need(request)
    return service.set_password(body.get("user_id") or u["id"], body.get("pw") or "", u)


@route("/api/v3/auth/users", module=M)
async def u3_users(request, body):
    _need(request)
    st = service.password_status()
    return [{**x, "has_password": st.get(x["id"], False)} for x in service.users()]


@route("/api/v3/ui/release", methods=("POST",), module=M)
async def u3_release(request, body):
    """انتشار گروهی از رابط: انتشار واقعی کاتالوگ ۳ برای خدمات و پکیج‌های انتخاب‌شده."""
    from starlette.concurrency import run_in_threadpool
    from . import bridge
    u = _need(request)
    return await run_in_threadpool(bridge.release, body.get("ids") or [], body.get("title") or "", actor_of(request), u)


@route("/api/v3/ui/backup-file", module=M)
async def u3_backup_file(request, body):
    from pathlib import Path

    from ...config import BACKUP_DIR
    _need(request)
    p = BACKUP_DIR / Path(request.query_params.get("name") or "").name
    if not p.exists() or p.suffix != ".zip":
        raise ValueError("فایل پشتیبان پیدا نشد.")
    return FileResponse(p, filename=p.name)


AI_INSTR = {
    "generate": "از روی اطلاعات رکورد یک مقدار مناسب و حرفه‌ای برای این فیلد بنویس.",
    "rewrite": "متن را با لحن مگا کارز (روشن، محترمانه، بدون اغراق) بازنویسی کن.",
    "seo": "متن را برای موتورهای جست‌وجو بهینه کن، بدون پرکردن کلیدواژه.",
    "shorter": "متن را کوتاه‌تر کن و نکته‌های اصلی را نگه دار.",
    "longer": "متن را کامل‌تر کن، فقط با اطلاعاتی که در زمینه آمده است.",
    "fix": "فقط نگارش را اصلاح کن: «ی» و «ک» فارسی، نیم‌فاصله، نشانه‌گذاری.",
    "translate": "معادل انگلیسی کوتاه یا اسلاگ انگلیسی بنویس.",
}


@route("/api/v3/ui/ai", methods=("POST",), module=M)
async def u3_ai(request, body):
    """دستیار فیلد رابط با اتصال واقعی هوش مصنوعی. بدون اتصال، خطای روشن برمی‌گردد."""
    from starlette.concurrency import run_in_threadpool

    from ... import ai, ai_studio
    _need(request)
    act = body.get("action") or "generate"
    ctx = body.get("ctx") or {}
    instr = body.get("instruction") or AI_INSTR.get(act, AI_INSTR["generate"])
    instr += " مشخصه‌ی فنی، عدد یا استانداردی از خودت نساز. همیشه «کسب‌وکار» بنویس، نه «شعبه». نام یا قیمت فروشگاه دیگری را نیاور."
    payload = {"label": ctx.get("label") or ctx.get("field") or "متن", "page": "استودیوی نسخه‌ی ۳", "context": ctx,
               "current": body.get("value") or "", "instruction": instr, "format": "slug" if (act == "translate" and ctx.get("field") == "slug") else "text"}

    def work():
        ai.set_context(purpose="v3_field", ref=str(ctx.get("id") or ctx.get("field") or ""))
        try:
            return {"ok": True, **ai_studio.assist("text", payload)}
        except Exception as exc:  # noqa: BLE001
            return {"ok": False, "error": str(exc)}
    return await run_in_threadpool(work)
