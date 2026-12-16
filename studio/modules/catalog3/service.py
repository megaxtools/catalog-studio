"""کاتالوگ چندموجودیتی نسخه‌ی ۳: خدمات و پکیج‌ها (محصولات مسیر نسخه‌ی پیشین را دارند).

سه لایه‌ی جدا برای هر رکورد:
- **داده‌ی خام** (`c3_raw`): همان چیزی که از منبع آمد؛ هرگز تغییر نمی‌کند.
- **پیش‌نویس کاری** (`c3_records`): کارگاه ویرایش؛ هر ذخیره یک ریویژن (`c3_service` / `c3_package`).
- **نسخه‌ی کاتالوگ** (`c3_release_items`): عکس ثابت هر انتشار؛ همان JSON پنل.

فایل‌های فعلی `services.json` و `service-packages.json` انتشار r1 هستند. تبدیل رکورد به JSON پنل (`to_panel`) و برعکس
(`from_panel`) دقیق و برگشت‌پذیر است: رکوردی که ویرایش نشده دقیقاً همان JSON منبع را می‌سازد.
"""
from __future__ import annotations

import csv
import io
import json
import re
import zipfile
from pathlib import Path

from ... import config, db, revisions
from ..taxonomy import service as tx
from ..vehicle_specs import service as vsp

DATA_DIR = Path(__file__).parent / "data"
KINDS = {
    "service": {"label": "خدمت", "plural": "خدمات", "tree": "business", "file": "services.json", "price_default": "guide",
                "compat_default": "all"},
    "package": {"label": "پکیج", "plural": "پکیج‌ها", "tree": "business", "file": "service-packages.json", "price_default": "sum",
                "compat_default": "derived"},
}
STAGES = [("raw", "خام"), ("editing", "در حال تکمیل"), ("review", "در بازبینی"), ("fix", "نیازمند اصلاح"),
          ("ready", "آماده‌ی انتشار"), ("catalog", "در کاتالوگ")]
STAGE_KEYS = [s for s, _ in STAGES]
ORIGINS = {"r1": "کاتالوگ فعلی (r1)", "scrape": "اسکرپ", "file": "فایل", "ai": "هوش مصنوعی", "manual": "دستی", "mcp": "MCP", "legacy": "نسخه‌ی پیشین"}
PRICE_MODELS = [
    ("fixed", "قیمت ثابت", ["amount"]), ("approved", "قیمت مصوب", ["amount", "source"]), ("tolerance", "قیمت با تلرانس", ["amount", "tol_up", "tol_down"]),
    ("range", "بازه", ["min", "max"]), ("average", "میانگین", ["avg", "min", "max", "samples"]), ("discount", "تخفیف‌دار", ["amount", "off_pct", "off_amount", "until"]),
    ("vip", "ویژه (VIP)", ["amount", "extra_pct", "desc"]), ("guide", "راهنما", ["min", "max", "note"]), ("visit", "ویزیت", ["amount"]),
    ("quote", "استعلامی", ["note"]), ("external", "بیرون از کاتالوگ", []), ("labor_products", "اجرت + کالا", ["min", "max"]),
    ("sum", "مجموع اجزا", ["off_pct"]), ("formula", "فرمول", ["expr"]),
]
PRICE_ROLES = {"base": "پایه", "approved": "مصوب", "discount": "تخفیف", "vip": "VIP", "guide": "راهنما", "visit": "هزینه‌ی ویزیت", "labor": "اجرت"}
PROVINCES = [
    ("tehran", "تهران"), ("alborz", "البرز"), ("isfahan", "اصفهان"), ("fars", "فارس"), ("khorasan-razavi", "خراسان رضوی"),
    ("east-azerbaijan", "آذربایجان شرقی"), ("west-azerbaijan", "آذربایجان غربی"), ("ardabil", "اردبیل"), ("gilan", "گیلان"),
    ("mazandaran", "مازندران"), ("golestan", "گلستان"), ("qazvin", "قزوین"), ("zanjan", "زنجان"), ("markazi", "مرکزی"), ("qom", "قم"),
    ("semnan", "سمنان"), ("hamadan", "همدان"), ("kurdistan", "کردستان"), ("kermanshah", "کرمانشاه"), ("ilam", "ایلام"), ("lorestan", "لرستان"),
    ("khuzestan", "خوزستان"), ("chaharmahal-bakhtiari", "چهارمحال و بختیاری"), ("kohgiluyeh-boyerahmad", "کهگیلویه و بویراحمد"),
    ("bushehr", "بوشهر"), ("hormozgan", "هرمزگان"), ("kerman", "کرمان"), ("yazd", "یزد"), ("sistan-baluchestan", "سیستان و بلوچستان"),
    ("south-khorasan", "خراسان جنوبی"), ("north-khorasan", "خراسان شمالی"),
]
PROVINCE_NAMES = dict(PROVINCES)
SERVICE_FIELDS = ["id", "slug", "title", "short_description", "long_description", "vendor_description", "category_slug", "status", "location_type",
                  "requires_vehicle_at_booking", "allows_supplement_payment", "image_keys", "specifications", "pricing_mode", "compatibility_mode",
                  "is_visit", "vehicle_class_ids", "max_discount_percent", "max_vip_percent", "min_price", "base_price", "user_do_and_donts_title",
                  "user_do_and_donts_description", "vendor_do_and_donts_title", "vendor_do_and_donts_description"]
PACKAGE_FIELDS = ["slug", "name", "status", "kind", "url", "group", "short", "description", "services", "package_items", "products", "count",
                  "offer_note", "price_model", "pricing_type", "pricing_mode", "visit_fee_only_default", "approved_rates", "labor_guide",
                  "duration_minutes", "variable", "service_variables", "fixed_service_values", "offer_title_template", "offer_title_example",
                  "offer_steps", "business_pricing_text", "user_dos_donts", "user_dos_donts_description", "vendor_dos_donts",
                  "vendor_dos_donts_description", "offer_requirements", "seo"]
PKG_MODEL = {"single": "fixed", "sum": "sum", "labor_products": "labor_products"}
_cache: dict = {"compat": {}}
LISTENERS: list = []  # fn(kind, rid, actor, fields) پس از هر ذخیره (پل رابط نسخه‌ی ۳)


def _notify(kind: str, rid: int, actor: str, fields) -> None:
    for fn in LISTENERS:
        try:
            fn(kind, rid, actor, set(fields))
        except Exception:  # noqa: BLE001 — شنونده نباید ذخیره را خراب کند
            import traceback
            traceback.print_exc()


def _now():
    return db.now()


def _kind(kind: str) -> dict:
    if kind not in KINDS:
        raise ValueError("نوع کاتالوگ نامعتبر است: service یا package.")
    return KINDS[kind]


def _money(v) -> str | None:
    return None if v is None else f"{float(v):.4f}"


def _num(v):
    if v in (None, ""):
        return None
    f = float(v)
    return int(f) if f.is_integer() else f


# ---------------------------------------------------------------------------
# تبدیل JSON پنل ⇄ رکورد
# ---------------------------------------------------------------------------

def _dim_for_variable(label: str) -> str | None:
    t = re.sub(r"\s*\(.*\)", "", label or "").strip()
    for a in db.q("SELECT key, name FROM vsp_attrs WHERE kind='dim'"):
        if a["name"] == t or a["name"].replace("‌", "") == t.replace("‌", "") or t.startswith(a["name"]):
            return a["key"]
    return None


def _norm_label(s: str) -> str:
    return re.sub(r"[\s‌]", "", str(s)).translate(str.maketrans("۰۱۲۳۴۵۶۷۸۹", "0123456789"))


def _dim_slug(key: str, label: str) -> str | None:
    for v in db.q("SELECT slug, name FROM vsp_dim_values WHERE attr_key=? AND merged_into IS NULL", [key]):
        if _norm_label(v["name"]) == _norm_label(label):
            return v["slug"]
    return None


def from_panel(kind: str, obj: dict) -> dict:
    """JSON پنل ← لایه‌های رکورد (هر فیلدی که لایه‌ی خاص ندارد در values می‌ماند)."""
    o = dict(obj)
    if kind == "service":
        cat = tx.by_slug("category", o.get("category_slug") or "")
        price_items = [{"id": "p1", "role": "approved" if o.get("pricing_mode") == "regulated" else "base",
                        "model": "approved" if o.get("pricing_mode") == "regulated" else "guide",
                        "values": {"min": _num(o.get("min_price")), "base": _num(o.get("base_price"))}, "period": "", "source": "r1", "conf": ""}]
        rec = {"slug": o.pop("slug"), "title": o.pop("title"), "category_id": cat["id"] if cat else None, "group_id": cat["parent_id"] if cat else None,
               "images": [{"key": k} for k in o.pop("image_keys", None) or []],
               "price": {"enabled": True, "items": price_items,
                         "offer": {"editable": o.get("pricing_mode") != "regulated", "max_discount": o.pop("max_discount_percent", None),
                                   "max_vip": o.pop("max_vip_percent", None), "pricing_mode": o.pop("pricing_mode", None)}},
               "compat": ({"mode": "all"} if o.get("compatibility_mode") in ("all_vehicles", None) else
                          {"mode": "all", "legacy": {"compatibility_mode": o.get("compatibility_mode"), "vehicle_class_ids": o.get("vehicle_class_ids") or []},
                           "note": "کلاس قدیمی نگاشت‌نشده"}),
               "components": {}}
        o.pop("compatibility_mode", None)
        o.pop("vehicle_class_ids", None)
        for k in ("min_price", "base_price"):
            o.pop(k, None)
        if not cat:
            o["_category_slug"] = obj.get("category_slug")
        o.pop("category_slug", None)
        rec["values"] = o
        return rec
    grp = tx.by_slug("group", (o.get("group") or {}).get("slug") or "")
    items = [{"id": "p1", "role": "base", "model": PKG_MODEL.get(o.get("price_model"), o.get("price_model") or "sum"), "values": {}, "source": "r1"}]
    if o.get("labor_guide") is not None:
        lg = o["labor_guide"]
        items.append({"id": "p2", "role": "labor", "model": "range", "values": {"min": lg.get("min"), "max": lg.get("max")},
                      "quote_parts": lg.get("quote_parts", []), "source": "r1"})
    if o.get("approved_rates") is not None:
        ar = o["approved_rates"]
        axis = _dim_for_variable(ar.get("variable") or "")
        rows = [{"value": r["value"], "slug": _dim_slug(axis, r["value"]) if axis else None, "rate": r["rate"]} for r in ar.get("rates") or []]
        items.append({"id": "p3", "role": "approved", "model": "approved", "axis": axis, "axis_label": ar.get("variable"),
                      "other_variables_at": ar.get("other_variables_at", []), "rows": rows, "provinces": {}, "source": "اتحادیه"})
    rec = {"slug": o.pop("slug"), "title": o.pop("name"), "category_id": None, "group_id": grp["id"] if grp else None, "images": [],
           "price": {"enabled": True, "items": items, "offer": {"pricing_type": o.get("pricing_type"), "pricing_mode": o.get("pricing_mode"),
                                                                "visit_only": o.get("visit_fee_only_default"), "price_model": o.get("price_model")}},
           "compat": {"mode": "derived", "groups": [], "exclude": []},
           "components": {"services": o.pop("services", []), "products": o.pop("products", []), "package_items": o.pop("package_items", [])}}
    for k in ("price_model", "pricing_type", "pricing_mode", "visit_fee_only_default", "approved_rates", "labor_guide"):
        o.pop(k, None)
    if not grp:
        o["_group"] = obj.get("group")
    elif (obj.get("group") or {}).get("name") not in (None, grp["name"]):
        o["_group_name"] = obj["group"]["name"]  # نام گروه در درخت پکیج‌های پنل با نام گروه کسب‌وکاری فرق دارد
    o.pop("group", None)
    rec["values"] = o
    return rec


def to_panel(rec: dict) -> dict:
    """رکورد ← JSON پنل (برای نسخه‌ی کاتالوگ، خروجی و مقایسه)."""
    v = dict(rec.get("values") or {})
    price = rec.get("price") or {}
    items = price.get("items") or []
    offer = price.get("offer") or {}
    compat = rec.get("compat") or {"mode": "all"}
    if rec["kind"] == "service":
        cat = tx.get(rec["category_id"]) if rec.get("category_id") else None
        base = next((i for i in items if i["role"] in ("base", "approved")), None) or {"values": {}}
        if compat.get("legacy"):
            cm, cls = compat["legacy"].get("compatibility_mode"), compat["legacy"].get("vehicle_class_ids") or []
        elif compat.get("mode") == "all":
            cm, cls = "all_vehicles", []
        else:
            cm, cls = "vehicles", []
        out = {**v, "slug": rec["slug"], "title": rec["title"], "category_slug": cat["slug"] if cat else v.get("_category_slug"),
               "image_keys": [i["key"] for i in rec.get("images") or [] if i.get("key")],
               "pricing_mode": offer.get("pricing_mode") or ("regulated" if base.get("model") == "approved" else "vendor_set"),
               "compatibility_mode": cm, "vehicle_class_ids": cls, "max_discount_percent": offer.get("max_discount"),
               "max_vip_percent": offer.get("max_vip"), "min_price": _money((base.get("values") or {}).get("min")),
               "base_price": _money((base.get("values") or {}).get("base"))}
        if cm == "vehicles":
            out["compatible_vehicles"] = vsp.expand(compat_units(rec))
        out.pop("_category_slug", None)
        out.pop("_avail", None)
        return {k: out[k] for k in SERVICE_FIELDS if k in out} | {k: out[k] for k in out if k not in SERVICE_FIELDS}
    grp = tx.get(rec["group_id"]) if rec.get("group_id") else None
    base = next((i for i in items if i["role"] == "base"), {})
    labor = next((i for i in items if i["role"] == "labor"), None)
    appr = next((i for i in items if i["role"] == "approved"), None)
    rev_model = {b: a for a, b in PKG_MODEL.items()}
    comps = rec.get("components") or {}
    out = {**v, "slug": rec["slug"], "name": rec["title"],
           "group": {"code": grp["code"], "slug": grp["slug"], "name": v.get("_group_name") or grp["name"]} if grp else v.get("_group"),
           "services": comps.get("services", []), "package_items": comps.get("package_items", []), "products": comps.get("products", []),
           "price_model": offer.get("price_model") or rev_model.get(base.get("model"), base.get("model")),
           "pricing_type": offer.get("pricing_type"), "pricing_mode": offer.get("pricing_mode"), "visit_fee_only_default": offer.get("visit_only"),
           "approved_rates": ({"variable": appr.get("axis_label"), "other_variables_at": appr.get("other_variables_at", []),
                               "rates": [{"value": r["value"], "rate": r["rate"]} for r in appr.get("rows") or []]} if appr else None),
           "labor_guide": ({"min": labor["values"].get("min"), "max": labor["values"].get("max"), "quote_parts": labor.get("quote_parts", [])}
                           if labor else None)}
    if appr and any(appr.get("provinces") or {}):
        out["prices_by_province"] = {p: [{"value": r["value"], "rate": r["rate"]} for r in t.get("rows") or []]
                                     for p, t in appr["provinces"].items()}
    out.pop("_group", None)
    out.pop("_group_name", None)
    out.pop("_avail", None)
    return {k: out[k] for k in PACKAGE_FIELDS if k in out} | {k: out[k] for k in out if k not in PACKAGE_FIELDS}


# ---------------------------------------------------------------------------
# رکوردها
# ---------------------------------------------------------------------------

def _rec(r: dict | None) -> dict | None:
    if not r:
        return None
    r = dict(r)
    for k, d in (("values", {}), ("compat", {"mode": "all"}), ("price", {}), ("components", {}), ("images", [])):
        r[k] = db.jload(r.pop(k + "_json", None) if k + "_json" in r else r.get(k), d) or d
    return r


def get(kind: str, rid: int | str) -> dict:
    _kind(kind)
    r = db.q1("SELECT * FROM c3_records WHERE kind=? AND (id=? OR slug=?) AND deleted=0", [kind, rid if str(rid).isdigit() else -1, str(rid)])
    if not r:
        raise ValueError(f"{KINDS[kind]['label']} پیدا نشد.")
    return _rec(r)


def _snap(r: dict) -> dict:
    return {k: r.get(k) for k in ("title", "slug", "category_id", "group_id", "stage", "values", "compat", "price", "components", "images")}


def _last_release_item(rid: int) -> dict | None:
    r = db.q1("SELECT i.*, r.number FROM c3_release_items i JOIN c3_releases r ON r.id=i.release_id WHERE i.record_id=? ORDER BY r.number DESC LIMIT 1", [rid])
    if not r:
        return None
    r = dict(r)
    r["data"] = db.jload(r["data"], {})
    return r


def _released_kinds_numbers(kind: str) -> int:
    return db.val("SELECT COALESCE(MAX(number), 0) FROM c3_releases WHERE kind=?", [kind]) or 0


def summary(r: dict, final: dict | None = None) -> dict:
    cat = tx.get(r["category_id"]) if r.get("category_id") else None
    grp = tx.get(r["group_id"]) if r.get("group_id") else None
    final = final if final is not None else _last_release_item(r["id"])
    out = {k: r[k] for k in ("id", "kind", "slug", "title", "stage", "origin", "rev", "category_id", "group_id", "updated_at")}
    out["stage_label"] = dict(STAGES).get(r["stage"], r["stage"])
    out["origin_label"] = ORIGINS.get(r["origin"], r["origin"])
    out["category"] = cat["name"] if cat else None
    out["group"] = grp["name"] if grp else None
    out["image"] = (r.get("images") or [{}])[0].get("key") if r.get("images") else None
    out["release"] = f"r{final['number']}" if final else None
    out["unpublished"] = bool(final) and to_panel(r) != final["data"]
    out["compat_text"] = vsp.describe_rule(_effective_rule(r))
    out["compat_count"] = len(compat_units(r))
    out["price_text"] = price_text(r)
    from ... import availability
    av = availability.of(r.get("values"))
    out["avail"], out["avail_label"], out["avail_reason"] = av["s"], availability.LABELS[av["s"]], av.get("reason", "")
    return out


def list_records(kind: str, stage: str = "", group_id: int | None = None, category_id: int | None = None, q: str = "", origin: str = "",
                 unpublished: bool = False, page: int = 1, size: int = 50, ids: list | None = None, avail: str = "") -> dict:
    _kind(kind)
    sql, args = "SELECT * FROM c3_records WHERE kind=? AND deleted=0", [kind]
    if stage:
        sql += " AND stage=?"
        args.append(stage)
    if group_id:
        sql += " AND group_id=?"
        args.append(group_id)
    if category_id:
        sql += " AND category_id=?"
        args.append(category_id)
    if origin:
        sql += " AND origin=?"
        args.append(origin)
    if ids:
        sql += f" AND id IN ({','.join('?' * len(ids))})"
        args += list(ids)
    rows = [_rec(r) for r in db.q(sql + " ORDER BY id", args)]
    if q:
        from ...refdata import norm
        nq = norm(q)
        rows = [r for r in rows if nq in norm(r["title"] + " " + r["slug"])]
    finals = {}
    for it in db.q("SELECT i.record_id, i.data, r.number FROM c3_release_items i JOIN c3_releases r ON r.id=i.release_id WHERE r.kind=? ORDER BY r.number", [kind]):
        finals[it["record_id"]] = {"number": it["number"], "data": db.jload(it["data"], {})}
    items = [summary(r, finals.get(r["id"])) for r in rows]
    if unpublished:
        items = [i for i in items if i["unpublished"]]
    avail_counts: dict = {}
    for i in items:
        avail_counts[i["avail"]] = avail_counts.get(i["avail"], 0) + 1
    if avail:
        items = [i for i in items if i["avail"] in avail.split(",")]
    counts = {s: 0 for s in STAGE_KEYS}
    for r in db.q("SELECT stage, COUNT(*) n FROM c3_records WHERE kind=? AND deleted=0 GROUP BY stage", [kind]):
        counts[r["stage"]] = r["n"]
    total = len(items)
    return {"total": total, "page": page, "size": size, "stages": counts, "avail": avail_counts, "items": items[(page - 1) * size: page * size]}


def browse(kind: str) -> list[dict]:
    """مرور گروهی: گروه کسب‌وکاری ← زیردسته ← رکوردها (پکیج‌ها مستقیم از گروه)."""
    _kind(kind)
    rows = db.q("SELECT id, group_id, category_id, stage FROM c3_records WHERE kind=? AND deleted=0", [kind])
    out = []
    for g in tx.tree("business", with_counts=False):
        gr = [r for r in rows if r["group_id"] == g["id"]]
        node = {"id": g["id"], "name": g["name"], "slug": g["slug"], "image": g["image"], "total": len(gr),
                "catalog": sum(1 for r in gr if r["stage"] == "catalog"), "editing": sum(1 for r in gr if r["stage"] != "catalog"), "children": []}
        if kind == "service":
            for cnode in g["children"]:
                cr = [r for r in rows if r["category_id"] == cnode["id"]]
                node["children"].append({"id": cnode["id"], "name": cnode["name"], "slug": cnode["slug"], "image": cnode["image"], "total": len(cr),
                                         "catalog": sum(1 for r in cr if r["stage"] == "catalog"), "editing": sum(1 for r in cr if r["stage"] != "catalog")})
        if node["total"] or kind == "service":
            out.append(node)
    loose = [r for r in rows if not r["group_id"]]
    if loose:
        out.append({"id": None, "name": "بدون دسته", "slug": "", "image": "", "total": len(loose), "catalog": sum(1 for r in loose if r["stage"] == "catalog"),
                    "editing": sum(1 for r in loose if r["stage"] != "catalog"), "children": []})
    return out


def view(kind: str, rid) -> dict:
    """همه‌ی نماهای یک رکورد: نسخه‌ی نهایی، پیش‌نویس (کارگاه)، داده‌ی خام و تفاوت‌ها."""
    r = get(kind, rid)
    fin = _last_release_item(r["id"])
    draft_panel = to_panel(r)
    raw = [dict(x) | {"data": db.jload(x["data"], {})} for x in db.q("SELECT * FROM c3_raw WHERE record_id=? ORDER BY id DESC", [r["id"]])]
    out = {"summary": summary(r, fin), "record": r, "final": fin["data"] if fin else None, "final_release": f"r{fin['number']}" if fin else None,
           "draft": draft_panel, "raw": raw,
           "diff": revisions.diff(fin["data"], draft_panel) if fin else [],
           "diff_raw": revisions.diff(raw[0]["data"], draft_panel) if raw else [],
           "checks": check_ready(r), "relations": relations_of(r)}
    return out


def _validate_layers(data: dict, kind: str) -> dict:
    out = {}
    if "compat" in data:
        rule = vsp.normalize_rule(data["compat"])
        if rule.get("mode") == "derived" and kind != "package":
            raise ValueError("سازگاری «برگرفته از اجزا» فقط برای پکیج است.")
        out["compat"] = rule
    if "price" in data:
        p = data["price"] or {}
        known = {m for m, _, _ in PRICE_MODELS}
        for it in p.get("items") or []:
            if it.get("model") not in known:
                raise ValueError(f"مدل قیمت «{it.get('model')}» تعریف نشده است.")
            if it.get("role") and it["role"] not in PRICE_ROLES:
                raise ValueError(f"نقش قیمت «{it['role']}» نامعتبر است.")
            for prov in (it.get("provinces") or {}):
                if prov not in PROVINCE_NAMES:
                    raise ValueError(f"استان «{prov}» شناخته نشد.")
        out["price"] = p
    return out


def create(kind: str, data: dict, actor: str = "ui", origin: str = "manual") -> dict:
    _kind(kind)
    title = str(data.get("title") or "").strip()
    slug = re.sub(r"[^a-z0-9]+", "-", str(data.get("slug") or "").lower()).strip("-")
    if not title or not slug:
        raise ValueError("عنوان و اسلاگ انگلیسی لازم است.")
    if db.q1("SELECT id FROM c3_records WHERE kind=? AND slug=? AND deleted=0", [kind, slug]):
        raise ValueError("این اسلاگ وجود دارد.")
    layers = _validate_layers(data, kind)
    cat_id = data.get("category_id")
    grp_id = data.get("group_id")
    if cat_id and not grp_id:
        grp_id = tx.get(int(cat_id))["parent_id"]
    rid = db.ex("INSERT INTO c3_records(kind, slug, title, category_id, group_id, stage, origin, origin_ref, values_json, compat_json, price_json, "
                "components_json, images_json, rev, deleted, created_at, updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,1,0,?,?)",
                [kind, slug, title, cat_id, grp_id, data.get("stage") or "editing", origin, data.get("origin_ref") or "",
                 json.dumps(data.get("values") or {}, ensure_ascii=False),
                 json.dumps(layers.get("compat") or {"mode": KINDS[kind]["compat_default"], "groups": [], "exclude": []}, ensure_ascii=False),
                 json.dumps(layers.get("price") or {"enabled": True, "items": [], "offer": {}}, ensure_ascii=False),
                 json.dumps(data.get("components") or {}, ensure_ascii=False), json.dumps(data.get("images") or [], ensure_ascii=False), _now(), _now()])
    r = get(kind, rid)
    revisions.record(f"c3_{kind}", rid, _snap(r), actor, "create")
    _cache["compat"].clear()
    _notify(kind, rid, actor, data.keys())
    return r


def update(kind: str, rid, data: dict, actor: str = "ui", note: str = "") -> dict:
    """ذخیره‌ی کارگاه: فقط پیش‌نویس عوض می‌شود؛ نسخه‌ی کاتالوگ تا انتشار بعدی دست نمی‌خورد."""
    r = get(kind, rid)
    layers = _validate_layers(data, kind)
    upd = {}
    if "title" in data:
        if not str(data["title"]).strip():
            raise ValueError("عنوان خالی نمی‌شود.")
        upd["title"] = str(data["title"]).strip()
    if "slug" in data:
        s = re.sub(r"[^a-z0-9]+", "-", str(data["slug"]).lower()).strip("-")
        if db.q1("SELECT id FROM c3_records WHERE kind=? AND slug=? AND id<>? AND deleted=0", [kind, s, r["id"]]):
            raise ValueError("این اسلاگ وجود دارد.")
        upd["slug"] = s
    if "category_id" in data:
        upd["category_id"] = data["category_id"]
        if data["category_id"]:
            upd["group_id"] = tx.get(int(data["category_id"]))["parent_id"]
    if "group_id" in data and kind == "package":
        upd["group_id"] = data["group_id"]
    if "values" in data:
        vals = dict(r["values"])
        for k, v in (data["values"] or {}).items():
            if v is None and data.get("values_replace") is not True:
                vals.pop(k, None)
            else:
                vals[k] = v
        upd["values_json"] = json.dumps(vals, ensure_ascii=False)
    for k in ("compat", "price"):
        if k in layers:
            upd[k + "_json"] = json.dumps(layers[k], ensure_ascii=False)
    for k in ("components", "images"):
        if k in data:
            upd[k + "_json"] = json.dumps(data[k], ensure_ascii=False)
    if not upd:
        return r
    if r["stage"] == "raw":
        upd["stage"] = "editing"
    upd["updated_at"] = _now()
    db.update("c3_records", r["id"], **upd)
    r2 = get(kind, r["id"])
    rev = revisions.record(f"c3_{kind}", r["id"], _snap(r2), actor, "edit", note)
    if rev:
        db.update("c3_records", r["id"], rev=rev["rev"])
    _cache["compat"].clear()
    _notify(kind, r["id"], actor, data.keys())
    return get(kind, r["id"])


def check_ready(r: dict) -> list[dict]:
    """شرط‌های رفتن به «آماده‌ی انتشار». ارزیابی کامل در چارچوب‌های ارزیابی (گام بعد)."""
    out = [{"key": "title", "label": "عنوان", "ok": bool(r["title"].strip())}]
    if r["kind"] == "service":
        out.append({"key": "category", "label": "زیردسته‌ی کسب‌وکاری", "ok": bool(r.get("category_id"))})
        out.append({"key": "price", "label": "لایه‌ی قیمت", "ok": bool((r.get("price") or {}).get("items"))})
    else:
        out.append({"key": "group", "label": "گروه کسب‌وکاری", "ok": bool(r.get("group_id"))})
        out.append({"key": "components", "label": "دست‌کم یک خدمت", "ok": bool((r.get("components") or {}).get("services"))})
    out.append({"key": "compat", "label": "سازگاری با خودرو", "ok": (r.get("compat") or {}).get("mode") != "none" and len(compat_units(r)) > 0})
    return out


def set_stage(kind: str, ids: list, stage: str, actor: str = "ui", force: bool = False) -> dict:
    if stage not in STAGE_KEYS or stage == "catalog":
        raise ValueError("مرحله نامعتبر است («در کاتالوگ» فقط با انتشار).")
    done, errors = 0, []
    for rid in ids:
        r = get(kind, rid)
        if stage == "ready" and not force:
            bad = [c["label"] for c in check_ready(r) if not c["ok"]]
            if bad:
                errors.append({"id": r["id"], "error": "کامل نیست: " + "، ".join(bad)})
                continue
        db.update("c3_records", r["id"], stage=stage, updated_at=_now())
        rev = revisions.record(f"c3_{kind}", r["id"], _snap(get(kind, r["id"])), actor, "status")
        if rev:
            db.update("c3_records", r["id"], rev=rev["rev"])
        _notify(kind, r["id"], actor, ["stage"])
        done += 1
    return {"updated": done, "errors": errors}


def delete(kind: str, rid, actor: str = "ui") -> dict:
    r = get(kind, rid)
    db.update("c3_records", r["id"], deleted=1, updated_at=_now())
    revisions.record(f"c3_{kind}", r["id"], {**_snap(r), "deleted": 1}, actor, "delete")
    _cache["compat"].clear()
    return {"deleted": True}


def set_status(kind: str, ids: list, status: str, reason: str = "", actor: str = "ui", user: str = "") -> dict:
    """وضعیت عرضه (فعال، پیش‌نویس، غیرفعال، نیازمند ویرایش، مسدود، بایگانی) با دلیل؛ status پنل هم‌زمان به‌روز می‌شود. هر رکورد یک ریویژن."""
    from ... import availability
    av = availability.make(status, reason, actor, user)
    done, errors = [], []
    for rid in ids or []:
        try:
            r = get(kind, rid)
            update(kind, r["id"], {"values": {"_avail": av, "status": availability.panel_status(status)}}, actor,
                   f"وضعیت: {availability.LABELS[status]}" + (f" — {av['reason']}" if av["reason"] else ""))
            done.append(r["id"])
        except ValueError as exc:
            errors.append({"id": rid, "error": str(exc)})
    return {"updated": len(done), "ids": done, "errors": errors, "status": status, "label": availability.LABELS[status]}


def bulk(kind: str, ids: list, ops: dict, actor: str = "ui") -> dict:
    done, errors = 0, []
    for rid in ids:
        try:
            data = {}
            if "compat" in ops:
                data["compat"] = ops["compat"]
            if "category_id" in ops:
                data["category_id"] = ops["category_id"]
            if "set" in ops:
                data["values"] = ops["set"]
            if data:
                update(kind, rid, data, actor, "ویرایش گروهی")
            if ops.get("stage"):
                res = set_stage(kind, [rid], ops["stage"], actor, bool(ops.get("force")))
                if res["errors"]:
                    raise ValueError(res["errors"][0]["error"])
            done += 1
        except ValueError as exc:
            errors.append({"id": rid, "error": str(exc)})
    return {"updated": done, "total": len(ids), "errors": errors}


def add_raw(kind: str, source: str, items: list, actor: str = "api", source_ref: str = "") -> dict:
    """ورود داده‌ی خام (اسکرپ، فایل، AI، MCP): ردیف خام تغییرناپذیر + رکورد «خام» تازه یا پیوند به رکورد هم‌اسلاگ."""
    _kind(kind)
    made, linked = 0, 0
    for it in items:
        slug = re.sub(r"[^a-z0-9]+", "-", str(it.get("slug") or "").lower()).strip("-")
        title = str(it.get("title") or it.get("name") or "").strip()
        if not title:
            continue
        hit = db.q1("SELECT id FROM c3_records WHERE kind=? AND slug=? AND deleted=0", [kind, slug]) if slug else None
        rid = hit["id"] if hit else None
        if not rid:
            slug = slug or f"raw-{db.val('SELECT COALESCE(MAX(id),0)+1 FROM c3_records')}"
            rid = create(kind, {"title": title, "slug": slug, "stage": "raw", "values": {}}, actor,
                         origin=source if source in ORIGINS else "file")["id"]
            made += 1
        else:
            linked += 1
        db.ex("INSERT INTO c3_raw(kind, record_id, source, source_ref, url, data, created_at) VALUES(?,?,?,?,?,?,?)",
              [kind, rid, source, source_ref, it.get("url") or "", json.dumps(it, ensure_ascii=False), _now()])
    return {"created": made, "linked": linked}


# ---------------------------------------------------------------------------
# سازگاری
# ---------------------------------------------------------------------------

def _effective_rule(r: dict) -> dict:
    return r.get("compat") or {"mode": "all"}


def compat_units(r: dict) -> list[str]:
    key = (r["id"], r.get("rev"), json.dumps(r.get("compat"), sort_keys=True), json.dumps((r.get("components") or {}).get("services"), sort_keys=True),
           vsp._state["ver"])  # noqa: SLF001
    if key in _cache["compat"]:
        return _cache["compat"][key]
    rule = _effective_rule(r)
    if rule.get("mode") == "derived":
        derived = None
        for c in (r.get("components") or {}).get("services") or []:
            if not c.get("required", True):
                continue
            s = db.q1("SELECT * FROM c3_records WHERE kind='service' AND slug=? AND deleted=0", [c.get("slug")])
            if not s:
                continue
            us = set(compat_units(_rec(s)))
            derived = us if derived is None else derived & us
        if derived is None:
            derived = {u["key"] for u in vsp.index()["units"] if not u["generic"]}
        res = vsp.resolve(rule, derived)
    else:
        res = vsp.resolve(rule)
    _cache["compat"][key] = res
    return res


def compat_detail(kind: str, rid) -> dict:
    r = get(kind, rid)
    rule = _effective_rule(r)
    keys = compat_units(r)
    idx = vsp.index()
    parts = []
    if rule.get("mode") == "derived":
        for c in (r.get("components") or {}).get("services") or []:
            s = db.q1("SELECT * FROM c3_records WHERE kind='service' AND slug=? AND deleted=0", [c.get("slug")])
            parts.append({"slug": c.get("slug"), "name": c.get("name"), "required": c.get("required", True),
                          "count": len(compat_units(_rec(s))) if s else None, "missing": not s})
    return {"rule": rule, "text": vsp.describe_rule(rule), "count": len(keys), "total": len(idx["units"]), "parts": parts,
            "warnings": vsp.dependency_warnings(rule) + (["کلاس قدیمی پنل نگاشت نشده است."] if rule.get("legacy") else []),
            "sample": [idx["by_key"][k]["title"] for k in keys[:20]]}


# ---------------------------------------------------------------------------
# قیمت
# ---------------------------------------------------------------------------

def _item_amount(it: dict, u: dict | None, province: str | None):
    """مقدار یک قلم برای یک خودرو و استان. خانه‌ی خالی استانی از سراسری ارث می‌برد."""
    vals = dict(it.get("values") or {})
    src = "سراسری"
    if it.get("axis") is not None or it.get("rows"):
        rows = {r.get("slug") or r.get("value"): r.get("rate") for r in it.get("rows") or []}
        if province and province in (it.get("provinces") or {}):
            prov_rows = {r.get("slug") or r.get("value"): r.get("rate") for r in it["provinces"][province].get("rows") or [] if r.get("rate") is not None}
            if prov_rows:
                rows = {**rows, **prov_rows}
                src = "استانی: " + PROVINCE_NAMES.get(province, province)
        val = vsp.value_of(u, it["axis"]) if (u and it.get("axis")) else None
        if val in rows:
            vals["amount"] = rows[val]
        elif "*" in rows:
            vals["amount"] = rows["*"]
        else:
            return None, src
    elif province and province in (it.get("provinces") or {}):
        pv = it["provinces"][province].get("values") or {}
        if pv:
            vals.update({k: v for k, v in pv.items() if v is not None})
            src = "استانی: " + PROVINCE_NAMES.get(province, province)
    return vals, src


def price_for(kind: str, rid, ukey: str | None = None, province: str | None = None) -> dict:
    r = get(kind, rid)
    u = vsp.unit(ukey) if ukey else None
    if u and u["key"] not in set(compat_units(r)):
        return {"compatible": False, "items": [], "text": "این رکورد با این خودرو سازگار نیست."}
    out = []
    for it in (r.get("price") or {}).get("items") or []:
        vals, src = _item_amount(it, u, province)
        if vals is None:
            out.append({"role": it.get("role"), "model": it.get("model"), "ok": False, "text": "برای این خودرو مقدار ندارد", "source": src})
            continue
        if it.get("model") == "sum" and kind == "package":
            total = 0
            for c in (r.get("components") or {}).get("services") or []:
                if not c.get("required", True):
                    continue
                try:
                    sub = price_for("service", c["slug"], ukey, province)
                except ValueError:
                    continue
                amt = next((x.get("amount") or x.get("min") for x in sub["items"] if x.get("ok")), None)
                total += amt or 0
            vals = {"amount": total * (1 - (vals.get("off_pct") or 0) / 100)}
        out.append({"role": it.get("role"), "role_label": PRICE_ROLES.get(it.get("role"), it.get("role")), "model": it.get("model"),
                    "ok": True, "source": src, **{k: v for k, v in vals.items() if v is not None},
                    "text": _fmt_item(it.get("model"), vals)})
    return {"compatible": True, "items": out, "offer": (r.get("price") or {}).get("offer") or {}}


def _fa(n) -> str:
    if n is None:
        return "—"
    return f"{int(n):,}".replace(",", "٬").translate(str.maketrans("0123456789", "۰۱۲۳۴۵۶۷۸۹"))


def _fmt_item(model: str, v: dict) -> str:
    if model in ("fixed", "approved", "visit", "sum", "vip", "discount", "tolerance") and v.get("amount") is not None:
        return f"{_fa(v['amount'])} تومان"
    if v.get("min") is not None or v.get("max") is not None:
        if v.get("min") is not None and v.get("max") is not None:
            return f"{_fa(v['min'])} تا {_fa(v['max'])} تومان"
        return (f"از {_fa(v['min'])}" if v.get("min") is not None else f"تا {_fa(v['max'])}") + " تومان"
    if model == "external":
        return "بیرون از کاتالوگ"
    if model == "quote":
        return "استعلامی"
    return "—"


def price_text(r: dict) -> str:
    items = (r.get("price") or {}).get("items") or []
    if not items:
        return "بدون قیمت"
    labels = dict((m, n) for m, n, _ in PRICE_MODELS)
    parts = []
    for it in items[:2]:
        t = labels.get(it.get("model"), it.get("model"))
        if it.get("rows"):
            t += f" ({len(it['rows'])} نرخ" + (f"، {len(it.get('provinces') or {})} استان" if it.get("provinces") else "") + ")"
        parts.append(t)
    return "، ".join(parts)


def set_province(kind: str, rid, item_id: str, province: str, mode: str, percent: float = 0, rows: list | None = None,
                 values: dict | None = None, actor: str = "ui") -> dict:
    """جدول قیمت استانی: copy (کپی از سراسری)، percent (٪ تغییر)، cells (خانه‌به‌خانه)، clear (بازگشت به ارث)."""
    if province not in PROVINCE_NAMES:
        raise ValueError("استان شناخته نشد.")
    r = get(kind, rid)
    price = r.get("price") or {}
    it = next((x for x in price.get("items") or [] if x.get("id") == item_id), None)
    if not it:
        raise ValueError("قلم قیمت پیدا نشد.")
    provs = it.setdefault("provinces", {})
    if mode == "clear":
        provs.pop(province, None)
    elif mode in ("copy", "percent"):
        f = 1 + (float(percent or 0) / 100 if mode == "percent" else 0)
        if it.get("rows"):
            provs[province] = {"rows": [{"value": x["value"], "slug": x.get("slug"), "rate": round(x["rate"] * f) if x.get("rate") is not None else None}
                                        for x in it["rows"]], "source": "دستی", "actor": actor, "at": _now()}
        else:
            provs[province] = {"values": {k: (round(v * f) if isinstance(v, (int, float)) else v) for k, v in (it.get("values") or {}).items()},
                               "source": "دستی", "actor": actor, "at": _now()}
    elif mode == "cells":
        cur = provs.get(province) or {"rows": [{"value": x["value"], "slug": x.get("slug"), "rate": None} for x in it.get("rows") or []]}
        if rows is not None:
            by = {x.get("slug") or x.get("value"): x for x in cur.get("rows") or []}
            for x in rows:
                k = x.get("slug") or x.get("value")
                if k in by:
                    by[k]["rate"] = x.get("rate")
            cur["rows"] = list(by.values())
        if values is not None:
            cur["values"] = values
        cur.update({"source": "دستی", "actor": actor, "at": _now()})
        provs[province] = cur
    else:
        raise ValueError("حالت نامعتبر: copy، percent، cells یا clear.")
    return update(kind, r["id"], {"price": price}, actor, f"قیمت استانی {PROVINCE_NAMES[province]}")


def province_matrix(kind: str) -> dict:
    """ماتریس رکوردهای دارای نرخ مصوب × استان‌ها (کدام استان جدول جدا دارد)."""
    rows = []
    for r in db.q("SELECT * FROM c3_records WHERE kind=? AND deleted=0", [kind]):
        r = _rec(r)
        for it in (r.get("price") or {}).get("items") or []:
            if it.get("model") == "approved":
                rows.append({"id": r["id"], "title": r["title"], "item": it.get("id"), "axis": it.get("axis_label") or it.get("axis"),
                             "provinces": sorted((it.get("provinces") or {}).keys())})
    return {"provinces": [{"slug": s, "name": n} for s, n in PROVINCES], "rows": rows}


# ---------------------------------------------------------------------------
# روابط، پرونده‌ی خودرو
# ---------------------------------------------------------------------------

def relations_of(r: dict) -> dict:
    out = {"category": None, "consumes": [], "packages": [], "related": []}
    if r.get("category_id"):
        out["category"] = tx.path_of(r["category_id"])
        for rel in tx.relations(node_id=r["category_id"]):
            if rel["a_id"] == r["category_id"] and rel["type"] in ("consumes", "installs", "equipment", "cross_sell"):
                out["consumes"].append({"type": rel["type"], "name": rel["b_name"]})
    if r["kind"] == "service":
        for p in db.q("SELECT id, slug, title, components_json FROM c3_records WHERE kind='package' AND deleted=0"):
            if any(c.get("slug") == r["slug"] for c in (db.jload(p["components_json"], {}) or {}).get("services") or []):
                out["packages"].append({"id": p["id"], "slug": p["slug"], "title": p["title"]})
        ia_types = {"use": "consumes", "inst": "installs", "xs": "cross_sell", "equip": "equipment"}
        codes = {n["code"]: n["name"] for n in tx.flat("product")}
        for a, b, t in tx.meta("ia_service_edges", []) or []:
            if a == r["slug"] and t in ia_types and b in codes:
                out["consumes"].append({"type": ia_types[t], "name": codes[b], "level": "service"})
            if t == "related" and r["slug"] in (a, b):
                other = b if a == r["slug"] else a
                s = db.q1("SELECT id, title FROM c3_records WHERE kind='service' AND slug=? AND deleted=0", [other])
                if s:
                    out["related"].append({"id": s["id"], "slug": other, "title": s["title"]})
    return out


def vehicle_profile(ukey: str, province: str | None = None) -> dict:
    u = vsp.unit(ukey)
    out = {"unit": vsp.unit_view(u), "services": [], "packages": [], "products": {"count": 0, "items": []}}
    for kind in ("service", "package"):
        for r in db.q("SELECT * FROM c3_records WHERE kind=? AND deleted=0 ORDER BY id", [kind]):
            r = _rec(r)
            if u["key"] not in set(compat_units(r)):
                continue
            pr = price_for(kind, r["id"], ukey, province)
            grp = tx.get(r["group_id"]) if r.get("group_id") else None
            out[kind + "s"].append({"id": r["id"], "slug": r["slug"], "title": r["title"], "stage": r["stage"], "group": grp["name"] if grp else None,
                                    "price": next((x["text"] for x in pr["items"] if x.get("ok")), "—"),
                                    "why": vsp.explain(_effective_rule(r), ukey) if _effective_rule(r).get("mode") != "derived" else "برگرفته از اجزا"})
    # محصولات مسیر نسخه‌ی پیشین (بانک تمیز): سازگاری {"all"} یا فهرست برند/مدل/تیپ
    try:
        ids = {("brand", u["brand_id"]), ("model", u["model_id"])} | ({("trim", u["trim_id"])} if u["trim_id"] else set())
        for p in db.q("SELECT id, title, compat, status FROM wb_products WHERE merged_into IS NULL"):
            c = db.jload(p["compat"], {}) or {}
            if c.get("all") or any((x.get("t"), x.get("id")) in ids for x in c.get("items") or []):
                out["products"]["count"] += 1
                if len(out["products"]["items"]) < 50:
                    out["products"]["items"].append({"id": p["id"], "title": p["title"], "status": p["status"], "all": bool(c.get("all"))})
    except Exception:  # noqa: BLE001 — اگر بانک تمیز نباشد
        pass
    deps = []
    for a in db.q("SELECT key, name FROM vsp_attrs WHERE kind='attr'"):
        if vsp.value_of(u, a["key"]):
            continue
        n = sum(1 for r in db.q("SELECT compat_json FROM c3_records WHERE deleted=0") if f'"k": "{a["key"]}"' in (r["compat_json"] or ""))
        if n:
            deps.append(f"«{a['name']}» خالی است؛ {n} رکورد وابسته به آن به این خودرو وصل نیستند.")
    out["warnings"] = deps
    return out


# ---------------------------------------------------------------------------
# خروجی و انتشار
# ---------------------------------------------------------------------------

def _flat(v):
    return json.dumps(v, ensure_ascii=False) if isinstance(v, (dict, list)) else v


def bundle(kind: str, items: list[dict], name: str, info: dict) -> dict[str, bytes]:
    """بسته‌ی خروجی با ساختار خروجی‌های پیشین: JSON (آرایه)، CSV، Excel (ردیف‌ها، specifications، info)."""
    from openpyxl import Workbook
    files = {f"{name}.json": json.dumps(items, ensure_ascii=False, indent=2).encode("utf-8")}
    cols = list(dict.fromkeys(k for it in items for k in it))
    buf = io.StringIO()
    w = csv.writer(buf)
    w.writerow(cols)
    for it in items:
        w.writerow([_flat(it.get(c)) for c in cols])
    files[f"{name}.csv"] = ("﻿" + buf.getvalue()).encode("utf-8")
    wb = Workbook()
    ws = wb.active
    ws.title = "products" if kind == "product" else kind + "s"
    ws.sheet_view.rightToLeft = True
    ws.append(cols)
    for it in items:
        ws.append([_flat(it.get(c)) for c in cols])
    sp = wb.create_sheet("specifications")
    sp.sheet_view.rightToLeft = True
    sp.append(["slug", "group", "name", "value"])
    for it in items:
        for s in it.get("specifications") or []:
            if isinstance(s, dict):
                sp.append([it.get("slug"), s.get("group") or s.get("title") or "", s.get("name") or s.get("key") or "", _flat(s.get("value"))])
    inf = wb.create_sheet("info")
    inf.sheet_view.rightToLeft = True
    for k, v in info.items():
        inf.append([k, _flat(v)])
    xb = io.BytesIO()
    wb.save(xb)
    files[f"{name}.xlsx"] = xb.getvalue()
    return files


def zip_bundle(files: dict[str, bytes], root: str) -> bytes:
    zb = io.BytesIO()
    with zipfile.ZipFile(zb, "w", zipfile.ZIP_DEFLATED) as z:
        for n, b in files.items():
            z.writestr(f"{root}/{n}", b)
    return zb.getvalue()


def export(kind: str, ids: list | None, layer: str = "draft", fmt: str = "json", compat_shape: str = "panel") -> tuple[bytes, str, str]:
    """خروجی تکی یا گروهی (انتشار نیست و مرحله را عوض نمی‌کند)."""
    rows = list_records(kind, ids=ids, size=100000)["items"] if ids else list_records(kind, size=100000)["items"]
    data = []
    for s in rows:
        r = get(kind, s["id"])
        if layer == "final":
            fin = _last_release_item(r["id"])
            if not fin:
                continue
            d = fin["data"]
        elif layer == "raw":
            raw = db.q1("SELECT data FROM c3_raw WHERE record_id=? ORDER BY id DESC LIMIT 1", [r["id"]])
            if not raw:
                continue
            d = db.jload(raw["data"], {})
        else:
            d = to_panel(r)
        if compat_shape == "expanded":
            d = {**d, "compatible_vehicles": vsp.expand(compat_units(r))}
        elif compat_shape == "rule":
            d = {**d, "compatibility_rule": r.get("compat")}
        data.append(d)
    name = f"{kind}s-{layer}"
    if fmt == "json":
        return json.dumps(data, ensure_ascii=False, indent=2).encode("utf-8"), f"{name}.json", "application/json"
    files = bundle(kind, data, name, {"kind": kind, "layer": layer, "count": len(data), "built_at": _now(), "studio": config.VERSION})
    if fmt == "csv":
        return files[f"{name}.csv"], f"{name}.csv", "text/csv; charset=utf-8"
    if fmt == "xlsx":
        return files[f"{name}.xlsx"], f"{name}.xlsx", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
    if fmt == "zip":
        return zip_bundle(files, name), f"{name}.zip", "application/zip"
    raise ValueError("قالب خروجی: json، csv، xlsx یا zip.")


def _release_dir(kind: str, number: int) -> Path:
    d = config.DATA_DIR / "catalog3" / kind / f"r{number}"
    d.mkdir(parents=True, exist_ok=True)
    return d


def releases(kind: str) -> list[dict]:
    out = []
    for r in db.q("SELECT * FROM c3_releases WHERE kind=? ORDER BY number DESC", [kind]):
        r = dict(r)
        r["stats"] = db.jload(r["stats"], {})
        r["diff"] = db.jload(r["diff"], {})
        out.append(r)
    return out


def _release_plan(kind: str) -> tuple[dict, dict, dict]:
    """برنامه‌ی انتشار بعدی: رکورد «آماده‌ی انتشار» با پیش‌نویسش می‌آید؛ رکوردی که قبلاً منتشر شده و آماده نیست، با همان
    نسخه‌ی کاتالوگ قبلی می‌ماند (ویرایش تأییدنشده‌ی کارگاه منتشر نمی‌شود)؛ رکورد حذف‌شده یا منتشرنشده‌ی ناآماده نمی‌آید."""
    last = db.q1("SELECT id, number FROM c3_releases WHERE kind=? ORDER BY number DESC LIMIT 1", [kind])
    prev = {}
    if last:
        prev = {i["record_id"]: db.jload(i["data"], {}) for i in db.q("SELECT record_id, data FROM c3_release_items WHERE release_id=?", [last["id"]])}
    plan = {}
    for r in db.q("SELECT * FROM c3_records WHERE kind=? AND deleted=0 ORDER BY id", [kind]):
        r = _rec(r)
        if r["stage"] == "ready":
            plan[r["id"]] = (r, to_panel(r), True)
        elif r["id"] in prev:
            plan[r["id"]] = (r, prev[r["id"]], False)
    return (last or {}), prev, plan


def preview_release(kind: str) -> dict:
    """جادوی انتشار: چه چیزی تازه، تغییرکرده یا حذف می‌شود."""
    last, prev, plan = _release_plan(kind)
    slug_of = {rid: r["slug"] for rid, (r, _, _) in plan.items()}
    prev_slugs = {}
    for i in db.q("SELECT record_id, slug FROM c3_release_items WHERE release_id=?", [last.get("id") or -1]):
        prev_slugs[i["record_id"]] = i["slug"]
    added = [slug_of[i] for i in plan if i not in prev]
    removed = [prev_slugs[i] for i in prev if i not in plan]
    changed = [slug_of[i] for i, (_, d, _) in plan.items() if i in prev and d != prev[i]]
    waiting = [r["slug"] for r in db.q("SELECT slug FROM c3_records WHERE kind=? AND deleted=0 AND stage IN ('editing','review','fix')", [kind])]
    return {"next": (last.get("number") or 0) + 1, "count": len(plan), "added": added, "removed": removed, "changed": changed,
            "unchanged": len(plan) - len(added) - len(changed), "not_ready": waiting}


def build_release(kind: str, title: str = "", actor: str = "ui", note: str = "", source_items: list[dict] | None = None) -> dict:
    """ساخت انتشار تغییرناپذیر با JSON پنل؛ فایل‌ها، ZIP و diff. رکوردهای «آماده‌ی انتشار» پس از آن «در کاتالوگ» می‌شوند."""
    _kind(kind)
    pv = preview_release(kind)
    number = pv["next"]
    _, _, plan = _release_plan(kind)
    by = {it.get("slug"): it for it in source_items} if source_items is not None else {}
    data = [(r, by.get(r["slug"]) or d, fresh) for r, d, fresh in plan.values()]
    rel_id = db.ex("INSERT INTO c3_releases(kind, number, title, note, stats, diff, actor, created_at) VALUES(?,?,?,?,?,?,?,?)",
                   [kind, number, title or f"انتشار r{number}", note, json.dumps({"count": len(data)}),
                    json.dumps({k: pv[k] for k in ("added", "removed", "changed")}, ensure_ascii=False), actor, _now()])
    c = db.conn()
    with db._lock:  # noqa: SLF001
        for r, d, fresh in data:
            c.execute("INSERT INTO c3_release_items(release_id, record_id, slug, rev, data) VALUES(?,?,?,?,?)",
                      [rel_id, r["id"], r["slug"], r.get("rev") or 1, json.dumps(d, ensure_ascii=False)])
            if fresh:
                c.execute("UPDATE c3_records SET stage='catalog', updated_at=? WHERE id=?", [_now(), r["id"]])
        c.commit()
    for r, _d, fresh in data:
        if fresh:
            _notify(kind, r["id"], actor, ["stage", "release"])
    name = "services" if kind == "service" else "service-packages"
    files = bundle(kind, [d for _, d, _ in data], name, {"kind": kind, "release": f"r{number}", "count": len(data), "built_at": _now(),
                                                          "studio": config.VERSION, "title": title})
    out = _release_dir(kind, number)
    for n, b in files.items():
        (out / n).write_bytes(b)
    (out / f"{name}-r{number}.zip").write_bytes(zip_bundle(files, f"{name}-r{number}"))
    db.log("system", None, f"انتشار r{number} {KINDS[kind]['plural']}: {len(data)} رکورد ({actor}).")
    return {"id": rel_id, "number": number, "count": len(data), "dir": str(out), **{k: pv[k] for k in ("added", "removed", "changed")}}


def release_file(kind: str, number: int, fmt: str = "zip") -> Path:
    name = "services" if kind == "service" else "service-packages"
    d = config.DATA_DIR / "catalog3" / kind / f"r{number}"
    f = d / (f"{name}-r{number}.zip" if fmt == "zip" else f"{name}.{fmt}")
    if not f.exists():
        raise ValueError("فایل این انتشار پیدا نشد.")
    return f


# ---------------------------------------------------------------------------
# داده‌ی آغازین: کاتالوگ فعلی = انتشار r1
# ---------------------------------------------------------------------------

def import_r1(services: list | None = None, packages_doc: dict | None = None, actor: str = "system", release_title: str | None = None) -> dict:
    """درون‌ریزی services.json و service-packages.json به‌عنوان انتشار r1 (نه داده‌ی خام). با release_title یک انتشار تازه با همین
    JSON ساخته می‌شود حتی اگر انتشار قبلی باشد (جایگزینی با بسته‌ی داده‌ی واقعی)."""
    out = {}
    if services is None and not db.val("SELECT COUNT(*) FROM c3_records WHERE kind='service'"):
        services = json.loads((DATA_DIR / "services.json").read_text(encoding="utf-8"))
    if packages_doc is None and not db.val("SELECT COUNT(*) FROM c3_records WHERE kind='package'"):
        packages_doc = json.loads((DATA_DIR / "service-packages.json").read_text(encoding="utf-8"))
    ia = tx.meta("ia_services", {}) or {}
    for kind, objs in (("service", services), ("package", [p for g in (packages_doc or {}).get("groups", []) for p in g["packages"]] if packages_doc else None)):
        if objs is None:
            continue
        n = 0
        for o in objs:
            if db.q1("SELECT id FROM c3_records WHERE kind=? AND slug=? AND deleted=0", [kind, o["slug"]]):
                continue
            rec = from_panel(kind, o)
            stage = "catalog" if (o.get("status") in ("active", "catalog")) else "editing"
            ia_x = ia.get(rec["slug"]) if kind == "service" else None
            rid = db.ex("INSERT INTO c3_records(kind, slug, title, category_id, group_id, stage, origin, origin_ref, values_json, compat_json, price_json, "
                        "components_json, images_json, rev, deleted, created_at, updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,1,0,?,?)",
                        [kind, rec["slug"], rec["title"], rec["category_id"], rec["group_id"], stage, "r1", KINDS[kind]["file"],
                         json.dumps(rec["values"], ensure_ascii=False), json.dumps(rec["compat"], ensure_ascii=False),
                         json.dumps(rec["price"], ensure_ascii=False), json.dumps(rec["components"], ensure_ascii=False),
                         json.dumps(rec["images"], ensure_ascii=False), _now(), _now()])
            if ia_x:
                db.ex("INSERT OR REPLACE INTO c3_extra(record_id, data) VALUES(?,?)", [rid, json.dumps(ia_x, ensure_ascii=False)])
            revisions.record(f"c3_{kind}", rid, _snap(get(kind, rid)), actor, "import", "کاتالوگ فعلی (r1)")
            n += 1
        if n and (release_title or not db.q1("SELECT id FROM c3_releases WHERE kind=?", [kind])):
            # همه‌ی رکوردهای فایل در r1 می‌آیند (حتی پیش‌نویس‌های پنل)، با JSON دقیق منبع
            ids = [r["id"] for r in db.q("SELECT id FROM c3_records WHERE kind=? AND deleted=0", [kind])]
            prev = {r["id"]: r["stage"] for r in db.q("SELECT id, stage FROM c3_records WHERE kind=?", [kind])}
            db.ex(f"UPDATE c3_records SET stage='ready' WHERE id IN ({','.join('?' * len(ids))})", ids)
            build_release(kind, release_title or "کاتالوگ فعلی پنل (r1)", actor, "درون‌ریزی از " + KINDS[kind]["file"], objs)
            for rid, st in prev.items():
                if st != "catalog":
                    db.ex("UPDATE c3_records SET stage=? WHERE id=?", [st, rid])
        out[kind] = n
    _cache["compat"].clear()
    if packages_doc and packages_doc.get("meta"):
        db.ex("INSERT OR REPLACE INTO tx_meta(key, value) VALUES('package_catalog_meta', ?)",
              [json.dumps({k: packages_doc.get(k) for k in packages_doc if k != "groups"}, ensure_ascii=False)])
    return out


def ia_extra(rid: int) -> dict:
    r = db.q1("SELECT data FROM c3_extra WHERE record_id=?", [rid])
    return db.jload(r["data"], {}) if r else {}


def seed() -> None:
    tx.seed()
    vsp.seed()
    if not db.val("SELECT COUNT(*) FROM c3_records"):
        import_r1()


# قلاب‌های دسته‌بندی: شمارش و انتقال رکوردهای وصل
def _usage(nid: int) -> dict:
    out = {}
    for kind in KINDS:
        n = db.val("SELECT COUNT(*) FROM c3_records WHERE kind=? AND deleted=0 AND (category_id=? OR group_id=?)", [kind, nid, nid])
        if n:
            out[KINDS[kind]["plural"]] = n
    return out


def _merge(src: int, dst: int, actor: str) -> dict:
    moved = {}
    for kind in KINDS:
        for col in ("category_id", "group_id"):
            for r in db.q(f"SELECT id FROM c3_records WHERE kind=? AND deleted=0 AND {col}=?", [kind, src]):
                update(kind, r["id"], {"category_id": dst} if col == "category_id" else {"group_id": dst}, actor, "ادغام دسته")
                moved[KINDS[kind]["plural"]] = moved.get(KINDS[kind]["plural"], 0) + 1
    return moved


def _moved(nid: int, actor: str) -> None:
    """زیردسته جابه‌جا شد: گروه خدمات وصل هم عوض شود (با ریویژن)."""
    for r in db.q("SELECT id, kind FROM c3_records WHERE deleted=0 AND category_id=?", [nid]):
        update(r["kind"], r["id"], {"category_id": nid}, actor, "جابه‌جایی زیردسته")


tx.on("usage", _usage)
tx.on("move", _moved)
tx.on("merge", _merge)


def _restorer(kind):
    def fn(rid: int, snap: dict, actor: str) -> None:
        db.update("c3_records", rid, title=snap.get("title"), slug=snap.get("slug"), category_id=snap.get("category_id"), group_id=snap.get("group_id"),
                  stage=snap.get("stage") or "editing", values_json=json.dumps(snap.get("values") or {}, ensure_ascii=False),
                  compat_json=json.dumps(snap.get("compat") or {"mode": "all"}, ensure_ascii=False),
                  price_json=json.dumps(snap.get("price") or {}, ensure_ascii=False),
                  components_json=json.dumps(snap.get("components") or {}, ensure_ascii=False),
                  images_json=json.dumps(snap.get("images") or [], ensure_ascii=False), deleted=snap.get("deleted") or 0, updated_at=_now())
        _cache["compat"].clear()
    return fn


for _k in KINDS:
    revisions.register_restorer(f"c3_{_k}", _restorer(_k))
revisions.ENTITY_LABELS.update({"c3_service": "خدمت", "c3_package": "پکیج"})
