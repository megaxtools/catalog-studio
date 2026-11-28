"""ساخت داده‌ی پروتوتایپ استودیوی کاتالوگ مگا ۳ (بازنگری ۲) از فایل‌های مرجع.

اجرا:  python tools/build_data.py <پوشه‌ی منابع>
خروجی: js/data.js  (window.MC = {...})

پوشه‌ی منابع باید این فایل‌ها را داشته باشد:
  services.json   (MC_CAT_services)
  packages.json   (MC_CAT_service-packages)
  vehicles-full.xlsx
  ia-explorer.html (MC_PRT_ia-explorer v3.8)

لایه‌ی خام هر خدمت و پکیج همان رکورد منبع است و دست نمی‌خورد؛ لایه‌ی کاری در مرورگر ساخته می‌شود.
هیچ مشخصه‌ی فنی‌ای که در منبع نیست ساخته نمی‌شود.
"""
import collections
import json
import re
import sys
from pathlib import Path

import openpyxl

SRC = Path(sys.argv[1]) if len(sys.argv) > 1 else Path("sources")
OUT = Path(__file__).resolve().parents[1] / "js" / "data.js"

DIMS = [("body", "body_type", "کلاس بدنه"), ("carwash", "carwash_type", "تیپ کارواش"),
        ("inspection", "inspection_type", "تیپ کارشناسی"), ("economic", "economic_type", "رده‌ی اقتصادی"),
        ("origin", "origin_type", "اصالت ساخت خودرو"), ("group", "group_type", "گروه خودرو")]


def slugify(s):
    return re.sub(r"[^a-z0-9]+", "-", str(s or "").lower()).strip("-") or "x"


def vehicles():
    wb = openpyxl.load_workbook(SRC / "vehicles-full.xlsx", read_only=True)
    rows = list(wb["vehicles"].iter_rows(values_only=True))
    head = rows[0]
    rows = [dict(zip(head, r)) for r in rows[1:] if r and r[0]]
    look = list(wb["lookup"].iter_rows(values_only=True))[1:]
    dims = {}
    for key, col, title in DIMS:
        vals, seen = [], {}
        for c, v, en, slug, n in look:
            if c == col and v not in seen:
                seen[v] = len(vals)
                vals.append([slug or slugify(en), v, en or ""])
        for r in rows:
            v = r.get(col)
            if v and v not in seen:
                seen[v] = len(vals)
                vals.append([slugify(r.get(col + "_en") or v), v, r.get(col + "_en") or ""])
        dims[key] = {"t": title, "col": col, "v": vals, "_i": seen}
    review = collections.defaultdict(list)
    for r in list(wb["review"].iter_rows(values_only=True))[1:]:
        if r and r[0]:
            review[(r[0], r[2])].append((r[4] or "") + ((" — " + r[5]) if r[5] else ""))
    brands, models, units, bidx, midx = [], [], [], {}, {}
    for i, r in enumerate(rows):
        bk = r["brand_slug"]
        if bk not in bidx:
            bidx[bk] = len(brands) + 1
            brands.append([bidx[bk], bk, r["brand"], r["brand_en"] or ""])
        mk = (bk, r["model_slug"])
        if mk not in midx:
            midx[mk] = len(models) + 1
            rv = review.get((r["brand"], r["model"]), [])
            models.append([midx[mk], bidx[bk], r["model_slug"], str(r["model"]), str(r["model_en"] or ""), rv[0] if rv else ""])
        d = [dims[k]["_i"].get(r.get(c), -1) if r.get(c) else -1 for k, c, _ in DIMS]
        units.append([len(units) + 1, midx[mk], r["type_slug"] or "", str(r["type"] or ""), str(r["type_en"] or ""), d, i + 2])
    for k in dims:
        dims[k].pop("_i")
    return {"brands": brands, "models": models, "units": units,
            "dims": [{"k": k, **dims[k]} for k, _, _ in DIMS]}


def taxonomy():
    s = (SRC / "ia-explorer.html").read_text(encoding="utf-8")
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
            o.update({k: x.get(k) for k in ("i", "e", "a", "c", "pay") if x.get(k)})
        if n.get("al"):
            o["al"] = [a[0] for a in n["al"]][:6]
        nodes.append(o)
    ids = {n["id"] for n in nodes}
    edges = [e[:3] for e in D["edges"] if e[2] != "hier" and e[0] in ids and e[1] in ids]
    return {"nodes": nodes, "edges": edges}


def main():
    services = json.loads((SRC / "services.json").read_text(encoding="utf-8"))
    pk = json.loads((SRC / "packages.json").read_text(encoding="utf-8"))
    for g in pk["groups"]:
        for x in g["packages"]:
            x.pop("url", None)
    data = {"version": "3.0-r2", "built": "1405-09-07", "vehicles": vehicles(), "taxonomy": taxonomy(),
            "services": services, "packages": pk}
    OUT.parent.mkdir(parents=True, exist_ok=True)
    txt = json.dumps(data, ensure_ascii=False, separators=(",", ":"))
    OUT.write_text("// ساخته‌شده با tools/build_data.py از فایل‌های مرجع — دستی ویرایش نکنید\nwindow.MC=" + txt + ";\n", encoding="utf-8")
    v = data["vehicles"]
    print(f"brands={len(v['brands'])} models={len(v['models'])} units={len(v['units'])} "
          f"tax={len(data['taxonomy']['nodes'])} services={len(services)} size={len(txt)//1024}KB")


if __name__ == "__main__":
    main()
