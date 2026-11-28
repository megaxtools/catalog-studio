"""ماژول «دسته‌بندی‌ها (نسخه‌ی ۳)»: گروه‌های کسب‌وکاری، درخت کالا، انواع فروشنده و نوع‌های رابطه، با جابه‌جایی، ادغام و حذف نرم."""
from __future__ import annotations

from ...web import actor_of, pid, route
from .. import Module
from . import service

MIGRATIONS = [(1, """
CREATE TABLE IF NOT EXISTS tx_nodes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    tree TEXT NOT NULL,
    kind TEXT NOT NULL,
    parent_id INTEGER,
    code TEXT NOT NULL DEFAULT '',
    name TEXT NOT NULL,
    slug TEXT NOT NULL,
    aliases TEXT NOT NULL DEFAULT '[]',
    description TEXT NOT NULL DEFAULT '',
    seo TEXT NOT NULL DEFAULT '',
    image TEXT NOT NULL DEFAULT '',
    sort INTEGER NOT NULL DEFAULT 0,
    extra TEXT NOT NULL DEFAULT '{}',
    deleted INTEGER NOT NULL DEFAULT 0,
    origin TEXT NOT NULL DEFAULT 'manual',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_tx_nodes_tree ON tx_nodes(tree, parent_id);
CREATE INDEX IF NOT EXISTS idx_tx_nodes_slug ON tx_nodes(kind, slug);
CREATE TABLE IF NOT EXISTS tx_relation_types (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    key TEXT UNIQUE NOT NULL,
    name TEXT NOT NULL,
    from_kinds TEXT NOT NULL DEFAULT '',
    to_kinds TEXT NOT NULL DEFAULT '',
    cardinality TEXT NOT NULL DEFAULT 'many',
    origin TEXT NOT NULL DEFAULT 'manual',
    logic TEXT NOT NULL DEFAULT '',
    export_as TEXT NOT NULL DEFAULT '',
    editable INTEGER NOT NULL DEFAULT 1,
    ia_key TEXT NOT NULL DEFAULT ''
);
CREATE TABLE IF NOT EXISTS tx_relations (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    type TEXT NOT NULL,
    a_id INTEGER NOT NULL,
    b_id INTEGER NOT NULL,
    origin TEXT NOT NULL DEFAULT 'manual',
    actor TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL,
    UNIQUE (type, a_id, b_id)
);
CREATE TABLE IF NOT EXISTS tx_meta (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
)
""")]

MODULE = Module(
    id="taxonomy", name="دسته‌بندی‌ها و روابط (نسخه‌ی ۳)", version="3.2.0",
    description="گروه‌های کسب‌وکاری و زیردسته‌ها، درخت کالا، انواع فروشنده و نوع‌های رابطه‌ی قابل ویرایش.",
    migrations=MIGRATIONS, init=service.seed, tables=["tx_nodes", "tx_relation_types", "tx_relations", "tx_meta"],
    health=lambda: (True, f"{len(service.flat())} گره، {len(service.relations(limit=100000))} رابطه"),
)
M = "taxonomy"


@route("/api/v3/taxonomy", methods=("GET", "POST"), module=M)
async def tx_list(request, body):
    if request.method == "POST":
        return service.upsert(body, None, actor_of(request))
    return service.flat(request.query_params.get("tree") or None)


@route("/api/v3/taxonomy/tree/{tree:str}", module=M)
async def tx_tree(request, body):
    return service.tree(request.path_params["tree"], request.query_params.get("counts", "1") != "0")


@route("/api/v3/taxonomy/{id:int}", methods=("GET", "PATCH", "PUT", "DELETE"), module=M)
async def tx_node(request, body):
    nid = pid(request)
    if request.method == "DELETE":
        return service.delete(nid, actor_of(request), request.query_params.get("force") == "1" or bool(body.get("force")))
    if request.method in ("PATCH", "PUT"):
        return service.upsert(body, nid, actor_of(request))
    n = service.get(nid)
    n["path"] = service.path_of(nid)
    n["usage"] = service.usage(nid)
    n["children"] = [c for c in service.flat() if c["parent_id"] == nid]
    n["relations"] = service.relations(node_id=nid)
    return n


@route("/api/v3/taxonomy/{id:int}/move", methods=("POST",), module=M)
async def tx_move(request, body):
    return service.move(pid(request), body.get("parent_id"), body.get("sort"), actor_of(request))


@route("/api/v3/taxonomy/{id:int}/merge", methods=("POST",), module=M)
async def tx_merge(request, body):
    return service.merge(pid(request), int(body["into"]), actor_of(request))


@route("/api/v3/relation-types", methods=("GET", "POST"), module=M)
async def tx_rtypes(request, body):
    if request.method == "POST":
        return service.save_relation_type(body, actor_of(request))
    return service.relation_types()


@route("/api/v3/relations", methods=("GET", "POST"), module=M)
async def tx_rels(request, body):
    if request.method == "POST":
        return service.add_relation(body["type"], int(body["a_id"]), int(body["b_id"]), actor_of(request))
    qp = request.query_params
    return service.relations(qp.get("type", ""), int(qp["node_id"]) if qp.get("node_id") else None, int(qp.get("limit") or 2000))


@route("/api/v3/relations/{id:int}", methods=("DELETE",), module=M)
async def tx_rel_del(request, body):
    return service.delete_relation(pid(request), actor_of(request))
