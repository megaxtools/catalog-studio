"""پل داده‌ی رابط نسخه‌ی ۳ و ماژول‌های دامنه.

رابط (همان پروتوتایپ ۳.۲) وضعیتش را در ذخیره‌ی مشترک نگه می‌دارد؛ این پل هر تغییر رابط را روی جدول‌های دامنه هم اعمال
می‌کند تا API، MCP، خروجی و انتشار همان داده را ببینند، و برعکس، تغییرهای API و MCP را به ذخیره‌ی مشترک می‌برد تا در رابط
دیده شوند.

| رابط | دامنه |
|---|---|
| `col:services` / `col:packages` (+ `stages`) | `catalog3` (c3_records) |
| `col:units` (طبقه‌ها) و `col:vattr` (ویژگی‌ها) | `vehicle_specs` (vsp_values) |
| `col:tax` و `col:rels` | `taxonomy` |
| `col:vsets` | `vsp_sets` |

شناسه‌های رابط (b<n>، m<n>، u<n> از ترتیب فایل خودروها، و کدهای معماری اطلاعات مثل G01-C01) با اسلاگ و کد به شناسه‌های
دامنه نگاشت می‌شوند. فقط فیلدهایی که در رابط ویرایش شده‌اند به دامنه می‌روند، تا تبدیل دقیق r1 دست‌نخورده بماند.
"""
from __future__ import annotations

import contextvars
import json
import re

from ... import db
from . import service as ui

ACTIVE = contextvars.ContextVar("ui3_bridge_active", default=False)
STAGE_UI2DOM = {"raw": "raw", "work": "editing", "review": "review", "fix": "fix", "ready": "ready"}
STAGE_DOM2UI = {"raw": "raw", "editing": "work", "review": "review", "fix": "fix", "ready": "ready", "catalog": "live"}
ATTR_UI2DOM = {"oil_l": "oil_capacity"}
ATTR_DOM2UI = {v: k for k, v in ATTR_UI2DOM.items()}
FA = str.maketrans("۰۱۲۳۴۵۶۷۸۹", "0123456789")
TO_FA = str.maketrans("0123456789", "۰۱۲۳۴۵۶۷۸۹")
UI_PROV = {"THR": "tehran", "ALB": "alborz", "ESF": "isfahan", "KHR": "khorasan-razavi", "FAR": "fars", "AZS": "east-azerbaijan",
           "AZG": "west-azerbaijan", "ARD": "ardabil", "BSH": "bushehr", "CHB": "chaharmahal-bakhtiari", "KHS": "south-khorasan",
           "KHN": "north-khorasan", "KHZ": "khuzestan", "ZAN": "zanjan", "SMN": "semnan", "SIS": "sistan-baluchestan", "QAZ": "qazvin",
           "QOM": "qom", "KRD": "kurdistan", "KRM": "kerman", "KSH": "kermanshah", "KBA": "kohgiluyeh-boyerahmad", "GOL": "golestan",
           "GIL": "gilan", "LOR": "lorestan", "MAZ": "mazandaran", "MRK": "markazi", "HRM": "hormozgan", "HMD": "hamadan", "YZD": "yazd",
           "ILM": "ilam"}
_maps: dict = {"sig": None}


def _vmaps() -> dict:
    """نگاشت شناسه‌های خودروی رابط (ترتیب فایل منبع) به شناسه‌های دامنه، و برعکس."""
    sig = (db.val("SELECT COUNT(*) FROM veh_trims"), db.val("SELECT COUNT(*) FROM veh_models"), db.val("SELECT MAX(updated_at) FROM veh_models"))
    if _maps.get("sig") == sig:
        return _maps
    V = json.loads(ui.data_js().read_text(encoding="utf-8").split("window.MC=", 1)[1].rstrip().rstrip(";"))["vehicles"]
    bdom = {r["slug"]: r["id"] for r in db.q("SELECT id, slug FROM veh_brands")}
    mdom = {(r["brand_id"], r["slug"]): r["id"] for r in db.q("SELECT id, brand_id, slug FROM veh_models")}
    tdom = {(r["model_id"], r["slug"]): r["id"] for r in db.q("SELECT id, model_id, slug FROM veh_trims")}
    b, m, u = {}, {}, {}
    for bid, slug, *_ in V["brands"]:
        b[f"b{bid}"] = bdom.get(slug)
    mb = {}
    for mid, bid, slug, *_ in V["models"]:
        dbid = b.get(f"b{bid}")
        m[f"m{mid}"] = mdom.get((dbid, slug))
        mb[mid] = bid
    base_d = {}
    for uid_, mid, slug, _n, _en, d, _row in V["units"]:
        dm = m.get(f"m{mid}")
        tid = tdom.get((dm, slug)) if slug else None
        u[f"u{uid_}"] = ("trim", tid) if tid else ("model", dm)
        base_d[f"u{uid_}"] = d
    _maps.update(sig=sig, b=b, m=m, u=u, dims=V["dims"], base_d=base_d,
                 rb={v: k for k, v in b.items() if v}, rm={v: k for k, v in m.items() if v},
                 ru={(lv, i): k for k, (lv, i) in u.items() if i})
    return _maps


def _dim_slug(key: str, name: str) -> str | None:
    r = db.q1("SELECT slug FROM vsp_dim_values WHERE attr_key=? AND name=? AND merged_into IS NULL AND deleted=0", [key, name])
    return r["slug"] if r else None


def _dim_name(key: str, slug: str) -> str | None:
    r = db.q1("SELECT name FROM vsp_dim_values WHERE attr_key=? AND slug=?", [key, slug])
    return r["name"] if r else None


# ---------------------------------------------------------------------------
# قاعده‌ی سازگاری
# ---------------------------------------------------------------------------

def rule_ui2dom(rule: dict | None) -> dict:
    if not rule:
        return {"mode": "none"}
    mp = _vmaps()
    mode = rule.get("mode") or "all"
    def cond(c):
        if c.get("t") == "set":
            return {"t": "set", "v": [x for x in (_map_get("vset", i) for i in c.get("v") or []) if x]}
        if c.get("t") == "dim":
            return {"t": "dim", "k": c["k"], "v": [s for s in (_dim_slug(c["k"], n) for n in c.get("v") or []) if s]}
        if c.get("t") == "attr":
            return {"t": "attr", "k": ATTR_UI2DOM.get(c["k"], c["k"]), "op": c.get("op") or "in", "v": [str(x).translate(FA) for x in c.get("v") or []]}
        out = []
        for s in c.get("v") or []:
            if s.get("l") == "b" and mp["b"].get(s["id"]):
                out.append({"l": "b", "id": mp["b"][s["id"]]})
            elif s.get("l") == "m" and mp["m"].get(s["id"]):
                out.append({"l": "m", "id": mp["m"][s["id"]]})
            elif s.get("l") == "u" and s["id"] in mp["u"] and mp["u"][s["id"]][1]:
                lv, i = mp["u"][s["id"]]
                out.append({"l": "t" if lv == "trim" else "m", "id": i})
        return {"t": "veh", "v": out}
    if mode == "set":
        ids = [x for x in (_map_get("vset", i) for i in (rule.get("sets") or ([rule["set"]] if rule.get("set") else []))) if x]
        ex = [cond(c) for c in rule.get("exclude") or []]
        return {"mode": "set", "set_id": ids[0], **({"set_ids": ids} if len(ids) > 1 else {}), "exclude": ex} if ids else {"mode": "none"}
    out = {"mode": mode if mode in ("all", "none", "rules", "derived") else "all",
           "groups": [[cond(c) for c in g] for g in rule.get("groups") or [] if g], "exclude": [cond(c) for c in rule.get("exclude") or []]}
    if rule.get("legacy"):
        out["legacy"] = {"compatibility_mode": "class", "vehicle_class_ids": rule["legacy"]}
        out["note"] = "کلاس قدیمی نگاشت‌نشده"
    return out


def rule_dom2ui(rule: dict | None) -> dict:
    rule = rule or {"mode": "all"}
    mp = _vmaps()
    def cond(c):
        if c.get("t") == "set":
            return {"t": "set", "v": [x for x in (_map_rev("vset", i) for i in c.get("v") or []) if x]}
        if c.get("t") == "dim":
            return {"t": "dim", "k": c["k"], "v": [n for n in (_dim_name(c["k"], s) for s in c.get("v") or []) if n]}
        if c.get("t") == "attr":
            k = ATTR_DOM2UI.get(c["k"], c["k"])
            vals = [str(x).translate(TO_FA) if k in ("cylinders", "doors") else x for x in c.get("v") or []]
            return {"t": "attr", "k": k, **({"op": c["op"]} if c.get("op") and c["op"] != "in" else {}), "v": vals}
        out = []
        for s in c.get("v") or []:
            if s["l"] == "b" and s["id"] in mp["rb"]:
                out.append({"l": "b", "id": mp["rb"][s["id"]]})
            elif s["l"] == "m" and ("model", s["id"]) in mp["ru"] and s["id"] not in mp["rm"]:
                out.append({"l": "u", "id": mp["ru"][("model", s["id"])]})
            elif s["l"] == "m" and s["id"] in mp["rm"]:
                out.append({"l": "m", "id": mp["rm"][s["id"]]})
            elif s["l"] == "t" and ("trim", s["id"]) in mp["ru"]:
                out.append({"l": "u", "id": mp["ru"][("trim", s["id"])]})
        return {"t": "veh", "v": out}
    if rule.get("mode") == "set":
        ids = [x for x in (_map_rev("vset", i) for i in (rule.get("set_ids") or [rule.get("set_id")])) if x]
        return {"mode": "set", "set": ids[0] if ids else "", "sets": ids, "groups": [], "exclude": [cond(c) for c in rule.get("exclude") or []]}
    out = {"mode": rule.get("mode") or "all", "groups": [[cond(c) for c in g] for g in rule.get("groups") or []],
           "exclude": [cond(c) for c in rule.get("exclude") or []]}
    if (rule.get("legacy") or {}).get("vehicle_class_ids"):
        out["legacy"] = rule["legacy"]["vehicle_class_ids"]
    return out


# ---------------------------------------------------------------------------
# نگاشت شناسه‌ها (مجموعه‌ها و گره‌های تازه)
# ---------------------------------------------------------------------------

def _map_get(kind: str, ui_id) -> int | None:
    r = db.q1("SELECT domain_id FROM u3_map WHERE kind=? AND ui_id=?", [kind, str(ui_id)])
    return r["domain_id"] if r else None


def _map_rev(kind: str, dom_id) -> str | None:
    r = db.q1("SELECT ui_id FROM u3_map WHERE kind=? AND domain_id=?", [kind, dom_id])
    return r["ui_id"] if r else None


def _map_set(kind: str, ui_id, dom_id) -> None:
    db.ex("INSERT OR REPLACE INTO u3_map(kind, ui_id, domain_id) VALUES(?,?,?)", [kind, str(ui_id), dom_id])


# ---------------------------------------------------------------------------
# خدمات و پکیج‌ها
# ---------------------------------------------------------------------------

def _c3_for(kind: str, ui_id: str, full: dict | None):
    from ..catalog3 import service as c3
    if kind == "service":
        pid = ui_id.split("-", 1)[1]
        r = db.q1("SELECT id FROM c3_records WHERE kind='service' AND deleted=0 AND json_extract(values_json, '$.id')=?", [int(pid)]) if pid.isdigit() else None
    else:
        r = db.q1("SELECT id FROM c3_records WHERE kind='package' AND deleted=0 AND slug=?", [ui_id.split("-", 1)[1]])
    if not r:
        mapped = _map_get("c3_" + kind, ui_id)
        if mapped:
            return c3.get(kind, mapped)
        if full and full.get("title") and full.get("slug"):
            rec = c3.create(kind, {"title": full["title"], "slug": full["slug"]}, "ui", origin="manual")
            _map_set("c3_" + kind, ui_id, rec["id"])
            return rec
        return None
    return c3.get(kind, r["id"])


def _li(items) -> str:
    return "".join(f"<li>{x}</li>" for x in items or [])


def _price_ui2dom(kind: str, cur: dict, p: dict) -> dict:
    price = json.loads(json.dumps(cur or {}))
    price["ui"] = p
    items = price.setdefault("items", [])
    rules = p.get("rules") or {}
    off = price.setdefault("offer", {})
    off["max_discount"] = rules.get("maxDisc", off.get("max_discount"))
    off["max_vip"] = rules.get("maxVip", off.get("max_vip"))
    first = (p.get("items") or [{}])[0] if p.get("items") else {}
    vals = first.get("vals") or {}
    if kind == "service":
        off["pricing_mode"] = "vendor_set" if rules.get("vendorSets", True) else "regulated"
        base = next((i for i in items if i.get("role") in ("base", "approved")), None)
        if base is not None:
            mn = vals.get("min", vals.get("amount"))
            if mn is not None:
                base.setdefault("values", {})["min"] = mn
    appr = next((i for i in items if i.get("role") == "approved" and i.get("rows")), None)
    uapp = next((i for i in p.get("items") or [] if i.get("table")), None)
    if appr and uapp:
        norm = lambda s: re.sub(r"[\s‌]", "", str(s)).translate(FA)  # noqa: E731
        tbl = {norm(k): v.get("amount") for k, v in (uapp.get("table") or {}).items()}
        for row in appr["rows"]:
            if norm(row["value"]) in tbl and tbl[norm(row["value"])] is not None:
                row["rate"] = tbl[norm(row["value"])]
        provs = {}
        for code, t in (uapp.get("byProv") or {}).items():
            slug = UI_PROV.get(code)
            if not slug:
                continue
            ptbl = {norm(k): (v or {}).get("amount") for k, v in ((t or {}).get("table") or t or {}).items() if isinstance(v, dict)}
            provs[slug] = {"rows": [{"value": r["value"], "slug": r.get("slug"), "rate": ptbl.get(norm(r["value"]))} for r in appr["rows"]],
                           "source": "رابط"}
        appr["provinces"] = provs
    return price


def apply_record(kind: str, ui_id: str, patch: dict, full: dict | None, user: dict | None) -> None:
    """فیلدهای ویرایش‌شده‌ی یک رکورد رابط ← رکورد کاتالوگ ۳."""
    from ..catalog3 import service as c3
    from ..taxonomy import service as tx
    rec = _c3_for(kind, ui_id, full)
    if not rec:
        return
    data: dict = {}
    vals: dict = {}
    for k, v in patch.items():
        if k == "title":
            data["title"] = v
        elif k == "slug" and v:
            data["slug"] = v
        elif k in ("short", "long", "vendorDesc") and kind == "service":
            vals[{"short": "short_description", "long": "long_description", "vendorDesc": "vendor_description"}[k]] = v
        elif k in ("short", "long") and kind == "package":
            vals[{"short": "short", "long": "description"}[k]] = v
        elif k == "cat" and kind == "service":
            n = tx.by_code(v) if v else None
            data["category_id"] = n["id"] if n else None
        elif k == "grp" and kind == "package":
            n = tx.by_code(v) if v else None
            if n:
                data["group_id"] = n["id"]
        elif k == "panelStatus":
            vals["status"] = v
        elif k == "avail" and isinstance(v, dict) and v.get("s"):
            from ... import availability
            vals["_avail"] = {**availability.make(v["s"], v.get("reason", ""), "ui", (user or {}).get("name", "")), **{x: v[x] for x in ("by", "at") if v.get(x)}}
            vals["status"] = availability.panel_status(v["s"])
        elif k == "loc":
            vals["location_type"] = v
        elif k == "visit":
            vals["is_visit"] = bool(v)
        elif k == "reqVeh":
            vals["requires_vehicle_at_booking"] = bool(v)
        elif k == "supp":
            vals["allows_supplement_payment"] = bool(v)
        elif k == "udo" and kind == "service":
            vals["user_do_and_donts_description"] = _li(v)
        elif k == "vdo" and kind == "service":
            vals["vendor_do_and_donts_description"] = _li(v)
        elif k == "specs" and kind == "service":
            vals["specifications"] = [{"key": s.get("k"), "value": s.get("v"), "spec_group": s.get("g"), "sort_order": i} for i, s in enumerate(v or [])]
        elif k == "images":
            data["images"] = [{"key": i.get("key"), "mode": i.get("mode"), "ok": i.get("ok")} for i in v or [] if i.get("key")]
        elif k == "compat":
            data["compat"] = rule_ui2dom(v)
        elif k == "price":
            data["price"] = _price_ui2dom(kind, rec.get("price"), v or {})
        elif k == "comps" and kind == "package":
            comps = dict(rec.get("components") or {})
            comps["services"] = [{"slug": c.get("slug"), "name": c.get("n"), "required": bool(c.get("req"))} for c in v or []]
            data["components"] = comps
    if vals:
        data["values"] = vals
    if data:
        c3.update(kind, rec["id"], data, "ui", f"رابط: {(user or {}).get('name', '')}".strip())


def apply_stages(value: dict, user: dict | None) -> None:
    from ..catalog3 import service as c3
    for ui_id, st in (value or {}).items():
        kind = "service" if ui_id.startswith("svc-") else "package" if ui_id.startswith("pkg-") else None
        if not kind:
            continue
        stage = STAGE_UI2DOM.get((st or {}).get("stage"))
        if not stage:
            continue
        rec = _c3_for(kind, ui_id, None)
        if rec and rec["stage"] != stage and not (rec["stage"] == "catalog" and stage in ("ready",)):
            c3.set_stage(kind, [rec["id"]], stage, "ui", force=True)


# ---------------------------------------------------------------------------
# خودروها، دسته‌ها، مجموعه‌ها
# ---------------------------------------------------------------------------

def _ui_dims() -> list[dict]:
    """طبقه‌های رابط به ترتیب کامل (همان ترتیب آرایه‌ی d خودروها): پایه‌ی فایل + تغییرات + طبقه‌های تازه."""
    mp = _vmaps()
    ov = ui.get_key("col:dims") or {}
    out = []
    for d in mp["dims"]:
        rec = {"id": d["k"], "n": d["t"], "v": [{"s": s_, "n": n, "en": en} for s_, n, en in d["v"]]}
        rec.update((ov.get("u") or {}).get(d["k"]) or {})
        out.append(rec)
    for a in ov.get("a") or []:
        rec = dict(a)
        rec.update((ov.get("u") or {}).get(a["id"]) or {})
        out.append(rec)
    return out


def _dimv_row(key: str, idx: int):
    """ردیف دامنه‌ی مقدار شماره‌ی idx یک طبقه‌ی رابط (با نگاشت ذخیره‌شده، یا اسلاگ پایه‌ی فایل)."""
    mid = _map_get(f"dimv:{key}", idx)
    if mid:
        return db.q1("SELECT * FROM vsp_dim_values WHERE id=?", [mid])
    base = next((d for d in _vmaps()["dims"] if d["k"] == key), None)
    if base and idx < len(base["v"]):
        r = db.q1("SELECT * FROM vsp_dim_values WHERE attr_key=? AND slug=? AND merged_into IS NULL", [key, base["v"][idx][0]])
        if r:
            _map_set(f"dimv:{key}", idx, r["id"])
        return r
    return None


def apply_dims(patches: dict, adds: list, user: dict | None) -> None:
    """طبقه‌ها و مقدارهایشان از رابط ← vehicle_specs (نام، افزودن، ویرایش، حذف)."""
    from ..vehicle_specs import service as vsp
    recs = [(k, p, False) for k, p in (patches or {}).items() if p] + [(a["id"], a, True) for a in adds or []]
    for key, patch, is_new in recs:
        cur = db.q1("SELECT * FROM vsp_attrs WHERE key=?", [key])
        if patch.get("del"):
            if cur and cur["active"]:
                vsp.delete_attribute(key, "ui")
            continue
        if is_new or not cur or ("n" in patch and patch["n"] != cur["name"]) or not cur["active"]:
            vsp.define_attribute({"key": key, "name": patch.get("n") or (cur or {}).get("name") or key, "kind": "dim", "type": "enum"}, "ui")
        for idx, uv in enumerate(patch.get("v") or []):
            row = _dimv_row(key, idx)
            if uv.get("del"):
                if row and not row["deleted"] and row["merged_into"] is None:
                    vsp.dim_value(key, {"id": row["id"], "delete": True}, "ui")
                continue
            if not row:
                slug = uv.get("s") or ""
                hit = db.q1("SELECT * FROM vsp_dim_values WHERE attr_key=? AND slug=?", [key, slug])
                if hit:
                    _map_set(f"dimv:{key}", idx, hit["id"])
                    row = hit
                else:
                    try:
                        r = vsp.dim_value(key, {"name": uv.get("n"), "name_en": uv.get("en") or "", "slug": slug}, "ui")
                        _map_set(f"dimv:{key}", idx, r["id"])
                    except ValueError:
                        pass
                    continue
            upd = {}
            if uv.get("n") and uv["n"] != row["name"]:
                upd["name"] = uv["n"]
            if (uv.get("en") or "") != (row["name_en"] or ""):
                upd["name_en"] = uv.get("en") or ""
            if uv.get("s") and uv["s"] != row["slug"]:
                upd["slug"] = uv["s"]
            if row["deleted"]:
                db.update("vsp_dim_values", row["id"], deleted=0)
            if upd:
                try:
                    vsp.dim_value(key, {"id": row["id"], **upd}, "ui")
                except ValueError:
                    pass


TYPE_UI2DOM = {"enum": "enum", "num": "number", "bool": "bool", "text": "text"}


def apply_attrdefs(patches: dict, adds: list, dels: list) -> None:
    """تعریف ویژگی‌های فنی از رابط ← vehicle_specs."""
    from ..vehicle_specs import service as vsp
    for rec in list(adds or []) + [{"id": k, **p} for k, p in (patches or {}).items() if p]:
        data = {"key": ATTR_UI2DOM.get(rec["id"], rec["id"]), "kind": "attr"}
        if "n" in rec:
            data["name"] = rec["n"]
        if "t" in rec:
            data["type"] = TYPE_UI2DOM.get(rec["t"], "text")
        if "lvl" in rec:
            data["level"] = "model" if rec["lvl"] == "model" else "trim"
        if "opts" in rec:
            data["options"] = rec["opts"] or []
        if "unit" in rec:
            data["unit"] = rec["unit"] or ""
        if "why" in rec:
            data["hint"] = rec["why"] or ""
        try:
            vsp.define_attribute(data, "ui")
        except ValueError:
            pass
    for k in dels or []:
        try:
            vsp.delete_attribute(ATTR_UI2DOM.get(k, k), "ui")
        except ValueError:
            pass


def apply_units(patches: dict, user: dict | None) -> None:
    from ..vehicle_specs import service as vsp
    mp = _vmaps()
    dims = _ui_dims()
    for uid_, patch in patches.items():
        if not patch or "d" not in patch or uid_ not in mp["u"]:
            continue
        lv, eid = mp["u"][uid_]
        if not eid:
            continue
        cur = {r["key"]: r["value"] for r in db.q("SELECT key, value FROM vsp_values WHERE level=? AND entity_id=?", [lv, eid])}
        vals = {}
        for i, d in enumerate(dims):
            if d.get("del"):
                continue
            new = (patch["d"] or [])[i] if i < len(patch["d"] or []) else -1
            row = _dimv_row(d["id"], new) if new is not None and new >= 0 else None
            slug = row["slug"] if row and not row["deleted"] else ""
            if slug != (cur.get(d["id"]) or ""):
                if not slug and d["id"] not in cur:
                    continue
                vals[d["id"]] = slug
        if vals:
            try:
                vsp.set_values(lv, eid, vals, "ui", "manual", "رابط")
            except ValueError:
                pass


def apply_vattr(recs: dict, user: dict | None) -> None:
    from ..vehicle_specs import service as vsp
    mp = _vmaps()
    for key, rec in recs.items():
        if not rec:
            continue
        level, _, ui_id = key.partition(":")
        if level == "unit":
            lv, eid = mp["u"].get(ui_id, (None, None))
        elif level == "model":
            lv, eid = "model", mp["m"].get(ui_id)
        else:
            lv, eid = "brand", mp["b"].get(ui_id)
        if not eid:
            continue
        for k, x in (rec.get("vals") or {}).items():
            dk = ATTR_UI2DOM.get(k, k)
            v = "" if x.get("v") in (None, "") else str(x["v"]).translate(FA)
            try:
                vsp.set_values(lv, eid, {dk: v}, "ui" if x.get("src") != "ai" else "ai", "ai" if x.get("src") == "ai" else "manual",
                               x.get("src") or "رابط", "", "proposed" if x.get("sug") else "ok")
            except ValueError:
                pass  # مشخصه‌ی تازه‌ی رابط که در دامنه تعریف نشده یا مقدار خارج از گزینه‌ها


def apply_tax(patches: dict, adds: list, dels: list, user: dict | None) -> None:
    from ..taxonomy import service as tx
    for rec in adds or []:
        if not tx.by_code(rec["id"]):
            kind = rec.get("k")
            parent = tx.by_code(rec.get("p")) if rec.get("p") else None
            try:
                n = tx.upsert({"kind": kind, "name": rec.get("n"), "slug": rec.get("s") or rec["id"].lower(), "parent_id": parent["id"] if parent else None,
                               "code": rec["id"]}, None, "ui")
                db.update("tx_nodes", n["id"], code=rec["id"])
            except ValueError:
                pass
    for code, patch in (patches or {}).items():
        n = tx.by_code(code)
        if not n or not patch:
            continue
        upd = {}
        if "n" in patch:
            upd["name"] = patch["n"]
        if "s" in patch and patch["s"]:
            upd["slug"] = patch["s"]
        if "al" in patch:
            upd["aliases"] = patch["al"]
        for k in ("seo", "desc"):
            if k in patch:
                upd["seo" if k == "seo" else "description"] = patch[k] if isinstance(patch[k], str) else json.dumps(patch[k], ensure_ascii=False)
        if upd:
            try:
                tx.upsert(upd, n["id"], "ui")
            except ValueError:
                pass
        if "p" in patch:
            p = tx.by_code(patch["p"]) if patch["p"] else None
            if p and p["id"] != n["parent_id"]:
                try:
                    tx.move(n["id"], p["id"], None, "ui")
                except ValueError:
                    pass
    for code in dels or []:
        n = tx.by_code(code)
        if n:
            tx.delete(n["id"], "ui", force=True)


def apply_vsets(adds: list, patches: dict, dels: list) -> None:
    from ..vehicle_specs import service as vsp
    # دو گذر: اول همه‌ی گروه‌های تازه ساخته شوند تا گروهِ گروه‌ها به گروه‌های همین ارسال هم ارجاع دهد
    fresh = []
    for rec in adds or []:
        if not _map_get("vset", rec["id"]):
            r = vsp.save_set({"name": rec.get("n") or rec["id"], "rule": {"mode": "none"}}, None, "ui")
            _map_set("vset", rec["id"], r["id"])
            fresh.append(rec)
    for rec in fresh:
        try:
            vsp.save_set({"rule": rule_ui2dom(rec.get("rule"))}, _map_get("vset", rec["id"]), "ui")
        except ValueError:
            pass
    for ui_id, patch in (patches or {}).items():
        sid = _map_get("vset", ui_id)
        if sid and patch:
            data = {}
            if "n" in patch:
                data["name"] = patch["n"]
            if "rule" in patch:
                data["rule"] = rule_ui2dom(patch["rule"])
            if data:
                vsp.save_set(data, sid, "ui")
    for ui_id in dels or []:
        sid = _map_get("vset", ui_id)
        if sid:
            vsp.delete_set(sid, "ui", force=True)


def apply_rels(adds: list, dels: list) -> None:
    """رابطه‌ی تازه یا حذف‌شده بین دو گره‌ی دسته‌بندی (از نقشه‌ی ارتباطات یا ویرایشگر بصری) ← tx_relations.
    رابطه‌ی رکوردها با هم در ذخیره‌ی مشترک می‌ماند."""
    from ..taxonomy import service as tx
    for r in adds or []:
        a, b = tx.by_code(r.get("a")), tx.by_code(r.get("b"))
        if a and b and db.q1("SELECT key FROM tx_relation_types WHERE key=?", [r.get("t")]):
            try:
                tx.add_relation(r["t"], a["id"], b["id"], "ui")
            except ValueError:
                pass
    if dels:
        cur = {x["id"]: x for x in ((ui.get_key("col:rels") or {}).get("a") or [])}
        for rid in dels:
            r = cur.get(rid)
            if not r:
                continue
            a, b = tx.by_code(r.get("a")), tx.by_code(r.get("b"))
            if a and b:
                row = db.q1("SELECT id FROM tx_relations WHERE type=? AND a_id=? AND b_id=?", [r.get("t"), a["id"], b["id"]])
                if row:
                    tx.delete_relation(row["id"], "ui")


def seed_vset_map() -> None:
    """مجموعه‌های آغازین رابط (vs1…vs4) یک بار در دامنه ساخته می‌شوند."""
    if db.val("SELECT COUNT(*) FROM u3_map WHERE kind='vset'"):
        return
    seeds = [("vs1", "وانت و شاسی‌بلند", {"mode": "rules", "groups": [[{"t": "dim", "k": "body", "v": ["وانت", "شاسی بلند"]}]], "exclude": []}),
             ("vs2", "گیربکس اتوماتیک", {"mode": "rules", "groups": [[{"t": "attr", "k": "transmission", "v": ["اتوماتیک", "CVT", "دوکلاچه"]}]], "exclude": []}),
             ("vs3", "محصولات ایران‌خودرو و سایپا", {"mode": "rules", "groups": [[{"t": "dim", "k": "group", "v": ["ایران‌خودرو", "سایپا", "اقتصادی سایپا", "اقتصادی ایران‌خودرو"]}]], "exclude": []}),
             ("vs4", "خودروهای سواری بدون ون و وانت", {"mode": "all", "groups": [], "exclude": [{"t": "dim", "k": "body", "v": ["ون", "وانت"]}]})]
    from ..vehicle_specs import service as vsp
    for ui_id, n, rule in seeds:
        try:
            r = vsp.save_set({"name": n, "rule": rule_ui2dom(rule)}, None, "system")
            _map_set("vset", ui_id, r["id"])
        except ValueError:
            pass


# ---------------------------------------------------------------------------
# قلاب ذخیره‌ی مشترک (رابط ← دامنه)
# ---------------------------------------------------------------------------

def apply_product_avail(patches: dict, user: dict | None) -> None:
    """وضعیت عرضه‌ی محصول در رابط تازه (prd-<اسلاگ>) ← محصولات هم‌اسلاگ بانک‌های تمیز."""
    from ... import workbench
    for ui_id, patch in patches.items():
        av = (patch or {}).get("avail")
        if not (isinstance(av, dict) and av.get("s")) or not str(ui_id).startswith("prd-"):
            continue
        ids = [r["id"] for r in db.q("SELECT id FROM wb_products WHERE slug=? AND status<>'merged'", [ui_id[4:]])
               if (lambda a: a["s"] != av["s"] or a.get("reason", "") != av.get("reason", ""))(workbench.availability_of(workbench.get_product(r["id"])))]
        if ids:
            try:
                workbench.set_availability(ids, av["s"], av.get("reason", ""), "ui", (user or {}).get("name", ""))
            except ValueError:
                pass


def on_ui_change(key: str, value, ops: list, actor: str, user: dict | None) -> None:
    if ACTIVE.get():
        return
    tok = ACTIVE.set(True)
    try:
        for op in ops:
            if key in ("col:services", "col:packages") and op.get("op") == "col":
                kind = "service" if key == "col:services" else "package"
                full = op.get("full") or {}
                for ui_id, patch in (op.get("u") or {}).items():
                    if patch:
                        apply_record(kind, ui_id, patch, full.get(ui_id), user)
                for rec in op.get("a") or []:
                    apply_record(kind, rec["id"], {k: v for k, v in rec.items() if k not in ("id", "kind")}, rec, user)
                for ui_id in op.get("d") or []:
                    r = _c3_for(kind, ui_id, None)
                    if r:
                        from ..catalog3 import service as c3
                        c3.delete(kind, r["id"], "ui")
            elif key == "col:products" and op.get("op") == "col":
                apply_product_avail(op.get("u") or {}, user)
            elif key == "stages" and op.get("op") in ("merge", "set"):
                apply_stages(op.get("v") or {}, user)
            elif key == "col:dims" and op.get("op") == "col":
                apply_dims(op.get("u") or {}, op.get("a") or [], user)
            elif key == "col:attrdefs" and op.get("op") == "col":
                apply_attrdefs(op.get("u") or {}, op.get("a") or [], op.get("d") or [])
            elif key == "col:units" and op.get("op") == "col":
                apply_units(op.get("u") or {}, user)
            elif key == "col:vattr" and op.get("op") == "col":
                recs = {k: v for k, v in (op.get("u") or {}).items() if v}
                recs.update({r["id"]: r for r in op.get("a") or []})
                apply_vattr(recs, user)
            elif key == "col:tax" and op.get("op") == "col":
                apply_tax(op.get("u") or {}, op.get("a") or [], op.get("d") or [], user)
            elif key == "col:rels" and op.get("op") == "col":
                apply_rels(op.get("a") or [], op.get("d") or [])
            elif key == "col:vsets" and op.get("op") == "col":
                apply_vsets(op.get("a") or [], op.get("u") or {}, op.get("d") or [])
    finally:
        ACTIVE.reset(tok)


# ---------------------------------------------------------------------------
# دامنه ← رابط (ویرایش از API و MCP)
# ---------------------------------------------------------------------------

def _ui_id(kind: str, rec: dict) -> str | None:
    if kind == "service":
        pid = (rec.get("values") or {}).get("id")
        return f"svc-{pid}" if pid is not None else _map_rev("c3_service", rec["id"])
    return f"pkg-{rec['slug']}" if rec.get("origin") == "r1" else (_map_rev("c3_package", rec["id"]) or f"pkg-{rec['slug']}")


def _add_ui_record(kind: str, rec: dict, actor: str) -> None:
    """رکورد تازه‌ی دامنه (نه r1) به شکل رکورد رابط پروتوتایپ به مجموعه‌ی رابط افزوده می‌شود."""
    import time as _t

    from ..taxonomy import service as tx
    v = rec.get("values") or {}
    ui_id = ("svc-n" if kind == "service" else "pkg-n") + str(rec["id"])
    cat = tx.get(rec["category_id"]) if rec.get("category_id") else None
    grp = tx.get(rec["group_id"]) if rec.get("group_id") else None
    origin = {"t": rec.get("origin") or "file", "name": {"file": "ورود فایل", "mcp": "ایجنت (MCP)", "api": "API", "scrape": "اسکرپر",
                                                         "ai": "هوش مصنوعی"}.get(rec.get("origin"), rec.get("origin") or ""), "at": rec.get("created_at", "")[:10]}
    base = {"id": ui_id, "kind": kind, "slug": rec["slug"], "title": rec["title"], "images": [], "origin": origin, "created": int(_t.time() * 1000),
            "compat": rule_dom2ui(rec.get("compat")) if (rec.get("compat") or {}).get("mode") not in (None, "derived") else
            ({"mode": "derived"} if kind == "package" else {"mode": "all", "groups": [], "exclude": []}),
            "price": {"on": False, "items": [], "rules": {}}}
    if kind == "service":
        base.update(short=v.get("short_description", ""), long=v.get("long_description", ""), vendorDesc=v.get("vendor_description", ""),
                    cat=cat["code"] if cat else None, panelStatus=v.get("status", ""), loc=v.get("location_type", ""), visit=False, reqVeh=False,
                    supp=False, specs=[], udo=[], vdo=[], udoT="", vdoT="", inc=[], exc=[], add=[], cond=[], pay=None)
    else:
        base.update(short=v.get("short", ""), long=v.get("description", ""), grp=grp["code"] if grp else None, cat=grp["code"] if grp else None,
                    pkgKind="", panelStatus="", comps=[], slots=[], extras=[], dur=None, svars=[], titleTpl="", titleEx="", udo=[], udont=[], uba=[],
                    vdo=[], vdont=[], seo={}, steps=[])
    _map_set("c3_" + kind, ui_id, rec["id"])
    stage = STAGE_DOM2UI.get(rec["stage"], "raw")
    ui.apply_ops([{"k": f"col:{kind}s", "op": "col", "a": [base]},
                  {"k": "stages", "op": "merge", "v": {ui_id: {"stage": stage, "rel": None, "dirty": True}}}],
                 actor, {"id": None, "name": actor}, run_hooks=False)


def on_domain_record(kind: str, rid: int, actor: str, fields: set | None = None) -> None:
    """رکورد کاتالوگ ۳ از API، MCP یا انتشار عوض شد: همان فیلدها در ذخیره‌ی مشترک رابط هم به‌روز شود."""
    if ACTIVE.get() or (actor == "ui" and "release" not in (fields or ())):
        return
    from ..catalog3 import service as c3
    from ..taxonomy import service as tx
    fields = fields or {"title", "slug", "values", "compat", "category_id", "stage"}
    tok = ACTIVE.set(True)
    try:
        rec = c3.get(kind, rid)
        if rec.get("origin") != "r1" and not _map_rev("c3_" + kind, rec["id"]):
            _add_ui_record(kind, rec, actor)  # رکورد تازه از فایل، API، MCP یا جریان کار ← در رابط هم دیده شود
            return
        ui_id = _ui_id(kind, rec)
        if not ui_id:
            return
        v = rec.get("values") or {}
        patch: dict = {}
        if "title" in fields:
            patch["title"] = rec["title"]
        if "slug" in fields:
            patch["slug"] = rec["slug"]
        if "compat" in fields:
            patch["compat"] = rule_dom2ui(rec.get("compat"))
        if "values" in fields:
            if kind == "service":
                patch.update(short=v.get("short_description", ""), long=v.get("long_description", ""), vendorDesc=v.get("vendor_description", ""))
            else:
                patch.update(short=v.get("short", ""), long=v.get("description", ""))
            from ... import availability
            patch.update(avail=availability.of(v), panelStatus=v.get("status", ""))
        if "category_id" in fields and kind == "service":
            cat = tx.get(rec["category_id"]) if rec.get("category_id") else None
            patch["cat"] = cat["code"] if cat else None
        ops = []
        if patch:
            cur = ((ui.get_key(f"col:{kind}s") or {}).get("u") or {}).get(ui_id) or {}
            ops.append({"k": f"col:{kind}s", "op": "col", "u": {ui_id: {**cur, **patch}}})
        stage = STAGE_DOM2UI.get(rec["stage"], "work")
        prev = (ui.get_key("stages") or {}).get(ui_id) or {}
        if "release" in fields:
            n = db.val("SELECT MAX(number) FROM c3_releases WHERE kind=?", [kind]) or 1
            ops.append({"k": "stages", "op": "merge", "v": {ui_id: {**prev, "stage": "live", "rel": f"r{n}", "dirty": False}}})
        elif patch or "stage" in fields:
            ops.append({"k": "stages", "op": "merge", "v": {ui_id: {**prev, "stage": stage, "rel": prev.get("rel") or "r1",
                                                                     "dirty": stage != "live"}}})
        if ops:
            ui.apply_ops(ops, actor, {"id": None, "name": actor}, run_hooks=False)
    finally:
        ACTIVE.reset(tok)


def on_domain_vehicle(level: str, eid: int, actor: str) -> None:
    if ACTIVE.get() or actor == "ui":
        return
    tok = ACTIVE.set(True)
    try:
        mp = _vmaps()
        if level == "trim":
            ui_ids = [k for k, (lv, i) in mp["u"].items() if lv == "trim" and i == eid]
            lvl = "unit"
        elif level == "model":
            ui_ids = [mp["rm"][eid]] if eid in mp["rm"] else []
            lvl = "model"
        else:
            ui_ids = [mp["rb"][eid]] if eid in mp["rb"] else []
            lvl = "brand"
        attrs = {r["key"] for r in db.q("SELECT key FROM vsp_attrs WHERE kind='attr'")}
        vals = {}
        for r in db.q("SELECT * FROM vsp_values WHERE level=? AND entity_id=?", [level, eid]):
            if r["key"] in attrs:
                k = ATTR_DOM2UI.get(r["key"], r["key"])
                vals[k] = {"v": r["value"].translate(TO_FA) if k in ("cylinders", "doors") else r["value"], "src": r["source"], "by": r["actor"],
                           "ts": 0, "sug": r["status"] != "ok"}
        if not ui_ids:
            return
        cur = (ui.get_key("col:vattr") or {}).get("u", {})
        ui.apply_ops([{"k": "col:vattr", "op": "col", "u": {f"{lvl}:{i}": {"id": f"{lvl}:{i}", "vals": vals} for i in ui_ids if f"{lvl}:{i}" in cur},
                       "a": [{"id": f"{lvl}:{i}", "vals": vals} for i in ui_ids if f"{lvl}:{i}" not in cur]}],
                     actor, {"id": None, "name": actor}, run_hooks=False)
    finally:
        ACTIVE.reset(tok)


def install() -> None:
    from ..catalog3 import service as c3
    from ..vehicle_specs import service as vsp
    if on_ui_change not in ui._HOOKS:  # noqa: SLF001
        ui.on_change(on_ui_change)
    if on_domain_record not in c3.LISTENERS:
        c3.LISTENERS.append(on_domain_record)
    if on_domain_vehicle not in vsp.LISTENERS:
        vsp.LISTENERS.append(on_domain_vehicle)
    try:
        seed_vset_map()
    except Exception:  # noqa: BLE001
        import traceback
        traceback.print_exc()


# ---------------------------------------------------------------------------
# انتشار از رابط ← انتشار واقعی کاتالوگ ۳
# ---------------------------------------------------------------------------

def release(ids: list[str], title: str, actor: str, user: dict | None) -> dict:
    """رکوردهای انتخاب‌شده‌ی رابط «آماده‌ی انتشار» می‌شوند و برای هر نوع یک انتشار واقعی (JSON پنل، CSV، Excel، ZIP) ساخته می‌شود."""
    from ..catalog3 import service as c3
    by_kind: dict[str, list[int]] = {"service": [], "package": []}
    skipped = []
    for ui_id in ids or []:
        kind = "service" if ui_id.startswith("svc-") else "package" if ui_id.startswith("pkg-") else None
        rec = _c3_for(kind, ui_id, None) if kind else None
        if not rec:
            skipped.append(ui_id)
            continue
        by_kind[kind].append(rec["id"])
    out = []
    tok = ACTIVE.set(False)
    try:
        for kind, rids in by_kind.items():
            if not rids:
                continue
            c3.set_stage(kind, rids, "ready", "ui", force=True)
            r = c3.build_release(kind, title, f"رابط: {(user or {}).get('name') or actor}", "انتشار گروهی از رابط")
            name = "services" if kind == "service" else "service-packages"
            out.append({"kind": kind, "number": r["number"], "count": r["count"], "added": r.get("added"), "changed": r.get("changed"),
                        "files": {f: f"/api/v3/catalog/{kind}/releases/{r['number']}/file?format={f}" for f in ("zip", "json", "csv", "xlsx")},
                        "name": f"{name}-r{r['number']}"})
    finally:
        ACTIVE.reset(tok)
    return {"releases": out, "skipped": skipped}
