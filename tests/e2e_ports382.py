"""آزمون نسخه‌ی ۳.۸.۲: اجرای دو استودیو کنار هم.

پورت پیش‌فرض یکپارچه‌ی همه‌ی حالت‌ها ‏8865 (نسخه‌های قدیمی 8765)؛ دو نصب جدا (دو پوشه‌ی داده) روی یک رایانه هر دو بالا می‌آیند (دومی پورت بعدی)،
اجرای دوباره‌ی همان نصب به همان استودیو می‌رسد، و به‌روزرسان فقط باز بودن همان نصب را مانع می‌داند.

اجرا: python tests/e2e_ports382.py [پوشه‌ی کار]
"""
from __future__ import annotations

import os
import re
import shutil
import subprocess
import sys
import time
from pathlib import Path

import requests

ROOT = Path(__file__).resolve().parent.parent
W = Path(sys.argv[1] if len(sys.argv) > 1 else "/tmp/cs-ports382").resolve()
if W.exists():
    shutil.rmtree(W)
W.mkdir(parents=True)
BASE = {**os.environ, "PYTHONUTF8": "1", "CATALOG_STUDIO_DATAPACK": "off", "CATALOG_STUDIO_NO_BROWSER": "1"}
for k in ("CATALOG_STUDIO_PORT", "CATALOG_STUDIO_DATA", "CATALOG_STUDIO_MODE"):
    BASE.pop(k, None)
procs: list[subprocess.Popen] = []


def ok(cond, msg):
    print(("  ✔ " if cond else "  ✘ ") + msg)
    if not cond:
        raise SystemExit(1)


def py(code: str, **env) -> str:
    return subprocess.run([sys.executable, "-c", code], cwd=ROOT, env={**BASE, **env}, capture_output=True, text=True, encoding="utf-8").stdout.strip()


def start(name: str, **env) -> tuple[subprocess.Popen, Path]:
    log = W / f"{name}.log"
    p = subprocess.Popen([sys.executable, "-m", "studio", "--no-browser"], cwd=ROOT, env={**BASE, **env},
                         stdout=open(log, "w"), stderr=subprocess.STDOUT)
    procs.append(p)
    (W / f"{name}.pid").write_text(str(p.pid))
    return p, log


def url_of(log: Path, timeout=60) -> str | None:
    end = time.time() + timeout
    while time.time() < end:
        m = re.search(r"http://127\.0\.0\.1:(\d+)", log.read_text(encoding="utf-8", errors="ignore"))
        if m:
            u = f"http://127.0.0.1:{m.group(1)}"
            try:
                if requests.get(u + "/api/health", timeout=1).ok:
                    return u
            except Exception:
                pass
        time.sleep(0.5)
    return None


try:
    print("— پورت پیش‌فرض")
    ok(py("from studio import config; print(config.PORT)") == "8865", "local: 8865")
    ok(py("from studio import config; print(config.PORT)", CATALOG_STUDIO_MODE="dev") == "8865", "dev: 8865")
    ok(py("from studio import config; print(config.PORT)", CATALOG_STUDIO_MODE="server") == "8865", "server: 8865")
    ok(py("from studio import config; print(config.PORT)", CATALOG_STUDIO_PORT="8901") == "8901", "CATALOG_STUDIO_PORT همچنان اولویت دارد")
    ok(py("from studio.mcp_core import StudioAPI; print(StudioAPI().base)") == "http://127.0.0.1:8865", "کلاینت MCP پیش‌فرض: 8865")
    dep = {f: (ROOT / f).read_text(encoding="utf-8") for f in ("Dockerfile", "docker-compose.yml", "deploy/caddy/Caddyfile", "deploy/nginx/catalog-studio.conf", ".env.example")}
    ok(all("8865" in t and "8765" not in t for t in dep.values()), "Docker، Compose، Caddy، Nginx و .env.example همه روی 8865")

    print("— «نسخه‌ی قدیمی» روی 8765 و تازه روی 8865، هم‌زمان")
    A, B, C = W / "old-data", W / "new-data", W / "other-data"
    pa, la = start("old", CATALOG_STUDIO_DATA=str(A), CATALOG_STUDIO_PORT="8765")
    ua = url_of(la)
    pb, lb = start("new", CATALOG_STUDIO_DATA=str(B))
    ub = url_of(lb)
    ok(ua == "http://127.0.0.1:8765" and ub == "http://127.0.0.1:8865", f"هر دو بالا آمدند: {ua} و {ub}")
    ha, hb = requests.get(ua + "/api/health").json(), requests.get(ub + "/api/health").json()
    ok(ha["inst"] != hb["inst"], "هر نصب شناسه‌ی خودش را دارد")

    print("— نصب سوم با پورت گرفته‌شده و اجرای دوباره‌ی همان نصب")
    pc, lc = start("other", CATALOG_STUDIO_DATA=str(C))
    uc = url_of(lc)
    ok(uc == "http://127.0.0.1:8866", f"نصب دیگر روی پورت گرفته‌شده بسته نشد و پورت بعدی را گرفت ({uc})")
    pd, ld = start("again", CATALOG_STUDIO_DATA=str(B))
    pd.wait(30)
    txt = ld.read_text(encoding="utf-8", errors="ignore")
    ok(pd.returncode == 0 and "از قبل در حال اجراست" in txt and ":8865" in txt, "اجرای دوباره‌ی همان نصب، همان استودیو را باز می‌کند")
    pe, le = start("again2", CATALOG_STUDIO_DATA=str(C))
    pe.wait(30)
    txt = le.read_text(encoding="utf-8", errors="ignore")
    ok(pe.returncode == 0 and "از قبل" in txt and ":8866" in txt, "نصب روی پورت بعدی هم دوباره پیدا می‌شود")

    print("— به‌روزرسان فقط همان نصب را مانع می‌داند")
    chk = "from studio import upgrade; print(upgrade._running())"
    ok(py(chk, CATALOG_STUDIO_DATA=str(B)) == "True", "نصب تازه باز است ← به‌روزرسانی آن رد می‌شود")
    ok(py(chk, CATALOG_STUDIO_DATA=str(A)) == "True", "نصب قدیمی (8765) هم شناخته می‌شود")
    ok(py(chk, CATALOG_STUDIO_DATA=str(W / "closed-data")) == "False", "نصبی که بسته است: باز بودن نصب‌های دیگر مانع نیست")
    print("همه‌ی آزمون‌ها موفق بود ✅")
finally:
    for p in procs:
        if p.poll() is None:
            p.terminate()
            try:
                p.wait(15)
            except Exception:
                p.kill()
