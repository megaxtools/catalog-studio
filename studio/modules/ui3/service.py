"""رابط نسخه‌ی ۳ (همان پروتوتایپ ۳.۲) روی سرور: داده‌ی مرجع، ذخیره‌ی مشترک وضعیت و ورود کاربران.

- **داده‌ی مرجع** (`data.js`): از همان فایل‌های منبع ماژول‌ها ساخته و کش می‌شود (همان ساختار `window.MC` پروتوتایپ).
- **ذخیره‌ی مشترک** (`u3_kv`): هر کلیدی که پروتوتایپ در مرورگر نگه می‌داشت (مجموعه‌ها، مراحل، ریویژن‌ها، لاگ‌ها، تنظیمات)
  حالا روی سرور است و همه‌ی کاربران آن را می‌بینند. تغییرها به‌صورت «عملیات» می‌رسند تا ویرایش هم‌زمان دو نفر روی دو رکورد
  یکدیگر را پاک نکند: `set` (جایگزینی)، `merge` (ادغام کلیدهای سطح اول)، `col` (افزودن/به‌روزرسانی/حذف رکورد در یک
  مجموعه) و `prepend` (افزودن به ابتدای فهرست با سقف). هر تغییر شماره‌ی ترتیبی دارد و مرورگرها با `changes?since=` همگام می‌شوند.
  کلیدهای `user:<id>:…` مال یک کاربرند (نمای پیش‌فرض، چیدمان پیشخوان، تم).
- **ورود**: نام کاربری و رمز (PBKDF2)، قفل ۱۵ دقیقه‌ای پس از ۵ تلاش ناموفق، نشست با کوکی HttpOnly.
"""
from __future__ import annotations

import base64
import hashlib
import hmac
import json
import os
import re
import secrets
import time
from pathlib import Path

from ... import config, db

DATA_DIR = Path(__file__).parent / "data"
SRC = {
    "services": Path(__file__).parents[1] / "catalog3" / "data" / "services.json",
    "packages": Path(__file__).parents[1] / "catalog3" / "data" / "service-packages.json",
    "vehicles": Path(__file__).parents[1] / "vehicle_specs" / "data" / "vehicles-full.xlsx",
    "ia": Path(__file__).parents[1] / "taxonomy" / "data" / "ia-3.9.json",
    "products": Path(__file__).parents[2] / "datapack" / "products" / "engine-oil-r7" / "products.json",
}
SESSION_HOURS = config.SESSION_HOURS
LOCK_AFTER, LOCK_MIN = 5, 15
IP_LOCK_AFTER = 20
COOKIE = "mcs3_session"

# فقط مدیر کل از ابتدا هست؛ بقیه‌ی کاربران را مدیر کل (یا نقشی با «دسترسی کامل» به «کاربران و نقش‌ها») می‌سازد.
SEED_USERS = [
    {"id": "u1", "name": "مدیر سیستم", "un": "admin", "role": "admin", "on": True, "color": "#4F39F6"},
]
_lock_state: dict = {}


def _now():
    return db.now()


# ---------------------------------------------------------------------------
# داده‌ی مرجع (window.MC)
# ---------------------------------------------------------------------------

DIMS = [("body", "body_type", "کلاس بدنه"), ("carwash", "carwash_type", "تیپ کارواش"),
        ("inspection", "inspection_type", "تیپ کارشناسی"), ("economic", "economic_type", "رده‌ی اقتصادی"),
        ("origin", "origin_type", "اصالت ساخت خودرو"), ("group", "group_type", "گروه خودرو")]


def _slugify(s):
    return re.sub(r"[^a-z0-9]+", "-", str(s or "").lower()).strip("-") or "x"


def _vehicles() -> dict:
    """همان الگوریتم tools/build_data.py پروتوتایپ تا شناسه‌های واحدها (u<ردیف>) پایدار بمانند."""
    import collections

    from openpyxl import load_workbook
    wb = load_workbook(SRC["vehicles"], read_only=True)
    rows = list(wb["vehicles"].iter_rows(values_only=True))
    head = rows[0]
    rows = [dict(zip(head, r)) for r in rows[1:] if r and r[0]]
    look = list(wb["lookup"].iter_rows(values_only=True))[1:]
    dims = {}
    for key, col, title in DIMS:
        vals, seen = [], {}
        for c, v, en, slug, _n in look:
            if c == col and v not in seen:
                seen[v] = len(vals)
                vals.append([slug or _slugify(en), v, en or ""])
        for r in rows:
            v = r.get(col)
            if v and v not in seen:
                seen[v] = len(vals)
                vals.append([_slugify(r.get(col + "_en") or v), v, r.get(col + "_en") or ""])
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
    return {"brands": brands, "models": models, "units": units, "dims": [{"k": k, **dims[k]} for k, _, _ in DIMS]}


def _taxonomy() -> dict:
    """درخت دسته‌ها و گره‌های خدمت از همان فایل ماژول دسته‌بندی‌ها (بسته‌ی داده‌ی واقعی)، به‌علاوه‌ی گره پکیج‌ها برای نقشه."""
    D = json.loads(SRC["ia"].read_text(encoding="utf-8"))
    nodes = []
    for n in sorted(D["nodes"], key=lambda n: (n.get("sort", 0), n["id"])):
        o = {"id": n["id"], "k": n["k"], "n": n["n"], "s": n["s"], "p": n["p"]}
        if n["k"] == "service":
            o.update({k: n.get(k) for k in ("i", "e", "a", "c", "pay") if n.get(k)})
        if n.get("al"):
            o["al"] = [a[0] if isinstance(a, list) else a for a in n["al"]][:6]
        if n.get("off"):
            o["off"] = True
        nodes.append(o)
    pk = json.loads(SRC["packages"].read_text(encoding="utf-8"))
    for g in pk["groups"]:
        for i, x in enumerate(g["packages"], 1):
            nodes.append({"id": f"{g['code']}-K{i:02d}", "k": "package", "n": x["name"], "s": x["slug"], "p": g["code"]})
    ids = {n["id"] for n in nodes}
    edges = [e[:3] for e in D["edges"] if e[2] != "hier" and e[0] in ids and e[1] in ids]
    return {"nodes": nodes, "edges": edges}


def _products() -> list[dict]:
    """محصولات واقعی بسته‌ی داده (انتشار کاتالوگ روغن موتور) برای نمای کاتالوگ رابط تازه."""
    if not SRC["products"].exists():
        return []
    out = []
    for x in json.loads(SRC["products"].read_text(encoding="utf-8")):
        out.append({k: x.get(k) for k in ("title", "slug", "category_slug", "brand_slug", "status", "short_description", "long_description",
                                          "specifications", "compatible_vehicles", "featured_images", "images_gallery",
                                          "user_dos_donts_description", "vendor_dos_donts_description", "vendor_notes")})
    return out


def data_js() -> Path:
    """data.js کش‌شده؛ با تغییر هر فایل منبع دوباره ساخته می‌شود."""
    out = config.DATA_DIR / "ui3" / "data.js"
    sig = config.VERSION + "|" + "|".join(f"{p.name}:{p.stat().st_mtime_ns}:{p.stat().st_size}" for p in SRC.values() if p.exists())
    meta = out.with_suffix(".sig")
    if out.exists() and meta.exists() and meta.read_text() == sig:
        return out
    services = json.loads(SRC["services"].read_text(encoding="utf-8"))
    pk = json.loads(SRC["packages"].read_text(encoding="utf-8"))
    for g in pk["groups"]:
        for x in g["packages"]:
            x.pop("url", None)
    data = {"version": config.VERSION, "built": _now()[:10], "vehicles": _vehicles(), "taxonomy": _taxonomy(), "services": services, "packages": pk,
            "products": _products()}
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text("// ساخته‌شده روی سرور از فایل‌های مرجع ماژول‌ها\nwindow.MC=" + json.dumps(data, ensure_ascii=False, separators=(",", ":")) + ";\n",
                   encoding="utf-8")
    meta.write_text(sig)
    return out


# ---------------------------------------------------------------------------
# ذخیره‌ی مشترک
# ---------------------------------------------------------------------------

def _get(key: str):
    r = db.q1("SELECT value FROM u3_kv WHERE key=?", [key])
    return json.loads(r["value"]) if r else None


def _put(key: str, value, actor: str, user: str) -> int:
    seq = (db.val("SELECT COALESCE(MAX(seq), 0) FROM u3_kv") or 0) + 1
    db.ex("INSERT INTO u3_kv(key, value, seq, updated_by, actor, updated_at) VALUES(?,?,?,?,?,?) ON CONFLICT(key) DO UPDATE SET "
          "value=excluded.value, seq=excluded.seq, updated_by=excluded.updated_by, actor=excluded.actor, updated_at=excluded.updated_at",
          [key, json.dumps(value, ensure_ascii=False), seq, user, actor, _now()])
    return seq


def _filter(uid: str | None):
    u = next((x for x in users() if x["id"] == uid), None) if uid else None
    if uid == "system":
        return lambda k: True
    return readable_keys(u) if u else (lambda k: not k.startswith("user:"))


def snapshot(uid: str | None) -> dict:
    ok, out = _filter(uid), {}
    for r in db.q("SELECT key, value FROM u3_kv"):
        if ok(r["key"]):
            out[r["key"]] = json.loads(r["value"])
    return {"seq": db.val("SELECT COALESCE(MAX(seq), 0) FROM u3_kv") or 0, "kv": out}


def changes(since: int, uid: str | None) -> dict:
    ok, out = _filter(uid), {}
    for r in db.q("SELECT key, value FROM u3_kv WHERE seq>?", [since]):
        if ok(r["key"]):
            out[r["key"]] = json.loads(r["value"])
    return {"seq": db.val("SELECT COALESCE(MAX(seq), 0) FROM u3_kv") or 0, "kv": out}


_HOOKS: list = []


def on_change(fn) -> None:
    """ماژول‌های دیگر (پل داده) برای تغییر یک کلید قلاب ثبت می‌کنند: fn(key, value, ops, actor, user)."""
    _HOOKS.append(fn)


def apply_ops(ops: list[dict], actor: str = "ui", user: dict | None = None, run_hooks: bool = True) -> dict:
    """اعمال عملیات روی ذخیره‌ی مشترک. هر کلید یک بار ذخیره می‌شود و قلاب‌ها با عملیات همان کلید صدا زده می‌شوند."""
    uid = (user or {}).get("id")
    uname = (user or {}).get("name") or actor
    touched: dict[str, list] = {}
    cur: dict = {}
    with db._lock:  # noqa: SLF001 — ترتیب عملیات هم‌زمان
        for op in ops:
            k = str(op.get("k") or "")
            if not k:
                continue
            if k.startswith("user:") and not (uid and k.startswith(f"user:{uid}:")):
                raise PermissionError("کلید متعلق به کاربر دیگری است.")
            if k not in cur:
                cur[k] = _get(k)
            t = op.get("op") or "set"
            v = cur[k]
            if t == "set":
                v = op.get("v")
            elif t == "merge":
                v = dict(v or {})
                for kk, vv in (op.get("v") or {}).items():
                    if vv is None:
                        v.pop(kk, None)
                    else:
                        v[kk] = vv
            elif t == "col":
                v = dict(v or {"u": {}, "a": [], "d": []})
                v.setdefault("u", {}), v.setdefault("a", []), v.setdefault("d", [])
                for kk, patch in (op.get("u") or {}).items():
                    if patch is None:
                        v["u"].pop(kk, None)
                    else:
                        v["u"][kk] = patch
                for rec in op.get("a") or []:
                    v["a"] = [x for x in v["a"] if x.get("id") != rec.get("id")] + [rec]
                for rid in op.get("d") or []:
                    if rid not in v["d"]:
                        v["d"].append(rid)
                for rid in op.get("undel") or []:
                    v["d"] = [x for x in v["d"] if x != rid]
            elif t == "prepend":
                items = op.get("v") or []
                have = {x.get("id") for x in (v or []) if isinstance(x, dict)}
                v = [x for x in items if not isinstance(x, dict) or x.get("id") not in have] + list(v or [])
                cap = int(op.get("cap") or 500)
                v = v[:cap]
            else:
                raise ValueError(f"عملیات «{t}» شناخته نشد.")
            cur[k] = v
            touched.setdefault(k, []).append(op)
        seq = 0
        for k in touched:
            seq = _put(k, cur[k], actor, uname)
    if run_hooks:
        for k, kops in touched.items():
            for fn in _HOOKS:
                try:
                    fn(k, cur[k], kops, actor, user)
                except Exception:  # noqa: BLE001 — پل داده نباید ذخیره را خراب کند
                    import traceback
                    traceback.print_exc()
    return {"seq": seq, "keys": list(touched)}


def get_key(key: str):
    return _get(key)


# ---------------------------------------------------------------------------
# کاربران و ورود
# ---------------------------------------------------------------------------

def users() -> list[dict]:
    """کاربران مؤثر = کاربران آغازین + تغییرات ذخیره‌شده‌ی مجموعه‌ی users (همان منطق Col)."""
    ov = _get("col:users") or {"u": {}, "a": [], "d": []}
    dead = set(ov.get("d") or [])
    out = []
    for r in SEED_USERS + list(ov.get("a") or []):
        if r.get("id") in dead:
            continue
        out.append({**r, **(ov.get("u", {}).get(r["id"]) or {})})
    return out


def roles() -> dict:
    """نقش‌های مؤثر = نقش‌های آغازین (access.SEED_ROLES) + تغییرات ذخیره‌شده‌ی مجموعه‌ی roles؛ هر نقش با سطح هر بخش (lv)."""
    from . import access
    ov = _get("col:roles") or {"u": {}, "a": [], "d": []}
    out = {r["id"]: dict(r) for r in access.SEED_ROLES}
    for r in ov.get("a") or []:
        out[r["id"]] = dict(r)
    for rid, patch in (ov.get("u") or {}).items():
        if patch:
            out.setdefault(rid, {"id": rid}).update(patch)
    for rid in ov.get("d") or []:
        if rid != "admin":
            out.pop(rid, None)
    out["admin"]["lock"] = True
    return {k: access.normalize_role(v) for k, v in out.items()}


def role_of(user: dict | None) -> dict | None:
    if not user:
        return None
    if user.get("internal"):
        return {"id": "admin", "lock": True}
    return roles().get(user.get("role"))


def can(user: dict | None, section: str | None, need: str = "view") -> bool:
    from . import access
    if section is None:
        return bool(user)
    return access.allows(role_of(user), section, need)


def _hash(pw: str, salt: bytes | None = None) -> str:
    salt = salt or os.urandom(16)
    h = hashlib.pbkdf2_hmac("sha256", pw.encode("utf-8"), salt, 200_000)
    return base64.b64encode(salt).decode() + "$" + base64.b64encode(h).decode()


def _check(pw: str, stored: str) -> bool:
    try:
        salt, h = stored.split("$")
        return hmac.compare_digest(_hash(pw, base64.b64decode(salt)).split("$")[1], h)
    except Exception:  # noqa: BLE001
        return False


def ensure_admin() -> None:
    """رمز آغازین مدیر کل. روی رایانه‌ی محلی «admin» (با هشدار تغییر)؛ در حالت سرور از CATALOG_STUDIO_ADMIN_PASSWORD یا یک رمز
    تصادفی که یک بار در DATA_DIR/initial-admin-password.txt نوشته می‌شود. رمز پیش‌فرض روی سرور هرگز پذیرفته نمی‌شود."""
    row = db.q1("SELECT * FROM u3_passwords WHERE user_id='u1'")
    if config.SERVER:
        if row and _check("admin", row["hash"]):
            row = None  # رمز پیش‌فرض نسخه‌ی محلی روی سرور معتبر نیست
        if row and not config.ADMIN_PASSWORD:
            return
        pw = config.ADMIN_PASSWORD or secrets.token_urlsafe(12)
        if row and _check(pw, row["hash"]):
            return
        db.ex("INSERT INTO u3_passwords(user_id, hash, must_change, updated_at) VALUES('u1', ?, ?, ?) ON CONFLICT(user_id) DO UPDATE SET "
              "hash=excluded.hash, must_change=excluded.must_change, updated_at=excluded.updated_at", [_hash(pw), 0 if config.ADMIN_PASSWORD else 1, _now()])
        if not config.ADMIN_PASSWORD:
            f = config.DATA_DIR / "initial-admin-password.txt"
            f.write_text(f"username: admin\npassword: {pw}\n", encoding="utf-8")
            try:
                os.chmod(f, 0o600)
            except OSError:
                pass
            print(f"  رمز آغازین مدیر کل در {f} نوشته شد؛ پس از اولین ورود عوضش کنید و فایل را پاک کنید.")
        return
    if not row:
        db.ex("INSERT INTO u3_passwords(user_id, hash, must_change, updated_at) VALUES('u1', ?, 1, ?)", [_hash("admin"), _now()])


def _check_pw_policy(pw: str, un: str = "") -> None:
    if len(pw or "") < config.MIN_PASSWORD:
        raise ValueError(f"رمز دست‌کم {config.MIN_PASSWORD} نویسه باشد.")
    if config.SERVER and (pw.lower() in ("admin", "password", "12345678", "1234567890", "qwertyuiop") or (un and pw.lower() == un.lower())):
        raise ValueError("این رمز ساده است؛ رمز قوی‌تری انتخاب کنید.")


def set_password(user_id: str, pw: str, by: dict | None = None) -> dict:
    _check_pw_policy(pw, next((u.get("un") for u in users() if u["id"] == user_id), ""))
    if not any(u["id"] == user_id for u in users()):
        raise ValueError("کاربر پیدا نشد.")
    if by and by["id"] != user_id and not can(by, "users", "full"):
        raise PermissionError("فقط مدیر کل یا نقشی با دسترسی کامل به «کاربران و نقش‌ها» رمز دیگران را تعیین می‌کند.")
    db.ex("INSERT INTO u3_passwords(user_id, hash, must_change, updated_at) VALUES(?,?,?,?) ON CONFLICT(user_id) DO UPDATE SET hash=excluded.hash, "
          "must_change=excluded.must_change, updated_at=excluded.updated_at", [user_id, _hash(pw), 0 if (by and by["id"] == user_id) else 1, _now()])
    if by and by["id"] != user_id:
        db.ex("DELETE FROM u3_sessions WHERE user_id=?", [user_id])
    db.log("system", None, f"رمز کاربر {user_id} تعیین شد ({(by or {}).get('name', 'سیستم')}).")
    return {"ok": True}


_ip_fail: dict = {}


def login(un: str, pw: str, ip: str = "") -> tuple[str, dict]:
    ist = _ip_fail.setdefault(ip, {"n": 0, "until": 0})
    if ip and ist["until"] > time.time():
        raise PermissionError("ورود از این نشانی به‌خاطر تلاش‌های ناموفق زیاد موقتاً بسته است.")
    u = next((x for x in users() if x.get("un") == (un or "").strip()), None)
    st = _lock_state.setdefault((un or "").strip(), {"n": 0, "until": 0})
    if st["until"] > time.time():
        raise PermissionError(f"ورود به‌خاطر تلاش‌های ناموفق تا {int((st['until'] - time.time()) / 60) + 1} دقیقه‌ی دیگر قفل است.")
    row = db.q1("SELECT * FROM u3_passwords WHERE user_id=?", [u["id"]]) if u else None
    if not u or not u.get("on") or not row or not _check(pw or "", row["hash"]):
        st["n"] += 1
        ist["n"] += 1
        if ip and ist["n"] >= IP_LOCK_AFTER:
            ist.update(n=0, until=time.time() + LOCK_MIN * 60)
        db.log("system", None, f"ورود ناموفق «{(un or '')[:40]}» از {ip or '؟'}", level="warning")
        if st["n"] >= LOCK_AFTER:
            st.update(n=0, until=time.time() + LOCK_MIN * 60)
        if u and not row:
            raise PermissionError("برای این کاربر هنوز رمزی تعیین نشده است؛ از مدیر کل بخواهید رمز بسازد.")
        raise PermissionError("نام کاربری یا رمز درست نیست.")
    st.update(n=0, until=0)
    ist.update(n=0)
    token = secrets.token_urlsafe(32)
    db.ex("INSERT INTO u3_sessions(token, user_id, created_at, expires_at) VALUES(?,?,?,?)", [token, u["id"], _now(), time.time() + SESSION_HOURS * 3600])
    db.log("system", None, f"ورود {u['name']} ({u['un']})")
    return token, {**u, "must_change": bool(row["must_change"])}


def session_user(token: str | None) -> dict | None:
    if not token:
        return None
    r = db.q1("SELECT * FROM u3_sessions WHERE token=?", [token])
    if not r or r["expires_at"] < time.time():
        return None
    u = next((x for x in users() if x["id"] == r["user_id"] and x.get("on")), None)
    if not u:
        return None
    pw = db.q1("SELECT must_change FROM u3_passwords WHERE user_id=?", [u["id"]])
    return {**u, "must_change": bool(pw and pw["must_change"])}


def logout(token: str | None) -> None:
    if token:
        db.ex("DELETE FROM u3_sessions WHERE token=?", [token])


def logout_all(user_id: str) -> None:
    db.ex("DELETE FROM u3_sessions WHERE user_id=?", [user_id])


def prune_sessions() -> None:
    db.ex("DELETE FROM u3_sessions WHERE expires_at<?", [time.time()])


# ---------------------------------------------------------------------------
# کلیدهای API شخصی (برای API، ایجنت‌ها و MCP روی سرور)
# ---------------------------------------------------------------------------

def _tok_hash(tok: str) -> str:
    return hashlib.sha256(tok.encode("utf-8")).hexdigest()


def create_token(user: dict, name: str, days: int = 90) -> dict:
    tok = "mcs_" + secrets.token_urlsafe(30)
    exp = time.time() + max(1, min(int(days or 90), 730)) * 86400
    tid = db.ex("INSERT INTO u3_tokens(user_id, name, hash, prefix, created_at, last_used, expires_at) VALUES(?,?,?,?,?,?,?)",
                [user["id"], (name or "کلید API")[:80], _tok_hash(tok), tok[:10], _now(), None, exp])
    db.log("system", None, f"کلید API «{name}» برای {user.get('name')} ساخته شد.")
    return {"id": tid, "token": tok, "prefix": tok[:10], "name": name, "expires_at": exp}


def list_tokens(user_id: str | None = None) -> list[dict]:
    sql = "SELECT id, user_id, name, prefix, created_at, last_used, expires_at FROM u3_tokens" + (" WHERE user_id=?" if user_id else "") + " ORDER BY id DESC"
    return [dict(r) for r in db.q(sql, [user_id] if user_id else [])]


def revoke_token(tid: int, by: dict) -> dict:
    r = db.q1("SELECT * FROM u3_tokens WHERE id=?", [tid])
    if not r:
        raise ValueError("کلید پیدا نشد.")
    if r["user_id"] != by["id"] and not can(by, "users", "full"):
        raise PermissionError("فقط صاحب کلید یا مدیر می‌تواند آن را باطل کند.")
    db.ex("DELETE FROM u3_tokens WHERE id=?", [tid])
    return {"ok": True}


def token_user(tok: str) -> dict | None:
    if not tok.startswith("mcs_"):
        return None
    r = db.q1("SELECT * FROM u3_tokens WHERE hash=?", [_tok_hash(tok)])
    if not r or r["expires_at"] < time.time():
        return None
    u = next((x for x in users() if x["id"] == r["user_id"] and x.get("on")), None)
    if not u:
        return None
    if not r["last_used"] or str(r["last_used"]) < db.now()[:16]:
        db.ex("UPDATE u3_tokens SET last_used=? WHERE id=?", [_now(), r["id"]])
    return {**u, "via_token": r["id"]}


# ---------------------------------------------------------------------------
# مدیریت کاربران و نقش‌ها از API و MCP (همان مجموعه‌های رابط)
# ---------------------------------------------------------------------------

def save_role(data: dict, by: dict) -> dict:
    from . import access
    rid = str(data.get("id") or "").strip() or re.sub(r"[^a-z0-9_]+", "_", str(data.get("key") or "").lower()).strip("_")
    if not rid:
        rid = "r" + secrets.token_hex(3)
    if rid == "admin":
        raise ValueError("نقش «مدیر کل» قفل است.")
    cur = roles().get(rid)
    rec = {k: data[k] for k in ("n", "d", "color") if k in data}
    if "lv" in data:
        bad = [k for k, v in (data["lv"] or {}).items() if v not in access.LEVELS or k not in access.SECTION_KEYS]
        if bad:
            raise ValueError("سطح یا بخش نامعتبر: " + "، ".join(bad))
        rec["lv"] = {**((cur or {}).get("lv") or {}), **data["lv"]}
    if not cur and not rec.get("n"):
        raise ValueError("عنوان نقش لازم است.")
    rec = access.normalize_role({**(cur or {}), **rec, "id": rid})
    op = {"k": "col:roles", "op": "col", "u": {rid: {k: rec[k] for k in ("n", "d", "color", "lv", "perms") if k in rec}}} if cur else \
        {"k": "col:roles", "op": "col", "a": [{k: rec.get(k) for k in ("id", "n", "d", "color", "lv", "perms")}]}
    apply_ops([op], "api", by)
    db.log("system", None, f"نقش «{rec.get('n')}» ذخیره شد ({by.get('name')}).")
    return roles()[rid]


def delete_role(rid: str, by: dict) -> dict:
    if rid == "admin":
        raise ValueError("نقش «مدیر کل» حذف نمی‌شود.")
    if any(u.get("role") == rid for u in users()):
        raise ValueError("این نقش کاربر دارد؛ اول نقش آن کاربران را عوض کنید.")
    apply_ops([{"k": "col:roles", "op": "col", "d": [rid]}], "api", by)
    return {"ok": True}


def save_user(data: dict, by: dict) -> dict:
    uid_ = data.get("id")
    cur = next((u for u in users() if u["id"] == uid_), None) if uid_ else None
    if data.get("un"):
        un = str(data["un"]).strip()
        if not re.fullmatch(r"[A-Za-z0-9_.@-]{3,60}", un):
            raise ValueError("نام کاربری فقط حروف و اعداد انگلیسی، نقطه، خط تیره و @ (۳ تا ۶۰ نویسه).")
        if any(u["un"] == un and u["id"] != uid_ for u in users()):
            raise ValueError("این نام کاربری وجود دارد.")
    if data.get("role") and data["role"] not in roles():
        raise ValueError("نقش پیدا نشد.")
    if cur and cur["id"] == "u1" and (data.get("role", "admin") != "admin" or data.get("on") is False):
        raise ValueError("مدیر سیستم اصلی غیرفعال یا بی‌نقش نمی‌شود.")
    rec = {k: data[k] for k in ("name", "un", "role", "on", "color") if k in data}
    if data.get("pw") is not None and not cur:
        _check_pw_policy(data["pw"], rec.get("un", ""))  # پیش از ساختن کاربر، تا کاربر نیمه‌کاره نماند
    if cur:
        apply_ops([{"k": "col:users", "op": "col", "u": {cur["id"]: {**((_get("col:users") or {}).get("u", {}).get(cur["id"]) or {}), **rec}}}], "api", by)
        if rec.get("on") is False:
            logout_all(cur["id"])
        uid_ = cur["id"]
    else:
        if not rec.get("name") or not rec.get("un") or not rec.get("role"):
            raise ValueError("نام، نام کاربری و نقش لازم است.")
        uid_ = "u" + secrets.token_hex(4)
        apply_ops([{"k": "col:users", "op": "col", "a": [{"id": uid_, "on": True, "color": "#2563EB", "last": None, **rec}]}], "api", by)
    if data.get("pw"):
        set_password(uid_, data["pw"], by)
    return next(u for u in users() if u["id"] == uid_)


def readable_keys(user: dict | None) -> callable:
    """تابعی که می‌گوید این کاربر کدام کلید ذخیره‌ی مشترک را می‌بیند (بخش بدون دسترسی دیده نمی‌شود)."""
    from . import access
    role = role_of(user)

    def ok(key: str) -> bool:
        if key.startswith("user:"):
            return bool(user) and key.startswith(f"user:{user['id']}:")
        sec = access.section_for_key(key)
        return sec is None or access.allows(role, sec, "view")
    return ok


def check_ops(ops: list[dict], user: dict) -> None:
    """هر عملیات نوشتن ذخیره‌ی مشترک باید در سطح نقش کاربر مجاز باشد (افزودن/ویرایش: ویرایش؛ حذف: دسترسی کامل)."""
    from . import access
    role = role_of(user)
    if role and role.get("lock"):
        return
    for op in ops:
        k = str(op.get("k") or "")
        if k.startswith("user:"):
            continue
        if k in ("logs", "revs"):
            continue  # گزارش و ریویژن رابط را همه می‌نویسند (فقط افزودن)
        if k == "stages":
            for rid, st in (op.get("v") or {}).items():
                sec = access.stage_section(rid)
                need = "full" if (st or {}).get("stage") in ("ready", "live") else "edit"
                if sec and not access.allows(role, sec, need):
                    raise PermissionError(f"نقش شما برای تغییر مرحله‌ی «{rid}» به «{(st or {}).get('stage')}» دسترسی ندارد.")
            continue
        sec = access.section_for_key(k)
        if sec is None:
            continue
        if k in ("col:users", "col:roles"):
            # هر کاربر فقط «آخرین ورود» خودش را می‌نویسد
            mine = op.get("op") == "col" and not op.get("a") and not op.get("d") and set((op.get("u") or {})) <= {user["id"]} and \
                all(set((p or {}).keys()) <= {"last", "name", "un", "role", "on", "color", "id"} and (p or {}).get("role", user.get("role")) == user.get("role")
                    and (p or {}).get("on", True) for p in (op.get("u") or {}).values())
            if mine or access.allows(role, "users", "full"):
                continue
            raise PermissionError("مدیریت کاربران و نقش‌ها فقط با «دسترسی کامل» به این بخش ممکن است.")
        need = "full" if (op.get("op") == "col" and (op.get("d") or [])) or op.get("op") == "set" and k.startswith("col:") else "edit"
        if not access.allows(role, sec, need):
            name = dict((s_[0], s_[1]) for s_ in access.SECTIONS).get(sec, sec)
            raise PermissionError(f"نقش شما برای «{name}» دسترسی «{access.LEVEL_LABELS[need]}» ندارد.")


def password_status() -> dict:
    return {r["user_id"]: bool(r["hash"]) for r in db.q("SELECT user_id, hash FROM u3_passwords")}


# ---------------------------------------------------------------------------
# وضعیت واقعی سیستم برای صفحه‌های «سیستم» رابط (ماژول‌ها، پشتیبان، منابع، سلامت)
# ---------------------------------------------------------------------------

def system_info() -> dict:
    from ... import backup, modules
    from ...config import DB_PATH
    out: dict = {}
    try:
        out["modules"] = [{"id": m["id"], "n": m["name"], "d": m["description"], "req": m["requires"], "on": m["enabled"], "core": m["core"],
                           "legacy": not str(m["version"]).startswith("3"), "ver": m["version"],
                           "health": "err" if m["status"] == "error" else ("ok" if m["enabled"] else "off"), "err": m["error"] or m["health"] or ""}
                          for m in modules.status_list()]
    except Exception:  # noqa: BLE001
        out["modules"] = []
    try:
        out["backups"] = [{"id": b["name"], "ts": _ts(b["created_at"]), "kind": "خودکار" if b["auto"] else "دستی", "size": b["size"], "ok": True,
                           "note": b["note"]} for b in backup.list_backups()["backups"]]
    except Exception:  # noqa: BLE001
        out["backups"] = []
    srcs = []
    for r in db.q("SELECT id, key, name, config, enabled, updated_at FROM sources ORDER BY id"):
        cfg = db.jload(r["config"], {}) or {}
        last = db.q1("SELECT created_at, total_found AS item_count FROM datasets WHERE source_id=? ORDER BY id DESC LIMIT 1", [r["id"]])
        srcs.append({"id": f"src{r['id']}", "n": r["name"], "dom": cfg.get("domain") or cfg.get("base_url") or r["key"], "kind": "product",
                     "strat": cfg.get("fetch") or cfg.get("strategy") or "HTTP", "ok": bool(r["enabled"]), "last": _ts(last["created_at"]) if last else None,
                     "items": (last or {}).get("item_count") or 0})
    out["sources"] = srcs
    st = db.get_settings()
    dtext, dimg = st.get("ai_default_provider_id"), st.get("ai_default_image_provider_id")
    KIND = {"openai": "سازگار با OpenAI", "anthropic": "Anthropic", "gemini": "Gemini"}
    conns = []
    for r in db.q("SELECT id, name, kind, base_url, text_model, image_model, image_mode FROM ai_providers ORDER BY id"):
        use = db.q1("SELECT COUNT(*) AS n, COALESCE(SUM(tokens),0) AS t, SUM(CASE WHEN ok=0 THEN 1 ELSE 0 END) AS e FROM ai_calls WHERE provider_id=?", [r["id"]])
        last_err = db.q1("SELECT error FROM ai_calls WHERE provider_id=? ORDER BY id DESC LIMIT 1", [r["id"]])
        conns.append({"id": f"ai{r['id']}", "pid": r["id"], "n": r["name"], "kind": KIND.get(r["kind"], r["kind"]), "url": r["base_url"], "text": r["text_model"],
                      "image": r["image_model"] if r["image_mode"] != "none" else "",
                      "def": (["text"] if str(dtext or "") == str(r["id"]) else []) + (["image"] if str(dimg or "") == str(r["id"]) else []),
                      "ok": not (last_err and last_err["error"]), "err": (last_err or {}).get("error") or "", "calls": use["n"], "tokens": use["t"]})
    if conns and not any("text" in c["def"] for c in conns):
        conns[0]["def"].append("text")
    out["aiconns"] = conns
    out["ai"] = {"configured": bool(conns), "name": conns[0]["n"] if conns else ""}
    out["airuns"] = [{"id": f"ar{r['id']}", "tpl": r["purpose"] or r["kind"], "rec": r["ref"] or "", "model": r["model"], "tok": r["tokens"] or 0,
                      "sec": round((r["ms"] or 0) / 1000, 1), "st": "ok" if r["ok"] else "err", "ts": _ts(r["ts"])}
                     for r in db.q("SELECT id, ts, model, kind, purpose, ref, ok, ms, tokens FROM ai_calls ORDER BY id DESC LIMIT 40")]
    try:
        from ... import mcp_core
        from ... import modules as _m
        tl = [(n, t) for n, t in mcp_core.TOOLS.items() if not t.get("module") or _m.is_enabled(t["module"])]
        out["mcp_tools"] = len(tl)
        out["mcptools"] = [[n, (t["spec"]["description"] or "").split("\n")[0][:120],
                            "d" if t["spec"]["annotations"]["destructiveHint"] else "w" if t["write"] else "r",
                            n.split("_")[0] if not t.get("module") else t["module"]] for n, t in tl]
        out["mcp_protocol"] = getattr(mcp_core, "PROTOCOL_VERSION", "2025-06-18")
        out["mcp_token"] = bool(db.get_settings().get("mcp_token"))
        from ... import mcp_setup
        out["mcp_cmd"] = {"python": mcp_setup._python(), "script": mcp_setup._script(), "http": mcp_setup.urls()["http"]}  # noqa: SLF001
    except Exception:  # noqa: BLE001
        out["mcp_tools"], out["mcptools"] = 0, []
    from ...web import routes as _routes
    eps = []
    for r in _routes:
        path = getattr(r, "path", "")
        if path.startswith("/api/v3/") and not path.startswith(("/api/v3/ui/", "/api/v3/auth/")):
            for m in sorted(getattr(r, "methods", None) or ["GET"]):
                if m != "HEAD":
                    eps.append([m, path, (getattr(r, "endpoint", None).__doc__ or "").strip().split("\n")[0][:90] if getattr(r, "endpoint", None) else ""])
    out["endpoints"] = eps
    out["db"] = {"engine": "SQLite (WAL)", "size": DB_PATH.stat().st_size if DB_PATH.exists() else 0}
    try:
        import shutil
        du = shutil.disk_usage(DB_PATH.parent)
        out["disk_free"] = round(du.free * 100 / du.total)
    except Exception:  # noqa: BLE001
        out["disk_free"] = None
    return out


def _has_col(table: str, col: str) -> bool:
    return any(r["name"] == col for r in db.q(f"PRAGMA table_info({table})"))


def _ts(s) -> int | None:
    if not s:
        return None
    from datetime import datetime
    try:
        return int(datetime.fromisoformat(str(s).replace("Z", "+00:00")).timestamp() * 1000)
    except ValueError:
        return None
