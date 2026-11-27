"""ساخت داده‌ی نمونه‌ی پروتوتایپ نسخه‌ی ۳ از فایل‌های docs/v3/sources.

اجرا:  python prototype/tools/build_data.py
خروجی: prototype/js/seed.js  (window.SEED = {...})

داده‌ی فنی‌ای که در منبع نیست ساخته نمی‌شود؛ فیلدهای فنی خودروها خالی می‌مانند.
"""
import collections
import json
import re
from pathlib import Path

import openpyxl

ROOT = Path(__file__).resolve().parents[2]
SRC = ROOT / "docs" / "v3" / "sources"
OUT = ROOT / "prototype" / "js" / "seed.js"

DIMS = [  # (کلید در پروتوتایپ، ستون اکسل، عنوان)
    ("body", "body_type", "کلاس بدنه"),
    ("carwash", "carwash_type", "تیپ کارواش"),
    ("inspection", "inspection_type", "تیپ کارشناسی"),
    ("economic", "economic_type", "رده‌ی اقتصادی"),
    ("origin", "origin_type", "اصالت ساخت"),
    ("group", "group_type", "گروه خودرو"),
]


def slugify(s):
    s = re.sub(r"[^a-z0-9]+", "-", str(s or "").lower()).strip("-")
    return s or "x"


def vehicles():
    wb = openpyxl.load_workbook(SRC / "vehicles-full.xlsx", read_only=True)
    rows = list(wb["vehicles"].iter_rows(values_only=True))
    head = rows[0]
    rows = [dict(zip(head, r)) for r in rows[1:] if r and r[0]]
    # مقادیر هر طبقه‌بندی (از lookup + هر مقدار دیده‌شده)
    look = list(wb["lookup"].iter_rows(values_only=True))[1:]
    dims = {}
    for key, col, title in DIMS:
        vals = []
        seen = {}
        for c, v, en, slug, n in look:
            if c == col and v not in seen:
                seen[v] = len(vals)
                vals.append({"s": slug or slugify(en), "n": v, "en": en or ""})
        for r in rows:
            v = r.get(col)
            if v and v not in seen:
                seen[v] = len(vals)
                vals.append({"s": slugify(r.get(col + "_en") or v), "n": v, "en": r.get(col + "_en") or ""})
        dims[key] = {"title": title, "col": col, "values": vals, "_idx": seen}

    review = collections.defaultdict(list)
    for r in list(wb["review"].iter_rows(values_only=True))[1:]:
        if r and r[0]:
            review[(r[0], r[2])].append({"empty": r[4] or "", "note": r[5] or ""})

    brands, models, units = [], [], []
    bidx, midx = {}, {}
    for r in rows:
        bk = r["brand_slug"]
        if bk not in bidx:
            bidx[bk] = len(brands) + 1
            brands.append({"id": bidx[bk], "s": bk, "n": r["brand"], "en": r["brand_en"] or ""})
        mk = (bk, r["model_slug"])
        if mk not in midx:
            midx[mk] = len(models) + 1
            rv = review.get((r["brand"], r["model"]), [])
            models.append({"id": midx[mk], "b": bidx[bk], "s": r["model_slug"], "n": str(r["model"]),
                           "en": str(r["model_en"] or ""), "rv": rv[0] if rv else None})
        d = {}
        for key, col, _ in DIMS:
            v = r.get(col)
            d[key] = dims[key]["_idx"][v] if v else -1
        units.append({"id": len(units) + 1, "m": midx[mk],
                      "s": r["type_slug"] or "", "n": str(r["type"] or ""), "en": str(r["type_en"] or ""),
                      "d": [d[k] for k, _, _ in DIMS]})
    for k in dims:
        dims[k].pop("_idx")
    return {"brands": brands, "models": models, "units": units,
            "dims": [{"k": k, **dims[k]} for k, _, _ in DIMS]}


def taxonomy():
    s = (SRC / "ia-explorer-v3.8.html").read_text(encoding="utf-8")
    i = s.index("window.MC_DATA=") + len("window.MC_DATA=")
    D, _ = json.JSONDecoder().raw_decode(s[i:])
    keep = {"group", "category", "service", "pgroup", "pcat", "seller", "package"}
    nodes = []
    for n in D["nodes"]:
        if n["k"] not in keep:
            continue
        x = n.get("x") or {}
        o = {"id": n["id"], "k": n["k"], "n": n["n"], "s": n["s"], "p": n["p"]}
        if n["k"] == "service":
            o.update({"i": x.get("i", []), "e": x.get("e", []), "a": x.get("a", []),
                      "c": x.get("c", []), "pay": x.get("pay"), "pm": x.get("pm")})
        if n.get("al"):
            o["al"] = [a[0] for a in n["al"]][:6]
        nodes.append(o)
    ids = {n["id"] for n in nodes}
    edges = [e[:3] for e in D["edges"] if e[2] != "hier" and e[0] in ids and e[1] in ids]
    return {"nodes": nodes, "edges": edges}


def services(tax):
    data = json.loads((SRC / "services.json").read_text(encoding="utf-8"))
    ia = {n["s"]: n for n in tax["nodes"] if n["k"] == "service"}
    cats = {n["s"]: n["id"] for n in tax["nodes"] if n["k"] == "category"}
    out = []
    for x in data:
        n = ia.get(x["slug"], {})
        price = None
        if x.get("min_price") not in (None, ""):
            # واحد منبع تومان است (تصمیم کاربر)
            price = round(float(x["min_price"]))
        out.append({
            "id": x["id"], "s": x["slug"], "t": x["title"],
            "short": x.get("short_description") or "", "long": x.get("long_description") or "",
            "vendor": x.get("vendor_description") or "",
            "cat": cats.get(x.get("category_slug")), "cat_s": x.get("category_slug"),
            "status": x.get("status"), "pm": x.get("pricing_mode"),
            "compat": x.get("compatibility_mode"), "vcls": x.get("vehicle_class_ids") or [],
            "min": price, "loc": x.get("location_type"), "visit": bool(x.get("is_visit")),
            "inc": n.get("i", []), "exc": n.get("e", []), "add": n.get("a", []), "cond": n.get("c", []),
            "pay": n.get("pay"), "ia": n.get("id"),
        })
    return out


def packages():
    p = json.loads((SRC / "packages.json").read_text(encoding="utf-8"))
    out, prods = [], {}
    for g in p["groups"]:
        for x in g["packages"]:
            for slot in x.get("products") or []:
                for cp in slot.get("catalog_products") or []:
                    prods.setdefault(cp["slug"], {"s": cp["slug"], "n": cp["name"], "unit": cp.get("unit"),
                                                  "pg": cp.get("price_guide"), "pcat": slot["category"],
                                                  "pcat_n": slot.get("category_name")})
            out.append({
                "s": x["slug"], "n": x["name"], "status": x["status"], "kind": x["kind"], "g": g["code"],
                "short": x.get("short") or "", "desc": x.get("description") or "",
                "services": [{"s": s["slug"], "n": s["name"], "req": s["required"]} for s in x.get("services") or []],
                "products": [{"cat": sl["category"], "cat_n": sl.get("category_name"), "req": sl.get("required"),
                              "cps": [c["slug"] for c in sl.get("catalog_products") or []]}
                             for sl in x.get("products") or []],
                "price_model": x.get("price_model"), "pricing_type": x.get("pricing_type"),
                "rates": x.get("approved_rates"), "labor": x.get("labor_guide"),
                "dur": x.get("duration_minutes"), "variable": x.get("variable"),
                "svars": x.get("service_variables") or [], "title_tpl": x.get("offer_title_template"),
                "title_ex": x.get("offer_title_example"),
                "udo": (x.get("user_dos_donts") or {}).get("do", []),
                "udont": (x.get("user_dos_donts") or {}).get("dont", []),
                "vdo": (x.get("vendor_dos_donts") or {}).get("do", []),
                "vdont": (x.get("vendor_dos_donts") or {}).get("dont", []),
                "seo": {k: (x.get("seo") or {}).get(k) for k in ("title", "meta_description")},
            })
    meta = {k: p[k] for k in ("kinds", "price_models", "pricing_types", "offer_title_rule", "variable_rule")}
    meta["groups"] = [{"code": g["code"], "s": g["slug"], "n": g["name"]} for g in p["groups"]]
    return out, list(prods.values()), meta


def main():
    veh = vehicles()
    tax = taxonomy()
    svc = services(tax)
    pkgs, prods, pmeta = packages()
    seed = {"version": "3.0-proto", "vehicles": veh, "taxonomy": tax, "services": svc,
            "packages": pkgs, "products": prods, "pkgmeta": pmeta}
    OUT.parent.mkdir(parents=True, exist_ok=True)
    txt = json.dumps(seed, ensure_ascii=False, separators=(",", ":"))
    OUT.write_text("// ساخته‌شده با prototype/tools/build_data.py — دستی ویرایش نکنید\nwindow.SEED=" + txt + ";\n",
                   encoding="utf-8")
    print(f"brands={len(veh['brands'])} models={len(veh['models'])} units={len(veh['units'])} "
          f"tax={len(tax['nodes'])} edges={len(tax['edges'])} services={len(svc)} packages={len(pkgs)} "
          f"products={len(prods)} size={len(txt)//1024}KB")


if __name__ == "__main__":
    main()
