"""دسته‌بندی‌های نسخه‌ی ۳: گروه‌های کسب‌وکاری و زیردسته‌ها، درخت کالا، انواع فروشنده؛ نوع‌های رابطه و رابطه‌ها.

- همه‌ی گره‌ها در `tx_nodes` با `tree` (business | product | seller) و `kind` (group | category | pgroup | pcat | seller).
- ارجاع رکوردها با شناسه است؛ تغییر نام، اسلاگ یا جابه‌جایی چیزی را نمی‌شکند. اسلاگ قدیمی به «نام‌های دیگر» می‌رود.
- حذف نرم است و ادغام رکوردهای وصل را منتقل می‌کند (از راه قلاب‌های ثبت‌شده‌ی ماژول‌های دیگر).
- داده‌ی آغازین: درخت دسته‌های پنل (`data/ia-3.9.json`، ساخته از بسته‌ی داده‌ی واقعی `studio/datapack`).
"""
from __future__ import annotations

import json
import re
from pathlib import Path
from typing import Callable

from ... import db, revisions

DATA_FILE = Path(__file__).parent / "data" / "ia-3.9.json"
TREES = {"business": ("group", "category"), "product": ("pgroup", "pcat"), "seller": ("seller",)}
KIND_LABELS = {"group": "گروه کسب‌وکاری", "category": "زیردسته", "pgroup": "گروه کالا", "pcat": "دسته‌ی کالا", "seller": "نوع فروشنده"}
TREE_LABELS = {"business": "گروه‌های کسب‌وکاری", "product": "درخت کالا", "seller": "انواع فروشنده"}
CHILD = {"group": "category", "pgroup": "pcat"}
# نوع‌های رابطه‌ی پیش‌فرض: (کلید، نام، از، به، چندی، منشأ، منطق، کلید در معماری اطلاعات)
REL_TYPES = [
    ("consumes", "کالای مصرفی", "category|service", "pcat", "many", "import",
     "در پکیج‌سازی، دسته‌های مصرفی به‌عنوان جایگاه کالا پیشنهاد می‌شوند.", "use"),
    ("installs", "کالای نصبی", "category|service", "pcat", "many", "import", "قطعه‌ای که در این خدمت نصب می‌شود.", "inst"),
    ("equipment", "تجهیزات اجرا", "category", "pcat", "many", "import", "ابزار لازم کسب‌وکار برای ارائه‌ی خدمت.", "equip"),
    ("cross_sell", "پیشنهاد جانبی", "category|service", "pcat", "many", "import", "فروش مکمل در کنار خدمت.", "xs"),
    ("seller_basket", "سبد فروشنده", "seller", "pgroup", "many", "import", "آنچه هر نوع فروشنده به‌صورت پیش‌فرض می‌فروشد.", "sells"),
    ("seller_adjacent", "گروه همسایه", "seller", "pgroup", "many", "import", "گروه‌هایی که با درخواست خودکار برای فروشنده باز می‌شوند.", "adj"),
    ("related", "خدمات مرتبط", "service", "service", "many", "import", "پیشنهاد متقابل خدمات به هم.", "related"),
]
_HOOKS: dict[str, list[Callable]] = {"usage": [], "merge": [], "move": []}


def on(event: str, fn: Callable) -> None:
    """ماژول‌های دیگر (مثل کاتالوگ) برای شمارش و انتقال رکوردهای وصل قلاب ثبت می‌کنند."""
    _HOOKS[event].append(fn)


def _now():
    return db.now()


def _node(r: dict) -> dict:
    r = dict(r)
    r["aliases"] = db.jload(r.get("aliases"), []) or []
    r["extra"] = db.jload(r.get("extra"), {}) or {}
    r["kind_label"] = KIND_LABELS.get(r["kind"], r["kind"])
    return r


def get(nid: int) -> dict:
    r = db.q1("SELECT * FROM tx_nodes WHERE id=?", [nid])
    if not r:
        raise ValueError("گره پیدا نشد.")
    return _node(r)


def by_slug(kind: str, slug: str) -> dict | None:
    r = db.q1("SELECT * FROM tx_nodes WHERE kind=? AND slug=? AND deleted=0", [kind, slug])
    if r:
        return _node(r)
    for r in db.q("SELECT * FROM tx_nodes WHERE kind=? AND deleted=0 AND aliases LIKE ?", [kind, f'%"{slug}"%']):
        return _node(r)
    return None


def by_code(code: str) -> dict | None:
    """گره با کد معماری اطلاعات (مثل G01 یا G01-C01)."""
    if not code:
        return None
    r = db.q1("SELECT * FROM tx_nodes WHERE code=? AND deleted=0", [str(code)])
    return _node(r) if r else None


def usage(nid: int) -> dict:
    out: dict[str, int] = {}
    for fn in _HOOKS["usage"]:
        for k, v in (fn(nid) or {}).items():
            out[k] = out.get(k, 0) + v
    return out


def tree(name: str, with_counts: bool = True, include_deleted: bool = False) -> list[dict]:
    if name not in TREES:
        raise ValueError("درخت نامعتبر است: business، product یا seller.")
    rows = [_node(r) for r in db.q(f"SELECT * FROM tx_nodes WHERE tree=? {'' if include_deleted else 'AND deleted=0'} ORDER BY sort, id", [name])]
    by_parent: dict = {}
    for r in rows:
        if with_counts:
            r["usage"] = usage(r["id"])
        by_parent.setdefault(r["parent_id"], []).append(r)
    for r in rows:
        r["children"] = by_parent.get(r["id"], [])
    return by_parent.get(None, [])


def flat(name: str | None = None) -> list[dict]:
    sql = "SELECT * FROM tx_nodes WHERE deleted=0" + (" AND tree=?" if name else "") + " ORDER BY tree, sort, id"
    return [_node(r) for r in db.q(sql, [name] if name else [])]


def path_of(nid: int) -> list[dict]:
    out, cur = [], db.q1("SELECT * FROM tx_nodes WHERE id=?", [nid])
    while cur:
        out.insert(0, {"id": cur["id"], "name": cur["name"], "slug": cur["slug"], "kind": cur["kind"]})
        cur = db.q1("SELECT * FROM tx_nodes WHERE id=?", [cur["parent_id"]]) if cur["parent_id"] else None
    return out


def _slug(s: str) -> str:
    return re.sub(r"[^a-z0-9]+", "-", str(s or "").lower()).strip("-")


def _snap(n: dict) -> dict:
    return {k: n.get(k) for k in ("name", "slug", "kind", "parent_id", "aliases", "description", "seo", "image", "sort", "deleted")}


def upsert(data: dict, nid: int | None = None, actor: str = "ui") -> dict:
    if nid:
        cur = get(nid)
        upd = {}
        for k in ("name", "description", "seo", "image", "sort"):
            if k in data:
                upd[k] = data[k]
        if "aliases" in data:
            upd["aliases"] = json.dumps([a for a in data["aliases"] if a], ensure_ascii=False)
        if data.get("slug") and _slug(data["slug"]) != cur["slug"]:
            ns = _slug(data["slug"])
            if db.q1("SELECT id FROM tx_nodes WHERE kind=? AND slug=? AND id<>? AND deleted=0", [cur["kind"], ns, nid]):
                raise ValueError("این اسلاگ در همین نوع وجود دارد.")
            upd["slug"] = ns
            upd["aliases"] = json.dumps(sorted(set((db.jload(upd.get("aliases"), None) or cur["aliases"]) + [cur["slug"]])), ensure_ascii=False)
        if upd:
            upd["updated_at"] = _now()
            db.update("tx_nodes", nid, **upd)
        n = get(nid)
        revisions.record("taxonomy", nid, _snap(n), actor)
        return n
    kind = data.get("kind")
    if kind not in KIND_LABELS:
        raise ValueError("نوع گره نامعتبر است.")
    name = str(data.get("name") or "").strip()
    if not name:
        raise ValueError("نام لازم است.")
    tree_name = next(t for t, ks in TREES.items() if kind in ks)
    parent = data.get("parent_id")
    if kind in CHILD.values():
        if not parent:
            raise ValueError(f"{KIND_LABELS[kind]} باید زیر یک گروه باشد.")
        p = get(int(parent))
        if CHILD.get(p["kind"]) != kind:
            raise ValueError("والد این گره از نوع درست نیست.")
    slug = _slug(data.get("slug") or data.get("name_en") or "")
    if not slug:
        raise ValueError("اسلاگ انگلیسی لازم است.")
    if db.q1("SELECT id FROM tx_nodes WHERE kind=? AND slug=? AND deleted=0", [kind, slug]):
        raise ValueError("این اسلاگ در همین نوع وجود دارد.")
    nid = db.ex("INSERT INTO tx_nodes(tree, kind, parent_id, code, name, slug, aliases, description, seo, image, sort, extra, deleted, origin, created_at, updated_at) "
                "VALUES(?,?,?,?,?,?,?,?,?,?,?,?,0,?,?,?)",
                [tree_name, kind, parent, data.get("code") or "", name, slug, json.dumps(data.get("aliases") or [], ensure_ascii=False),
                 data.get("description") or "", data.get("seo") or "", data.get("image") or "", int(data.get("sort") or 999), "{}", "manual", _now(), _now()])
    n = get(nid)
    revisions.record("taxonomy", nid, _snap(n), actor, "create")
    return n


def move(nid: int, parent_id: int | None, sort: int | None = None, actor: str = "ui") -> dict:
    n = get(nid)
    if n["kind"] in CHILD.values():
        p = get(int(parent_id))
        if CHILD.get(p["kind"]) != n["kind"]:
            raise ValueError("مقصد جابه‌جایی از نوع درست نیست.")
    elif parent_id:
        raise ValueError("گروه‌ها والد ندارند؛ فقط ترتیبشان عوض می‌شود.")
    upd = {"parent_id": parent_id, "updated_at": _now()}
    if sort is not None:
        upd["sort"] = int(sort)
    db.update("tx_nodes", nid, **upd)
    n = get(nid)
    revisions.record("taxonomy", nid, _snap(n), actor, "edit", "جابه‌جایی")
    for fn in _HOOKS["move"]:
        fn(nid, actor)
    return n


def merge(src_id: int, dst_id: int, actor: str = "ui") -> dict:
    """ادغام: رکوردهای وصل و زیرشاخه‌ها به مقصد می‌روند، رابطه‌ها منتقل می‌شوند و اسلاگ مبدأ نام دیگر مقصد می‌شود."""
    s, d = get(src_id), get(dst_id)
    if s["kind"] != d["kind"] or s["id"] == d["id"]:
        raise ValueError("فقط دو گره‌ی هم‌نوع و متفاوت ادغام می‌شوند.")
    moved = {}
    for fn in _HOOKS["merge"]:
        for k, v in (fn(src_id, dst_id, actor) or {}).items():
            moved[k] = moved.get(k, 0) + v
    db.ex("UPDATE tx_nodes SET parent_id=? WHERE parent_id=?", [dst_id, src_id])
    db.ex("UPDATE OR IGNORE tx_relations SET a_id=? WHERE a_id=?", [dst_id, src_id])
    db.ex("UPDATE OR IGNORE tx_relations SET b_id=? WHERE b_id=?", [dst_id, src_id])
    db.ex("DELETE FROM tx_relations WHERE a_id=? OR b_id=?", [src_id, src_id])
    upsert({"aliases": sorted(set(d["aliases"] + [s["slug"]] + s["aliases"]))}, dst_id, actor)
    db.update("tx_nodes", src_id, deleted=1, updated_at=_now())
    revisions.record("taxonomy", src_id, {**_snap(get(src_id)), "merged_into": dst_id}, actor, "merge")
    return {"merged_into": dst_id, "moved": moved}


def delete(nid: int, actor: str = "ui", force: bool = False) -> dict:
    n = get(nid)
    use = usage(nid)
    kids = db.val("SELECT COUNT(*) FROM tx_nodes WHERE parent_id=? AND deleted=0", [nid])
    if (sum(use.values()) or kids) and not force:
        return {"deleted": False, "usage": use, "children": kids,
                "message": "این گره رکورد یا زیرشاخه دارد؛ برای حذف با force تأیید کنید یا ابتدا ادغام کنید."}
    db.update("tx_nodes", nid, deleted=1, updated_at=_now())
    revisions.record("taxonomy", nid, {**_snap(n), "deleted": 1}, actor, "delete")
    return {"deleted": True, "usage": use}


# ---------------------------------------------------------------------------
# رابطه‌ها
# ---------------------------------------------------------------------------

def relation_types() -> list[dict]:
    out = []
    for r in db.q("SELECT * FROM tx_relation_types ORDER BY id"):
        r = dict(r)
        r["count"] = db.val("SELECT COUNT(*) FROM tx_relations WHERE type=?", [r["key"]])
        out.append(r)
    return out


def save_relation_type(data: dict, actor: str = "ui") -> dict:
    key = re.sub(r"[^a-z0-9_]+", "_", str(data.get("key") or "").lower()).strip("_")
    if not key:
        raise ValueError("کلید انگلیسی نوع رابطه لازم است.")
    cur = db.q1("SELECT * FROM tx_relation_types WHERE key=?", [key])
    vals = {k: data.get(k, cur[k] if cur else d) for k, d in (("name", key), ("from_kinds", ""), ("to_kinds", ""), ("cardinality", "many"),
                                                              ("origin", "manual"), ("logic", ""), ("export_as", ""), ("editable", 1))}
    if cur:
        db.update("tx_relation_types", cur["id"], **vals)
    else:
        db.ex("INSERT INTO tx_relation_types(key, name, from_kinds, to_kinds, cardinality, origin, logic, export_as, editable, ia_key) VALUES(?,?,?,?,?,?,?,?,?,?)",
              [key, vals["name"], vals["from_kinds"], vals["to_kinds"], vals["cardinality"], vals["origin"], vals["logic"], vals["export_as"], vals["editable"], ""])
    return next(x for x in relation_types() if x["key"] == key)


def relations(type_: str = "", node_id: int | None = None, limit: int = 2000) -> list[dict]:
    sql, args = "SELECT r.*, a.name a_name, a.kind a_kind, b.name b_name, b.kind b_kind FROM tx_relations r JOIN tx_nodes a ON a.id=r.a_id JOIN tx_nodes b ON b.id=r.b_id WHERE 1=1", []
    if type_:
        sql += " AND r.type=?"
        args.append(type_)
    if node_id:
        sql += " AND (r.a_id=? OR r.b_id=?)"
        args += [node_id, node_id]
    return [dict(r) for r in db.q(sql + " ORDER BY r.id LIMIT ?", [*args, limit])]


def add_relation(type_: str, a_id: int, b_id: int, actor: str = "ui", origin: str = "manual") -> dict:
    t = db.q1("SELECT * FROM tx_relation_types WHERE key=?", [type_])
    if not t:
        raise ValueError("نوع رابطه پیدا نشد.")
    a, b = get(a_id), get(b_id)
    for n, allowed in ((a, t["from_kinds"]), (b, t["to_kinds"])):
        if allowed and n["kind"] not in allowed.split("|"):
            raise ValueError(f"«{n['name']}» ({n['kind_label']}) برای رابطه‌ی «{t['name']}» مجاز نیست.")
    db.ex("INSERT OR IGNORE INTO tx_relations(type, a_id, b_id, origin, actor, created_at) VALUES(?,?,?,?,?,?)", [type_, a_id, b_id, origin, actor, _now()])
    db.history("tx_relation", a_id, type_, None, b_id, actor, "create")
    return dict(db.q1("SELECT * FROM tx_relations WHERE type=? AND a_id=? AND b_id=?", [type_, a_id, b_id]))


def delete_relation(rid: int, actor: str = "ui") -> dict:
    r = db.q1("SELECT * FROM tx_relations WHERE id=?", [rid])
    if not r:
        raise ValueError("رابطه پیدا نشد.")
    db.ex("DELETE FROM tx_relations WHERE id=?", [rid])
    db.history("tx_relation", r["a_id"], r["type"], r["b_id"], None, actor, "delete")
    return {"deleted": True}


# ---------------------------------------------------------------------------
# داده‌ی آغازین
# ---------------------------------------------------------------------------

def seed() -> None:
    if not db.val("SELECT COUNT(*) FROM tx_relation_types"):
        for key, name, fr, to, card, origin, logic, ia in REL_TYPES:
            db.ex("INSERT INTO tx_relation_types(key, name, from_kinds, to_kinds, cardinality, origin, logic, export_as, editable, ia_key) VALUES(?,?,?,?,?,?,?,?,?,?)",
                  [key, name, fr, to, card, origin, logic, key, 1, ia])
    if db.val("SELECT COUNT(*) FROM tx_nodes") or not DATA_FILE.exists():
        return
    data = json.loads(DATA_FILE.read_text(encoding="utf-8"))
    now = _now()
    ids: dict[str, int] = {}
    c = db.conn()
    order = {"group": 0, "pgroup": 0, "seller": 0, "category": 1, "pcat": 1, "service": 2}
    with db._lock:  # noqa: SLF001
        for i, n in enumerate(sorted(data["nodes"], key=lambda x: order[x["k"]])):
            if n["k"] == "service":
                continue  # خدمات رکورد کاتالوگ‌اند، نه گره دسته
            tree_name = next(t for t, ks in TREES.items() if n["k"] in ks)
            parent = ids.get(n["p"]) if n["k"] in ("category", "pcat") else None
            cur = c.execute("INSERT INTO tx_nodes(tree, kind, parent_id, code, name, slug, aliases, description, seo, image, sort, extra, deleted, origin, created_at, updated_at) "
                            "VALUES(?,?,?,?,?,?,?,?,?,?,?,?,0,?,?,?)",
                            [tree_name, n["k"], parent, n["id"], n["n"], n["s"], json.dumps(n.get("al") or [], ensure_ascii=False), "", "", "",
                             n.get("sort", i), json.dumps({"inactive": True} if n.get("off") else {}), "ia-" + str(data.get("version", "3.9")), now, now])
            ids[n["id"]] = cur.lastrowid
        # اطلاعات تکمیلی خدمات (شامل، شامل‌نشدن، …) برای ماژول کاتالوگ
        extra = {n["s"]: {k: n.get(k) for k in ("i", "e", "a", "c", "pay", "pm") if n.get(k) is not None} for n in data["nodes"] if n["k"] == "service"}
        c.execute("INSERT OR REPLACE INTO tx_meta(key, value) VALUES('ia_services', ?)", [json.dumps(extra, ensure_ascii=False)])
        svc_slug = {n["id"]: n["s"] for n in data["nodes"] if n["k"] == "service"}
        c.execute("INSERT OR REPLACE INTO tx_meta(key, value) VALUES('ia_service_edges', ?)",
                  [json.dumps([[svc_slug.get(a, a), svc_slug.get(b, b), t] for a, b, t in data["edges"] if a in svc_slug or b in svc_slug], ensure_ascii=False)])
        ia_map = {r[7]: r[0] for r in REL_TYPES}
        svc_parent = {n["id"]: n["p"] for n in data["nodes"] if n["k"] == "service"}
        for a, b, t in data["edges"]:
            if t in ia_map and t != "related":  # رابطه‌ی سطح خدمت ← زیردسته‌ی همان خدمت (جزئیات خدمت در tx_meta می‌ماند)
                a, b = svc_parent.get(a, a), svc_parent.get(b, b)
            if a in ids and b in ids and t in ia_map:
                c.execute("INSERT OR IGNORE INTO tx_relations(type, a_id, b_id, origin, actor, created_at) VALUES(?,?,?,?,?,?)",
                          [ia_map[t], ids[a], ids[b], "import", "system", now])
        c.commit()
    db.log("system", None, f"دسته‌بندی‌ها از درخت پنل ({data.get('version', '3.9')}): {len(ids)} گره.")


def meta(key: str, default=None):
    r = db.q1("SELECT value FROM tx_meta WHERE key=?", [key])
    return db.jload(r["value"], default) if r else default


def _restore(nid: int, snap: dict, actor: str) -> None:
    db.update("tx_nodes", nid, name=snap.get("name"), slug=snap.get("slug"), parent_id=snap.get("parent_id"),
              aliases=json.dumps(snap.get("aliases") or [], ensure_ascii=False), description=snap.get("description") or "",
              seo=snap.get("seo") or "", image=snap.get("image") or "", sort=snap.get("sort") or 0, deleted=snap.get("deleted") or 0, updated_at=_now())


revisions.register_restorer("taxonomy", _restore)
revisions.ENTITY_LABELS["taxonomy"] = "دسته‌بندی (نسخه‌ی ۳)"
