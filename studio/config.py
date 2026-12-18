"""مسیرها و تنظیمات پیش‌فرض استودیو."""
from __future__ import annotations

import os
from pathlib import Path

APP_NAME = "استودیو کاتالوگ مگا"
APP_NAME_EN = "Mega Catalog Studio"
VERSION = "3.8.2"

PKG_DIR = Path(__file__).resolve().parent
ROOT_DIR = PKG_DIR.parent
STATIC_DIR = PKG_DIR / "static"
DEFAULTS_DIR = PKG_DIR / "defaults"

DATA_DIR = Path(os.environ.get("CATALOG_STUDIO_DATA", ROOT_DIR / "data")).resolve()
DB_PATH = DATA_DIR / "studio.db"


def install_id(data_dir: Path | str | None = None) -> str:
    """شناسه‌ی کوتاه هر نصب (از مسیر پوشه‌ی داده): دو استودیوی جدا روی یک رایانه یکدیگر را «همین استودیو» نمی‌گیرند."""
    import hashlib
    return hashlib.sha1(str(Path(data_dir or DATA_DIR).resolve()).lower().encode("utf-8")).hexdigest()[:12]
MODELS_DIR = DATA_DIR / "models"
# حافظه‌ی مشترک مدل‌های حذف پس‌زمینه (۳.۸): بیرون از پوشه‌ی برنامه و داده، تا نصب یا نسخه‌ی تازه دوباره دانلود نکند.
# ویندوز: %LOCALAPPDATA%\MegaCatalogStudio\models؛ لینوکس و مک: ~/.cache/mega-catalog-studio/models؛ با CATALOG_STUDIO_MODELS_CACHE عوض می‌شود.
_LAD = os.environ.get("LOCALAPPDATA")
MODELS_CACHE = Path(os.environ.get("CATALOG_STUDIO_MODELS_CACHE") or
                    (Path(_LAD) / "MegaCatalogStudio" / "models" if _LAD else Path.home() / ".cache" / "mega-catalog-studio" / "models"))
SCREENSHOTS_DIR = DATA_DIR / "screenshots"
AI_IMAGES_DIR = DATA_DIR / "ai_images"
DEFAULT_OUTPUT_DIR = DATA_DIR / "output"
WORKBENCH_DIR = DATA_DIR / "workbench"     # فایل‌های محصولات تمیز (تصاویر خام، میانی، ویرایش‌شده و نهایی)
BACKUP_DIR = DATA_DIR / "backups"
DOCS_DIR = ROOT_DIR / "docs"

# حالت اجرا (نسخه‌ی ۳.۳):
#   local  — پیش‌فرض؛ روی همین رایانه (ویندوز/لینوکس/WSL)، فقط 127.0.0.1، رابط پیشین و MCP محلی بدون ورود
#   dev    — مثل local برای توسعه‌دهنده: بارگذاری دوباره‌ی خودکار کد، بدون باز کردن مرورگر، گزارش مفصل
#   server — استقرار روی سرور: همه‌ی مسیرها با ورود و سطح دسترسی نقش، کوکی امن، سرآیندهای امنیتی، محدودیت نرخ،
#            جلوگیری از SSRF در اسکرپر، بدون رمز پیش‌فرض و بدون کارهای مخصوص رایانه‌ی محلی (باز کردن پوشه)
MODE = (os.environ.get("CATALOG_STUDIO_MODE") or "local").strip().lower()
if MODE not in ("local", "dev", "server"):
    MODE = "local"
SERVER = MODE == "server"
HOST = os.environ.get("CATALOG_STUDIO_HOST", "0.0.0.0" if SERVER else "127.0.0.1")
# پورت یکپارچه‌ی همه‌ی حالت‌ها (local، dev و server، پشت Nginx/Caddy و Docker) از ۳.۸.۲: 8865.
# نسخه‌های تا ۳.۸.۱ روی 8765 بودند (LEGACY_PORT)؛ پس نسخه‌ی قدیمی و تازه کنار هم اجرا می‌شوند.
DEFAULT_PORT, LEGACY_PORT = 8865, 8765
PORT = int(os.environ.get("CATALOG_STUDIO_PORT") or DEFAULT_PORT)
PUBLIC_URL = os.environ.get("CATALOG_STUDIO_PUBLIC_URL", "").rstrip("/")   # مثل https://catalog.example.com
TRUST_PROXY = os.environ.get("CATALOG_STUDIO_TRUST_PROXY", "1" if SERVER else "0") == "1"   # X-Forwarded-For/Proto از پراکسی معکوس
SECURE_COOKIES = os.environ.get("CATALOG_STUDIO_SECURE_COOKIES", "auto")   # auto | 1 | 0
SESSION_HOURS = int(os.environ.get("CATALOG_STUDIO_SESSION_HOURS", "12"))
RATE_LIMIT_PER_MIN = int(os.environ.get("CATALOG_STUDIO_RATE_LIMIT", "600" if SERVER else "0"))   # ۰ = بدون محدودیت
MAX_BODY_MB = int(os.environ.get("CATALOG_STUDIO_MAX_BODY_MB", "60"))
ADMIN_PASSWORD = os.environ.get("CATALOG_STUDIO_ADMIN_PASSWORD", "")
MIN_PASSWORD = 10 if SERVER else 6
# اسکرپر در حالت سرور به نشانی‌های داخلی شبکه دسترسی ندارد (SSRF)، مگر میزبان‌های این فهرست
SCRAPE_ALLOW_PRIVATE = {h.strip().lower() for h in os.environ.get("CATALOG_STUDIO_SCRAPE_ALLOW_HOSTS", "").split(",") if h.strip()}
SCRAPE_PROXIES = [p.strip() for p in os.environ.get("CATALOG_STUDIO_SCRAPE_PROXIES", "").split(",") if p.strip()]

DEFAULT_SETTINGS: dict = {
    "output_root": str(DEFAULT_OUTPUT_DIR),
    "browser_channel": "auto",          # auto | msedge | chrome | chromium
    "headless": True,
    "block_heavy_resources": True,      # عدم بارگذاری تصویر/فونت/ویدئو در مرورگر برای سرعت
    "delay_min_ms": 900,
    "delay_max_ms": 1800,
    "page_timeout_s": 45,
    "max_retries": 3,
    "user_agent": (
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
        "(KHTML, like Gecko) Chrome/138.0.0.0 Safari/537.36"
    ),
    "image_download_workers": 4,
    "rembg_model": "isnet-general-use",
    "image_size": 1280,
    "image_padding_pct": 6,             # (نسخه‌های قبل؛ جای خود را به image_align داده است)
    "image_align": {"canvas_w": 1280, "canvas_h": 1280, "margin": 60, "per_side": False, "trim": "auto", "alpha_threshold": 10,
                    "color_tolerance": 18, "despeckle": 2, "upscale": True, "background": "auto", "format": "png", "quality": 92},
    "slug_dictionary": {},              # واژه‌نامه سفارشی فارسی → انگلیسی برای اسلاگ
    "queue_enabled": True,              # اجرای خودکار صف استخراج
    "mcp_enabled": True,                # فعال بودن سرور MCP روی /mcp
    "mcp_read_only": False,             # فقط ابزارهای خواندنی برای ایجنت‌ها
    "mcp_token": "",                    # توکن اختیاری برای اتصال HTTP به /mcp
    "ai_default_provider_id": None,     # اتصال پیش‌فرض دستیار هوش مصنوعی
    "ai_default_model": "",             # مدل پیش‌فرض (خالی = مدل متن اتصال)
    "ai_default_image_provider_id": None,  # اتصال پیش‌فرض تولید تصویر
    # --- نسخه‌ی ۲ ---
    "modules": {},                      # {شناسه‌ی ماژول: روشن/خاموش}
    "quality": {"min_score": 70, "min_image_px": 800, "min_long_chars": 150, "title_min": 10, "title_max": 120,
                "forbidden": ["شعبه", "تومان", "ریال", "قیمت"]},
    "backup_auto": True,                # پشتیبان خودکار روزانه هنگام شروع
    "backup_keep": 10,                  # تعداد پشتیبان‌های نگه‌داشته‌شده
    "tour_done": False,                 # تور آشنایی دیده شده است
    "current_user_id": 1,               # فعلاً فقط مدیر
    # --- نسخه‌ی ۳.۳: سیاست اسکرپ و ضدمسدودی (engine/policy.py) ---
    "scrape_min_interval_ms": 0,        # فاصله‌ی کمینه‌ی دو درخواست به یک دامنه (جدا از تأخیر تصادفی هر منبع)
    "scrape_max_per_domain": 2,         # سقف درخواست هم‌زمان به یک دامنه
    "scrape_backoff_max_s": 900,        # بیشترین استراحت دامنه پس از 429/503/کپچا
    "scrape_circuit_after": 5,          # پس از چند مسدودی پیاپی، دامنه موقتاً کنار گذاشته شود
    "scrape_circuit_minutes": 30,
    "scrape_rotate_ua": True,           # User-Agent واقعی و پایدار برای هر دامنه، با عوض شدن پس از مسدودی
    "respect_robots": False,            # رعایت robots.txt و Crawl-delay
    "scrape_max_mb": 15,                # سقف حجم هر پاسخ
    "scrape_proxies": [],               # فهرست پراکسی (http://user:pass@host:port)؛ چرخشی
}

for d in (DATA_DIR, MODELS_DIR, SCREENSHOTS_DIR, AI_IMAGES_DIR, WORKBENCH_DIR, BACKUP_DIR):
    d.mkdir(parents=True, exist_ok=True)

# rembg مدل‌ها را از این مسیر می‌خواند؛ موتور داخلی هم از همین مسیر استفاده می‌کند.
os.environ.setdefault("U2NET_HOME", str(MODELS_DIR))
