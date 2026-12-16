"""ساخت فایل‌های مرجع استودیو از «بسته‌ی داده‌ی واقعی» (`studio/datapack/`).

ورودی‌ها خروجی پنل مگا کارز هستند:
- `services.xlsx` و `package.xlsx`: خدمات و پکیج‌ها (ستون‌های پنل)؛
- `categories.xlsx`: درخت دسته‌ها با `scope` = service | product | package؛
- `brands.xlsx`: برندها با دسته‌های نمایش؛
- `products/<نام>/`: یک انتشار کاتالوگ محصولات (products.json، تصاویر، سازگاری).

قاعده: هر ستونی که در فایل تازه هست جای مقدار قبلی را می‌گیرد. ستون‌هایی که فایل پنل اصلاً ندارد (اجزای پکیج، بازه‌ی اجرت،
مدت، متغیرها؛ تصویر، مشخصات و دسته‌ی خدمت؛ شناسه‌ی کلاس‌های خودرو) از تعریف قبلیِ هم‌نام (همان اسلاگ) نگه داشته می‌شوند و
نامشان در `_kept_from_previous` رکورد ثبت می‌شود تا در رابط و گزارش معلوم باشد.

خروجی‌ها (در گیت):
- `modules/catalog3/data/services.json` و `service-packages.json`؛
- `modules/taxonomy/data/ia-3.9.json` (درخت کسب‌وکاری و کالایی، گره‌های خدمت و رابطه‌ها).

اجرا: `python -m studio datapack build` (فایل‌های فعلی به‌عنوان «تعریف قبلی» خوانده و بازنویسی می‌شوند؛ ساخت دوباره نتیجه را عوض نمی‌کند).
"""
from __future__ import annotations

import json
import re
from decimal import Decimal, InvalidOperation
from pathlib import Path

PACK = Path(__file__).resolve().parents[2] / "datapack"
C3 = Path(__file__).resolve().parents[1] / "catalog3" / "data"
TX = Path(__file__).resolve().parents[1] / "taxonomy" / "data"
IA_FILE = TX / "ia-3.9.json"
IA_PREV = TX / "ia-3.8.json"  # فقط برای نخستین ساخت؛ پس از آن خود ia-3.9.json مبنای کدها و رابطه‌هاست

SVC_PANEL = ["id", "slug", "title", "sku", "status", "location_type", "requires_vehicle_at_booking", "short_description", "long_description",
             "pricing_mode", "vendor_description", "service_scope_in_title", "service_scope_in_description", "service_scope_out_title",
             "service_scope_out_description", "user_pricing_notes_title", "user_pricing_notes_description", "vendor_pricing_notes_title",
             "vendor_pricing_notes_description", "user_do_and_donts_title", "user_do_and_donts_description", "vendor_do_and_donts_title",
             "vendor_do_and_donts_description", "compatibility_mode", "is_visit", "base_price", "suggested_price_min", "suggested_price_max",
             "max_discount_percent", "max_vip_percent", "allows_supplement_payment"]
SVC_KEEP = ["category_slug", "image_keys", "specifications", "vehicle_class_ids"]
PKG_KEEP = ["kind", "services", "products", "package_items", "count", "offer_note", "price_model", "pricing_type", "visit_fee_only_default",
            "approved_rates", "labor_guide", "duration_minutes", "variable", "service_variables", "fixed_service_values",
            "offer_title_template", "offer_title_example", "offer_steps", "offer_requirements"]
BOOL = {"true": True, "false": False, "1": True, "0": False}


def rows(path: Path) -> list[dict]:
    import openpyxl
    wb = openpyxl.load_workbook(path, read_only=True, data_only=True)
    ws = wb.worksheets[0]
    it = ws.iter_rows(values_only=True)
    head = [str(h).strip() for h in next(it)]
    out = []
    for r in it:
        if not any(v not in (None, "") for v in r):
            continue
        out.append({h: (v.strip() if isinstance(v, str) else v) for h, v in zip(head, r)})
    wb.close()
    return out


def _b(v):
    return BOOL.get(str(v).strip().lower()) if v not in (None, "") else None


def _money(v):
    if v in (None, ""):
        return None
    try:
        return f"{Decimal(str(v)):.4f}"
    except InvalidOperation:
        return None


def _int(v):
    try:
        return int(Decimal(str(v)))
    except (InvalidOperation, ValueError, TypeError):
        return None


def _parts(s) -> list[str]:
    return [x.strip() for x in re.split(r"[؛;\n]", str(s or "")) if x.strip()]


def _prev_json(name: str):
    # تعریف قبلی = همین فایل پیش از ساخت (پس از ساخت، ستون‌های نگه‌داشته در خود فایل تازه هستند؛ ساخت دوباره همان نتیجه را می‌دهد)
    src = C3 / name
    return json.loads(src.read_text(encoding="utf-8")), src


def categories() -> list[dict]:
    out = []
    for c in rows(PACK / "categories.xlsx"):
        out.append({"id": _int(c["id"]), "name": c["name"], "slug": c["slug"], "parent_id": _int(c.get("parent_id")),
                    "depth": _int(c.get("depth")) or 0, "active": _b(c.get("is_active")) is not False, "sort": _int(c.get("sort_order")) or 0,
                    "scope": c["scope"]})
    return out


def brands() -> list[dict]:
    out = []
    for b in rows(PACK / "brands.xlsx"):
        out.append({"name": b["name"], "name_en": b.get("name_en") or "", "slug": b["slug"],
                    "categories": [x for x in str(b.get("categories") or "").split("|") if x],
                    "aliases": [x.strip() for x in re.split(r"[|،,]", str(b.get("aliases") or "")) if x.strip()],
                    "country": b.get("country") or "", "description": b.get("description") or "", "notes": b.get("notes") or "",
                    "active": _b(b.get("active")) is not False})
    return out


def build_services() -> tuple[list[dict], dict]:
    old, _ = _prev_json("services.json")
    by_slug = {s["slug"]: s for s in old}
    out, stats = [], {"rows": 0, "kept": 0, "new": 0}
    for r in rows(PACK / "services.xlsx"):
        o = {}
        for k in SVC_PANEL:
            v = r.get(k)
            if k == "id":
                v = _int(v)
            elif k in ("requires_vehicle_at_booking", "is_visit", "allows_supplement_payment"):
                v = bool(_b(v))
            elif k in ("base_price", "suggested_price_min", "suggested_price_max"):
                v = _money(v)
            elif k in ("max_discount_percent", "max_vip_percent"):
                v = _int(v)
            elif v == "":
                v = None
            o[k] = v
        # قیمت راهنمای پنل: حداقل پیشنهادی؛ قیمت پایه همان base_price
        o["min_price"] = o["suggested_price_min"]
        prev = by_slug.get(o["slug"])
        kept = []
        for k in SVC_KEEP:
            if prev is not None and prev.get(k) not in (None, [], ""):
                o[k] = prev[k]
                kept.append(k)
            else:
                o[k] = [] if k in ("image_keys", "specifications", "vehicle_class_ids") else None
        if kept:
            o["_kept_from_previous"] = kept
            stats["kept"] += 1
        else:
            stats["new"] += 1
        stats["rows"] += 1
        out.append(o)
    return out, stats


def build_packages(cats: list[dict]) -> tuple[dict, dict]:
    old, _ = _prev_json("service-packages.json")
    by_slug = {p["slug"]: p for g in old["groups"] for p in g["packages"]}
    old_codes = {g["slug"]: g["code"] for g in old["groups"]}
    cid = {c["id"]: c for c in cats}
    pkg_cats = [c for c in cats if c["scope"] == "package"]
    groups, gi = {}, len(old_codes)
    for c in sorted(pkg_cats, key=lambda c: (c["sort"], c["id"])):
        code = old_codes.get(c["slug"])
        if not code:
            gi += 1
            code = f"G{gi:02d}"
        groups[c["id"]] = {"code": code, "slug": c["slug"], "name": c["name"], "packages": []}
    stats = {"rows": 0, "kept": 0, "new": 0}
    for r in rows(PACK / "package.xlsx"):
        c = cid.get(_int(r.get("category_id")))
        if not c or c["id"] not in groups:
            raise ValueError(f"دسته‌ی پکیج «{r.get('slug')}» در categories.xlsx نیست.")
        g = groups[c["id"]]
        prev = by_slug.get(r["slug"])
        o = {"id": _int(r["id"]), "slug": r["slug"], "name": r["title"], "status": r.get("status") or "draft", "sku": r.get("sku"),
             "group": {"code": g["code"], "slug": g["slug"], "name": g["name"]},
             "short": r.get("short_description") or "", "description": r.get("long_description") or "",
             "vendor_description": r.get("vendor_description"), "fulfillment": r.get("fulfillment"),
             "structure_locked": bool(_b(r.get("structure_locked"))), "allows_supplement_payment": bool(_b(r.get("allows_supplement_payment"))),
             "pricing_mode": r.get("pricing_mode"), "compatibility_mode": r.get("compatibility_mode"),
             "max_discount_percent": _int(r.get("max_discount_percent")), "max_vip_percent": _int(r.get("max_vip_percent")),
             "suggested_price_min": _money(r.get("suggested_price_min")), "suggested_price_max": _money(r.get("suggested_price_max")),
             "user_dos_donts_title": r.get("user_do_and_donts_title"), "user_dos_donts_description": r.get("user_do_and_donts_description"),
             "vendor_dos_donts_title": r.get("vendor_do_and_donts_title"), "vendor_dos_donts_description": r.get("vendor_do_and_donts_description"),
             "shipping_returns": r.get("shipping_returns")}
        kept = []
        built = prev is not None and "sku" in prev  # تعریف قبلی خودش خروجی همین ساخت است: فقط ستون‌های نگه‌داشته‌ی آن
        for k in PKG_KEEP:
            if prev is not None and k in prev and (not built or k in prev.get("_kept_from_previous", [])):
                o[k] = prev[k]
                if prev[k] not in (None, [], "", {}):
                    kept.append(k)
            else:
                o[k] = [] if k in ("services", "products", "package_items", "service_variables") else None
        for k in ("services", "products", "package_items", "service_variables"):
            if o.get(k) is None:
                o[k] = []
        if not o.get("kind"):
            o["kind"] = "mix" if o["products"] else "svc"
        if not o.get("price_model"):
            o["price_model"] = "labor_products" if o["products"] else "sum"
        if not o.get("pricing_type"):
            o["pricing_type"] = "free" if o["pricing_mode"] == "vendor_set" else o["pricing_mode"]
        if kept:
            o["_kept_from_previous"] = kept
            stats["kept"] += 1
        else:
            stats["new"] += 1
        stats["rows"] += 1
        g["packages"].append(o)
    doc = {k: v for k, v in old.items() if k != "groups"}
    doc["meta"] = {**old.get("meta", {}), "name": "Mega Cars package catalog", "version": "panel-1405-09",
                   "source": "package.xlsx (پنل)؛ اجزا از تعریف قبلی هم‌اسلاگ", "taxonomy_version": "3.9",
                   "counts": {"packages": stats["rows"], "active": sum(1 for g in groups.values() for p in g["packages"] if p["status"] == "active")}}
    doc["groups"] = [g for g in groups.values() if g["packages"]]
    return doc, stats


def build_taxonomy(cats: list[dict], services: list[dict]) -> tuple[dict, dict]:
    """درخت کسب‌وکاری (service) و کالایی (product) تازه، با همان کدهای گره‌های قبلی هر جا اسلاگ یکی است."""
    old = json.loads((IA_FILE if IA_FILE.exists() else IA_PREV).read_text(encoding="utf-8"))
    old_by = {(n["k"], n["s"]): n for n in old["nodes"]}
    cid = {c["id"]: c for c in cats}
    nodes, code_of, used = [], {}, {n["id"] for n in old["nodes"]}

    def kind(c):
        root = c["parent_id"] is None
        return ("group" if root else "category") if c["scope"] == "service" else ("pgroup" if root else "pcat")

    def new_code(prefix: str) -> str:
        i = 1
        while f"{prefix}{i:02d}" in used:
            i += 1
        used.add(f"{prefix}{i:02d}")
        return f"{prefix}{i:02d}"

    tree_cats = [c for c in cats if c["scope"] in ("service", "product")]
    for c in sorted(tree_cats, key=lambda c: (c["depth"], c["sort"], c["id"])):
        k = kind(c)
        prev = old_by.get((k, c["slug"]))
        parent = code_of.get(c["parent_id"]) if c["parent_id"] else "ROOT"
        if prev:
            code = prev["id"]
        elif k in ("group", "pgroup"):
            code = new_code("G" if k == "group" else "P")
        else:
            code = new_code(parent + "-C")
        code_of[c["id"]] = code
        n = {"id": code, "k": k, "n": c["name"], "s": c["slug"], "p": parent, "sort": c["sort"]}
        if not c["active"]:
            n["off"] = True
        if prev and prev.get("al"):
            n["al"] = prev["al"]
        nodes.append(n)
    cat_code = {n["s"]: n["id"] for n in nodes if n["k"] == "category"}
    svc_slugs = {s["slug"]: s for s in services}
    kept_svc = 0
    for n in old["nodes"]:
        if n["k"] == "seller":
            nodes.append(dict(n))
        elif n["k"] == "service" and n["s"] in svc_slugs:
            s = svc_slugs[n["s"]]
            par = old_by.get(("category", next((o["s"] for o in old["nodes"] if o["id"] == n["p"]), "")))
            if not par or par["s"] not in cat_code:
                continue
            x = {**n, "p": cat_code[par["s"]], "n": s["title"]}
            inc, exc = _parts(s.get("service_scope_in_description")), _parts(s.get("service_scope_out_description"))
            if inc:
                x["i"] = inc
            if exc:
                x["e"] = exc
            nodes.append(x)
            kept_svc += 1
    ids = {n["id"] for n in nodes}
    edges = [e for e in old["edges"] if e[0] in ids and e[1] in ids]
    doc = {"version": "3.9", "source": "categories.xlsx (پنل) + گره‌های خدمت و رابطه‌های ۳.۸ برای اسلاگ‌های موجود", "nodes": nodes, "edges": edges}
    return doc, {"nodes": len(nodes), "edges": len(edges), "edges_dropped": len(old["edges"]) - len(edges), "service_nodes": kept_svc}


def build(write: bool = True) -> dict:
    cats = categories()
    svcs, s_st = build_services()
    pk, p_st = build_packages(cats)
    ia, t_st = build_taxonomy(cats, svcs)
    if write:
        (C3 / "services.json").write_text(json.dumps(svcs, ensure_ascii=False, indent=1), encoding="utf-8")
        (C3 / "service-packages.json").write_text(json.dumps(pk, ensure_ascii=False, indent=1), encoding="utf-8")
        IA_FILE.write_text(json.dumps(ia, ensure_ascii=False, indent=1), encoding="utf-8")
    return {"services": s_st, "packages": p_st, "taxonomy": t_st,
            "categories": {s: sum(1 for c in cats if c["scope"] == s) for s in ("service", "product", "package")}, "brands": len(brands())}
