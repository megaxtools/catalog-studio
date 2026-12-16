"""ماژول «کاتالوگ خدمات و پکیج‌ها (نسخه‌ی ۳)»: سه لایه‌ی خام، کارگاه و نسخه‌ی کاتالوگ؛ سازگاری، لایه‌ی قیمت با قیمت استانی،
خروجی تکی و گروهی، انتشار نسخه‌دار، پرونده‌ی خودرو. مسیر کار محصولات (نسخه‌ی پیشین) دست نمی‌خورد."""
from __future__ import annotations

import json

from starlette.concurrency import run_in_threadpool
from starlette.responses import FileResponse, Response

from ...web import actor_of, route
from .. import Module
from . import service

MIGRATIONS = [(1, """
CREATE TABLE IF NOT EXISTS c3_records (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    kind TEXT NOT NULL,
    slug TEXT NOT NULL,
    title TEXT NOT NULL,
    category_id INTEGER,
    group_id INTEGER,
    stage TEXT NOT NULL DEFAULT 'editing',
    origin TEXT NOT NULL DEFAULT 'manual',
    origin_ref TEXT NOT NULL DEFAULT '',
    values_json TEXT NOT NULL DEFAULT '{}',
    compat_json TEXT NOT NULL DEFAULT '{}',
    price_json TEXT NOT NULL DEFAULT '{}',
    components_json TEXT NOT NULL DEFAULT '{}',
    images_json TEXT NOT NULL DEFAULT '[]',
    rev INTEGER NOT NULL DEFAULT 1,
    deleted INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_c3_records_kind ON c3_records(kind, stage);
CREATE INDEX IF NOT EXISTS idx_c3_records_slug ON c3_records(kind, slug);
CREATE TABLE IF NOT EXISTS c3_raw (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    kind TEXT NOT NULL,
    record_id INTEGER,
    source TEXT NOT NULL DEFAULT '',
    source_ref TEXT NOT NULL DEFAULT '',
    url TEXT NOT NULL DEFAULT '',
    data TEXT NOT NULL DEFAULT '{}',
    created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS c3_releases (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    kind TEXT NOT NULL,
    number INTEGER NOT NULL,
    title TEXT NOT NULL DEFAULT '',
    note TEXT NOT NULL DEFAULT '',
    stats TEXT NOT NULL DEFAULT '{}',
    diff TEXT NOT NULL DEFAULT '{}',
    actor TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL,
    UNIQUE (kind, number)
);
CREATE TABLE IF NOT EXISTS c3_release_items (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    release_id INTEGER NOT NULL,
    record_id INTEGER NOT NULL,
    slug TEXT NOT NULL,
    rev INTEGER NOT NULL DEFAULT 1,
    data TEXT NOT NULL DEFAULT '{}'
);
CREATE INDEX IF NOT EXISTS idx_c3_ritems ON c3_release_items(record_id, release_id);
CREATE TABLE IF NOT EXISTS c3_extra (
    record_id INTEGER PRIMARY KEY,
    data TEXT NOT NULL DEFAULT '{}'
)
""")]


def _health():
    from ... import db
    n = {r["kind"]: r["n"] for r in db.q("SELECT kind, COUNT(*) n FROM c3_records WHERE deleted=0 GROUP BY kind")}
    return (True, f"{n.get('service', 0)} خدمت، {n.get('package', 0)} پکیج")


MODULE = Module(
    id="catalog3", name="کاتالوگ خدمات و پکیج‌ها (نسخه‌ی ۳)", version="3.2.0", requires=("vehicle_specs", "taxonomy"),
    description="خدمات و پکیج‌ها حول محور خودرو: داده‌ی خام، کارگاه ویرایش و نسخه‌ی کاتالوگ؛ سازگاری، قیمت (با قیمت استانی)، خروجی و انتشار.",
    migrations=MIGRATIONS, init=service.seed, health=_health,
    tables=["c3_records", "c3_raw", "c3_releases", "c3_release_items", "c3_extra"],
)
M = "catalog3"


def _ids(v):
    return [int(x) for x in str(v).split(",") if x.strip()] if v else None


@route("/api/v3/catalog/meta", module=M)
async def c3_meta(request, body):
    return {"kinds": service.KINDS, "stages": [{"key": k, "label": n} for k, n in service.STAGES], "origins": service.ORIGINS,
            "price_models": [{"key": k, "label": n, "fields": f} for k, n, f in service.PRICE_MODELS], "price_roles": service.PRICE_ROLES,
            "provinces": [{"slug": s, "name": n} for s, n in service.PROVINCES]}


@route("/api/v3/catalog/import-r1", methods=("POST",), module=M)
async def c3_import_r1(request, body):
    import base64

    def load(key):
        if not body.get(key):
            return None
        return json.loads(base64.b64decode(body[key].split(",", 1)[1]).decode("utf-8"))
    return await run_in_threadpool(service.import_r1, load("services_data_url"), load("packages_data_url"), actor_of(request))


@route("/api/v3/vehicles/{unit:str}/profile", module=M)
async def c3_profile(request, body):
    return await run_in_threadpool(service.vehicle_profile, request.path_params["unit"], request.query_params.get("province") or None)


@route("/api/v3/catalog/{kind:str}", methods=("GET", "POST"), module=M)
async def c3_list(request, body):
    kind = request.path_params["kind"]
    if request.method == "POST":
        return service.create(kind, body, actor_of(request), body.get("origin") or ("mcp" if actor_of(request) == "mcp" else "manual"))
    qp = request.query_params
    return await run_in_threadpool(service.list_records, kind, qp.get("stage", ""), int(qp["group_id"]) if qp.get("group_id") else None,
                                   int(qp["category_id"]) if qp.get("category_id") else None, qp.get("q", ""), qp.get("origin", ""),
                                   qp.get("unpublished") == "1", int(qp.get("page") or 1), int(qp.get("size") or 50), _ids(qp.get("ids")),
                                   qp.get("avail", ""))


@route("/api/v3/catalog/{kind:str}/browse", module=M)
async def c3_browse(request, body):
    return service.browse(request.path_params["kind"])


@route("/api/v3/catalog/{kind:str}/bulk", methods=("POST",), module=M)
async def c3_bulk(request, body):
    return await run_in_threadpool(service.bulk, request.path_params["kind"], body.get("ids") or [], body.get("ops") or {}, actor_of(request))


@route("/api/v3/catalog/{kind:str}/status", methods=("POST",), module=M)
async def c3_status(request, body):
    """وضعیت عرضه: {ids, status: active|draft|inactive|needs_edit|blocked|archived, reason}. فعال، مسدود و بایگانی «دسترسی کامل» می‌خواهند."""
    from ... import availability
    from ..ui3 import current_user
    from ..ui3 import service as ui
    kind, st = request.path_params["kind"], body.get("status") or ""
    u = current_user(request)
    sec = {"service": "services", "package": "packages"}.get(kind)
    if u and sec and st in ("active", "blocked", "archived") and not ui.can(u, sec, "full"):
        raise PermissionError(f"وضعیت «{availability.LABELS.get(st, st)}» «دسترسی کامل» به این بخش می‌خواهد.")
    return await run_in_threadpool(service.set_status, kind, body.get("ids") or [], st, body.get("reason") or "", actor_of(request),
                                   (u or {}).get("name", ""))


@route("/api/v3/catalog/{kind:str}/stage", methods=("POST",), module=M)
async def c3_stage(request, body):
    return service.set_stage(request.path_params["kind"], body.get("ids") or [], body.get("stage") or "", actor_of(request), bool(body.get("force")))


@route("/api/v3/catalog/{kind:str}/raw", methods=("POST",), module=M)
async def c3_raw(request, body):
    return service.add_raw(request.path_params["kind"], body.get("source") or "file", body.get("items") or [], actor_of(request), body.get("source_ref") or "")


def _file(content: bytes, name: str, mime: str) -> Response:
    return Response(content, media_type=mime, headers={"Content-Disposition": f'attachment; filename="{name}"'})


@route("/api/v3/catalog/{kind:str}/export", methods=("GET", "POST"), module=M)
async def c3_export(request, body):
    qp = request.query_params
    ids = body.get("ids") if request.method == "POST" else _ids(qp.get("ids"))
    fmt = body.get("format") or qp.get("format") or "json"
    data, name, mime = await run_in_threadpool(service.export, request.path_params["kind"], ids, body.get("layer") or qp.get("layer") or "draft",
                                               fmt, body.get("compat_shape") or qp.get("compat_shape") or "panel")
    return _file(data, name, mime)


@route("/api/v3/catalog/{kind:str}/releases", methods=("GET", "POST"), module=M)
async def c3_releases(request, body):
    kind = request.path_params["kind"]
    if request.method == "POST":
        if body.get("preview"):
            return service.preview_release(kind)
        return await run_in_threadpool(service.build_release, kind, body.get("title") or "", actor_of(request), body.get("note") or "")
    return service.releases(kind)


@route("/api/v3/catalog/{kind:str}/releases/{number:int}/file", module=M)
async def c3_release_file(request, body):
    f = service.release_file(request.path_params["kind"], request.path_params["number"], request.query_params.get("format") or "zip")
    return FileResponse(f, filename=f.name)


@route("/api/v3/catalog/{kind:str}/provinces", module=M)
async def c3_provinces(request, body):
    return service.province_matrix(request.path_params["kind"])


@route("/api/v3/catalog/{kind:str}/{id:str}", methods=("GET", "PATCH", "PUT", "DELETE"), module=M)
async def c3_item(request, body):
    kind, rid = request.path_params["kind"], request.path_params["id"]
    if request.method == "DELETE":
        return service.delete(kind, rid, actor_of(request))
    if request.method in ("PATCH", "PUT"):
        r = service.update(kind, rid, body, actor_of(request), body.get("note") or "")
        return service.view(kind, r["id"])
    return await run_in_threadpool(service.view, kind, rid)


@route("/api/v3/catalog/{kind:str}/{id:str}/compat", module=M)
async def c3_compat(request, body):
    return await run_in_threadpool(service.compat_detail, request.path_params["kind"], request.path_params["id"])


@route("/api/v3/catalog/{kind:str}/{id:str}/price", module=M)
async def c3_price(request, body):
    qp = request.query_params
    return service.price_for(request.path_params["kind"], request.path_params["id"], qp.get("unit") or None, qp.get("province") or None)


@route("/api/v3/catalog/{kind:str}/{id:str}/province-price", methods=("POST",), module=M)
async def c3_province_price(request, body):
    r = service.set_province(request.path_params["kind"], request.path_params["id"], body.get("item_id") or "", body.get("province") or "",
                             body.get("mode") or "copy", body.get("percent") or 0, body.get("rows"), body.get("values"), actor_of(request))
    return service.view(r["kind"], r["id"])
