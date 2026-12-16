"""وضعیت عرضه‌ی رکوردها (نسخه‌ی ۳.۷): مشترک خدمات، پکیج‌ها و محصولات.

جدا از «مرحله»ی کار (خام ← … ← در کاتالوگ) است و می‌گوید رکورد در پنل عرضه می‌شود یا نه و چرا:

| وضعیت | معنا | فیلد status پنل |
|---|---|---|
| active | فعال: عرضه می‌شود | active |
| draft | پیش‌نویس: هنوز عرضه نشده | draft |
| inactive | غیرفعال: موقتاً عرضه نمی‌شود | draft |
| needs_edit | نیازمند ویرایش: تا اصلاح عرضه نمی‌شود | draft |
| blocked | مسدود: به تصمیم مدیریت عرضه نمی‌شود | draft |
| archived | بایگانی: دیگر استفاده نمی‌شود | draft |

هر تغییر با دلیل، کاربر و زمان در خود رکورد (`_avail`) و در ریویژن ثبت می‌شود. پنل فقط active و draft را می‌شناسد؛ برای همین
خروجی پنل از روی همین جدول ساخته می‌شود و جزئیات (دلیل) فقط در استودیو می‌ماند.
"""
from __future__ import annotations

from . import db

STATUSES = [
    ("active", "فعال", "عرضه می‌شود"),
    ("draft", "پیش‌نویس", "هنوز عرضه نشده"),
    ("inactive", "غیرفعال", "موقتاً عرضه نمی‌شود"),
    ("needs_edit", "نیازمند ویرایش", "تا اصلاح عرضه نمی‌شود"),
    ("blocked", "مسدود", "به تصمیم مدیریت عرضه نمی‌شود"),
    ("archived", "بایگانی", "دیگر استفاده نمی‌شود"),
]
KEYS = [s[0] for s in STATUSES]
LABELS = {k: n for k, n, _ in STATUSES}
NEED_REASON = {"needs_edit", "blocked"}


def panel_status(s: str) -> str:
    return "active" if s == "active" else "draft"


def make(status: str, reason: str = "", actor: str = "", user: str = "") -> dict:
    if status not in KEYS:
        raise ValueError(f"وضعیت «{status}» نامعتبر است؛ یکی از: {'، '.join(LABELS.values())}.")
    reason = (reason or "").strip()
    if status in NEED_REASON and not reason:
        raise ValueError(f"برای وضعیت «{LABELS[status]}» دلیل لازم است.")
    return {"s": status, "reason": reason[:500], "by": user or actor or "", "at": db.now()}


def of(values: dict | None, default: str = "draft") -> dict:
    """وضعیت ذخیره‌شده، یا برگرفته از status پنل."""
    v = values or {}
    a = v.get("_avail")
    if isinstance(a, dict) and a.get("s") in KEYS:
        return a
    st = v.get("status")
    return {"s": "active" if st == "active" else (default if st in (None, "") else "draft"), "reason": "", "by": "", "at": ""}
