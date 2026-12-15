"""ماژول «مشخصات خودرو و سازگاری نسخه‌ی ۳»: طبقه‌بندی‌ها، ویژگی‌های فنی با ارث و منبع، مجموعه‌های خودرو و موتور قاعده‌ی سازگاری.

به ماژول «خودروها» (برند، مدل، تیپ) وابسته است و چیزی از آن را تغییر نمی‌دهد؛ فقط جدول‌های `vsp_*` را اضافه می‌کند.
"""
from __future__ import annotations

from starlette.concurrency import run_in_threadpool

from ...web import actor_of, pid, route
from .. import Module
from . import service

MIGRATIONS = [(1, """
CREATE TABLE IF NOT EXISTS vsp_attrs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    key TEXT UNIQUE NOT NULL,
    name TEXT NOT NULL,
    name_en TEXT NOT NULL DEFAULT '',
    kind TEXT NOT NULL DEFAULT 'attr',
    type TEXT NOT NULL DEFAULT 'text',
    unit TEXT NOT NULL DEFAULT '',
    level TEXT NOT NULL DEFAULT 'trim',
    options TEXT NOT NULL DEFAULT '[]',
    hint TEXT NOT NULL DEFAULT '',
    image TEXT NOT NULL DEFAULT '',
    sort INTEGER NOT NULL DEFAULT 100,
    active INTEGER NOT NULL DEFAULT 1,
    source_col TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS vsp_dim_values (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    attr_key TEXT NOT NULL,
    slug TEXT NOT NULL,
    name TEXT NOT NULL,
    name_en TEXT NOT NULL DEFAULT '',
    image TEXT NOT NULL DEFAULT '',
    sort INTEGER NOT NULL DEFAULT 100,
    review INTEGER NOT NULL DEFAULT 0,
    merged_into INTEGER,
    UNIQUE (attr_key, slug)
);
CREATE TABLE IF NOT EXISTS vsp_values (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    level TEXT NOT NULL,
    entity_id INTEGER NOT NULL,
    key TEXT NOT NULL,
    value TEXT NOT NULL,
    source TEXT NOT NULL DEFAULT 'manual',
    source_ref TEXT NOT NULL DEFAULT '',
    confidence TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'ok',
    actor TEXT NOT NULL DEFAULT '',
    updated_at TEXT NOT NULL,
    UNIQUE (level, entity_id, key)
);
CREATE INDEX IF NOT EXISTS idx_vsp_values_key ON vsp_values(key, value);
CREATE TABLE IF NOT EXISTS vsp_sets (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    rule TEXT NOT NULL DEFAULT '{}',
    image TEXT NOT NULL DEFAULT '',
    deleted INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS vsp_review (
    model_id INTEGER PRIMARY KEY,
    empty_cols TEXT NOT NULL DEFAULT '',
    note TEXT NOT NULL DEFAULT '',
    rows INTEGER NOT NULL DEFAULT 1
)
"""), (2, """
ALTER TABLE vsp_dim_values ADD COLUMN deleted INTEGER NOT NULL DEFAULT 0
""")]


def _health():
    q = service.quality()
    return (q["units"] > 0, f"{q['units']} واحد خودرو، {q['dims_complete']} با طبقه‌بندی کامل، {q['with_tech']} با ویژگی فنی")


MODULE = Module(
    id="vehicle_specs", name="مشخصات خودرو و سازگاری (نسخه‌ی ۳)", version="3.2.0", requires=("vehicles",),
    description="طبقه‌بندی‌ها و ویژگی‌های فنی خودرو با ارث و منبع، مجموعه‌های خودرو و قاعده‌ی سازگاری چندشکلی.",
    migrations=MIGRATIONS, init=service.seed, health=_health,
    tables=["vsp_attrs", "vsp_dim_values", "vsp_values", "vsp_sets", "vsp_review"],
)
M = "vehicle_specs"


def _int(v):
    return int(v) if v not in (None, "") else None


@route("/api/v3/vehicles", module=M)
async def v3_units(request, body):
    qp = request.query_params
    filters = {k[4:]: v for k, v in qp.items() if k.startswith("dim.") or k.startswith("att.")}
    filters.update({k[5:]: v for k, v in qp.items() if k.startswith("attr.")})
    return await run_in_threadpool(service.list_units, qp.get("q", ""), _int(qp.get("brand_id")), _int(qp.get("model_id")),
                                   filters, qp.get("gap", ""), int(qp.get("page") or 1), int(qp.get("size") or 50))


@route("/api/v3/vehicles/quality", module=M)
async def v3_quality(request, body):
    return service.quality()


@route("/api/v3/vehicles/pending", module=M)
async def v3_pending(request, body):
    return service.pending_values()


@route("/api/v3/vehicles/approve", methods=("POST",), module=M)
async def v3_approve(request, body):
    return service.approve_values(body.get("items") or [], actor_of(request))


@route("/api/v3/vehicles/import-specs", methods=("POST",), module=M)
async def v3_import_specs(request, body):
    path = None
    if body.get("data_url"):
        import base64
        import tempfile
        from pathlib import Path
        raw = base64.b64decode(body["data_url"].split(",", 1)[1])
        f = tempfile.NamedTemporaryFile(suffix=".xlsx", delete=False)
        f.write(raw)
        f.close()
        path = Path(f.name)
    return await run_in_threadpool(service.import_file, path, actor_of(request))


@route("/api/v3/vehicles/{level:str}/{id:int}/attrs", methods=("PATCH", "POST"), module=M)
async def v3_set_attrs(request, body):
    return service.set_values(request.path_params["level"], pid(request), body.get("values") or {}, actor_of(request),
                              body.get("source") or ("ai" if actor_of(request) == "ai" else "manual"), body.get("source_ref") or "",
                              body.get("confidence") or "", body.get("status") or "ok")


@route("/api/v3/vehicles/{unit:str}", module=M)
async def v3_unit(request, body):
    u = service.unit(request.path_params["unit"])
    out = service.unit_view(u)
    idx = service.index()
    out["siblings"] = [{"key": x["key"], "trim": x["trim"] or "بدون تیپ"} for x in idx["units"] if x["model_id"] == u["model_id"]]
    from ... import db
    rv = db.q1("SELECT * FROM vsp_review WHERE model_id=?", [u["model_id"]])
    out["review"] = dict(rv) if rv else None
    return out


@route("/api/v3/vehicle-attributes", methods=("GET", "POST"), module=M)
async def v3_attrs(request, body):
    if request.method == "POST":
        return service.define_attribute(body, actor_of(request))
    return service.attributes(request.query_params.get("kind") or None)


@route("/api/v3/vehicle-attributes/{key:str}", methods=("DELETE",), module=M)
async def v3_attr_delete(request, body):
    """حذف (نرم) یک طبقه یا ویژگی؛ با ریویژن برگشت‌پذیر است."""
    return service.delete_attribute(request.path_params["key"], actor_of(request))


@route("/api/v3/vehicle-attributes/{key:str}/values", methods=("POST",), module=M)
async def v3_dim_value(request, body):
    return service.dim_value(request.path_params["key"], body, actor_of(request))


@route("/api/v3/vehicle-sets", methods=("GET", "POST"), module=M)
async def v3_sets(request, body):
    if request.method == "POST":
        return service.save_set(body, None, actor_of(request))
    return service.sets()


@route("/api/v3/vehicle-sets/{id:int}", methods=("GET", "PUT", "DELETE"), module=M)
async def v3_set(request, body):
    """یک گروه خودرو: GET با کاربردها (گروه‌های والد، زیرگروه‌ها، رکوردهای کاتالوگ)؛ PUT ویرایش؛ DELETE حذف (?force=1 حتی اگر استفاده شده)."""
    if request.method == "DELETE":
        return service.delete_set(pid(request), actor_of(request), request.query_params.get("force") == "1")
    if request.method == "GET":
        s = next((x for x in service.sets() if x["id"] == pid(request)), None)
        if not s:
            raise ValueError("گروه پیدا نشد.")
        return {**s, "usage": service.set_usage(s["id"]), "sample": service.preview(s["rule"])["sample"]}
    return service.save_set(body, pid(request), actor_of(request))


@route("/api/v3/vehicle-sets/graph", module=M)
async def v3_set_graph(request, body):
    """گراف گروه‌های خودرو: زیرگروه‌ها و والدهای هر گروه."""
    return {"sets": [{k: s[k] for k in ("id", "name", "count", "text", "children", "parents")} for s in service.sets()]}


@route("/api/v3/compat/preview", methods=("POST",), module=M)
async def v3_compat_preview(request, body):
    return await run_in_threadpool(service.preview, body.get("rule") or {"mode": "all"}, int(body.get("sample") or 12))


@route("/api/v3/compat/explain", methods=("POST",), module=M)
async def v3_compat_explain(request, body):
    return {"text": service.explain(body.get("rule") or {"mode": "all"}, body["unit"])}


@route("/api/v3/compat/expand", methods=("POST",), module=M)
async def v3_compat_expand(request, body):
    return service.expand(service.resolve(body.get("rule") or {"mode": "all"}))
