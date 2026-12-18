"""آزمون نسخه‌ی ۳.۸: به‌روزرسانی از نسخه‌ای به نسخه‌ی دیگر.

۱) نصب ۳.۷ (بی‌به‌روزرسان) با داده و مدل ← اجرای update نسخه‌ی تازه روی پوشه‌ی آن: کد عوض، داده دست‌نخورده، پشتیبان ساخته؛
۲) نخستین اجرای نسخه‌ی تازه روی داده‌ی قدیمی: پشتیبان پیش از مهاجرت، ثبت ارتقا و نسخه‌ی داده، مدل به حافظه‌ی مشترک؛
۳) نصب تازه در پوشه‌ی دیگر: مدل بی‌دانلود از حافظه‌ی مشترک؛
۴) به‌روزرسانی درجا از فایل zip نسخه‌ی بعد: فایل کهنه‌ی پوشه‌ی برنامه حذف، داده و .env دست‌نخورده، نصب بسته فقط با تغییر requirements.

اجرا: python tests/e2e_upgrade38.py [پوشه‌ی کار]
"""
from __future__ import annotations

import json
import os
import shutil
import sqlite3
import subprocess
import sys
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
_v = __import__("re").search(r'VERSION = "([^"]+)"', (ROOT / "studio" / "config.py").read_text(encoding="utf-8")).group(1)
CUR = _v  # نسخه‌ی همین کد
NEXT_V = ".".join(_v.split(".")[:2] + [str(int(_v.split(".")[2]) + 1)])  # نسخه‌ی فرضی بعدی
W = Path(sys.argv[1] if len(sys.argv) > 1 else "/tmp/cs-upgrade38").resolve()
if W.exists():
    shutil.rmtree(W)
W.mkdir(parents=True)
CACHE = W / "models-cache"
ENV = {**os.environ, "PYTHONUTF8": "1", "CATALOG_STUDIO_DATAPACK": "off", "CATALOG_STUDIO_MODELS_CACHE": str(CACHE), "CATALOG_STUDIO_PORT": "8797"}
ENV.pop("CATALOG_STUDIO_DATA", None)


def ok(cond, msg):
    print(("  ✔ " if cond else "  ✘ ") + msg)
    if not cond:
        raise SystemExit(1)


def run(args, cwd, env=None, check=True):
    r = subprocess.run([sys.executable, *args], cwd=cwd, env={**ENV, **(env or {})}, capture_output=True, text=True, encoding="utf-8")
    if check and r.returncode:
        print(r.stdout[-2000:], r.stderr[-3000:])
        raise SystemExit(f"فرمان ناموفق: {args}")
    return r


def boot(install: Path) -> None:
    """یک بار اجرای برنامه (همان آماده‌سازی و مهاجرت‌های اجرای عادی) با داده‌ی همان نصب."""
    run(["-c", "import time; from studio.api import create_app; create_app(); time.sleep(2)"], cwd=install, env={"CATALOG_STUDIO_DATA": str(install / "data")})


def q(install: Path, sql: str):
    c = sqlite3.connect(install / "data" / "studio.db")
    try:
        return c.execute(sql).fetchall()
    finally:
        c.close()


def version_of(install: Path) -> str:
    import re
    return re.search(r'VERSION = "([^"]+)"', (install / "studio" / "config.py").read_text(encoding="utf-8")).group(1)


def export_tree(dst: Path) -> None:
    """درخت فعلی کد (همان چیزی که در بسته‌ی نسخه‌ی تازه است)."""
    files = subprocess.run(["git", "ls-files", "-co", "--exclude-standard"], cwd=ROOT, capture_output=True, text=True).stdout.split("\n")
    for f in files:
        if not f or not (ROOT / f).is_file():
            continue
        (dst / f).parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(ROOT / f, dst / f)


print("۱) نصب ۳.۷ با داده و مدل")
OLD = W / "old-install"
r = subprocess.run(["git", "worktree", "add", "-f", "--detach", str(OLD), "beeae71"], cwd=ROOT, capture_output=True, text=True)
if r.returncode:
    subprocess.run(["git", "fetch", "-q", "origin", "v3.7"], cwd=ROOT)
    subprocess.run(["git", "worktree", "add", "-f", "--detach", str(OLD), "FETCH_HEAD"], cwd=ROOT, check=True, capture_output=True)
try:
    ok(version_of(OLD) == "3.7.0", "نصب قدیمی نسخه‌ی ۳.۷.۰ است")
    boot(OLD)
    run(["-c", "from studio import db; db.init(); db.ex(\"INSERT INTO ref_brands(name, slug, aliases, active, created_at, updated_at) VALUES('برند آزمایشی', 'test-brand', '[]', 1, 'x', 'x')\")"],
        cwd=OLD, env={"CATALOG_STUDIO_DATA": str(OLD / "data")})
    (OLD / "data" / "models").mkdir(parents=True, exist_ok=True)
    (OLD / "data" / "models" / "isnet-general-use.onnx").write_bytes(os.urandom(1_200_000))
    (OLD / ".env").write_text("CATALOG_STUDIO_MODE=local\n")
    n_svc = q(OLD, "SELECT COUNT(*) FROM c3_records WHERE deleted=0")[0][0]
    ok(n_svc > 0 and q(OLD, "SELECT COUNT(*) FROM ref_brands WHERE slug='test-brand'")[0][0] == 1, f"داده‌ی نصب قدیمی ({n_svc} رکورد خدمت و پکیج، یک برند)")

    print("۲) به‌روزرسانی نصب قدیمی با بسته‌ی تازه (update.bat نسخه‌ی تازه + پوشه‌ی نصب قدیمی)")
    NEW = W / "new-package"
    NEW.mkdir()
    export_tree(NEW)
    r = run(["-m", "studio", "update", str(OLD), "--no-install"], cwd=NEW)
    print("   " + r.stdout.strip().replace("\n", "\n   "))
    ok(version_of(OLD) == version_of(NEW) == CUR, f"کد نصب قدیمی به {CUR} رسید")
    ok((OLD / "studio" / "upgrade.py").exists() and (OLD / "update.bat").exists(), "به‌روزرسان و update.bat در نصب")
    ok(list((OLD / "data" / "backups").glob("studio-auto-*.zip")), "پیش از جایگزینی کد، پشتیبان ساخته شد")
    ok((OLD / ".env").read_text() == "CATALOG_STUDIO_MODE=local\n", ".env دست نخورد")

    print("۳) نخستین اجرای نسخه‌ی تازه روی داده‌ی قدیمی")
    nb = len(list((OLD / "data" / "backups").glob("*.zip")))
    boot(OLD)
    ups = q(OLD, "SELECT from_version, to_version, backup, migrations FROM upgrades ORDER BY id")
    ok(ups and ups[-1][1] == CUR and ups[-1][2], f"ارتقا ثبت شد ({ups[-1][0] or 'پیش از ۳.۸'} ← {ups[-1][1]}، پشتیبان {ups[-1][2]})")
    ok(len(list((OLD / "data" / "backups").glob("*.zip"))) == nb + 1, "پشتیبان پیش از مهاجرت ساخته شد")
    ok((OLD / "data" / "VERSION").read_text().strip() == CUR, "نسخه‌ی داده ثبت شد")
    ok(q(OLD, "SELECT COUNT(*) FROM ref_brands WHERE slug='test-brand'")[0][0] == 1 and q(OLD, "SELECT COUNT(*) FROM c3_records WHERE deleted=0")[0][0] == n_svc,
       "داده‌ی کاربر سالم ماند")
    ok((CACHE / "isnet-general-use.onnx").exists(), "مدل به حافظه‌ی مشترک رفت")
    nb2 = len(list((OLD / "data" / "backups").glob("*.zip")))
    boot(OLD)
    ok(len(list((OLD / "data" / "backups").glob("*.zip"))) == nb2 and len(q(OLD, "SELECT * FROM upgrades")) == len(ups), "اجرای دوباره‌ی همان نسخه: نه پشتیبان تازه، نه ثبت ارتقا")
    st = run(["-m", "studio", "upgrade-status"], cwd=OLD, env={"CATALOG_STUDIO_DATA": str(OLD / "data")}).stdout
    ok("مهاجرت معوق: ندارد" in st and CUR in st, "upgrade-status: بدون مهاجرت معوق")

    print("۴) نصب تازه در پوشه‌ی دیگر: مدل بی‌دانلود")
    boot(NEW)
    m = NEW / "data" / "models" / "isnet-general-use.onnx"
    ok(m.exists() and m.stat().st_size == (CACHE / "isnet-general-use.onnx").stat().st_size, "مدل از حافظه‌ی مشترک آمد (بی‌دانلود)")
    ok(q(NEW, "SELECT COUNT(*) FROM upgrades")[0][0] == 1, "نصب تازه یک ردیف «نصب» دارد")

    print("۵) به‌روزرسانی درجا از zip نسخه‌ی بعد")
    NEXT = W / "next"
    NEXT.mkdir()
    export_tree(NEXT)
    cfg = NEXT / "studio" / "config.py"
    cfg.write_text(cfg.read_text(encoding="utf-8").replace(f'VERSION = "{CUR}"', f'VERSION = "{NEXT_V}"'), encoding="utf-8")
    stale = OLD / "studio" / "modules" / "zz_removed" / "__init__.py"
    stale.parent.mkdir(parents=True, exist_ok=True)
    stale.write_text("raise RuntimeError('ماژول حذف‌شده نباید بار شود')\n")
    zp = W / f"catalog-studio-v{NEXT_V}.zip"
    with zipfile.ZipFile(zp, "w") as z:
        for f in NEXT.rglob("*"):
            if f.is_file():
                z.write(f, f"catalog-studio-v{NEXT_V}/" + f.relative_to(NEXT).as_posix())
    (OLD / ".venv").mkdir(exist_ok=True)
    r = run(["-m", "studio", "update", str(zp), "--no-install"], cwd=OLD)
    ok(version_of(OLD) == NEXT_V, f"نسخه‌ی {NEXT_V} نصب شد")
    ok(not stale.exists(), "فایل کهنه‌ای که در نسخه‌ی تازه نیست حذف شد")
    ok(q(OLD, "SELECT COUNT(*) FROM ref_brands WHERE slug='test-brand'")[0][0] == 1, "داده دست نخورد")
    boot(OLD)
    ups = q(OLD, "SELECT from_version, to_version FROM upgrades ORDER BY id")
    ok(ups[-1] == (CUR, NEXT_V), f"ارتقای {CUR} ← {NEXT_V} ثبت شد")
    sys.path.insert(0, str(ROOT))
    from studio import upgrade
    ok(upgrade.req_sha(OLD) == upgrade.req_sha(ROOT) and upgrade.vtuple("3.10.0") > upgrade.vtuple("3.9.2"), "اثر انگشت بسته‌ها و مقایسه‌ی نسخه")
    print("همه‌ی آزمون‌ها موفق بود ✅")
finally:
    subprocess.run(["git", "worktree", "remove", "--force", str(OLD)], cwd=ROOT, capture_output=True)
