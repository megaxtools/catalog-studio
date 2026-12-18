"""ورود فایل و استخراج از رابط تازه (نسخه‌ی ۳.۴).

- `POST /api/v3/io/import` — `{key, data_url, name, dry_run?}`: فایل Excel/CSV/JSON هر بخش (همان استاندارد ستون‌های پنجره‌ی
  «درون‌ریزی و برون‌ریزی» رابط) خوانده، تحلیل (تازه، موجود، مشکل‌دار، ستون ناشناخته) و با `dry_run=false` اعمال می‌شود. هر بخش از
  مسیر ذخیره‌ی خودش می‌گذرد (ریویژن، لایه‌ی خام، پل داده).
- `POST /api/v3/scrape/start` — شروع استخراج از یک منبع (همان موتور اسکرپ و سیاست ضدمسدودی).
- `GET /api/v3/scrape/overview` — بانک‌های داده‌ی خام، بانک‌های تمیز، کاتالوگ‌ها و انتشارهای محصولات برای صفحه‌های رابط تازه.
"""
from __future__ import annotations

import json
import re
import secrets

from starlette.concurrency import run_in_threadpool

from ... import db, import_specs
from ...web import actor_of, route
from . import service

M = "ui3"
# بخش هر کلید ورود (برای سطح دسترسی) و ستون‌های اجباری (همان IO_SPECS رابط)
KEYS = {
    "services": ("services", ["title"]), "packages": ("packages", ["name|title"]), "products": ("products", ["title"]),
    "vehicles": ("vehicles", ["brand", "model"]), "taxonomy": ("taxonomy", ["id", "kind", "name"]),
    "relations": ("relations", ["type", "from", "to"]), "reltypes": ("relations", ["id", "name"]), "vsets": ("vsets", ["name"]),
    "workflows": ("workflows", ["id"]), "frameworks": ("evaluation", ["id"]), "schemas": ("schemas", ["id"]), "roles": ("users", ["id|name"]),
    "dims": ("vattrs", ["dimension", "value"]), "prices": ("pricing", ["record", "amount"]),
}


def _get(r: dict, spec: str):
    for k in spec.split("|"):
        if str(r.get(k) or "").strip():
            return r[k]
    return None


def _json(v):
    if isinstance(v, str) and v.strip()[:1] in "[{":
        try:
            return json.loads(v)
        except ValueError:
            return v
    return v


def _slug(s) -> str:
    return re.sub(r"[^a-z0-9]+", "-", str(s or "").lower()).strip("-")


def _exists(key: str, r: dict) -> bool:
    from ..catalog3 import service as c3  # noqa: F401
    if key in ("services", "packages"):
        kind = key[:-1]
        sl = _slug(r.get("slug"))
        return bool(sl and db.q1("SELECT id FROM c3_records WHERE kind=? AND slug=? AND deleted=0", [kind, sl]))
    if key == "taxonomy":
        return bool(db.q1("SELECT id FROM tx_nodes WHERE code=? AND deleted=0", [str(r.get("id"))]))
    if key == "vsets":
        return bool(db.q1("SELECT id FROM vsp_sets WHERE name=? AND deleted=0", [str(r.get("name"))]))
    if key == "roles":
        return str(r.get("id")) in service.roles()
    return False


def analyze(key: str, data_url: str, name: str) -> tuple[list[dict], dict]:
    if key not in KEYS:
        raise ValueError("بخش ورود ناشناخته است.")
    heads, rows = import_specs.read_table(import_specs.decode(data_url), name)
    req = KEYS[key][1]
    errors, new, existing = [], 0, 0
    good = []
    for i, r in enumerate(rows, start=2 if not name.lower().endswith(".json") else 1):
        miss = [c.split("|")[0] for c in req if not str(_get(r, c) or "").strip()]
        if miss:
            errors.append({"row": i, "error": "ستون اجباری خالی: " + "، ".join(miss)})
            continue
        if _exists(key, r):
            existing += 1
        else:
            new += 1
        good.append(r)
    known = {c.split("|")[0] for c in req} | {"slug", "title", "name", "short_description", "category_slug", "price", "category", "brand", "images",
                                              "compat_text", "rule", "definition", "criteria", "fields", "perms", "lv", "d", "n", "kind", "parent",
                                              "type", "from", "to", "note", "logic", "id", "group", "services", "price_model", "pricing_mode",
                                              "min_price", "value_en", "dimension", "value", "axis", "axis_value", "model", "amount", "period"}
    return good, {"rows": len(rows), "new": new, "existing": existing, "errors": errors[:50], "error_count": len(errors),
                  "unknown_columns": [h for h in heads if h not in known][:20], "columns": heads}


def apply(key: str, rows: list[dict], data_url: str, name: str, user: dict, actor: str) -> dict:
    created = updated = 0
    if key in ("services", "packages"):
        from ..catalog3 import service as c3
        items = [{**r, "title": r.get("title") or r.get("name"), "slug": r.get("slug")} for r in rows]
        res = c3.add_raw(key[:-1], "file", items, actor, name)
        return {"created": res["created"], "updated": res["linked"]}
    if key == "products":
        from ... import raw_import
        res = raw_import.import_file(data_url, name, "", None, "", None, actor)
        return {"created": len(rows), "dataset_id": res.get("id")}
    if key == "vehicles":
        from ..vehicles import service as veh
        res = veh.import_rows(veh.parse_upload(data_url, name, None), actor)
        return {"created": res.get("created", 0) if isinstance(res, dict) else 0, "updated": res.get("updated", 0) if isinstance(res, dict) else 0,
                "result": res}
    if key == "taxonomy":
        from ..taxonomy import service as tx
        for r in rows:
            code = str(r["id"])
            n = tx.by_code(code)
            if n:
                tx.upsert({"name": r["name"], **({"slug": r["slug"]} if r.get("slug") else {})}, n["id"], actor)
                updated += 1
            else:
                parent = tx.by_code(str(r.get("parent") or "")) if r.get("parent") else None
                nn = tx.upsert({"kind": r["kind"], "name": r["name"], "slug": r.get("slug") or code.lower(), "parent_id": parent["id"] if parent else None,
                                "code": code}, None, actor)
                db.update("tx_nodes", nn["id"], code=code)
                created += 1
        return {"created": created, "updated": updated}
    if key == "roles":
        for r in rows:
            data = {"id": r.get("id"), "n": r.get("name") or r.get("n"), "d": r.get("d") or r.get("description") or ""}
            lv = _json(r.get("lv") or r.get("perms"))
            if isinstance(lv, dict) and all(v in ("none", "view", "edit", "full") for v in lv.values()):
                data["lv"] = lv
            existed = str(r.get("id")) in service.roles()
            service.save_role(data, user)
            created += 0 if existed else 1
            updated += 1 if existed else 0
        return {"created": created, "updated": updated}
    if key == "workflows":
        from ..workflows import engine
        for r in rows:
            d = _json(r.get("definition")) or r
            d = {**d, "id": r.get("id") or d.get("id")}
            if isinstance(d.get("name"), str) and "n" not in d:
                d["n"] = d["name"]
            known = {w["id"] for w in engine.workflows()}
            engine.save_workflow(d, user)
            updated += 1 if d["id"] in known else 0
            created += 0 if d["id"] in known else 1
        return {"created": created, "updated": updated}
    # مجموعه‌های رابط (ذخیره‌ی مشترک؛ پل داده به دامنه می‌برد)
    col = {"vsets": "col:vsets", "frameworks": "col:frameworks", "reltypes": "col:reltypes", "relations": "col:rels", "schemas": "col:schemas"}.get(key)
    if col:
        cur = service.get_key(col) or {"u": {}, "a": [], "d": []}
        have = {x["id"] for x in cur.get("a") or []} | set((cur.get("u") or {}).keys())
        adds, ups = [], {}
        for r in rows:
            if key == "vsets":
                rec = {"id": str(r.get("id") or "vs" + secrets.token_hex(3)), "n": r["name"], "rule": _json(r.get("rule")) or {"mode": "all"}, "ref": []}
            elif key == "frameworks":
                d = _json(r.get("criteria"))
                rec = {"id": str(r["id"]), **({"crit": d} if isinstance(d, list) else {}), **{k: r[k] for k in ("n", "kind", "th") if k in r}}
            elif key == "reltypes":
                rec = {"id": str(r["id"]), "n": r["name"], "from": r.get("from", ""), "to": r.get("to", ""), "logic": r.get("logic", ""),
                       "origin": "manual", "card": r.get("card", "چند به چند"), "color": "#71717A", "out": r.get("out", r["id"])}
            elif key == "relations":
                rec = {"id": "e" + secrets.token_hex(4), "a": str(r["from"]), "b": str(r["to"]), "t": str(r["type"]), "src": "file"}
            else:
                d = _json(r.get("fields"))
                rec = {"id": str(r["id"]), **({"fields": d} if isinstance(d, list) else {}), **{k: r[k] for k in ("n", "kind") if k in r}}
            if rec["id"] in have and key != "relations":
                ups[rec["id"]] = {**((cur.get("u") or {}).get(rec["id"]) or {}), **{k: v for k, v in rec.items() if k != "id"}}
                updated += 1
            else:
                adds.append(rec)
                created += 1
        service.apply_ops([{"k": col, "op": "col", "u": ups, "a": adds}], actor, user)
        return {"created": created, "updated": updated}
    if key == "dims":
        dims = service.get_key("col:dims") or {"u": {}, "a": [], "d": []}
        from . import bridge
        base = {d["id"]: d for d in bridge._ui_dims()}  # noqa: SLF001
        ups = {}
        for r in rows:
            d = base.get(str(r["dimension"]))
            if not d:
                continue
            vals = ups.setdefault(d["id"], {"v": list(d.get("v") or [])})["v"]
            sl = _slug(r.get("slug") or r.get("value_en")) or None
            hit = next((v for v in vals if (sl and v.get("s") == sl) or v.get("n") == r["value"]), None)
            if hit:
                hit.update(n=r["value"], en=r.get("value_en") or hit.get("en", ""))
                updated += 1
            elif sl:
                vals.append({"s": sl, "n": r["value"], "en": r.get("value_en") or ""})
                created += 1
        if ups:
            service.apply_ops([{"k": "col:dims", "op": "col", "u": {k: {**((dims.get("u") or {}).get(k) or {}), **v} for k, v in ups.items()}}], actor, user)
        return {"created": created, "updated": updated}
    if key == "prices":
        from ..catalog3 import service as c3
        for r in rows:
            rec = None
            for kind in ("service", "package"):
                row = db.q1("SELECT id FROM c3_records WHERE kind=? AND slug=? AND deleted=0", [kind, _slug(r["record"])])
                if row:
                    rec = c3.get(kind, row["id"])
                    break
            if not rec:
                continue
            price = json.loads(json.dumps(rec.get("price") or {}))
            item = next((i for i in price.get("items") or [] if i.get("rows")), None)
            if item and r.get("axis_value"):
                row_ = next((x for x in item["rows"] if str(x.get("value")) == str(r["axis_value"])), None)
                if row_:
                    row_["rate"] = float(str(r["amount"]).replace(",", ""))
                    c3.update(rec["kind"], rec["id"], {"price": price}, actor, "ورود فایل قیمت")
                    updated += 1
        return {"created": 0, "updated": updated}
    raise ValueError("این بخش ورود فایل ندارد.")


@route("/api/v3/io/import", methods=("POST",), module=M)
async def io_import(request, body):
    """ورود فایل هر بخش با پیش‌نمایش (dry_run) و اعمال. سطح لازم: «ویرایش» در همان بخش."""
    from . import current_user
    key = body.get("key") or ""
    if key not in KEYS:
        raise ValueError("بخش ورود ناشناخته است.")
    u = current_user(request) or {"id": "system", "name": "سیستم", "role": "admin", "internal": True}
    if not service.can(u, KEYS[key][0], "edit"):
        raise PermissionError("نقش شما برای ورود این بخش دسترسی «ویرایش» ندارد.")
    rows, info = await run_in_threadpool(analyze, key, body.get("data_url") or "", body.get("name") or "x.json")
    if body.get("dry_run"):
        return {**info, "applied": False}
    if not rows:
        return {**info, "applied": False, "created": 0, "updated": 0}
    res = await run_in_threadpool(apply, key, rows, body.get("data_url") or "", body.get("name") or "x.json", u, actor_of(request))
    db.log("system", None, f"ورود فایل «{body.get('name')}» به {key}: {res.get('created', 0)} تازه، {res.get('updated', 0)} به‌روز.")
    return {**info, **res, "applied": True}


@route("/api/v3/scrape/start", methods=("POST",), module=M)
async def scrape_start(request, body):
    """شروع استخراج از رابط تازه: {source_id?, url, limit?, schema_id?}. منبع از روی نشانی هم شناخته می‌شود."""
    from ... import services
    from ...api import DEFAULT_POLICIES, MANAGER
    url = str(body.get("url") or "").strip()
    if not url.startswith("http"):
        raise ValueError("لینک صفحه‌ی دسته‌بندی معتبر نیست.")
    from ...engine.policy import guard_url
    guard_url(url)
    sid = body.get("source_id") or (services.detect_source(url) or {}).get("id")
    if not sid:
        raise ValueError("منبع این لینک شناخته نشد؛ منبع را انتخاب کنید.")
    limit = body.get("limit")
    limit = int(limit) if limit not in (None, "", 0, "0") else None
    ds = services.create_dataset(int(sid), url, limit, body.get("schema_id") or None, {"duplicates": "skip"}, dict(DEFAULT_POLICIES),
                                 body.get("category_label") or "")
    MANAGER.start(ds["id"])
    db.log("system", None, f"استخراج «{url}» از رابط تازه شروع شد ({actor_of(request)}).")
    return services.get_dataset(ds["id"])


@route("/api/v3/scrape/overview", module=M)
async def scrape_overview(request, body):
    """بانک‌های داده‌ی خام، بانک‌های تمیز، کاتالوگ‌ها و انتشارهای محصولات (برای صفحه‌های «محصولات» رابط تازه)."""
    from ... import product_catalog as pc
    from ... import services, workbench
    from ...api import MANAGER
    ds = []
    for d in services.list_datasets()[:200]:
        ds.append({k: d.get(k) for k in ("id", "code", "title", "name", "status", "step", "category_url", "category_label", "total_found",
                                         "item_limit", "created_at", "updated_at", "source_name", "counts", "source_id")}
                  | {"running": MANAGER.is_running(d["id"])})
    banks = [{k: b.get(k) for k in ("id", "code", "title", "status", "step", "counts", "created_at", "dataset_ids")} for b in workbench.list_banks()]
    cats = pc.list_catalogs()
    cats = cats if isinstance(cats, list) else cats.get("catalogs", [])
    return {"datasets": ds, "banks": banks, "catalogs": cats,
            "sources": [{"id": r["id"], "key": r["key"], "name": r["name"], "enabled": bool(r["enabled"])} for r in db.q("SELECT id, key, name, enabled FROM sources ORDER BY id")]}


# ---------------------------------------------------------------------------
# دروازه‌ی مسیر کار محصولات برای رابط تازه
# ---------------------------------------------------------------------------
# صفحه‌های «محصولات» رابط تازه (بانک داده‌ی خام، بانک تمیز، کاتالوگ و انتشار) همان مسیرهای API پیشین را لازم دارند؛
# آن مسیرها در نقش‌ها زیر «رابط نسخه‌ی پیشین» هستند. این دروازه فقط مسیرهای فهرست‌شده را با سطح بخش خود رابط تازه
# (منابع یا محصولات) باز می‌کند تا نقش «اپراتور محصولات» بدون دسترسی به رابط پیشین کار کند.
PIPE = [
    (r"^datasets(/\d+(/(items|logs|incidents|do/(pause|resume|stop|retry-failed|cancel)))?)?$", "sources"),
    (r"^items/\d+(/rescrape)?$", "sources"),
    (r"^datasets/\d+/preview$", "sources"),
    (r"^cat/releases/compare$", "products"),
    (r"^queue(/toggle|/\d+(/(up|down|top|run-now|skip|requeue))?)?$", "sources"),
    (r"^dupes(/scan|/merge|/\d+/dismiss)?$", "products"),
    (r"^bg(/\d+/\w+)?$", "media"),
    (r"^sources$", "sources"),
    (r"^schemas$", "sources"),
    (r"^wb/banks(/\d+(/(do/(start|resume|stop|rescore)|add-datasets))?)?$", "products"),
    (r"^wb/products/status$", "products"),
    (r"^wb/products(/\d+(/(ai|compat-suggest|sources|images/(upload|url|generate|delete|make_feature|move|edit|reset_edit|rembg|reprocess)))?|/bulk)?$", "products"),
    (r"^revisions(/(get|compare|restore))?$", "products"),  # فقط موجودیت product (پایین‌تر بررسی می‌شود)
    (r"^ref/(brand|category)$", "products"),
    (r"^vehicles/search$", "products"),
    (r"^cat/catalogs(/\d+(/(releases|build|release|preview))?)?$", "products"),
    (r"^cat/releases/\d+(/items)?$", "products"),
    (r"^cat/templates$", "products"),
]
_PIPE = [(re.compile(p), s) for p, s in PIPE]


@route("/api/v3/pipe/{path:path}", methods=("GET", "POST", "PUT", "DELETE"), module=M)
async def pipe(request, body):
    """دروازه‌ی مسیرهای محصولات با سطح دسترسی بخش «منابع» یا «محصولات»."""
    from . import access, current_user
    from ..workflows import engine
    path = request.path_params["path"].strip("/")
    sec = next((s for r, s in _PIPE if r.match(path)), None)
    if not sec:
        raise PermissionError("این مسیر از رابط تازه در دسترس نیست.")
    if path.startswith("revisions"):
        ent = request.query_params.get("entity") or (body or {}).get("entity")
        if ent != "product":
            raise PermissionError("از این مسیر فقط ریویژن محصولات در دسترس است.")
    u = current_user(request) or {"id": "system", "role": "admin", "internal": True}
    need = access.need_for(request.method, "/api/" + path)
    if path == "wb/products/status" and (body or {}).get("status") in ("active", "blocked", "archived"):
        need = "full"  # فعال‌سازی، مسدود کردن و بایگانی تصمیم مدیریتی است
    if not service.can(u, sec, need):
        raise PermissionError(f"نقش شما برای این کار سطح «{access.LEVEL_LABELS[need]}» لازم دارد.")
    st, data = await run_in_threadpool(engine.api, request.method, "/api/" + path,
                                       body if request.method in ("POST", "PUT") else None, dict(request.query_params))
    if st >= 400:
        msg = (data or {}).get("error") if isinstance(data, dict) else None
        raise ValueError(msg or f"خطای {st}")
    return data


@route("/api/v3/wbimg/{pid:int}/{iid:int}/{kind:str}", module=M)
async def wb_image_file(request, body):
    """فایل تصویر محصول بانک تمیز (نهایی، پایه‌ی ویرایش یا خام) با سطح «مشاهده‌ی محصولات» — به‌جای /api/file که فقط مدیر دارد."""
    from starlette.responses import FileResponse, Response

    from . import current_user
    from ... import workbench
    u = current_user(request) or {"id": "system", "role": "admin", "internal": True}
    if not service.can(u, "products", "view"):
        raise PermissionError("نقش شما دسترسی «مشاهده»ی محصولات را ندارد.")
    kind = request.path_params["kind"]
    p = workbench.get_product(request.path_params["pid"])
    im = next((x for x in p["images"] if x["id"] == request.path_params["iid"]), None)
    rel = im and {"final": im.get("final"), "base": im.get("rembg") or im.get("raw"), "raw": im.get("raw")}.get(kind)
    f = (workbench.WORKBENCH_DIR / rel).resolve() if rel else None
    if not f or not f.is_file() or workbench.WORKBENCH_DIR.resolve() not in f.parents:
        return Response(status_code=404)
    return FileResponse(f, headers={"Cache-Control": "private, max-age=60"})
