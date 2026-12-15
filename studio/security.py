"""لایه‌ی امنیتی استودیو (نسخه‌ی ۳.۳): احراز هویت، سطح دسترسی نقش، CSRF، محدودیت نرخ، اندازه‌ی درخواست و سرآیندهای امنیتی.

ترتیب بررسی هر درخواست HTTP:

1. اندازه‌ی بدنه (`MAX_BODY_MB`) و محدودیت نرخ هر IP (`RATE_LIMIT_PER_MIN`).
2. شناسایی کاربر: توکن داخلی (MCP درون‌برنامه) ← کلید API (`Authorization: Bearer mcs_…`) ← توکن قدیمی MCP ← کوکی نشست.
3. مسیرهای عمومی (ورود، فایل‌های رابط، سلامت) بدون ورود باز هستند.
4. در حالت `local`/`dev` درخواست بی‌کاربر از همین رایانه (رابط پیشین، MCP محلی، آزمون‌ها) مثل قبل پذیرفته می‌شود؛
   در حالت `server` هر درخواست دیگری ورود لازم دارد.
5. CSRF: نوشتن با کوکی فقط با سرآیند `X-Studio-Client` (که مرورگر بین‌سایتی بدون اجازه نمی‌فرستد) و Origin هم‌میزبان.
6. سطح دسترسی: بخش مسیر (`access.section_for_path`) و سطح لازم (`access.need_for`) با نقش کاربر سنجیده می‌شود.
"""
from __future__ import annotations

import hashlib
import hmac
import json
import secrets
import time
from collections import defaultdict, deque

from . import config

INTERNAL_TOKEN = secrets.token_urlsafe(32)   # فقط برای فراخوانی‌های درون‌برنامه (سرور MCP روی /mcp)
SYSTEM_USER = {"id": "system", "name": "سیستم", "un": "system", "role": "admin", "on": True, "internal": True}
SAFE = {"GET", "HEAD", "OPTIONS"}
LOCAL_IPS = {"127.0.0.1", "::1", "localhost", "testclient"}

_hits: dict[str, deque] = defaultdict(deque)


def _headers(scope) -> dict:
    return {k.decode("latin-1").lower(): v.decode("latin-1") for k, v in scope.get("headers") or []}


def client_ip(scope, h: dict | None = None) -> str:
    h = h if h is not None else _headers(scope)
    if config.TRUST_PROXY and h.get("x-forwarded-for"):
        return h["x-forwarded-for"].split(",")[0].strip()
    if config.TRUST_PROXY and h.get("x-real-ip"):
        return h["x-real-ip"].strip()
    return (scope.get("client") or ("",))[0] or ""


def is_https(scope, h: dict | None = None) -> bool:
    h = h if h is not None else _headers(scope)
    if config.TRUST_PROXY and h.get("x-forwarded-proto"):
        return h["x-forwarded-proto"].split(",")[0].strip() == "https"
    return scope.get("scheme") == "https"


def secure_cookie(request) -> bool:
    if config.SECURE_COOKIES in ("1", "0"):
        return config.SECURE_COOKIES == "1"
    return config.SERVER and is_https(request.scope)


def _rate_ok(ip: str, path: str) -> bool:
    if config.RATE_LIMIT_PER_MIN <= 0 or path.startswith(("/v3/assets/", "/v3/js/", "/static/")):
        return True
    now = time.time()
    q = _hits[ip]
    while q and q[0] < now - 60:
        q.popleft()
    if len(q) >= config.RATE_LIMIT_PER_MIN:
        return False
    q.append(now)
    if len(_hits) > 50_000:  # جلوگیری از رشد بی‌پایان حافظه
        _hits.clear()
    return True


def hash_token(tok: str) -> str:
    return hashlib.sha256(tok.encode("utf-8")).hexdigest()


def principal(scope, h: dict) -> tuple[dict | None, str]:
    """(کاربر، روش ورود) یا (None, "")."""
    from .modules.ui3 import service as ui
    auth = h.get("authorization", "")
    bearer = auth[7:].strip() if auth.lower().startswith("bearer ") else (h.get("x-api-key") or "").strip()
    if h.get("x-studio-internal") and hmac.compare_digest(h["x-studio-internal"], INTERNAL_TOKEN):
        return SYSTEM_USER, "internal"
    if bearer:
        u = ui.token_user(bearer)
        if u:
            return u, "token"
        from . import db
        legacy = (db.get_settings().get("mcp_token") or "").strip()
        if legacy and hmac.compare_digest(bearer, legacy):
            return {**SYSTEM_USER, "id": "mcp", "name": "ایجنت MCP", "internal": False}, "token"
        return None, "bad-token"
    cookie = ""
    for part in h.get("cookie", "").split(";"):
        k, _, v = part.strip().partition("=")
        if k == ui.COOKIE:
            cookie = v
    if cookie:
        u = ui.session_user(cookie)
        if u:
            return u, "cookie"
    return None, ""


class SecurityMiddleware:
    def __init__(self, app):
        self.app = app

    async def __call__(self, scope, receive, send):
        if scope["type"] != "http":
            return await self.app(scope, receive, send)
        from .modules.ui3 import access
        path, method = scope["path"], scope["method"].upper()
        h = _headers(scope)
        ip = client_ip(scope, h)
        strict = path == "/" or path.startswith("/v3")

        async def send_h(msg):
            if msg["type"] == "http.response.start":
                hdrs = list(msg.get("headers") or [])
                extra = {
                    b"x-content-type-options": b"nosniff",
                    b"x-frame-options": b"DENY",
                    b"referrer-policy": b"same-origin",
                    b"permissions-policy": b"camera=(), microphone=(), geolocation=(), payment=()",
                    b"cross-origin-opener-policy": b"same-origin",
                    b"content-security-policy": (
                        b"default-src 'self'; img-src 'self' data: blob: https:; media-src 'self' blob: https:; font-src 'self' data:; "
                        b"style-src 'self' 'unsafe-inline'; connect-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'; "
                        b"object-src 'none'; script-src 'self'" + (b"" if strict else b" 'unsafe-inline'")),
                }
                if config.SERVER and is_https(scope, h):
                    extra[b"strict-transport-security"] = b"max-age=31536000; includeSubDomains"
                have = {k.lower() for k, _ in hdrs}
                hdrs += [(k, v) for k, v in extra.items() if k not in have]
                msg = {**msg, "headers": hdrs}
            await send(msg)

        async def deny(status: int, msg: str, extra_headers=None):
            body = json.dumps({"error": msg}, ensure_ascii=False).encode("utf-8")
            if status == 401 and not path.startswith(("/api", "/mcp")) and method == "GET":
                await send_h({"type": "http.response.start", "status": 303, "headers": [(b"location", b"/")]})
                await send_h({"type": "http.response.body", "body": b""})
                return
            await send_h({"type": "http.response.start", "status": status,
                          "headers": [(b"content-type", b"application/json; charset=utf-8"), *(extra_headers or [])]})
            await send_h({"type": "http.response.body", "body": body})

        try:
            size = int(h.get("content-length") or 0)
        except ValueError:
            size = 0
        if size > config.MAX_BODY_MB * 1024 * 1024:
            return await deny(413, "حجم درخواست بیش از حد مجاز است.")
        if not _rate_ok(ip, path):
            return await deny(429, "درخواست‌ها بیش از حد مجاز است؛ یک دقیقه بعد دوباره تلاش کنید.", [(b"retry-after", b"60")])

        # کارهای مخصوص رایانه‌ی محلی روی سرور بسته‌اند
        if config.SERVER and (path == "/api/open-folder" or (path == "/api/file" and b"any=1" in scope.get("query_string", b""))):
            return await deny(403, "این کار روی سرور مجاز نیست.")

        user, how = principal(scope, h)
        if how == "bad-token":
            return await deny(401, "کلید API نادرست یا باطل است.", [(b"www-authenticate", b"Bearer")])
        scope.setdefault("state", {})
        scope["state"]["user"] = user
        scope["state"]["auth"] = how

        if access.PUBLIC_PATHS.search(path):
            return await self.app(scope, receive, send_h)

        if not user:
            local = ip in LOCAL_IPS or ip.startswith("127.")
            if not config.SERVER and local:
                return await self.app(scope, receive, send_h)   # رفتار نسخه‌های پیشین روی رایانه‌ی خود کاربر
            if path.startswith("/mcp") and not config.SERVER:
                return await self.app(scope, receive, send_h)   # خود /mcp توکن یا میزبان محلی را بررسی می‌کند
            return await deny(401, "ابتدا وارد شوید.")

        # CSRF برای درخواست‌های نوشتنی با کوکی
        if how == "cookie" and method not in SAFE:
            origin = h.get("origin", "")
            host = h.get("host", "")
            if not h.get("x-studio-client"):
                return await deny(403, "درخواست بدون سرآیند استودیو پذیرفته نمی‌شود (CSRF).")
            if origin and origin.split("://", 1)[-1].rstrip("/") != host and not (config.PUBLIC_URL and origin == config.PUBLIC_URL):
                return await deny(403, "Origin نامعتبر است (CSRF).")

        if user.get("internal") or user.get("role") == "admin":
            return await self.app(scope, receive, send_h)
        # مسیرهایی که خودشان سطح کلید یا مالک را بررسی می‌کنند
        if path.startswith(("/api/v3/ui/ops", "/api/v3/ui/changes", "/api/v3/ui/kv", "/v3/data.js", "/api/v3/auth/password",
                            "/api/v3/auth/my-tokens", "/mcp", "/api/v3/io/", "/api/v3/pipe/")):
            return await self.app(scope, receive, send_h)
        role = access_role(user)
        if path in ("/legacy", "/legacy/"):
            sec, need = "legacy", "view"
        elif path.startswith("/api"):
            sec, need = access.section_for_path(path), access.need_for(method, path)
        else:
            return await self.app(scope, receive, send_h)
        if not access.allows(role, sec, need):
            name = dict((s[0], s[1]) for s in access.SECTIONS).get(sec, sec)
            return await deny(403, f"نقش شما برای «{name}» دسترسی «{access.LEVEL_LABELS[need]}» ندارد.")
        return await self.app(scope, receive, send_h)


def access_role(user: dict | None) -> dict | None:
    from .modules.ui3 import service as ui
    if not user:
        return None
    if user.get("internal"):
        return {"id": "admin", "lock": True}
    return ui.roles().get(user.get("role"))


def request_user(request) -> dict | None:
    return (request.scope.get("state") or {}).get("user")
