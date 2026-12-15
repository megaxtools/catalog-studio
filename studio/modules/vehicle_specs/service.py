"""طبقه‌بندی‌ها و ویژگی‌های فنی خودرو (نسخه‌ی ۳) و موتور قاعده‌ی سازگاری.

- **طبقه** (`kind=dim`): فهرست کنترل‌شده، مثل کلاس بدنه یا تیپ کارواش؛ مقدارها در `vsp_dim_values`.
- **ویژگی فنی** (`kind=attr`): عدد، فهرست، بله/خیر یا متن، مثل نوع گیربکس.
- مقدار هر مشخصه روی برند، مدل یا تیپ در `vsp_values` ثبت می‌شود و با ارث (برند ← مدل ← تیپ) به «واحد خودرو» می‌رسد.
  هر مقدار منبع، اطمینان و وضعیت دارد؛ مقدار «پیشنهاد» (AI) تا تأیید در سازگاری و خروجی استفاده نمی‌شود.
- **واحد خودرو**: هر تیپ، یا مدلی که تیپ ندارد. کلید واحد: `t<id>` یا `m<id>`.

هیچ مشخصه‌ی فنی‌ای ساخته نمی‌شود؛ داده‌ی آغازین فقط از `vehicles-full.xlsx` می‌آید.
"""
from __future__ import annotations

import json
import re
from pathlib import Path

from ... import db, revisions
from ...refdata import norm

DATA_FILE = Path(__file__).parent / "data" / "vehicles-full.xlsx"
LEVELS = ("brand", "model", "trim")
LEVEL_LABELS = {"brand": "برند", "model": "مدل", "trim": "تیپ"}
TABLE = {"brand": "veh_brands", "model": "veh_models", "trim": "veh_trims"}

# طبقه‌ها: (کلید، ستون فایل، نام، نام انگلیسی، سطح پیش‌فرض)
DIMS = [
    ("body", "body_type", "کلاس بدنه", "Body type", "trim"),
    ("carwash", "carwash_type", "تیپ کارواش", "Carwash type", "trim"),
    ("inspection", "inspection_type", "تیپ کارشناسی", "Inspection type", "trim"),
    ("economic", "economic_type", "رده‌ی اقتصادی", "Economic class", "trim"),
    ("origin", "origin_type", "اصالت ساخت خودرو", "Build origin", "model"),
    ("group", "group_type", "گروه خودرو", "Vehicle group", "model"),
]
# ویژگی‌های فنی: (کلید، نام، نوع، واحد، سطح، گزینه‌ها، راهنما)
ATTRS = [
    ("year_from", "سال شروع تولید", "number", "میلادی", "model", None, ""),
    ("year_to", "سال پایان تولید", "number", "میلادی", "model", None, "خالی یعنی هنوز تولید می‌شود"),
    ("fuel", "نوع سوخت", "enum", "", "trim", ["بنزین", "دیزل", "دوگانه‌سوز", "هیبرید", "هیبرید پلاگین", "برقی"], ""),
    ("transmission", "نوع گیربکس", "enum", "", "trim", ["دستی", "اتوماتیک", "CVT", "دوکلاچه"], ""),
    ("cylinders", "تعداد سیلندر", "enum", "", "trim", ["3", "4", "5", "6", "8", "10", "12"], ""),
    ("engine_cc", "حجم موتور", "number", "سی‌سی", "trim", None, ""),
    ("drive", "دیفرانسیل", "enum", "", "trim", ["جلو", "عقب", "چهارچرخ"], ""),
    ("aspiration", "تنفس موتور", "enum", "", "trim", ["تنفس طبیعی", "توربو", "سوپرشارژ"], ""),
    ("oil_capacity", "حجم روغن موتور", "number", "لیتر", "trim", None, ""),
    ("doors", "تعداد درب", "enum", "", "model", ["2", "3", "4", "5"], ""),
]
SOURCE_LABELS = {"file": "فایل", "manual": "دستی", "ai": "پیشنهاد AI", "legacy": "انتقال از نسخه‌ی پیشین", "inherit": "ارث"}
_state = {"ver": 0, "cache": None, "sig": None}


LISTENERS: list = []  # fn(level, eid, actor) پس از تعیین مقدار (پل رابط نسخه‌ی ۳)


def _bump():
    _SET_MEMO.clear()
    _state["ver"] += 1
    _state["cache"] = None


def _now():
    return db.now()


# ---------------------------------------------------------------------------
# تعریف مشخصه‌ها
# ---------------------------------------------------------------------------

def _attr_row(r: dict) -> dict:
    r = dict(r)
    r["options"] = db.jload(r.get("options"), []) or []
    if r["kind"] == "dim":
        r["values"] = [dict(v) for v in db.q("SELECT * FROM vsp_dim_values WHERE attr_key=? AND merged_into IS NULL AND deleted=0 ORDER BY sort, id", [r["key"]])]
    return r


def attributes(kind: str | None = None) -> list[dict]:
    sql = "SELECT * FROM vsp_attrs WHERE active=1" + (" AND kind=?" if kind else "") + " ORDER BY kind DESC, sort, id"
    out = [_attr_row(r) for r in db.q(sql, [kind] if kind else [])]
    fill = _fill_counts()
    for a in out:
        a["filled"] = fill.get(a["key"], 0)
    return out


def attribute(key: str) -> dict:
    r = db.q1("SELECT * FROM vsp_attrs WHERE key=?", [key])
    if not r:
        raise ValueError(f"مشخصه‌ی «{key}» پیدا نشد.")
    return _attr_row(r)


def define_attribute(data: dict, actor: str = "ui") -> dict:
    """ساخت یا ویرایش یک طبقه یا ویژگی. کلید انگلیسی و یکتاست."""
    key = re.sub(r"[^a-z0-9_]+", "_", str(data.get("key") or "").strip().lower()).strip("_")
    if not key:
        raise ValueError("کلید انگلیسی مشخصه لازم است.")
    name = str(data.get("name") or "").strip()
    cur = db.q1("SELECT * FROM vsp_attrs WHERE key=?", [key])
    kind = data.get("kind") or (cur["kind"] if cur else "attr")
    if kind not in ("dim", "attr"):
        raise ValueError("نوع مشخصه باید dim یا attr باشد.")
    typ = data.get("type") or (cur["type"] if cur else ("enum" if kind == "dim" else "text"))
    if typ not in ("enum", "number", "bool", "text"):
        raise ValueError("نوع مقدار نامعتبر است.")
    level = data.get("level") or (cur["level"] if cur else "trim")
    if level not in LEVELS:
        raise ValueError("سطح نامعتبر است.")
    fields = {"name": name or (cur["name"] if cur else key), "name_en": data.get("name_en", cur["name_en"] if cur else ""),
              "kind": kind, "type": typ, "unit": data.get("unit", cur["unit"] if cur else ""), "level": level,
              "options": json.dumps(data.get("options", db.jload(cur["options"], []) if cur else []), ensure_ascii=False),
              "hint": data.get("hint", cur["hint"] if cur else ""), "image": data.get("image", cur["image"] if cur else ""),
              "sort": int(data.get("sort", cur["sort"] if cur else 100)), "active": 1, "updated_at": _now()}
    if cur:
        db.update("vsp_attrs", cur["id"], **fields)
    else:
        db.ex("INSERT INTO vsp_attrs(key, name, name_en, kind, type, unit, level, options, hint, image, sort, active, source_col, created_at, updated_at) "
              "VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)", [key, fields["name"], fields["name_en"], kind, typ, fields["unit"], level, fields["options"],
                                                         fields["hint"], fields["image"], fields["sort"], 1, "", _now(), _now()])
    a = attribute(key)
    revisions.record("vehicle_attr", a["id"], {k: a.get(k) for k in ("key", "name", "name_en", "kind", "type", "unit", "level", "options", "hint", "image")},
                     actor, "edit" if cur else "create")
    _bump()
    return a


def delete_attribute(key: str, actor: str = "ui") -> dict:
    """حذف نرم طبقه یا ویژگی: دیگر در فهرست‌ها، رابط و قاعده‌ها نمی‌آید؛ مقدارهای ثبت‌شده نگه داشته می‌شوند تا با بازگردانی برگردند."""
    cur = db.q1("SELECT * FROM vsp_attrs WHERE key=?", [key])
    if not cur:
        raise ValueError(f"مشخصه‌ی «{key}» پیدا نشد.")
    if not cur["active"]:
        return {"deleted": True, "already": True}
    db.update("vsp_attrs", cur["id"], active=0, updated_at=_now())
    n = db.val("SELECT COUNT(*) FROM vsp_values WHERE key=?", [key])
    revisions.record("vehicle_attr", cur["id"], {"key": key, "name": cur["name"], "kind": cur["kind"], "active": 0}, actor, "delete",
                     f"حذف «{cur['name']}» ({n} مقدار ثبت‌شده نگه داشته شد)")
    db.log("system", None, f"{'طبقه' if cur['kind'] == 'dim' else 'ویژگی'} «{cur['name']}» حذف شد.")
    _bump()
    return {"deleted": True, "values_kept": n}


def dim_value(attr_key: str, data: dict, actor: str = "ui") -> dict:
    """افزودن، تغییر نام یا ادغام مقدار یک طبقه. ادغام (`merge_into`) همه‌ی خودروهای آن مقدار را به مقدار مقصد می‌برد."""
    a = attribute(attr_key)
    if a["kind"] != "dim":
        raise ValueError("فقط طبقه‌ها مقدار کنترل‌شده دارند.")
    slug = re.sub(r"[^a-z0-9]+", "-", str(data.get("slug") or data.get("name_en") or "").lower()).strip("-")
    vid = data.get("id")
    if data.get("delete"):
        cur = db.q1("SELECT * FROM vsp_dim_values WHERE id=? AND attr_key=?", [vid, attr_key])
        if not cur:
            raise ValueError("مقدار پیدا نشد.")
        hit = db.q("SELECT level, entity_id FROM vsp_values WHERE key=? AND value=?", [attr_key, cur["slug"]])
        db.ex("DELETE FROM vsp_values WHERE key=? AND value=?", [attr_key, cur["slug"]])
        db.update("vsp_dim_values", vid, deleted=1)
        revisions.record("vehicle_attr", a["id"], {"key": attr_key, "deleted_value": dict(cur), "cleared": [dict(h) for h in hit]}, actor, "delete",
                         f"حذف مقدار «{cur['name']}» ({len(hit)} خودرو خالی شد)")
        db.log("system", None, f"مقدار «{cur['name']}» از «{a['name']}» حذف شد ({len(hit)} خودرو).")
        _bump()
        return {"deleted": True, "cleared": len(hit)}
    if data.get("merge_into"):
        src = db.q1("SELECT * FROM vsp_dim_values WHERE id=? AND attr_key=?", [vid, attr_key])
        dst = db.q1("SELECT * FROM vsp_dim_values WHERE id=? AND attr_key=?", [data["merge_into"], attr_key])
        if not src or not dst or src["id"] == dst["id"]:
            raise ValueError("مقدار مبدأ یا مقصد ادغام نامعتبر است.")
        n = db.val("SELECT COUNT(*) FROM vsp_values WHERE key=? AND value=?", [attr_key, src["slug"]])
        db.ex("UPDATE vsp_values SET value=?, actor=?, updated_at=? WHERE key=? AND value=?", [dst["slug"], actor, _now(), attr_key, src["slug"]])
        db.ex("UPDATE vsp_dim_values SET merged_into=? WHERE id=?", [dst["id"], src["id"]])
        db.log("system", None, f"مقدار «{src['name']}» از «{a['name']}» در «{dst['name']}» ادغام شد ({n} خودرو).")
        _bump()
        return {"merged": n, "into": dict(dst)}
    if vid:
        cur = db.q1("SELECT * FROM vsp_dim_values WHERE id=? AND attr_key=?", [vid, attr_key])
        if not cur:
            raise ValueError("مقدار پیدا نشد.")
        upd = {k: data[k] for k in ("name", "name_en", "image", "sort", "review") if k in data}
        if slug and slug != cur["slug"]:
            if db.q1("SELECT id FROM vsp_dim_values WHERE attr_key=? AND slug=?", [attr_key, slug]):
                raise ValueError("این اسلاگ برای این طبقه وجود دارد.")
            db.ex("UPDATE vsp_values SET value=? WHERE key=? AND value=?", [slug, attr_key, cur["slug"]])
            upd["slug"] = slug
        if upd:
            db.update("vsp_dim_values", vid, **upd)
        _bump()
        return dict(db.q1("SELECT * FROM vsp_dim_values WHERE id=?", [vid]))
    name = str(data.get("name") or "").strip()
    if not name or not slug:
        raise ValueError("نام و اسلاگ (یا نام انگلیسی) مقدار لازم است.")
    if db.q1("SELECT id FROM vsp_dim_values WHERE attr_key=? AND slug=?", [attr_key, slug]):
        raise ValueError("این مقدار وجود دارد.")
    nid = db.ex("INSERT INTO vsp_dim_values(attr_key, slug, name, name_en, image, sort, review) VALUES(?,?,?,?,?,?,?)",
                [attr_key, slug, name, data.get("name_en") or "", data.get("image") or "", int(data.get("sort") or 100), 0])
    _bump()
    return dict(db.q1("SELECT * FROM vsp_dim_values WHERE id=?", [nid]))


# ---------------------------------------------------------------------------
# واحدهای خودرو و مقدارها
# ---------------------------------------------------------------------------

def _sig():
    return db.q1("SELECT (SELECT COUNT(*) FROM veh_trims) t, (SELECT COUNT(*) FROM veh_models) m, (SELECT COUNT(*) FROM veh_brands) b, "
                 "(SELECT MAX(updated_at) FROM veh_models) mu, (SELECT MAX(updated_at) FROM veh_trims) tu, (SELECT MAX(updated_at) FROM veh_brands) bu")


def _is_generic(name: str) -> bool:
    return norm(name).startswith(norm("سایر"))


def index() -> dict:
    """همه‌ی واحدهای خودرو با مقدار مؤثر هر مشخصه (کش‌شده تا تغییر بعدی)."""
    sig = (_state["ver"], tuple(_sig().values()))
    if _state["cache"] is not None and _state["sig"] == sig:
        return _state["cache"]
    _SET_MEMO.clear()
    brands = {r["id"]: dict(r) for r in db.q("SELECT id, name, name_en, slug FROM veh_brands WHERE active=1")}
    models = {r["id"]: dict(r) for r in db.q("SELECT id, brand_id, name, name_en, slug FROM veh_models WHERE active=1")}
    trims_by_model: dict[int, list] = {}
    for r in db.q("SELECT id, model_id, name, name_en, slug FROM veh_trims WHERE active=1 ORDER BY id"):
        trims_by_model.setdefault(r["model_id"], []).append(dict(r))
    vals: dict[tuple, dict] = {}
    for r in db.q("SELECT level, entity_id, key, value, source, source_ref, confidence, status, actor, updated_at FROM vsp_values"):
        vals.setdefault((r["level"], r["entity_id"]), {})[r["key"]] = dict(r)
    units, by_key = [], {}
    for mid, m in models.items():
        b = brands.get(m["brand_id"])
        if not b:
            continue
        ts = trims_by_model.get(mid) or [None]
        for t in ts:
            key = f"t{t['id']}" if t else f"m{mid}"
            eff = {}
            for lvl, eid in (("brand", b["id"]), ("model", mid), ("trim", t["id"] if t else None)):
                if eid is None:
                    continue
                for k, v in (vals.get((lvl, eid)) or {}).items():
                    eff[k] = {**v, "from": lvl}
            u = {"key": key, "brand_id": b["id"], "model_id": mid, "trim_id": t["id"] if t else None,
                 "brand": b["name"], "model": m["name"], "trim": t["name"] if t else "",
                 "brand_slug": b["slug"], "model_slug": m["slug"], "trim_slug": t["slug"] if t else "",
                 "name_en": " ".join(x for x in (b["name_en"], m["name_en"], t["name_en"] if t else "") if x),
                 "generic": _is_generic(m["name"]), "values": eff}
            u["title"] = " ".join(x for x in (u["brand"], u["model"], u["trim"]) if x)
            u["path"] = "/".join(x for x in (u["brand_slug"], u["model_slug"], u["trim_slug"]) if x)
            units.append(u)
            by_key[key] = u
    units.sort(key=lambda u: (u["brand"], u["model"], u["trim"]))
    cache = {"units": units, "by_key": by_key, "brands": brands, "models": models}
    _state["cache"], _state["sig"] = cache, sig
    return cache


def unit(key: str) -> dict:
    u = index()["by_key"].get(str(key))
    if not u:
        raise ValueError("واحد خودرو پیدا نشد.")
    return u


def value_of(u: dict, key: str, include_proposed: bool = False):
    v = u["values"].get(key)
    if not v or (v["status"] != "ok" and not include_proposed):
        return None
    return v["value"]


def completeness(u: dict) -> int:
    keys = [a["key"] for a in db.q("SELECT key FROM vsp_attrs WHERE active=1")]
    return round(100 * sum(1 for k in keys if value_of(u, k) not in (None, "")) / max(1, len(keys)))


def _fill_counts() -> dict:
    cnt: dict[str, int] = {}
    for u in index()["units"]:
        for k, v in u["values"].items():
            if v["status"] == "ok" and v["value"] not in (None, ""):
                cnt[k] = cnt.get(k, 0) + 1
    return cnt


def set_values(level: str, eid: int, values: dict, actor: str = "ui", source: str = "manual", source_ref: str = "",
               confidence: str = "", status: str = "ok") -> dict:
    """تعیین مقدار مشخصه‌ها روی برند، مدل یا تیپ. مقدار خالی (None یا "") یعنی حذف و بازگشت به ارث."""
    if level not in LEVELS:
        raise ValueError("سطح نامعتبر است.")
    if not db.q1(f"SELECT id FROM {TABLE[level]} WHERE id=?", [eid]):
        raise ValueError(f"{LEVEL_LABELS[level]} پیدا نشد.")
    defs = {a["key"]: a for a in db.q("SELECT * FROM vsp_attrs")}
    now = _now()
    for k, v in values.items():
        a = defs.get(k)
        if not a:
            raise ValueError(f"مشخصه‌ی «{k}» تعریف نشده است.")
        if v in (None, ""):
            db.ex("DELETE FROM vsp_values WHERE level=? AND entity_id=? AND key=?", [level, eid, k])
            continue
        v = str(v).strip()
        if a["kind"] == "dim" and not db.q1("SELECT id FROM vsp_dim_values WHERE attr_key=? AND slug=? AND merged_into IS NULL AND deleted=0", [k, v]):
            hit = db.q1("SELECT slug FROM vsp_dim_values WHERE attr_key=? AND (name=? OR name_en=?) AND merged_into IS NULL AND deleted=0", [k, v, v])
            if not hit:
                raise ValueError(f"«{v}» از مقدارهای «{a['name']}» نیست.")
            v = hit["slug"]
        if a["type"] == "number":
            try:
                float(v)
            except ValueError:
                raise ValueError(f"«{a['name']}» باید عدد باشد.") from None
        if a["type"] == "enum" and a["kind"] == "attr":
            opts = db.jload(a["options"], []) or []
            if opts and v not in opts:
                raise ValueError(f"«{v}» از گزینه‌های «{a['name']}» نیست: {', '.join(opts)}")
        if a["type"] == "bool":
            v = "1" if v.lower() in ("1", "true", "yes", "بله") else "0"
        db.ex("INSERT INTO vsp_values(level, entity_id, key, value, source, source_ref, confidence, status, actor, updated_at) VALUES(?,?,?,?,?,?,?,?,?,?) "
              "ON CONFLICT(level, entity_id, key) DO UPDATE SET value=excluded.value, source=excluded.source, source_ref=excluded.source_ref, "
              "confidence=excluded.confidence, status=excluded.status, actor=excluded.actor, updated_at=excluded.updated_at",
              [level, eid, k, v, source, source_ref, confidence, status, actor, now])
    snap = {r["key"]: {"value": r["value"], "source": r["source"], "status": r["status"]}
            for r in db.q("SELECT key, value, source, status FROM vsp_values WHERE level=? AND entity_id=?", [level, eid])}
    revisions.record(f"vspec_{level}", eid, snap, actor, "ai" if source == "ai" else "edit")
    _bump()
    for fn in LISTENERS:
        try:
            fn(level, eid, actor)
        except Exception:  # noqa: BLE001
            import traceback
            traceback.print_exc()
    return {"level": level, "id": eid, "values": snap}


def approve_values(items: list[dict], actor: str = "ui") -> dict:
    """تأیید مقدارهای «پیشنهاد» (مثلاً از AI): [{level, id, key}]"""
    n = 0
    for it in items:
        if db.q1("SELECT id FROM vsp_values WHERE level=? AND entity_id=? AND key=? AND status<>'ok'", [it["level"], it["id"], it["key"]]):
            db.ex("UPDATE vsp_values SET status='ok', actor=?, updated_at=? WHERE level=? AND entity_id=? AND key=?",
                  [actor, _now(), it["level"], it["id"], it["key"]])
            snap = {r["key"]: {"value": r["value"], "source": r["source"], "status": r["status"]}
                    for r in db.q("SELECT key, value, source, status FROM vsp_values WHERE level=? AND entity_id=?", [it["level"], it["id"]])}
            revisions.record(f"vspec_{it['level']}", it["id"], snap, actor, "edit", "تأیید پیشنهاد")
            n += 1
    _bump()
    return {"approved": n}


def pending_values(limit: int = 200) -> list[dict]:
    return [dict(r) for r in db.q("SELECT * FROM vsp_values WHERE status<>'ok' ORDER BY updated_at DESC LIMIT ?", [limit])]


def _display(a: dict, v) -> str:
    if v in (None, ""):
        return ""
    if a["kind"] == "dim":
        hit = next((x for x in a.get("values", []) if x["slug"] == v), None)
        return hit["name"] if hit else str(v)
    return f"{v} {a['unit']}".strip() if a["type"] == "number" and a.get("unit") else str(v)


def unit_view(u: dict, defs: list[dict] | None = None) -> dict:
    defs = defs or attributes()
    spec = []
    for a in defs:
        v = u["values"].get(a["key"])
        spec.append({"key": a["key"], "name": a["name"], "kind": a["kind"], "type": a["type"], "level": a["level"], "unit": a["unit"],
                     "value": v["value"] if v else None, "display": _display(a, v["value"]) if v else "",
                     "from": v["from"] if v else None, "source": v["source"] if v else None, "source_ref": v["source_ref"] if v else "",
                     "status": v["status"] if v else None, "confidence": v["confidence"] if v else ""})
    out = {k: u[k] for k in ("key", "title", "path", "brand", "model", "trim", "brand_id", "model_id", "trim_id", "brand_slug",
                             "model_slug", "trim_slug", "name_en", "generic")}
    out["spec"] = spec
    out["completeness"] = round(100 * sum(1 for s in spec if s["value"] not in (None, "") and s["status"] == "ok") / max(1, len(spec)))
    return out


def list_units(q: str = "", brand_id: int | None = None, model_id: int | None = None, filters: dict | None = None, gap: str = "",
               page: int = 1, size: int = 50) -> dict:
    idx = index()
    units = idx["units"]
    if brand_id:
        units = [u for u in units if u["brand_id"] == brand_id]
    if model_id:
        units = [u for u in units if u["model_id"] == model_id]
    for k, v in (filters or {}).items():
        vs = set(str(v).split(","))
        units = [u for u in units if str(value_of(u, k) or "") in vs]
    if gap == "attrs":
        tech = {a["key"] for a in db.q("SELECT key FROM vsp_attrs WHERE kind='attr' AND active=1")}
        units = [u for u in units if not any(value_of(u, k) for k in tech)]
    elif gap == "dims":
        dims = [a["key"] for a in db.q("SELECT key FROM vsp_attrs WHERE kind='dim' AND active=1")]
        units = [u for u in units if not all(value_of(u, k) for k in dims)]
    elif gap == "proposed":
        units = [u for u in units if any(v["status"] != "ok" for v in u["values"].values())]
    if q:
        nq = norm(q)
        units = [u for u in units if nq in norm(u["title"] + " " + u["name_en"] + " " + u["path"])]
    total = len(units)
    size = max(1, min(500, size))
    defs = attributes()
    rows = [unit_view(u, defs) for u in units[(page - 1) * size: page * size]]
    return {"total": total, "page": page, "size": size, "items": rows}


def quality() -> dict:
    idx = index()
    dims = [a["key"] for a in db.q("SELECT key FROM vsp_attrs WHERE kind='dim' AND active=1")]
    tech = [a["key"] for a in db.q("SELECT key FROM vsp_attrs WHERE kind='attr' AND active=1")]
    us = idx["units"]
    return {"units": len(us), "dims_complete": sum(1 for u in us if all(value_of(u, k) for k in dims)),
            "with_tech": sum(1 for u in us if any(value_of(u, k) for k in tech)),
            "proposed": db.val("SELECT COUNT(*) FROM vsp_values WHERE status<>'ok'"),
            "review_models": db.val("SELECT COUNT(*) FROM vsp_review"), "generic": sum(1 for u in us if u["generic"])}


# ---------------------------------------------------------------------------
# داده‌ی آغازین از vehicles-full.xlsx
# ---------------------------------------------------------------------------

def ensure_defaults() -> None:
    if db.val("SELECT COUNT(*) FROM vsp_attrs"):
        return
    now = _now()
    for i, (k, col, n, en, lvl) in enumerate(DIMS):
        db.ex("INSERT INTO vsp_attrs(key, name, name_en, kind, type, unit, level, options, hint, image, sort, active, source_col, created_at, updated_at) "
              "VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)", [k, n, en, "dim", "enum", "", lvl, "[]", "", "", i, 1, col, now, now])
    for i, (k, n, typ, unit_, lvl, opts, hint) in enumerate(ATTRS):
        db.ex("INSERT INTO vsp_attrs(key, name, name_en, kind, type, unit, level, options, hint, image, sort, active, source_col, created_at, updated_at) "
              "VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)", [k, n, "", "attr", typ, unit_, lvl, json.dumps(opts or [], ensure_ascii=False), hint, "", 20 + i, 1, "", now, now])


def import_file(path: Path | None = None, actor: str = "system") -> dict:
    """ورود vehicles-full.xlsx: نام و اسلاگ برند/مدل/تیپ، مقدارهای شش طبقه با منبع «فایل، ردیف n» و برگه‌ی review.
    مقدار فارسی مرجع است؛ مقدار انگلیسی ناسازگار فقط در نام انگلیسی مقدار نگه داشته می‌شود."""
    from openpyxl import load_workbook

    from ..vehicles import service as vs
    ensure_defaults()
    path = path or DATA_FILE
    wb = load_workbook(path, read_only=True)
    rows = list(wb["vehicles"].iter_rows(values_only=True))
    head = [str(h or "") for h in rows[0]]
    rows = [dict(zip(head, r)) for r in rows[1:] if r and r[0]]
    vs.import_rows([{k: r.get(k) for k in ("brand", "brand_en", "brand_slug", "model", "model_en", "model_slug", "type", "type_en", "type_slug")}
                    for r in rows], actor)
    lookup = list(wb["lookup"].iter_rows(values_only=True))[1:] if "lookup" in wb.sheetnames else []
    known_lookup = {(c, v) for c, v, *_ in lookup}
    dim_by_col = {a["source_col"]: a["key"] for a in db.q("SELECT key, source_col FROM vsp_attrs WHERE kind='dim' AND source_col<>''")}
    existing = {(r["attr_key"], r["name"]): r["slug"] for r in db.q("SELECT attr_key, name, slug FROM vsp_dim_values")}

    def slug_for(key, name, en, review=0):
        if (key, name) in existing:
            return existing[(key, name)]
        base = re.sub(r"[^a-z0-9]+", "-", str(en or "").lower()).strip("-") or f"v{len(existing) + 1}"
        s, n = base, 1
        while db.q1("SELECT id FROM vsp_dim_values WHERE attr_key=? AND slug=?", [key, s]):
            n += 1
            s = f"{base}-{n}"
        db.ex("INSERT INTO vsp_dim_values(attr_key, slug, name, name_en, image, sort, review) VALUES(?,?,?,?,?,?,?)",
              [key, s, name, en or "", "", len(existing), review])
        existing[(key, name)] = s
        return s

    for c, v, en, slug, _n in lookup:
        if c in dim_by_col and v and (dim_by_col[c], v) not in existing:
            key = dim_by_col[c]
            if slug and not db.q1("SELECT id FROM vsp_dim_values WHERE attr_key=? AND slug=?", [key, slug]):
                db.ex("INSERT INTO vsp_dim_values(attr_key, slug, name, name_en, image, sort, review) VALUES(?,?,?,?,?,?,?)",
                      [key, slug, v, en or "", "", len(existing), 0])
                existing[(key, v)] = slug
            else:
                slug_for(key, v, en)
    brands = {norm(r["name"]): r["id"] for r in db.q("SELECT id, name FROM veh_brands")}
    models = {(r["brand_id"], norm(r["name"])): r["id"] for r in db.q("SELECT id, brand_id, name FROM veh_models")}
    trims = {(r["model_id"], norm(r["name"])): r["id"] for r in db.q("SELECT id, model_id, name FROM veh_trims")}
    now = _now()
    batch, seen = [], 0
    for i, r in enumerate(rows, start=2):
        bid = brands.get(norm(str(r["brand"])))
        mid = models.get((bid, norm(str(r["model"])))) if bid else None
        if not mid:
            continue
        t = str(r.get("type") or "").strip()
        tid = trims.get((mid, norm(t))) if t else None
        level, eid = ("trim", tid) if tid else ("model", mid)
        seen += 1
        for col, key in dim_by_col.items():
            v = r.get(col)
            if not v:
                continue
            review = 0 if (col, v) in known_lookup or not lookup else 1
            s = slug_for(key, str(v).strip(), r.get(col + "_en"), review)
            batch.append([level, eid, key, s, "file", f"vehicles-full.xlsx، ردیف {i}", "", "ok", actor, now])
    c = db.conn()
    with db._lock:  # noqa: SLF001
        c.executemany("INSERT INTO vsp_values(level, entity_id, key, value, source, source_ref, confidence, status, actor, updated_at) "
                      "VALUES(?,?,?,?,?,?,?,?,?,?) ON CONFLICT(level, entity_id, key) DO UPDATE SET value=excluded.value, "
                      "source=excluded.source, source_ref=excluded.source_ref, updated_at=excluded.updated_at "
                      "WHERE vsp_values.source='file'", batch)
        c.commit()
    if "review" in wb.sheetnames:
        db.ex("DELETE FROM vsp_review")
        for r in list(wb["review"].iter_rows(values_only=True))[1:]:
            if not r or not r[0]:
                continue
            bid = brands.get(norm(str(r[0])))
            mid = models.get((bid, norm(str(r[2])))) if bid else None
            if mid:
                db.ex("INSERT OR IGNORE INTO vsp_review(model_id, empty_cols, note, rows) VALUES(?,?,?,?)", [mid, r[4] or "", r[5] or "", r[6] or 1])
    _bump()
    db.log("system", None, f"مشخصه‌های خودرو از {path.name}: {seen} ردیف، {len(batch)} مقدار ({actor}).")
    return {"rows": seen, "values": len(batch), "dim_values": len(existing)}


def seed() -> None:
    ensure_defaults()
    if not db.val("SELECT COUNT(*) FROM vsp_values") and DATA_FILE.exists():
        import_file(DATA_FILE)


# ---------------------------------------------------------------------------
# مجموعه‌های خودرو
# ---------------------------------------------------------------------------

_SET_MEMO: dict = {}


def _set_refs(rule) -> set[int]:
    """شناسه‌ی گروه‌هایی که یک قاعده مستقیم به آن‌ها ارجاع می‌دهد."""
    rule = rule or {}
    out = set()
    if rule.get("mode") == "set":
        out |= {int(x) for x in (rule.get("set_ids") or ([rule["set_id"]] if rule.get("set_id") else []))}
    for c in [c for g in rule.get("groups") or [] for c in g] + list(rule.get("exclude") or []):
        if c.get("t") == "set":
            out |= {int(x) for x in c.get("v") or []}
    return out


def _set_keys(sid: int, stack: tuple = ()) -> set[str]:
    """واحدهای خودروی یک گروه (با گروه‌های تودرتو)؛ دور در ارجاع‌ها نادیده گرفته می‌شود."""
    sid = int(sid)
    key = sid
    if key in _SET_MEMO:
        return _SET_MEMO[key]
    if sid in stack:
        return set()
    r = db.q1("SELECT rule FROM vsp_sets WHERE id=? AND deleted=0", [sid])
    keys = set(_resolve(db.jload(r["rule"], {}) or {}, None, stack + (sid,))) if r else set()
    _SET_MEMO[key] = keys
    return keys


_ver = [0]


def set_graph() -> dict:
    """گراف گروه‌ها: برای هر گروه، زیرگروه‌ها (اعضای آن) و گروه‌های والد (گروه‌هایی که آن را در بر دارند)."""
    rows = {r["id"]: db.jload(r["rule"], {}) or {} for r in db.q("SELECT id, rule FROM vsp_sets WHERE deleted=0")}
    children = {sid: sorted(_set_refs(rule) & set(rows)) for sid, rule in rows.items()}
    parents: dict = {sid: [] for sid in rows}
    for sid, ch in children.items():
        for c in ch:
            parents.setdefault(c, []).append(sid)
    return {"children": children, "parents": parents}


def set_usage(sid: int) -> dict:
    """کجا از این گروه استفاده شده است: گروه‌های والد و رکوردهای کاتالوگ."""
    g = set_graph()
    recs = []
    try:
        for r in db.q("SELECT id, kind, title, compat_json FROM c3_records WHERE deleted=0"):
            if int(sid) in _set_refs(db.jload(r["compat_json"], {}) or {}):
                recs.append({"id": r["id"], "kind": r["kind"], "title": r["title"]})
    except Exception:  # noqa: BLE001 — ماژول کاتالوگ خاموش
        pass
    return {"parents": g["parents"].get(int(sid), []), "children": g["children"].get(int(sid), []), "records": recs}


def sets() -> list[dict]:
    out = []
    g = set_graph()
    for r in db.q("SELECT * FROM vsp_sets WHERE deleted=0 ORDER BY id"):
        r = dict(r)
        r["rule"] = db.jload(r["rule"], {}) or {}
        r["count"] = len(resolve(r["rule"]))
        r["text"] = describe_rule(r["rule"])
        r["children"] = g["children"].get(r["id"], [])
        r["parents"] = g["parents"].get(r["id"], [])
        out.append(r)
    return out


def save_set(data: dict, sid: int | None = None, actor: str = "ui") -> dict:
    name = str(data.get("name") or "").strip()
    rule = normalize_rule(data.get("rule") or {"mode": "all"})
    if sid:
        # گروه می‌تواند از گروه‌های دیگر ساخته شود، ولی نه از خودش (مستقیم یا با واسطه)
        seen, todo = set(), list(_set_refs(rule))
        while todo:
            x = todo.pop()
            if x == int(sid):
                raise ValueError("این گروه (مستقیم یا با واسطه) خودش را در بر می‌گیرد؛ ارجاع دوری مجاز نیست.")
            if x in seen:
                continue
            seen.add(x)
            r0 = db.q1("SELECT rule FROM vsp_sets WHERE id=? AND deleted=0", [x])
            todo += list(_set_refs(db.jload(r0["rule"], {}) or {})) if r0 else []
    if sid:
        cur = db.q1("SELECT * FROM vsp_sets WHERE id=? AND deleted=0", [sid])
        if not cur:
            raise ValueError("مجموعه پیدا نشد.")
        db.update("vsp_sets", sid, **{"name": name or cur["name"], "description": data.get("description", cur["description"]),
                                    "rule": json.dumps(rule, ensure_ascii=False), "image": data.get("image", cur["image"]), "updated_at": _now()})
    else:
        if not name:
            raise ValueError("نام مجموعه لازم است.")
        sid = db.ex("INSERT INTO vsp_sets(name, description, rule, image, deleted, created_at, updated_at) VALUES(?,?,?,?,0,?,?)",
                    [name, data.get("description") or "", json.dumps(rule, ensure_ascii=False), data.get("image") or "", _now(), _now()])
    r = dict(db.q1("SELECT * FROM vsp_sets WHERE id=?", [sid]))
    revisions.record("vehicle_set", sid, {"name": r["name"], "description": r["description"], "rule": rule}, actor)
    _ver[0] += 1
    _SET_MEMO.clear()
    return next(x for x in sets() if x["id"] == sid)


def delete_set(sid: int, actor: str = "ui", force: bool = False) -> dict:
    use = set_usage(sid)
    if (use["parents"] or use["records"]) and not force:
        raise ValueError(f"این گروه در {len(use['parents'])} گروه دیگر و {len(use['records'])} رکورد کاتالوگ استفاده شده است؛ "
                         "اول آن‌ها را عوض کنید یا با force حذف کنید (آن شرط دیگر خودرویی پیدا نمی‌کند).")
    _ver[0] += 1
    _SET_MEMO.clear()
    db.ex("UPDATE vsp_sets SET deleted=1, updated_at=? WHERE id=?", [_now(), sid])
    revisions.record("vehicle_set", sid, {"deleted": True}, actor, "delete")
    return {"ok": True}


# ---------------------------------------------------------------------------
# قاعده‌ی سازگاری
# ---------------------------------------------------------------------------
# {"mode": "all"|"none"|"rules"|"set"|"derived", "groups": [[cond]], "exclude": [cond], "set_id": N}
# cond: {"t":"dim","k":..,"v":[slug]} | {"t":"attr","k":..,"v":[..],"op":"in|>=|<=|between"} |
#       {"t":"veh","v":[{"l":"b|m|t|u","id":N} | {"l":..,"slug":"brand/model/trim"}]}

def _veh_ref(s: dict) -> dict:
    lvl = {"brand": "b", "model": "m", "trim": "t", "u": "u"}.get(s.get("l"), s.get("l"))
    if lvl not in ("b", "m", "t", "u"):
        raise ValueError("سطح خودروی مشخص باید b (برند)، m (مدل)، t (تیپ) یا u (واحد) باشد.")
    if s.get("id"):
        return {"l": lvl, "id": s["id"]} if lvl != "u" else {"l": "u", "id": str(s["id"])}
    slug = str(s.get("slug") or "").strip("/")
    parts = slug.split("/")
    idx = index()
    if lvl == "b":
        b = next((x for x in idx["brands"].values() if x["slug"] == parts[0]), None)
        if b:
            return {"l": "b", "id": b["id"]}
    else:
        hit = next((u for u in idx["units"] if u["brand_slug"] == parts[0] and len(parts) > 1 and u["model_slug"] == parts[1]
                    and (lvl == "m" or (len(parts) > 2 and u["trim_slug"] == parts[2]))), None)
        if hit:
            return {"l": "m", "id": hit["model_id"]} if lvl == "m" else {"l": "t", "id": hit["trim_id"]}
    raise ValueError(f"خودروی «{slug}» در بانک پیدا نشد.")


def normalize_rule(rule) -> dict:
    if not rule:
        return {"mode": "none"}
    if isinstance(rule, dict) and "all" in rule and "mode" not in rule:  # قالب نسخه‌ی پیشین
        if rule.get("all"):
            return {"mode": "all"}
        m = {"brand": "b", "model": "m", "trim": "t"}
        return {"mode": "rules", "groups": [[{"t": "veh", "v": [{"l": m.get(x.get("t"), "b"), "id": x.get("id")} for x in rule.get("items") or []]}]],
                "exclude": []}
    mode = rule.get("mode") or "rules"
    if mode not in ("all", "none", "rules", "set", "derived"):
        raise ValueError("حالت قاعده‌ی سازگاری نامعتبر است.")
    if mode == "set":
        ids = [int(x) for x in (rule.get("set_ids") or ([rule["set_id"]] if rule.get("set_id") else []))]
        if not ids:
            raise ValueError("دست‌کم یک گروه خودرو لازم است.")
        for x in ids:
            if not db.q1("SELECT id FROM vsp_sets WHERE id=? AND deleted=0", [x]):
                raise ValueError(f"گروه خودروی {x} پیدا نشد.")
        out = {"mode": "set", "set_id": ids[0], "exclude": [_norm_cond(c) for c in rule.get("exclude") or []]}
        if len(ids) > 1:
            out["set_ids"] = ids
        return out
    out = {"mode": mode}
    if mode in ("rules", "derived"):
        out["groups"] = [[_norm_cond(c) for c in g] for g in (rule.get("groups") or []) if g]
        out["exclude"] = [_norm_cond(c) for c in rule.get("exclude") or []]
    for k in ("note", "legacy"):
        if rule.get(k):
            out[k] = rule[k]
    return out


def _norm_cond(c: dict) -> dict:
    t = c.get("t")
    if t == "veh":
        return {"t": "veh", "v": [_veh_ref(s) for s in c.get("v") or []]}
    if t == "set":
        ids = [int(x) for x in (c.get("v") if isinstance(c.get("v"), list) else [c.get("v")]) if x not in (None, "")]
        for x in ids:
            if not db.q1("SELECT id FROM vsp_sets WHERE id=? AND deleted=0", [x]):
                raise ValueError(f"گروه خودروی {x} پیدا نشد.")
        return {"t": "set", "v": ids}
    if t not in ("dim", "attr"):
        raise ValueError("نوع شرط باید dim، attr، veh یا set (گروه خودرو) باشد.")
    a = db.q1("SELECT * FROM vsp_attrs WHERE key=?", [c.get("k")])
    if not a:
        raise ValueError(f"مشخصه‌ی «{c.get('k')}» تعریف نشده است.")
    op = c.get("op") or "in"
    if op not in ("in", ">=", "<=", "between"):
        raise ValueError("عملگر شرط نامعتبر است.")
    vals = [str(x) for x in (c.get("v") if isinstance(c.get("v"), list) else [c.get("v")]) if x not in (None, "")]
    return {"t": a["kind"], "k": a["key"], "op": op, "v": vals}


def _match(u: dict, c: dict, stack: tuple = ()) -> bool:
    if c["t"] == "set":
        return any(u["key"] in _set_keys(x, stack) for x in c["v"])
    if c["t"] == "veh":
        for s in c["v"]:
            if s["l"] == "b" and s["id"] == u["brand_id"] and not u["generic"]:
                return True
            if s["l"] == "m" and s["id"] == u["model_id"]:
                return True
            if s["l"] == "t" and s["id"] == u["trim_id"]:
                return True
            if s["l"] == "u" and s["id"] == u["key"]:
                return True
        return False
    v = value_of(u, c["k"])
    if v in (None, ""):
        return False
    if c.get("op", "in") == "in":
        return str(v) in c["v"]
    try:
        x = float(v)
        nums = [float(y) for y in c["v"]]
    except ValueError:
        return False
    if c["op"] == ">=":
        return x >= nums[0]
    if c["op"] == "<=":
        return x <= nums[0]
    return len(nums) > 1 and nums[0] <= x <= nums[1]


def _explicit(c: dict) -> bool:
    return c["t"] == "veh" and any(s["l"] in ("m", "t", "u") for s in c["v"])


def resolve(rule, derived_units: set | None = None) -> list[str]:
    """کلید واحدهای سازگار. مدل‌های «عمومی» (سایر مدل‌ها) فقط با انتخاب صریح مدل یا تیپ می‌آیند.
    گروه‌های خودرو تودرتو هستند: شرط {"t": "set", "v": [شناسه‌ها]} یا حالت set با یک یا چند گروه (اجتماع)."""
    return _resolve(normalize_rule(rule), derived_units, ())


def _resolve(rule, derived_units, stack: tuple) -> list[str]:
    mode = rule.get("mode")
    units = index()["units"]
    for x in _set_refs(rule):  # گروه‌های ارجاعی یک بار حساب شوند، نه برای هر خودرو
        _set_keys(x, stack)
    if mode == "none":
        return []
    if mode == "set":
        ids = rule.get("set_ids") or [rule["set_id"]]
        base = set()
        for x in ids:
            base |= _set_keys(x, stack)
        return [u["key"] for u in units if u["key"] in base and not any(_match(u, c, stack) for c in rule.get("exclude") or [])]
    groups = rule.get("groups") or []
    out = []
    for u in units:
        if mode == "derived" and derived_units is not None and u["key"] not in derived_units:
            continue
        if mode == "all":
            ok = not u["generic"]
        elif groups:
            ok = any(all(_match(u, c, stack) for c in g) and (not u["generic"] or any((_explicit(c) or c["t"] == "set") and _match(u, c, stack) for c in g))
                     for g in groups)
        else:
            ok = mode == "derived" or not u["generic"]
        if ok and any(_match(u, c, stack) for c in rule.get("exclude") or []):
            ok = False
        if ok:
            out.append(u["key"])
    return out


def explain(rule, ukey: str) -> str:
    """چرا این خودرو با این قاعده سازگار است (یا نیست)."""
    rule = normalize_rule(rule)
    u = unit(ukey)
    if rule["mode"] == "all":
        return "قاعده «همه‌ی خودروها» است." if not u["generic"] else "مدل عمومی فقط با انتخاب صریح می‌آید."
    for c in rule.get("exclude") or []:
        if _match(u, c):
            return "استثنا: " + cond_text(c)
    for g in rule.get("groups") or []:
        if all(_match(u, c) for c in g):
            return "شرط: " + " و ".join(cond_text(c) for c in g)
    return "با هیچ گروه شرطی جور نیست."


def cond_text(c: dict) -> str:
    if c["t"] == "set":
        names = [(db.q1("SELECT name FROM vsp_sets WHERE id=?", [x]) or {"name": "?"})["name"] for x in c["v"]]
        return "گروه " + " یا ".join(f"«{n}»" for n in names)
    if c["t"] == "veh":
        idx = index()
        names = []
        for s in c["v"][:4]:
            if s["l"] == "b":
                names.append("همه‌ی " + idx["brands"].get(s["id"], {}).get("name", "?"))
            elif s["l"] == "m":
                m = idx["models"].get(s["id"]) or {}
                names.append(f"{idx['brands'].get(m.get('brand_id'), {}).get('name', '')} {m.get('name', '?')}".strip())
            elif s["l"] == "t":
                u = idx["by_key"].get(f"t{s['id']}")
                names.append(u["title"] if u else "?")
            else:
                u = idx["by_key"].get(s["id"])
                names.append(u["title"] if u else "?")
        more = f" و {len(c['v']) - 4} مورد دیگر" if len(c["v"]) > 4 else ""
        return "، ".join(names) + more
    a = attribute(c["k"])
    if a["kind"] == "dim":
        vals = [_display(a, v) for v in c["v"]]
    else:
        vals = c["v"]
    op = {"in": "", ">=": "≥ ", "<=": "≤ ", "between": "بین "}[c.get("op", "in")]
    joined = " و ".join(vals) if c.get("op") == "between" else " یا ".join(vals)
    return f"{a['name']} {op}{joined}".strip()


def describe_rule(rule) -> str:
    rule = normalize_rule(rule)
    m = rule.get("mode")
    if m == "all":
        return "همه‌ی خودروها"
    if m == "none":
        return "تعریف‌نشده"
    ex = "، ".join(cond_text(c) for c in rule.get("exclude") or [])
    ex = f"، به‌جز {ex}" if ex else ""
    if m == "set":
        names = [(db.q1("SELECT name FROM vsp_sets WHERE id=?", [x]) or {"name": "?"})["name"] for x in (rule.get("set_ids") or [rule["set_id"]])]
        return ("گروه " if len(names) == 1 else "گروه‌های ") + " + ".join(f"«{n}»" for n in names) + ex
    gs = [" و ".join(cond_text(c) for c in g) for g in rule.get("groups") or []]
    base = "برگرفته از اجزا" if m == "derived" else ""
    body = " یا ".join(gs)
    if base and body:
        return f"{base}، محدود به {body}{ex}"
    return (body or base or "همه") + ex


def dependency_warnings(rule) -> list[str]:
    """شرط‌هایی که به ویژگی کم‌پر وابسته‌اند."""
    rule = normalize_rule(rule)
    fill = _fill_counts()
    total = len(index()["units"]) or 1
    out = []
    for g in (rule.get("groups") or []) + [rule.get("exclude") or []]:
        for c in g:
            if c["t"] == "attr" and fill.get(c["k"], 0) / total < 0.5:
                a = attribute(c["k"])
                out.append(f"«{a['name']}» فقط برای {fill.get(c['k'], 0)} خودرو از {total} پر شده؛ بقیه با این شرط جور نمی‌شوند.")
    return sorted(set(out))


def preview(rule, sample: int = 12) -> dict:
    keys = resolve(rule)
    idx = index()
    return {"rule": normalize_rule(rule), "count": len(keys), "total": len(idx["units"]),
            "text": describe_rule(rule), "warnings": dependency_warnings(rule), "sample": [idx["by_key"][k]["title"] for k in keys[:sample]]}


def expand(keys: list[str]) -> list[dict]:
    """فهرست گسترش‌یافته‌ی brand/model/type، فشرده تا بالاترین سطح ممکن (برای خروجی)."""
    idx = index()
    ks = set(keys)
    out = []
    by_brand: dict[int, list] = {}
    for u in idx["units"]:
        by_brand.setdefault(u["brand_id"], []).append(u)
    for bid, us in by_brand.items():
        real = [u for u in us if not u["generic"]]
        if real and all(u["key"] in ks for u in real) and not any(u["key"] in ks for u in us if u["generic"]):
            out.append({"brand_slug": idx["brands"][bid]["slug"]})
            continue
        by_model: dict[int, list] = {}
        for u in us:
            by_model.setdefault(u["model_id"], []).append(u)
        for mid, ms in by_model.items():
            if all(u["key"] in ks for u in ms):
                out.append({"brand_slug": ms[0]["brand_slug"], "model_slug": ms[0]["model_slug"]})
            else:
                out += [{"brand_slug": u["brand_slug"], "model_slug": u["model_slug"], "type_slug": u["trim_slug"]} for u in ms if u["key"] in ks]
    return out


def _restore_set(sid: int, snap: dict, actor: str) -> None:
    db.update("vsp_sets", sid, **{"name": snap.get("name", ""), "description": snap.get("description", ""),
                                "rule": json.dumps(snap.get("rule") or {"mode": "all"}, ensure_ascii=False), "deleted": 1 if snap.get("deleted") else 0,
                                "updated_at": _now()})


def _restore_values(level):
    def fn(eid: int, snap: dict, actor: str) -> None:
        db.ex("DELETE FROM vsp_values WHERE level=? AND entity_id=?", [level, eid])
        for k, v in (snap or {}).items():
            db.ex("INSERT INTO vsp_values(level, entity_id, key, value, source, source_ref, confidence, status, actor, updated_at) VALUES(?,?,?,?,?,?,?,?,?,?)",
                  [level, eid, k, v["value"], v.get("source") or "manual", "", "", v.get("status") or "ok", actor, _now()])
        _bump()
    return fn


revisions.register_restorer("vehicle_set", _restore_set)
for _lv in LEVELS:
    revisions.register_restorer(f"vspec_{_lv}", _restore_values(_lv))
revisions.ENTITY_LABELS.update({"vehicle_set": "مجموعه‌ی خودرو", "vehicle_attr": "مشخصه‌ی خودرو", "vspec_brand": "مشخصات برند خودرو",
                                "vspec_model": "مشخصات مدل خودرو", "vspec_trim": "مشخصات تیپ خودرو"})
