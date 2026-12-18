"""به‌روزرسانی از نسخه‌ای به نسخه‌ی دیگر (نسخه‌ی ۳.۸) — یکسان برای ویندوز و اجرای محلی، سرور (systemd) و Docker.

قاعده:
1. **داده جدا از برنامه است.** همه‌چیزِ کاربر در پوشه‌ی داده است (`data/` یا `CATALOG_STUDIO_DATA`): پایگاه داده، تصاویر، انتشارها، پشتیبان‌ها و
   مدل‌ها. به‌روزرسانی فقط کد را عوض می‌کند و به پوشه‌ی داده، `.venv` و `.env` دست نمی‌زند.
2. **مدل‌ها دوباره دانلود نمی‌شوند.** یک نسخه از هر مدل در حافظه‌ی مشترک بیرون از برنامه (`config.MODELS_CACHE`) نگه داشته می‌شود و هر نصب یا
   نسخه‌ی تازه آن را بی‌دانلود برمی‌دارد (`images.sync_cache`).
3. **بسته‌ها فقط وقتی لازم است.** اثر انگشت `requirements.txt` و `constraints.txt` در `.venv/.req-sha` ثبت است؛ اگر عوض نشده باشد pip اجرا نمی‌شود.
4. **مهاجرت خودکار و امن.** نسخه‌ی داده در `data/VERSION` است. نخستین اجرای نسخه‌ی تازه پیش از هر مهاجرت یک پشتیبان کامل می‌سازد، سپس مهاجرت‌های
   هسته و ماژول‌ها (فقط افزایشی) اجرا می‌شوند و نتیجه (از، به، پشتیبان، مهاجرت‌های اجراشده) در جدول `upgrades` ثبت می‌شود.

فرمان‌ها: `python -m studio update <فایل zip یا پوشه‌ی نسخه‌ی تازه>`، `python -m studio upgrade-status`.
پوشه‌ی‌های `update.bat` و `update.sh` همین را صدا می‌زنند.
"""
from __future__ import annotations

import hashlib
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
import zipfile
from pathlib import Path

from .config import DATA_DIR, DB_PATH, ROOT_DIR, VERSION

STAMP = DATA_DIR / "VERSION"
PRESERVE = {"data", ".venv", "venv", ".env", ".git", "node_modules", "output"}  # در ریشه‌ی نصب دست نمی‌خورند
MANAGED = ["studio", "docs", "deploy", "prototype", "tests"]  # پوشه‌هایی که کاملاً با نسخه‌ی تازه یکی می‌شوند (فایل حذف‌شده هم حذف می‌شود)
_STATE: dict = {}


def vtuple(v: str) -> tuple:
    return tuple(int(x) for x in re.findall(r"\d+", v or "")[:3]) or (0,)


def data_version() -> str | None:
    try:
        return STAMP.read_text(encoding="utf-8").strip() or None
    except OSError:
        return None


# ---------------------------------------------------------------------------
# هنگام شروع (create_app)
# ---------------------------------------------------------------------------

def before_init() -> dict | None:
    """پیش از مهاجرت‌ها: اگر داده از نسخه‌ی دیگری است، پشتیبان کامل. نصب تازه (بی‌پایگاه داده) کاری ندارد."""
    from . import db
    _STATE.clear()
    _STATE["started"] = db.now()
    if not DB_PATH.exists() or DB_PATH.stat().st_size == 0:
        _STATE["fresh"] = True
        return None
    old = data_version()
    if old == VERSION:
        return None
    from . import backup
    try:
        b = backup.create(note=f"پیش از ارتقا از {old or 'نسخه‌ی پیش از ۳.۸'} به {VERSION}", auto=True)
    except Exception as exc:  # noqa: BLE001 — اگر پشتیبان نشد، ادامه نمی‌دهیم تا داده بی‌پشتیبان مهاجرت نکند
        raise RuntimeError(f"پشتیبان پیش از ارتقا ساخته نشد؛ مهاجرت انجام نشد: {exc}") from exc
    _STATE.update({"from": old, "backup": b.get("name"), "downgrade": bool(old) and vtuple(old) > vtuple(VERSION)})
    if _STATE["downgrade"]:
        print(f"  هشدار: داده از نسخه‌ی تازه‌تر {old} است و برنامه {VERSION}. پشتیبان {b.get('name')} ساخته شد؛ "
              "اگر خطا دیدید، همان نسخه‌ی تازه‌تر را نصب کنید.", file=sys.stderr)
    return dict(_STATE)


def after_init() -> dict | None:
    """پس از مهاجرت‌ها: ثبت ارتقا و نسخه‌ی داده."""
    from . import db
    db.ex("""CREATE TABLE IF NOT EXISTS upgrades (
        id INTEGER PRIMARY KEY AUTOINCREMENT, from_version TEXT, to_version TEXT NOT NULL, backup TEXT DEFAULT '',
        migrations TEXT NOT NULL DEFAULT '[]', at TEXT NOT NULL)""")
    rec = None
    if "from" in _STATE or _STATE.get("fresh"):
        migs = [f"{r['module']}:{r['version']}" for r in db.q("SELECT module, version FROM schema_migrations WHERE applied_at>=? ORDER BY applied_at",
                                                               [_STATE.get("started", "")])]
        if not _STATE.get("fresh") or not db.val("SELECT COUNT(*) FROM upgrades"):
            db.ex("INSERT INTO upgrades(from_version, to_version, backup, migrations, at) VALUES(?,?,?,?,?)",
                  [_STATE.get("from") or ("" if _STATE.get("fresh") else None), VERSION, _STATE.get("backup") or "", json.dumps(migs), db.now()])
            rec = {"from": _STATE.get("from"), "to": VERSION, "backup": _STATE.get("backup"), "migrations": migs, "fresh": bool(_STATE.get("fresh"))}
            if not _STATE.get("fresh"):
                db.log("system", None, f"ارتقای داده از {_STATE.get('from') or 'نسخه‌ی پیشین'} به {VERSION}: {len(migs)} مهاجرت؛ پشتیبان {_STATE.get('backup')}.",
                       level="success")
    try:
        STAMP.write_text(VERSION, encoding="utf-8")
    except OSError:
        pass
    return rec


def status() -> dict:
    from . import db, images, modules
    rows = db.q("SELECT * FROM upgrades ORDER BY id DESC LIMIT 20") if db.q1("SELECT name FROM sqlite_master WHERE name='upgrades'") else []
    for r in rows:
        r["migrations"] = json.loads(r.get("migrations") or "[]")
    applied: dict = {}
    for r in db.q("SELECT module, version FROM schema_migrations"):
        applied.setdefault(r["module"], set()).add(r["version"])
    mods = []
    for mid, m in modules.REGISTRY.items():
        want = [v for v, _ in (m.migrations or [])]
        mods.append({"id": mid, "name": m.name, "version": m.version, "migrations": len(want),
                     "pending": [v for v in want if v not in applied.get(mid, set())]})
    return {"app_version": VERSION, "data_version": data_version(), "data_dir": str(DATA_DIR), "upgrades": rows, "modules": mods,
            "models": images.model_status(), "models_cache": str(images.MODELS_CACHE), "requirements": req_state()}


# ---------------------------------------------------------------------------
# بسته‌ها
# ---------------------------------------------------------------------------

def req_sha(root: Path = ROOT_DIR) -> str:
    h = hashlib.sha256()
    for n in ("requirements.txt", "constraints.txt"):
        f = root / n
        if f.exists():
            h.update(f.read_bytes())
    return h.hexdigest()[:16]


def _venv_python(root: Path = ROOT_DIR) -> Path | None:
    for p in (root / ".venv" / "Scripts" / "python.exe", root / ".venv" / "bin" / "python"):
        if p.exists():
            return p
    return None


def req_state(root: Path = ROOT_DIR) -> dict:
    vp = _venv_python(root)
    mark = (vp.parent.parent / ".req-sha") if vp else None
    cur = mark.read_text().strip() if mark and mark.exists() else None
    return {"venv": str(vp) if vp else None, "installed": cur, "wanted": req_sha(root), "up_to_date": bool(cur) and cur == req_sha(root)}


def install_requirements(root: Path = ROOT_DIR, force: bool = False, log=print) -> bool:
    """فقط اگر requirements یا constraints عوض شده باشد pip اجرا می‌شود (بی‌دانلود دوباره‌ی بسته‌های بی‌تغییر)."""
    vp = _venv_python(root) or Path(sys.executable)
    st = req_state(root)
    if st["up_to_date"] and not force:
        log("  بسته‌ها تغییری نکرده‌اند؛ نصب لازم نیست.")
        return False
    cmd = [str(vp), "-m", "pip", "install", "-r", str(root / "requirements.txt")]
    if (root / "constraints.txt").exists():
        cmd += ["-c", str(root / "constraints.txt")]
    log("  نصب بسته‌های تغییرکرده…")
    subprocess.run(cmd, check=True)
    if _venv_python(root):
        (_venv_python(root).parent.parent / ".req-sha").write_text(req_sha(root))
    return True


# ---------------------------------------------------------------------------
# به‌روزرسانی درجا از بسته‌ی نسخه‌ی تازه
# ---------------------------------------------------------------------------

def _new_root(src: Path, tmp: Path) -> Path:
    if src.is_dir():
        base = src
    else:
        with zipfile.ZipFile(src) as z:
            for n in z.namelist():
                if n.startswith("/") or ".." in Path(n).parts:
                    raise ValueError(f"مسیر ناامن در بسته: {n}")
            z.extractall(tmp)
        base = tmp
    hits = [p.parent.parent for p in base.rglob("studio/config.py") if "site-packages" not in p.parts]
    if not hits:
        raise ValueError("این بسته استودیوی کاتالوگ مگا نیست (studio/config.py پیدا نشد).")
    return sorted(hits, key=lambda p: len(p.parts))[0]


def _version_in(root: Path) -> str:
    m = re.search(r'^VERSION\s*=\s*"([^"]+)"', (root / "studio" / "config.py").read_text(encoding="utf-8"), re.M)
    return m.group(1) if m else "?"


def _running(target: Path | None = None) -> bool:
    """آیا استودیوی همین نصب (نه هر استودیویی روی رایانه) در حال اجراست؟
    پورت پیش‌فرض (8865…) و پورت نسخه‌های قدیمی (8765…) را می‌گردد و شناسه‌ی نصب (inst در /api/health) را می‌سنجد؛
    نسخه‌های پیش از ۳.۸.۲ شناسه ندارند و با هم‌نسخه بودن شناخته می‌شوند. این‌طور نسخه‌ی قدیمی و تازه کنار هم اجرا می‌شوند
    و به‌روزرسانی یکی، به خاطر باز بودن دیگری، رد نمی‌شود."""
    import json as _json
    import socket
    import urllib.request

    from .config import DATA_DIR, DEFAULT_PORT, LEGACY_PORT, install_id
    target = (target or ROOT_DIR).resolve()
    data = DATA_DIR if target == ROOT_DIR.resolve() else target / "data"
    inst, ver = install_id(data), _version_in(target)
    ports = []
    if os.environ.get("CATALOG_STUDIO_PORT", "").isdigit():
        ports.append(int(os.environ["CATALOG_STUDIO_PORT"]))
    ports += [p for base in (DEFAULT_PORT, LEGACY_PORT) for p in range(base, base + 20)]
    for port in dict.fromkeys(ports):
        with socket.socket() as s:
            s.settimeout(0.3)
            if s.connect_ex(("127.0.0.1", port)) != 0:
                continue
        try:
            with urllib.request.urlopen(f"http://127.0.0.1:{port}/api/health", timeout=1.5) as r:
                h = _json.loads(r.read().decode("utf-8"))
        except Exception:  # noqa: BLE001
            continue
        if h.get("app") != "mega-catalog-studio":
            continue
        if h.get("inst") == inst or (not h.get("inst") and h.get("version") == ver):
            return True
    return False


def _backup_db(data: Path, note: str) -> Path | None:
    """پشتیبان کامل پایگاه داده‌ی یک نصب (هم‌قالب پشتیبان‌های استودیو) پیش از جایگزینی کد."""
    import datetime
    import sqlite3
    dbp = data / "studio.db"
    if not dbp.exists():
        return None
    bdir = data / "backups"
    bdir.mkdir(parents=True, exist_ok=True)
    from .backup import unique_name
    name = unique_name(bdir, "studio-auto-" + datetime.datetime.now().strftime("%Y%m%d-%H%M%S"))
    tmp = bdir / f"{name}.db"
    src, dst = sqlite3.connect(dbp), sqlite3.connect(tmp)
    with dst:
        src.backup(dst)
    src.close()
    dst.close()
    zp = bdir / f"{name}.zip"
    with zipfile.ZipFile(zp, "w", zipfile.ZIP_DEFLATED) as z:
        z.write(tmp, "studio.db")
        z.writestr("backup.json", json.dumps({"version": _version_in(data.parent) if (data.parent / "studio" / "config.py").exists() else "",
                                              "created_at": datetime.datetime.now().isoformat(timespec="seconds"), "note": note, "auto": True},
                                             ensure_ascii=False, indent=2))
    tmp.unlink(missing_ok=True)
    return zp


def _is_install(p: Path) -> bool:
    return p.is_dir() and (p / "studio" / "config.py").exists() and ((p / "data").exists() or (p / ".venv").exists() or (p / "run.bat").exists())


def update(src: str, install: bool = True, log=print, check_running: bool = True) -> dict:
    """دو حالت:
    - `src` = فایل zip یا پوشه‌ی نسخه‌ی تازه → همین نصب به آن نسخه می‌رود (از ۳.۸ به بعد، با update.bat همین نصب)؛
    - `src` = پوشه‌ی یک نصب قدیمی‌تر (مثلاً ۳.۷ که به‌روزرسان ندارد) → این بسته روی آن نصب نشانده می‌شود (update.bat نسخه‌ی تازه).
    در هر دو، پوشه‌ی داده، .venv و .env نصب مقصد دست نمی‌خورند و پیش از هر چیز پشتیبان کامل ساخته می‌شود."""
    srcp = Path(src).expanduser().resolve()
    if not srcp.exists():
        raise ValueError(f"فایل یا پوشه‌ی «{src}» پیدا نشد.")
    with tempfile.TemporaryDirectory(prefix="mcs-update-") as td:
        if _is_install(srcp) and srcp != ROOT_DIR.resolve():
            new, target = ROOT_DIR, srcp  # این بسته ← نصب قدیمی
        else:
            new, target = _new_root(srcp, Path(td)), ROOT_DIR
        if new.resolve() == target.resolve():
            raise ValueError("بسته‌ی تازه و نصب مقصد یکی‌اند.")
        if check_running and _running(target):
            raise ValueError("استودیوی این نصب در حال اجراست؛ اول پنجره‌ی آن را ببندید و دوباره به‌روزرسانی کنید.")
        new_v, old_v = _version_in(new), _version_in(target)
        log(f"  نصب {target}: نسخه‌ی فعلی {old_v}؛ نسخه‌ی تازه {new_v}.")
        if vtuple(new_v) < vtuple(old_v):
            log("  هشدار: نسخه‌ی تازه قدیمی‌تر از نسخه‌ی نصب‌شده است.")
        data = Path(os.environ["CATALOG_STUDIO_DATA"]).resolve() if target == ROOT_DIR and os.environ.get("CATALOG_STUDIO_DATA") else target / "data"
        bk = _backup_db(data, f"پیش از نصب نسخه‌ی {new_v}")
        if bk:
            log(f"  پشتیبان: {bk}")
        changed = removed = 0
        for d in MANAGED:  # پوشه‌های مدیریت‌شده: فایل‌های کهنه‌ای که در نسخه‌ی تازه نیستند حذف می‌شوند (ماژول حذف‌شده بار نشود)
            old_d, new_d = target / d, new / d
            if not new_d.exists() or not old_d.exists():
                continue
            keep = {q.relative_to(new_d) for q in new_d.rglob("*") if q.is_file()}
            for q in list(old_d.rglob("*")):
                if q.is_file() and "__pycache__" not in q.parts and q.relative_to(old_d) not in keep:
                    q.unlink()
                    removed += 1
        for q in new.rglob("*"):
            rel = q.relative_to(new)
            if not q.is_file() or rel.parts[0] in PRESERVE or "__pycache__" in rel.parts:
                continue
            dst = target / rel
            if dst.exists() and dst.read_bytes() == q.read_bytes():
                continue
            dst.parent.mkdir(parents=True, exist_ok=True)
            shutil.copy2(q, dst)
            changed += 1
        for pc in target.joinpath("studio").rglob("__pycache__"):
            shutil.rmtree(pc, ignore_errors=True)
        log(f"  {changed} فایل تازه یا تغییرکرده، {removed} فایل کهنه حذف شد.")
    installed = False
    if install:
        installed = install_requirements(target, log=log)
    log("  به‌روزرسانی تمام شد. استودیو را اجرا کنید؛ مهاجرت داده خودکار و پس از پشتیبان انجام می‌شود. مدل‌ها دوباره دانلود نمی‌شوند.")
    return {"target": str(target), "from": old_v, "to": new_v, "changed": changed, "removed": removed, "packages_installed": installed,
            "backup": str(bk) if bk else None}
