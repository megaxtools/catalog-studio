"""ماژول «بسته‌ی داده‌ی واقعی»: جایگزینی دسته‌ها، برندها، خدمات، پکیج‌ها و محصولات با فایل‌های پنل (`studio/datapack/`).

- `GET /api/v3/datapack` — محتوای بسته در برابر داده‌ی فعلی، و آخرین اعمال.
- `POST /api/v3/datapack/apply` — `{parts?: [...]}`؛ پیش از هر چیز پشتیبان کامل ساخته می‌شود. فقط با «دسترسی کامل» به تنظیمات.
- `GET /api/v3/datapack/file/{path}` — تصاویر محصولات بسته (سطح «مشاهده‌ی محصولات»).
- خط فرمان: `python -m studio datapack status|apply|build`.
"""
from __future__ import annotations

from starlette.concurrency import run_in_threadpool
from starlette.responses import FileResponse, Response

from .. import Module
from ...web import actor_of, route
from . import service

MIGRATIONS = [(1, """
CREATE TABLE IF NOT EXISTS dp_state (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
)
""")]

MODULE = Module(
    id="datapack", name="بسته‌ی داده‌ی واقعی", version="3.6.0", requires=("catalog3", "taxonomy"),
    description="دسته‌ها، برندها، خدمات، پکیج‌ها و محصولات واقعی از فایل‌های پنل؛ جایگزینی کامل داده‌ی قبلی این بخش‌ها با پشتیبان خودکار.",
    migrations=MIGRATIONS, init=service.seed, tables=["dp_state"],
    health=lambda: (True, f"{service.status()['pack']['services']} خدمت، {service.status()['pack']['packages']} پکیج، "
                          f"{service.status()['pack']['products']} محصول در بسته"),
)
M = "datapack"


def _user(request):
    from ..ui3 import current_user
    return current_user(request)


@route("/api/v3/datapack", module=M)
async def dp_status(request, body):
    return await run_in_threadpool(service.status)


@route("/api/v3/datapack/apply", methods=("POST",), module=M)
async def dp_apply(request, body):
    from ..ui3 import service as ui
    u = _user(request)
    if u and not ui.can(u, "settings", "full"):
        raise PermissionError("جایگزینی داده‌ها «دسترسی کامل» به تنظیمات می‌خواهد.")
    return await run_in_threadpool(service.apply, body.get("parts") or None, actor_of(request), body.get("backup", True) is not False)


@route("/api/v3/datapack/file/{path:path}", module=M)
async def dp_file(request, body):
    from ..ui3 import service as ui
    u = _user(request)
    if u and not ui.can(u, "products", "view"):
        raise PermissionError("نقش شما دسترسی «مشاهده»ی محصولات را ندارد.")
    f = service.file_path(request.path_params["path"])
    if not f:
        return Response(status_code=404)
    return FileResponse(f, headers={"Cache-Control": "private, max-age=3600"})
