"""نقش‌ها و سطح دسترسی (نسخه‌ی ۳.۳).

هر نقش برای هر بخش استودیو یکی از چهار سطح را دارد:

| سطح | یعنی |
|---|---|
| `none` | بخش در منو نیست و API آن بسته است |
| `view` | دیدن و خروجی گرفتن |
| `edit` | دیدن، ساختن، ویرایش و درون‌ریزی |
| `full` | همه‌چیز، از جمله تأیید، انتشار، حذف و ادغام |

نقش «مدیر کل» (`lock`) همیشه `full` است. فهرست بخش‌ها همان منوی رابط است (`SECTIONS`)؛ هر مسیر API و هر کلید ذخیره‌ی مشترک به یک
بخش نگاشت می‌شود (`section_for_path`، `section_for_key`) و سرور پیش از اجرای درخواست سطح لازم را بررسی می‌کند.
"""
from __future__ import annotations

import re

LEVELS = ("none", "view", "edit", "full")
RANK = {lv: i for i, lv in enumerate(LEVELS)}
LEVEL_LABELS = {"none": "بدون دسترسی", "view": "مشاهده", "edit": "ویرایش", "full": "دسترسی کامل"}
# کارهای رابط پروتوتایپ ← سطح لازم
ACTION_LEVEL = {"view": "view", "create": "edit", "edit": "edit", "io": "edit", "approve": "full", "publish": "full", "delete": "full"}

# همان منوی رابط (model.js، NAV) به‌اضافه‌ی رابط نسخه‌ی پیشین؛ (کلید، نام، گروه، توضیح)
SECTIONS = [
    ("dash", "پیشخوان", "عمومی", "نمای کلی و ویجت‌ها"),
    ("activity", "مرکز فعالیت‌ها", "عمومی", "کارهای در حال اجرا و تمام‌شده"),
    ("review", "صف بازبینی", "عمومی", "رکوردهای منتظر بازبینی و تأیید"),
    ("vehicles", "خودروها", "خودرو", "برند، مدل، تیپ و پرونده‌ی خودرو"),
    ("vattrs", "طبقه‌بندی‌ها و ویژگی‌ها", "خودرو", "تعریف طبقه‌ها، مقدارها و ویژگی‌های فنی"),
    ("vsets", "گروه‌های خودرو", "خودرو", "گروه‌ها و گروهِ گروه‌ها برای سازگاری"),
    ("products", "محصولات", "کاتالوگ", "کاتالوگ محصولات"),
    ("services", "خدمات", "کاتالوگ", "کاتالوگ خدمات"),
    ("packages", "پکیج‌ها", "کاتالوگ", "کاتالوگ پکیج‌ها"),
    ("taxonomy", "دسته‌بندی‌ها", "ساختار", "گروه‌های کسب‌وکاری، درخت کالا و انواع فروشنده"),
    ("relations", "نقشه‌ی ارتباطات", "ساختار", "نوع‌های رابطه و روابط"),
    ("visual", "ویرایشگر بصری", "ساختار", "ویرایش بصری اطلاعات و رابطه‌ها"),
    ("pricing", "قیمت‌گذاری", "ساختار", "دوره‌ها، قیمت استانی و قاعده‌های قیمت"),
    ("sources", "منابع و ورود داده", "پردازش", "اسکرپرها، ورود فایل و صف"),
    ("workflows", "جریان‌های کار", "پردازش", "جریان‌های خودکار"),
    ("evaluation", "چارچوب‌های ارزیابی", "پردازش", "معیارهای آمادگی انتشار"),
    ("schemas", "اسکیماها", "طراحی و خروجی", "اسکیما و قالب خروجی"),
    ("media", "استودیوی تصویر", "طراحی و خروجی", "تصاویر و پردازش تصویر"),
    ("studio3d", "استودیوی سه‌بعدی", "طراحی و خروجی", "رندر سه‌بعدی"),
    ("outputs", "خروجی و انتشار", "طراحی و خروجی", "قالب خروجی و انتشار نسخه‌دار"),
    ("ai", "هوش مصنوعی", "هوش مصنوعی و اتصال", "اتصال‌ها، قالب‌ها و اجراهای AI"),
    ("mcp", "اتصال ایجنت‌ها (MCP)", "هوش مصنوعی و اتصال", "توکن و ابزارهای MCP"),
    ("api", "API و Webhook", "هوش مصنوعی و اتصال", "کلیدهای API و مسیرها"),
    ("users", "کاربران و نقش‌ها", "سیستم", "کاربران، رمزها و نقش‌ها"),
    ("modules", "ماژول‌ها", "سیستم", "روشن و خاموش کردن ماژول‌ها"),
    ("revisions", "ریویژن‌ها", "سیستم", "تاریخچه و بازگردانی"),
    ("logs", "گزارش‌ها (لاگ)", "سیستم", "گزارش رویدادها و درخواست‌ها"),
    ("backups", "پشتیبان‌گیری", "سیستم", "پشتیبان و بازگردانی"),
    ("settings", "تنظیمات", "سیستم", "تنظیمات عمومی و امنیت"),
    ("help", "راهنما", "سیستم", "مرکز راهنما"),
    ("legacy", "رابط نسخه‌ی پیشین", "سیستم", "استخراج، بانک تمیز و کاتالوگ محصولات در /legacy"),
]
SECTION_KEYS = [s[0] for s in SECTIONS]
ALWAYS_VIEW = {"dash", "activity", "help"}


def _lv(**kw) -> dict:
    out = {k: ("view" if k in ALWAYS_VIEW else "none") for k in SECTION_KEYS}
    out.update(kw)
    return out


SEED_ROLES = [
    {"id": "admin", "n": "مدیر کل", "d": "دسترسی کامل به همه‌ی بخش‌ها؛ قفل", "color": "#4F39F6", "lock": True,
     "lv": {k: "full" for k in SECTION_KEYS}},
    {"id": "editor", "n": "ویراستار محتوا", "d": "تکمیل و ویرایش کاتالوگ؛ بدون تأیید، حذف و انتشار", "color": "#2563EB",
     "lv": _lv(review="view", vehicles="view", vsets="view", products="edit", services="edit", packages="edit", taxonomy="view",
               relations="view", visual="edit", media="edit", evaluation="view", outputs="view", ai="view", legacy="edit")},
    {"id": "reviewer", "n": "بازبین و تأییدکننده", "d": "صف بازبینی، تأیید یا برگشت", "color": "#E5A400",
     "lv": _lv(review="full", vehicles="view", vsets="view", products="full", services="full", packages="full", evaluation="view",
               outputs="view", visual="view", relations="view")},
    {"id": "vdata", "n": "کارشناس داده‌ی خودرو", "d": "خودروها، طبقه‌ها، ویژگی‌ها و گروه‌ها", "color": "#16A34A",
     "lv": _lv(vehicles="full", vattrs="full", vsets="full", review="view", visual="edit", relations="view")},
    {"id": "pricing", "n": "کارشناس قیمت", "d": "قیمت‌گذاری و لایه‌ی قیمت رکوردها", "color": "#C98A00",
     "lv": _lv(pricing="edit", services="edit", packages="edit", products="edit", vehicles="view", vsets="view")},
    {"id": "designer", "n": "طراح تصویر", "d": "استودیوی تصویر و هارنس‌های تصویر", "color": "#EE2CD1",
     "lv": _lv(media="full", studio3d="edit", services="view", packages="view", products="view", ai="view")},
]


def perms_from_levels(lv: dict) -> dict:
    """سطح‌ها ← فهرست کارهای مجاز هر بخش (همان شکل perms پروتوتایپ، برای Auth.can)."""
    out = {}
    for k in SECTION_KEYS:
        r = RANK.get((lv or {}).get(k, "none"), 0)
        out[k] = [a for a, need in ACTION_LEVEL.items() if r >= RANK[need]]
    return out


def levels_from_perms(perms: dict) -> dict:
    """نقش‌های ذخیره‌شده‌ی نسخه‌ی ۳.۲ (فقط perms) ← سطح."""
    out = {}
    for k in SECTION_KEYS:
        acts = set((perms or {}).get(k) or [])
        out[k] = "full" if acts & {"approve", "publish", "delete"} else "edit" if acts & {"create", "edit", "io"} else "view" if acts else "none"
    return out


def normalize_role(r: dict) -> dict:
    r = dict(r)
    if r.get("lock"):
        r["lv"] = {k: "full" for k in SECTION_KEYS}
    elif not r.get("lv"):
        r["lv"] = levels_from_perms(r.get("perms") or {})
    else:
        r["lv"] = {k: (r["lv"].get(k) if r["lv"].get(k) in RANK else ("view" if k in ALWAYS_VIEW else "none")) for k in SECTION_KEYS}
    r["perms"] = perms_from_levels(r["lv"])
    return r


def level(role: dict | None, section: str | None) -> str:
    if not role:
        return "none"
    if role.get("lock"):
        return "full"
    if not section:
        return "view"
    return (role.get("lv") or {}).get(section, "none")


def allows(role: dict | None, section: str | None, need: str) -> bool:
    return RANK[level(role, section)] >= RANK[need]


# ---------------------------------------------------------------------------
# نگاشت مسیرهای API و کلیدهای ذخیره‌ی مشترک به بخش‌ها
# ---------------------------------------------------------------------------

# (الگو، بخش)؛ اولین تطابق برنده است. مسیر نگاشت‌نشده‌ی /api به «تنظیمات» می‌رود (فقط مدیر).
PATH_SECTIONS = [
    (r"^/api/v3/ui/release", "outputs"),
    (r"^/api/v3/ui/ai", "ai"),
    (r"^/api/v3/ui/backup-file", "backups"),
    (r"^/api/v3/auth/(roles|users|tokens)", "users"),
    (r"^/api/v3/catalog/service", "services"),
    (r"^/api/v3/catalog/package", "packages"),
    (r"^/api/v3/catalog/(meta|import-r1)", "services"),
    (r"^/api/v3/vehicles/[^/]+/profile", "vehicles"),
    (r"^/api/v3/vehicles", "vehicles"),
    (r"^/api/v3/vehicle-attributes", "vattrs"),
    (r"^/api/v3/vehicle-sets", "vsets"),
    (r"^/api/v3/compat", "vsets"),
    (r"^/api/v3/(taxonomy|tx)", "taxonomy"),
    (r"^/api/v3/(relations|relation-types)", "relations"),
    (r"^/api/v3/graph", "visual"),
    (r"^/api/v3/workflows/tasks", "review"),
    (r"^/api/v3/workflows", "workflows"),
    (r"^/api/v3/io/", "dash"),
    (r"^/api/v3/pipe/", "dash"),
    (r"^/api/v3/wbimg/", "products"),
    (r"^/api/v3/datapack/file/", "products"),
    (r"^/api/cat/releases/\d+/download$", "products"),
    (r"^/api/v3/datapack", "settings"),
    (r"^/api/v3/system/upgrade", "settings"),  # سطح بخش منابع/محصولات در io.pipe بررسی می‌شود  # سطح بخش خود ورود در io.py بررسی می‌شود
    (r"^/api/v3/scrape/", "sources"),
    (r"^/api/v3/scrape-policy", "sources"),
    (r"^/api/(backups)", "backups"),
    (r"^/api/(modules)", "modules"),
    (r"^/api/(ai|ai-calls)", "ai"),
    (r"^/api/mcp", "mcp"),
    (r"^/api/(settings|system)", "settings"),
    (r"^/api/(revisions|history)", "revisions"),
    (r"^/api/(logs|activity)", "logs"),
    (r"^/api/(sources|datasets|scrape|queue|jobs|items|import|raw|calibrat|discover|fetch)", "legacy"),
    (r"^/api/(wb|workbench|banks|editor|dupes|quality|products|catalogs|exports|export|templates|product-catalogs|pc|releases)", "legacy"),
    (r"^/api/(schemas|mappings|rules|defaults)", "legacy"),
    (r"^/api/(images|bg|align|image-editor|files|media)", "legacy"),
    (r"^/api/(ref|brands|categories|vehicles|veh|cat|incidents|file|summary|bootstrap)", "legacy"),
    (r"^/api/(models|align)", "settings"),
    (r"^/api/(users|help|docs|guide|tour|stats|dashboard|overview)", "dash"),
]
_PATH_RE = [(re.compile(p), s) for p, s in PATH_SECTIONS]

# مسیرهایی که بدون ورود باز هستند
PUBLIC_PATHS = re.compile(r"^(/api/v3/workflows/[\w-]+/hook$|/api/health|/api/v3/auth/(login|logout|me)|/v3/boot\.js|/v3/data\.js|/v3/assets/|/v3/js/|/static/|/favicon|/$|/index\.html$)")


def section_for_path(path: str) -> str:
    for rx, sec in _PATH_RE:
        if rx.search(path):
            return sec
    return "settings"


def need_for(method: str, path: str) -> str:
    """سطح لازم برای یک درخواست: GET دیدن، نوشتن ویرایش، DELETE و انتشار/ادغام/بازگردانی دسترسی کامل."""
    m = method.upper()
    if m in ("GET", "HEAD", "OPTIONS"):
        return "view"
    if m == "DELETE" or re.search(r"/(releases|release|merge|restore|revert|approve|stage|bulk)(/|$)", path):
        return "full"
    return "edit"


# کلید ذخیره‌ی مشترک رابط ← بخش (برای خواندن و نوشتن)
KEY_SECTIONS = {
    "col:services": "services", "col:packages": "packages", "col:products": "products", "stages": None, "catsnap": "outputs",
    "col:brands": "vehicles", "col:models": "vehicles", "col:units": "vehicles", "col:vattr": "vehicles",
    "col:dims": "vattrs", "col:attrdefs": "vattrs", "col:vsets": "vsets",
    "col:tax": "taxonomy", "col:reltypes": "relations", "col:rels": "relations", "col:graphs": "visual",
    "col:periods": "pricing", "col:pricerules": "pricing",
    "col:workflows": "workflows", "col:frameworks": "evaluation", "col:schemas": "schemas", "col:templates": "outputs",
    "col:releases": "outputs", "col:pcatalogs": "products", "col:rawbanks": "sources", "col:cleanbanks": "products",
    "col:feat": "media", "col:media": "media", "col:aitpl": "ai", "col:harness": "ai", "col:skills": "ai", "col:aiconns": "ai",
    "col:users": "users", "col:roles": "users", "col:modules": "modules", "settings": "settings",
}


def section_for_key(key: str) -> str | None:
    if key.startswith("user:"):
        return None
    return KEY_SECTIONS.get(key)


def stage_section(record_id: str) -> str | None:
    return {"svc": "services", "pkg": "packages", "prd": "products"}.get(str(record_id).split("-", 1)[0])
