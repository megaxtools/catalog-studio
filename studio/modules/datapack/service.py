"""بسته‌ی داده‌ی واقعی: جایگزینی داده‌های دسته‌بندی، برند، خدمت، پکیج و محصول با فایل‌های پنل (`studio/datapack/`).

`apply()` پیش از هر کاری یک پشتیبان کامل می‌سازد؛ سپس هر بخش را با تابع ذخیره‌ی خودش (و ریویژن) پاک و دوباره پر می‌کند:

1. **محصولات:** بانک‌های داده‌ی خام، بانک‌های تمیز، کاتالوگ‌ها و انتشارهای محصولات پاک می‌شوند؛ محصولات انتشار روغن موتور
   (`products/engine-oil-r7`) با تصاویر، مشخصات، برند، دسته و سازگاری در یک بانک تمیز «تأییدشده» و کاتالوگ «روغن موتور» می‌آیند.
2. **دسته‌ها و برندها (فهرست مرجع):** همه حذف و از `categories.xlsx` (فقط scope=product) و `brands.xlsx` ساخته می‌شوند.
3. **دسته‌بندی‌های نسخه‌ی ۳:** درخت کسب‌وکاری و کالایی با `ia-3.9.json` هم‌گام می‌شود (هم‌اسلاگ‌ها به‌روز، بقیه حذف، تازه‌ها ساخته).
4. **خدمات و پکیج‌ها:** همه‌ی رکوردها (و لایه‌ی خام‌شان) حذف و از `services.json` و `service-packages.json` (ساخته‌شده از فایل‌های پنل)
   دوباره وارد می‌شوند؛ یک انتشار تازه با همان JSON پنل ساخته می‌شود.
5. **رابط تازه:** تغییرهای ذخیره‌شده‌ی رابط روی این بخش‌ها پاک می‌شود تا رابط دقیقاً داده‌ی تازه را نشان دهد.

بانک خودروها، کاربران، نقش‌ها، تنظیمات، اسکیماها و جریان‌های کار دست نمی‌خورند.
"""
from __future__ import annotations

import base64
import csv
import json
import threading
import traceback
import uuid
from pathlib import Path

from ... import db, refdata
from . import build

PACK = build.PACK
PRODUCTS_DIR = PACK / "products" / "engine-oil-r7"
PARTS = ["products", "refs", "taxonomy", "catalog3", "ui"]
PART_LABELS = {"products": "محصولات (بانک‌ها، کاتالوگ و انتشارها)", "refs": "دسته‌ها و برندهای فهرست مرجع",
               "taxonomy": "درخت دسته‌بندی‌های کسب‌وکاری و کالایی", "catalog3": "خدمات و پکیج‌ها", "ui": "داده‌ی ذخیره‌شده‌ی رابط تازه"}
UI_KEYS = ["col:services", "col:packages", "col:products", "stages", "catsnap", "col:tax", "col:rels", "col:rawbanks", "col:cleanbanks",
           "col:pcatalogs"]
_LOCK = threading.Lock()


def _state(key: str, default=None):
    r = db.q1("SELECT value FROM dp_state WHERE key=?", [key])
    return json.loads(r["value"]) if r else default


def _set_state(key: str, value) -> None:
    db.ex("INSERT INTO dp_state(key, value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value", [key, json.dumps(value, ensure_ascii=False)])


def pack_products() -> list[dict]:
    f = PRODUCTS_DIR / "products.json"
    return json.loads(f.read_text(encoding="utf-8")) if f.exists() else []


def status() -> dict:
    cats = build.categories()
    svcs = json.loads((build.C3 / "services.json").read_text(encoding="utf-8"))
    pk = json.loads((build.C3 / "service-packages.json").read_text(encoding="utf-8"))
    pack = {"categories": {s: sum(1 for c in cats if c["scope"] == s) for s in ("service", "product", "package")},
            "brands": len(build.brands()), "services": len(svcs), "packages": sum(len(g["packages"]) for g in pk["groups"]),
            "products": len(pack_products()),
            "kept_from_previous": {"services": sum(1 for s in svcs if s.get("_kept_from_previous")),
                                   "packages": sum(1 for g in pk["groups"] for p in g["packages"] if p.get("_kept_from_previous"))}}
    cur = {"ref_categories": db.val("SELECT COUNT(*) FROM ref_categories") or 0, "ref_brands": db.val("SELECT COUNT(*) FROM ref_brands") or 0,
           "services": db.val("SELECT COUNT(*) FROM c3_records WHERE kind='service' AND deleted=0") or 0,
           "packages": db.val("SELECT COUNT(*) FROM c3_records WHERE kind='package' AND deleted=0") or 0,
           "tx_nodes": db.val("SELECT COUNT(*) FROM tx_nodes WHERE deleted=0") or 0,
           "datasets": db.val("SELECT COUNT(*) FROM datasets") or 0, "banks": db.val("SELECT COUNT(*) FROM wb_banks") or 0,
           "products": db.val("SELECT COUNT(*) FROM wb_products WHERE status NOT IN ('merged','archived')") or 0,
           "catalogs": db.val("SELECT COUNT(*) FROM cat_catalogs") or 0}
    return {"pack": pack, "current": cur, "applied": _state("applied"), "seeded": _state("seeded"), "running": _LOCK.locked(), "parts": [[k, PART_LABELS[k]] for k in PARTS],
            "files": sorted(str(p.relative_to(PACK)) for p in PACK.glob("*.xlsx")) + ["products/engine-oil-r7"]}


# ---------------------------------------------------------------------------
# محصولات
# ---------------------------------------------------------------------------

def _clear_products(actor: str) -> dict:
    from ... import product_catalog as pc
    from ... import workbench
    from ...api import MANAGER
    out = {"catalogs": 0, "banks": 0, "datasets": 0}
    for c in db.q("SELECT id FROM cat_catalogs"):
        pc.delete_catalog(c["id"], files=True, actor=actor)
        out["catalogs"] += 1
    for b in db.q("SELECT id FROM wb_banks"):
        workbench.delete_bank(b["id"], files=True, actor=actor)
        out["banks"] += 1
    for d in db.q("SELECT id FROM datasets"):
        if MANAGER.is_running(d["id"]):
            MANAGER.stop(d["id"])
        for t in ("items", "incidents"):
            db.ex(f"DELETE FROM {t} WHERE dataset_id=?", [d["id"]])
        db.ex("DELETE FROM logs WHERE scope='dataset' AND ref_id=?", [d["id"]])
        db.ex("DELETE FROM datasets WHERE id=?", [d["id"]])
        db.history("dataset", d["id"], "*", "", "", actor=actor, action="delete")
        out["datasets"] += 1
    return out


def _vehicle_index() -> dict[str, dict]:
    from ... import modules
    if not modules.is_enabled("vehicles"):
        return {}
    from ..vehicles import service as veh
    ix = veh._index()  # noqa: SLF001
    out = {}
    for level, key in (("brand", "B"), ("model", "M"), ("trim", "T")):
        for vid in ix[key]:
            p = veh.path_of(level, vid)
            if p:
                out[p["slug_path"]] = {"t": level, "id": vid}
    return out


def _compat(cv: dict | None, vix: dict) -> tuple[dict, list[str]]:
    if not cv or cv.get("all"):
        return {"all": True}, []
    items, missing = [], []
    for v in cv.get("vehicles") or []:
        path = "/".join(x for x in (v.get("brand_slug"), v.get("model_slug"), v.get("trim_slug")) if x)
        hit = vix.get(path)
        if hit:
            items.append(hit)
        else:
            missing.append(path)
    from ... import compat
    return compat.normalize({"all": False, "items": items}), missing


def _main_schema() -> dict:
    from ... import services
    r = db.q1("SELECT id FROM schemas WHERE is_default=1 ORDER BY id LIMIT 1") or db.q1("SELECT id FROM schemas ORDER BY id LIMIT 1")
    if not r:
        raise ValueError("اسکیمای پیش‌فرض محصولات پیدا نشد.")
    return services.get_schema(r["id"])


def import_products(actor: str = "system") -> dict:
    """محصولات انتشار روغن موتور ← داده‌ی خام (نسخه‌ی صفر) + بانک تمیز تأییدشده با تصاویر + کاتالوگ «روغن موتور»."""
    from ... import product_catalog as pc
    from ... import raw_import, services, workbench
    prods = pack_products()
    if not prods:
        return {"products": 0}
    schema = _main_schema()
    cols = {c["key"]: c for c in schema["columns"]}
    manifest = json.loads((PRODUCTS_DIR / "manifest.json").read_text(encoding="utf-8")) if (PRODUCTS_DIR / "manifest.json").exists() else {}
    now = db.now()
    # ۱) داده‌ی خام تغییرناپذیر (همان فایل انتشار)
    src = raw_import.ensure_source()
    ds = services.create_dataset(src["id"], "file://engine-oil-r7", len(prods), schema["id"],
                                 {"file_import": {"name": "engine-oil-r7/products.json", "rows": len(prods)}, "category_label_manual": True, "datapack": True},
                                 {}, manifest.get("title") or "روغن موتور")
    did = ds["id"]
    item_ids = {}
    for i, x in enumerate(prods, 1):
        d = {k: v for k, v in x.items() if k not in ("featured_images", "images_gallery")}
        d["category"] = x.get("category_slug")
        d["brand"] = x.get("brand_slug")
        d["featured_image"] = "/api/v3/datapack/file/" + x["featured_images"] if x.get("featured_images") else ""
        item_ids[x["slug"]] = db.ex("INSERT INTO items(dataset_id, source_id, url, product_key, seq, status, data, scraped_at, created_at, updated_at) "
                                    "VALUES(?,?,?,?,?,?,?,?,?,?)",
                                    [did, src["id"], f"file://engine-oil-r7/{x['slug']}", x["slug"][:80], i, "done", db.jdump(d), now, now, now])
    db.update("datasets", did, status="completed", step=f"{len(prods)} محصول از بسته‌ی داده‌ی واقعی", total_found=len(prods),
              total_expected=len(prods), discovery_done=1, started_at=now, finished_at=now, category_key="engine-oil", title=manifest.get("title") or "روغن موتور")
    # ۲) بانک تمیز
    code = "WB-" + now[2:10].replace("-", "") + "-" + uuid.uuid4().hex[:4].upper()
    opts = {"images": True, "rembg": False, "align": True, "compat_suggest": False, "datapack": "engine-oil-r7"}
    bid = db.ex("INSERT INTO wb_banks(code, title, schema_id, dataset_ids, options, status, step, created_at, updated_at, finished_at) VALUES(?,?,?,?,?,?,?,?,?,?)",
                [code, "روغن موتور (انتشار ۷)", schema["id"], db.jdump([did]), db.jdump(opts), "completed", "آماده", now, now, now])
    bank = workbench.get_bank(bid)
    vix = _vehicle_index()
    missing_veh, missing_ref, n = set(), [], 0
    for i, x in enumerate(prods, 1):
        values = {}
        for k, v in x.items():
            col = cols.get(k)
            if not col or workbench.core_role(col) is not None or col.get("kind") == "constant" or v in (None, ""):
                continue
            if col.get("input") == "specs" and isinstance(v, dict):
                v = [{"group": "", "name": a, "value": b} for a, b in v.items()]
            values[k] = v
        for k in ("status", "product_type", "requires_vehicle_at_booking"):
            if k in x and k in cols:
                values[k] = x[k]
        brand_id = refdata.resolve("brand", x.get("brand_slug") or "")
        cat_id = refdata.resolve("category", x.get("category_slug") or "")
        if not brand_id:
            missing_ref.append(f"برند {x.get('brand_slug')}")
        if not cat_id:
            missing_ref.append(f"دسته {x.get('category_slug')}")
        cv, miss = _compat(x.get("compatible_vehicles"), vix)
        missing_veh.update(miss)
        uid = f"P{bid}-D{i}-{uuid.uuid4().hex[:4]}"
        pid = db.ex("""INSERT INTO wb_products(bank_id, uid, seq, title, slug, brand_id, category_id, compat, values_json, images, flags, status,
                       sources, meta, note, created_at, updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)""",
                    [bid, uid, i, x["title"], workbench._unique_slug(bid, x["slug"]), brand_id, cat_id, db.jdump(cv), db.jdump(values), "[]", "{}",  # noqa: SLF001
                     "approved" if x.get("status") == "active" else "draft",
                     db.jdump([{"item_id": item_ids[x["slug"]], "dataset_id": did, "datapack": "engine-oil-r7"}]),
                     db.jdump({"brand_raw": "" if brand_id else (x.get("brand_slug") or ""), "category_raw": "" if cat_id else (x.get("category_slug") or ""),
                               "edited": {}}), "", now, now])
        p = workbench.get_product(pid)
        for rel in [x.get("featured_images")] + list(x.get("images_gallery") or []):
            f = (PRODUCTS_DIR / rel).resolve() if rel else None
            if f and f.is_file() and PRODUCTS_DIR.resolve() in f.parents:
                try:
                    workbench._add_image(p, bank, "upload", {"data_url": base64.b64encode(f.read_bytes()).decode(), "name": f.name, "rembg": False},  # noqa: SLF001
                                         origin="datapack")
                except Exception:  # noqa: BLE001
                    traceback.print_exc()
        workbench._save(p, actor, "import", note="بسته‌ی داده‌ی واقعی: کاتالوگ روغن موتور، انتشار ۷")  # noqa: SLF001
        n += 1
    # ۳) کاتالوگ
    tpl = db.q1("SELECT id FROM tpl_outputs WHERE is_default=1 ORDER BY id LIMIT 1") or db.q1("SELECT id FROM tpl_outputs ORDER BY id LIMIT 1")
    cat = None
    if tpl:
        cat = pc.save_catalog({"title": manifest.get("title") or "روغن موتور", "slug": manifest.get("catalog") or "engine-oil",
                               "description": "محصولات انتشار ۷ کاتالوگ روغن موتور (بسته‌ی داده‌ی واقعی).", "template_id": tpl["id"],
                               "selection": {"bank_ids": [bid], "statuses": ["approved"]}}, None, actor)
    return {"products": n, "dataset_id": did, "bank_id": bid, "catalog_id": (cat or {}).get("id"),
            "vehicles_missing": sorted(missing_veh), "refs_missing": sorted(set(missing_ref))}


# ---------------------------------------------------------------------------
# فهرست مرجع (دسته و برند)
# ---------------------------------------------------------------------------

def replace_refs(actor: str = "system") -> dict:
    from ... import revisions
    removed = {"brand": 0, "category": 0}
    for b in db.q("SELECT id FROM ref_brands"):
        refdata.delete("brand", b["id"], actor)
        removed["brand"] += 1
    # برگ‌ها پیش از والدها
    while True:
        leaves = db.q("SELECT id FROM ref_categories c WHERE NOT EXISTS (SELECT 1 FROM ref_categories k WHERE k.parent_id=c.id)")
        if not leaves:
            break
        for c in leaves:
            r = refdata.get("category", c["id"])
            revisions.record("ref_category", c["id"], refdata.snapshot("category", r), actor=actor, action="delete", force=True)
            db.ex("DELETE FROM ref_categories WHERE id=?", [c["id"]])
            removed["category"] += 1
    cats = [c for c in build.categories() if c["scope"] == "product"]
    by_id = {c["id"]: c for c in cats}
    rows = [{"name": c["name"], "slug": c["slug"], "sort": c["sort"], "active": 1 if c["active"] else 0,
             "parent": by_id[c["parent_id"]]["slug"] if c["parent_id"] in by_id else ""} for c in sorted(cats, key=lambda c: (c["depth"], c["sort"]))]
    rc = refdata.import_rows("category", rows, actor=actor)
    rb = refdata.import_rows("brand", [{**b, "categories": "|".join(b["categories"]), "aliases": "، ".join(b["aliases"]),
                                         "active": 1 if b["active"] else 0} for b in build.brands()], actor=actor)
    return {"removed": removed, "categories": rc, "brands": rb}


# ---------------------------------------------------------------------------
# درخت دسته‌بندی‌های نسخه‌ی ۳
# ---------------------------------------------------------------------------

def sync_taxonomy(actor: str = "system") -> dict:
    from ..taxonomy import service as tx
    data = json.loads(build.IA_FILE.read_text(encoding="utf-8"))
    want = [n for n in data["nodes"] if n["k"] in ("group", "category", "pgroup", "pcat")]
    out = {"updated": 0, "created": 0, "deleted": 0, "moved": 0}
    cur = {(r["kind"], r["slug"]): r for r in db.q("SELECT * FROM tx_nodes WHERE deleted=0 AND kind IN ('group','category','pgroup','pcat')")}
    ids: dict[str, int] = {}
    for n in sorted(want, key=lambda n: (0 if n["k"] in ("group", "pgroup") else 1, n.get("sort", 0))):
        parent = ids.get(n["p"]) if n["k"] in ("category", "pcat") else None
        r = cur.pop((n["k"], n["s"]), None)
        if r:
            if r["name"] != n["n"] or r["sort"] != n.get("sort", r["sort"]):
                tx.upsert({"name": n["n"], "sort": n.get("sort", r["sort"])}, r["id"], actor)
                out["updated"] += 1
            if parent and r["parent_id"] != parent:
                tx.move(r["id"], parent, n.get("sort"), actor)
                out["moved"] += 1
            if r["code"] != n["id"]:
                db.update("tx_nodes", r["id"], code=n["id"])
            ids[n["id"]] = r["id"]
        else:
            m = tx.upsert({"kind": n["k"], "name": n["n"], "slug": n["s"], "parent_id": parent, "code": n["id"], "sort": n.get("sort", 0),
                           "aliases": n.get("al") or []}, None, actor)
            db.update("tx_nodes", m["id"], origin="ia-" + str(data.get("version", "3.9")))
            ids[n["id"]] = m["id"]
            out["created"] += 1
        db.update("tx_nodes", ids[n["id"]], extra=json.dumps({"inactive": True} if n.get("off") else {}))
    for r in sorted(cur.values(), key=lambda r: 0 if r["kind"] in ("category", "pcat") else 1):
        tx.delete(r["id"], actor, force=True)
        db.ex("DELETE FROM tx_relations WHERE a_id=? OR b_id=?", [r["id"], r["id"]])
        out["deleted"] += 1
    extra = {n["s"]: {k: n.get(k) for k in ("i", "e", "a", "c", "pay", "pm") if n.get(k) is not None} for n in data["nodes"] if n["k"] == "service"}
    db.ex("INSERT OR REPLACE INTO tx_meta(key, value) VALUES('ia_services', ?)", [json.dumps(extra, ensure_ascii=False)])
    return out


# ---------------------------------------------------------------------------
# خدمات و پکیج‌ها
# ---------------------------------------------------------------------------

def replace_catalog3(actor: str = "system") -> dict:
    from ..catalog3 import service as c3
    removed = {}
    for kind in ("service", "package"):
        n = 0
        for r in db.q("SELECT id FROM c3_records WHERE kind=? AND deleted=0", [kind]):
            c3.delete(kind, r["id"], actor)
            n += 1
        removed[kind] = n
        db.ex("DELETE FROM c3_raw WHERE kind=?", [kind])
        db.ex("DELETE FROM c3_extra WHERE record_id IN (SELECT id FROM c3_records WHERE kind=? AND deleted=1)", [kind])
    services = json.loads((c3.DATA_DIR / "services.json").read_text(encoding="utf-8"))
    packages_doc = json.loads((c3.DATA_DIR / "service-packages.json").read_text(encoding="utf-8"))
    added = c3.import_r1(services, packages_doc, actor, release_title="داده‌ی واقعی پنل (بسته‌ی داده)")
    return {"removed": removed, "added": added}


def reset_ui(actor: str = "system") -> dict:
    n = 0
    for k in UI_KEYS:
        n += db.ex("DELETE FROM u3_kv WHERE key=?", [k]) or 0
    db.ex("DELETE FROM u3_map WHERE kind IN ('service','package','product','tax')")
    seq = (db.val("SELECT COALESCE(MAX(seq), 0) FROM u3_kv") or 0) + 1
    # یک کلید نشانه تا رابط‌های باز با همگام‌سازی بعدی دوباره بارگذاری شوند
    db.ex("INSERT INTO u3_kv(key, value, seq, updated_by, actor, updated_at) VALUES('datapack', ?, ?, ?, ?, ?) ON CONFLICT(key) DO UPDATE SET "
          "value=excluded.value, seq=excluded.seq, updated_by=excluded.updated_by, actor=excluded.actor, updated_at=excluded.updated_at",
          [json.dumps({"at": db.now()}), seq, "system", actor, db.now()])
    return {"keys": len(UI_KEYS)}


# ---------------------------------------------------------------------------
# اجرا
# ---------------------------------------------------------------------------

def apply(parts: list[str] | None = None, actor: str = "system", do_backup: bool = True) -> dict:
    parts = [p for p in (parts or PARTS) if p in PARTS]
    if not parts:
        raise ValueError("بخشی برای جایگزینی انتخاب نشده است.")
    if "refs" in parts and "products" not in parts and db.val("SELECT COUNT(*) FROM wb_products"):
        raise ValueError("برندها و دسته‌های فهرست مرجع به محصولات بانک تمیز وصل‌اند؛ آن‌ها را همراه بخش «محصولات» جایگزین کنید.")
    if not _LOCK.acquire(blocking=False):
        raise ValueError("جایگزینی داده در حال اجراست.")
    try:
        out: dict = {"parts": parts}
        if do_backup:
            from ... import backup
            out["backup"] = backup.create(note="پیش از جایگزینی با بسته‌ی داده‌ی واقعی", auto=True).get("name")
        if "products" in parts:
            out["products_removed"] = _clear_products(actor)
        if "refs" in parts:
            out["refs"] = replace_refs(actor)
        if "taxonomy" in parts:
            out["taxonomy"] = sync_taxonomy(actor)
        if "catalog3" in parts:
            out["catalog3"] = replace_catalog3(actor)
        if "products" in parts:
            out["products"] = import_products(actor)
        if "ui" in parts:
            out["ui"] = reset_ui(actor)
        _set_state("applied", {"at": db.now(), "actor": actor, "parts": parts, "summary": {
            "products": (out.get("products") or {}).get("products"), "brands": ((out.get("refs") or {}).get("brands") or {}).get("added"),
            "services": ((out.get("catalog3") or {}).get("added") or {}).get("service"),
            "packages": ((out.get("catalog3") or {}).get("added") or {}).get("package")}})
        db.log("system", None, f"بسته‌ی داده‌ی واقعی اعمال شد ({'، '.join(PART_LABELS[p] for p in parts)}).", level="success")
        return out
    finally:
        _LOCK.release()


def seed() -> None:
    """نصب تازه: فهرست مرجع و محصولات بسته‌ی داده هم وارد می‌شوند (خدمات، پکیج‌ها و درخت از فایل‌های ماژول‌ها می‌آیند).
    با CATALOG_STUDIO_DATAPACK=off (آزمون‌ها) انجام نمی‌شود."""
    import os
    if os.environ.get("CATALOG_STUDIO_DATAPACK", "").lower() in ("off", "0", "no") or _state("applied") or _state("seeded"):
        return
    if db.val("SELECT COUNT(*) FROM ref_brands") or db.val("SELECT COUNT(*) FROM ref_categories") or db.val("SELECT COUNT(*) FROM wb_banks"):
        _set_state("seeded", {"at": db.now(), "skipped": "داده‌ی موجود"})
        return

    def run():
        import time
        from ... import modules
        for _ in range(120):  # بانک خودروها (برای سازگاری محصولات) باید پیش از ورود بارگذاری شده باشد
            if not modules.is_enabled("vehicles") or db.val("SELECT COUNT(*) FROM veh_brands"):
                break
            time.sleep(0.5)
        try:
            out = {"refs": replace_refs("system"), "products": import_products("system")}
            _set_state("seeded", {"at": db.now(), "summary": {"products": out["products"].get("products")}})
        except Exception:  # noqa: BLE001
            traceback.print_exc()
    threading.Thread(target=run, daemon=True, name="datapack-seed").start()


def compat_csv_check() -> dict:
    """بررسی اینکه همه‌ی خودروهای فایل سازگاری در بانک خودروها هستند."""
    vix = _vehicle_index()
    miss, rows = set(), 0
    f = PRODUCTS_DIR / "compatibility.csv"
    if f.exists():
        with f.open(encoding="utf-8-sig") as fh:
            for r in csv.DictReader(fh):
                rows += 1
                if r.get("all") == "True":
                    continue
                if r["slug_path"] not in vix:
                    miss.add(r["slug_path"])
    return {"rows": rows, "missing": sorted(miss), "vehicles": len(vix)}


def file_path(rel: str) -> Path | None:
    f = (PRODUCTS_DIR / rel).resolve()
    return f if f.is_file() and PRODUCTS_DIR.resolve() in f.parents else None
