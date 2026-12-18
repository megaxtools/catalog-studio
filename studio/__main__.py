"""اجرای استودیو: python -m studio"""
from __future__ import annotations

import json
import os
import socket
import sys
import threading
import time
import urllib.request
import webbrowser

if sys.platform == "win32":
    try:
        sys.stdout.reconfigure(encoding="utf-8")  # type: ignore[attr-defined]
    except Exception:  # noqa: BLE001
        pass


def _probe(host: str, port: int, timeout: float = 1.5) -> dict | None:
    """اگر استودیو روی این پورت در حال اجراست، پاسخ health را برمی‌گرداند."""
    try:
        with urllib.request.urlopen(f"http://{host}:{port}/api/health", timeout=timeout) as r:
            j = json.loads(r.read().decode("utf-8"))
            return j if j.get("app") == "mega-catalog-studio" else None
    except Exception:  # noqa: BLE001
        return None


def _port_free(host: str, port: int) -> bool:
    s = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
    try:
        s.bind((host, port))
        return True
    except OSError:
        return False
    finally:
        s.close()


def _open_when_ready(url: str, host: str, port: int):
    """مرورگر فقط وقتی باز می‌شود که استودیو واقعاً آماده‌ی پاسخ است."""
    for _ in range(240):
        if _probe(host, port, 1.0):
            webbrowser.open(url)
            return
        time.sleep(0.5)
    print("  استودیو هنوز آماده نشده است؛ چند لحظه بعد نشانی بالا را در مرورگر باز کنید.")


def _cli(argv: list[str]) -> bool:
    """فرمان‌های مدیریتی: passwd <نام کاربری>، check، version، backup، update <zip>، upgrade-status، datapack status|apply|build."""
    if not argv or argv[0].startswith("-"):
        return False
    cmd = argv[0]
    from . import config
    if cmd == "version":
        print(config.VERSION)
        return True
    if cmd == "check":
        print(f"  mode={config.MODE} host={config.HOST} port={config.PORT} data={config.DATA_DIR}")
        warn = []
        if config.SERVER:
            if not config.PUBLIC_URL:
                warn.append("CATALOG_STUDIO_PUBLIC_URL تعیین نشده (برای کوکی امن و بررسی Origin لازم است).")
            if not os.environ.get("CATALOG_STUDIO_ALLOWED_HOSTS") and not config.PUBLIC_URL:
                warn.append("میزبان‌های مجاز تعیین نشده‌اند (CATALOG_STUDIO_ALLOWED_HOSTS).")
            if config.RATE_LIMIT_PER_MIN <= 0:
                warn.append("محدودیت نرخ خاموش است.")
        for w in warn:
            print("  هشدار: " + w)
        print("  پیکربندی بررسی شد." if not warn else "")
        return True
    if cmd == "backup":
        from . import backup, db
        db.init()
        r = backup.create(note=" ".join(argv[1:]) or "پشتیبان از خط فرمان")
        print(f"  پشتیبان ساخته شد: {r['path']}")
        return True
    if cmd == "update":
        from . import upgrade
        if len(argv) < 2:
            print("  نحوه‌ی استفاده: python -m studio update <فایل zip یا پوشه‌ی نسخه‌ی تازه> [--no-install]")
            sys.exit(2)
        try:
            upgrade.update(argv[1], install="--no-install" not in argv)
        except Exception as exc:  # noqa: BLE001
            print(f"  به‌روزرسانی انجام نشد: {exc}")
            sys.exit(1)
        return True
    if cmd in ("upgrade-status", "migrate-status"):
        import json as _json

        from .api import create_app
        os.environ.setdefault("CATALOG_STUDIO_DATAPACK", "off")
        create_app()
        from . import upgrade
        st = upgrade.status()
        print(f"  برنامه {st['app_version']}، داده {st['data_version']}، پوشه‌ی داده {st['data_dir']}")
        for u in st["upgrades"][:5]:
            print(f"  ارتقا {u['from_version'] or '—'} ← {u['to_version']} در {u['at']}؛ پشتیبان {u['backup'] or '—'}؛ {len(u['migrations'])} مهاجرت")
        pend = [f"{m['id']}:{','.join(map(str, m['pending']))}" for m in st["modules"] if m["pending"]]
        print("  مهاجرت معوق: " + ("، ".join(pend) if pend else "ندارد"))
        print("  مدل‌ها: " + "، ".join(f"{m['name']}={'دارد' if m['installed'] else 'ندارد'}{' (حافظه‌ی مشترک)' if m.get('cached') else ''}" for m in st["models"]))
        print(f"  بسته‌ها: {'به‌روز' if st['requirements']['up_to_date'] else 'نیاز به نصب یا نامعلوم'}")
        if "--json" in argv:
            print(_json.dumps(st, ensure_ascii=False, indent=1, default=str))
        return True
    if cmd == "datapack":
        import json as _json
        sub = argv[1] if len(argv) > 1 else "status"
        if sub == "build":
            from .modules.datapack import build
            print(_json.dumps(build.build(), ensure_ascii=False, indent=1))
            return True
        os.environ.setdefault("CATALOG_STUDIO_DATAPACK", "off")  # اعمال صریح؛ کاشت خودکار نصب تازه کنار گذاشته می‌شود
        from .api import create_app
        create_app()  # همان آماده‌سازی اجرای عادی (اسکیماها، الگوها، ماژول‌ها)
        from .modules.datapack import service as dp
        if sub == "apply":
            parts = [p for p in argv[2:] if not p.startswith("-")] or None
            print("  پشتیبان ساخته می‌شود و داده‌ی دسته‌ها، برندها، خدمات، پکیج‌ها و محصولات با بسته جایگزین می‌شود…")
            print(_json.dumps(dp.apply(parts, actor="cli"), ensure_ascii=False, indent=1, default=str))
        else:
            print(_json.dumps(dp.status(), ensure_ascii=False, indent=1, default=str))
        return True
    if cmd == "passwd":
        import getpass
        from . import db, modules
        db.init()
        modules.load_all()
        from .modules.ui3 import service as ui
        un = argv[1] if len(argv) > 1 else "admin"
        u = next((x for x in ui.users() if x["un"] == un), None)
        if not u:
            print(f"  کاربر «{un}» پیدا نشد.")
            sys.exit(1)
        pw = os.environ.get("CATALOG_STUDIO_NEW_PASSWORD") or getpass.getpass(f"  رمز تازه‌ی {un}: ")
        ui.set_password(u["id"], pw, {"id": u["id"], "name": "خط فرمان"})
        ui.logout_all(u["id"])
        print("  رمز تعیین شد و نشست‌های قبلی بسته شد.")
        return True
    return False


def main():
    if _cli(sys.argv[1:]):
        return
    from .config import APP_NAME_EN, HOST, MODE, PORT, SERVER, VERSION

    no_browser = os.environ.get("CATALOG_STUDIO_NO_BROWSER") == "1" or "--no-browser" in sys.argv or MODE in ("dev", "server")
    port = PORT
    if MODE == "dev":
        import uvicorn
        print(f"\n  {APP_NAME_EN} v{VERSION} — حالت توسعه (بارگذاری دوباره‌ی خودکار)\n  http://{HOST}:{port}\n")
        uvicorn.run("studio.api:create_app", factory=True, host=HOST, port=port, reload=True,
                    reload_dirs=[os.path.dirname(os.path.abspath(__file__))], log_level="info")
        return
    if SERVER:
        import uvicorn

        from .api import create_app
        print(f"\n  {APP_NAME_EN} v{VERSION} — حالت سرور\n  گوش به {HOST}:{port} (پشت پراکسی معکوس HTTPS قرار دهید)\n")
        uvicorn.run(create_app(), host=HOST, port=port, log_level=os.environ.get("CATALOG_STUDIO_LOG_LEVEL", "info"), proxy_headers=True,
                    forwarded_allow_ips=os.environ.get("CATALOG_STUDIO_FORWARDED_ALLOW_IPS", "127.0.0.1"), server_header=False,
                    timeout_keep_alive=30)
        return
    running = _probe(HOST, port)
    from .config import install_id
    if running and running.get("inst") != install_id():
        running = None  # استودیوی دیگری (مثلاً نسخه‌ی قدیمی در پوشه‌ی دیگر) روی این پورت است؛ پورت بعدی
    if running:
        url = f"http://{HOST}:{port}"
        print(f"\n  استودیو از قبل در حال اجراست (نسخه‌ی {running.get('version')}): {url}\n  همان پنجره‌ی قبلی را استفاده کنید؛ این پنجره بسته می‌شود.\n")
        if not no_browser:
            webbrowser.open(url)
        time.sleep(3)
        return
    if not _port_free(HOST, port):
        for p in range(PORT + 1, PORT + 20):
            if (_probe(HOST, p, 0.5) or {}).get("inst") == install_id():
                url = f"http://{HOST}:{p}"
                print(f"\n  همین استودیو از قبل روی پورت {p} در حال اجراست: {url}\n")
                if not no_browser:
                    webbrowser.open(url)
                time.sleep(3)
                return
            if _port_free(HOST, p):
                print(f"  پورت {port} در اختیار برنامه‌ی دیگری است؛ استودیو روی پورت {p} اجرا می‌شود.")
                port = p
                os.environ["CATALOG_STUDIO_PORT"] = str(p)
                from . import config
                config.PORT = p
                break

    import uvicorn

    from .api import create_app
    from .images import warmup

    if sys.platform == "win32":
        import asyncio
        # Playwright در ویندوز به Proactor نیاز دارد
        asyncio.set_event_loop_policy(asyncio.WindowsProactorEventLoopPolicy())
    url = f"http://{HOST}:{port}"
    print(f"\n  {APP_NAME_EN} v{VERSION}\n  {url}\n  در حال آماده‌سازی… مرورگر به‌محض آماده شدن باز می‌شود.\n  برای بستن، این پنجره را ببندید یا Ctrl+C بزنید.\n")
    app = create_app()
    if not no_browser:
        threading.Thread(target=_open_when_ready, args=(url, HOST, port), daemon=True).start()
    threading.Thread(target=lambda: (time.sleep(6), warmup()), daemon=True).start()
    uvicorn.run(app, host=HOST, port=port, log_level="warning", timeout_keep_alive=30)


if __name__ == "__main__":
    main()
