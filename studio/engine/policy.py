"""سیاست اسکرپ و خزش (نسخه‌ی ۳.۳): جلوگیری از مسدود شدن و ایمنی.

| بخش | کار |
|---|---|
| `guard_url` | فقط http/https؛ در حالت سرور نشانی‌های داخلی شبکه (loopback، خصوصی، link-local، چندپخشی) رد می‌شوند (SSRF) |
| `Governor.wait_turn` | فاصله‌ی کمینه بین دو درخواست به یک دامنه + تصادفی (jitter)، و سقف درخواست هم‌زمان هر دامنه |
| `Governor.report` | پاسخ 429/503/403 یا کپچا ← استراحت تصاعدی دامنه (با احترام به Retry-After)؛ پس از چند مسدودی پیاپی «قطع‌کن» دامنه را مدتی می‌بندد |
| `identity` | هویت پایدار هر دامنه در هر نشست: User-Agent واقعی مرورگر و سرآیندهای هم‌خوان، و پراکسی؛ با مسدود شدن عوض می‌شود |
| `robots_allows` | (اختیاری) رعایت robots.txt و Crawl-delay |
| `read_limited` | سقف حجم پاسخ (جلوگیری از فایل‌های بزرگ و بمب فشرده‌سازی) |

تنظیم‌ها در `settings` (همان صفحه‌ی تنظیمات نسخه‌ی پیشین و API): `scrape_min_interval_ms`، `scrape_max_per_domain`،
`scrape_backoff_max_s`، `scrape_circuit_after`، `scrape_circuit_minutes`، `scrape_rotate_ua`، `respect_robots`، `scrape_max_mb`،
`scrape_proxies`؛ و از محیط: `CATALOG_STUDIO_SCRAPE_PROXIES`، `CATALOG_STUDIO_SCRAPE_ALLOW_HOSTS`.
"""
from __future__ import annotations

import ipaddress
import random
import socket
import threading
import time
from urllib.parse import urlparse
from urllib.robotparser import RobotFileParser

from .. import config
from .errors import ScrapeError

# مرورگرهای رایج دسکتاپ (نسخه‌های تازه)؛ هر دامنه در یک نشست یکی از این‌ها را ثابت نگه می‌دارد
UA_POOL = [
    ("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/138.0.0.0 Safari/537.36",
     '"Chromium";v="138", "Google Chrome";v="138", "Not)A;Brand";v="99"', '"Windows"'),
    ("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/137.0.0.0 Safari/537.36 Edg/137.0.0.0",
     '"Microsoft Edge";v="137", "Chromium";v="137", "Not/A)Brand";v="24"', '"Windows"'),
    ("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/138.0.0.0 Safari/537.36",
     '"Chromium";v="138", "Google Chrome";v="138", "Not)A;Brand";v="99"', '"macOS"'),
    ("Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:140.0) Gecko/20100101 Firefox/140.0", "", ""),
    ("Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/138.0.0.0 Safari/537.36",
     '"Chromium";v="138", "Google Chrome";v="138", "Not)A;Brand";v="99"', '"Linux"'),
]


def _st(settings: dict | None, key: str, default):
    v = (settings or {}).get(key)
    return default if v in (None, "") else v


# ---------------------------------------------------------------------------
# SSRF
# ---------------------------------------------------------------------------

def _bad_ip(ip: str) -> bool:
    try:
        a = ipaddress.ip_address(ip)
    except ValueError:
        return True
    return a.is_private or a.is_loopback or a.is_link_local or a.is_multicast or a.is_reserved or a.is_unspecified


def guard_url(url: str) -> None:
    """نشانی اسکرپ را بررسی می‌کند؛ در حالت سرور به نشانی‌های داخلی (مثل 127.0.0.1، 10.x، 169.254.169.254) نمی‌رود."""
    p = urlparse(url or "")
    if p.scheme not in ("http", "https") or not p.hostname:
        raise ScrapeError("http_error", "فقط نشانی‌های http و https پذیرفته می‌شوند.", url)
    if not config.SERVER:
        return
    host = p.hostname.lower()
    if host in config.SCRAPE_ALLOW_PRIVATE:
        return
    try:
        infos = socket.getaddrinfo(host, p.port or (443 if p.scheme == "https" else 80), proto=socket.IPPROTO_TCP)
    except socket.gaierror as exc:
        raise ScrapeError("network", f"نام میزبان «{host}» پیدا نشد.", url) from exc
    for info in infos:
        if _bad_ip(info[4][0]):
            raise ScrapeError("http_error", f"دسترسی اسکرپر به نشانی داخلی شبکه ({host}) روی سرور مجاز نیست.", url)


# ---------------------------------------------------------------------------
# فرماندار دامنه‌ها
# ---------------------------------------------------------------------------

class _Dom:
    __slots__ = ("last", "cooldown_until", "fails", "blocks", "circuit_until", "sem", "ua", "proxy", "requests", "ok", "last_error",
                 "robots", "robots_at", "crawl_delay")

    def __init__(self, maxc: int):
        self.last = 0.0
        self.cooldown_until = 0.0
        self.fails = 0
        self.blocks = 0
        self.circuit_until = 0.0
        self.sem = threading.BoundedSemaphore(max(1, maxc))
        self.ua = None
        self.proxy = None
        self.requests = 0
        self.ok = 0
        self.last_error = ""
        self.robots = None
        self.robots_at = 0.0
        self.crawl_delay = 0.0


class Governor:
    def __init__(self):
        self._lock = threading.Lock()
        self._d: dict[str, _Dom] = {}

    def dom(self, url_or_host: str, settings: dict | None = None) -> _Dom:
        host = (urlparse(url_or_host).hostname or url_or_host or "").lower()
        with self._lock:
            d = self._d.get(host)
            if d is None:
                d = self._d[host] = _Dom(int(_st(settings, "scrape_max_per_domain", 2)))
            return d

    # --- هویت ---
    def identity(self, url: str, settings: dict | None = None, fresh: bool = False) -> dict:
        d = self.dom(url, settings)
        if fresh or d.ua is None:
            fixed = (settings or {}).get("user_agent")
            if _st(settings, "scrape_rotate_ua", True) or not fixed:
                d.ua = random.choice(UA_POOL)
            else:
                d.ua = (fixed, "", "")
            proxies = list(_st(settings, "scrape_proxies", []) or []) + config.SCRAPE_PROXIES
            d.proxy = random.choice(proxies) if proxies else None
        ua, ch, plat = d.ua
        h = {"User-Agent": ua, "Accept-Language": "fa-IR,fa;q=0.9,en-US;q=0.6,en;q=0.5", "Upgrade-Insecure-Requests": "1",
             "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,application/json;q=0.8,*/*;q=0.7"}
        if ch:
            h.update({"sec-ch-ua": ch, "sec-ch-ua-mobile": "?0", "sec-ch-ua-platform": plat})
        return {"headers": h, "proxy": d.proxy, "user_agent": ua}

    # --- نوبت ---
    def wait_turn(self, url: str, settings: dict | None = None, cancel=None) -> None:
        d = self.dom(url, settings)
        now = time.time()
        if d.circuit_until > now:
            mins = int((d.circuit_until - now) / 60) + 1
            raise ScrapeError("blocked", f"دامنه پس از چند مسدودی پیاپی موقتاً کنار گذاشته شده است ({mins} دقیقه‌ی دیگر دوباره امتحان می‌شود).", url)
        gap = max(float(_st(settings, "scrape_min_interval_ms", 0)) / 1000.0, d.crawl_delay)
        until = max(d.cooldown_until, d.last + gap * random.uniform(1.0, 1.35) if gap else 0)
        while time.time() < until:
            if cancel and cancel():
                return
            time.sleep(min(0.5, max(0.0, until - time.time())))
        d.last = time.time()
        d.requests += 1

    def slot(self, url: str, settings: dict | None = None):
        """سقف درخواست هم‌زمان هر دامنه (with governor.slot(url): …)."""
        return self.dom(url, settings).sem

    # --- نتیجه ---
    def report(self, url: str, status: int | None = None, blocked: bool = False, retry_after: str | None = None,
               settings: dict | None = None, error: str = "") -> None:
        d = self.dom(url, settings)
        if not blocked and (status is None or status < 400) and not error:
            d.ok += 1
            d.fails = 0
            d.blocks = max(0, d.blocks - 1)
            return
        d.last_error = error or (f"HTTP {status}" if status else "blocked")
        throttle = blocked or status in (403, 429, 503)
        if not throttle:
            d.fails += 1
            return
        d.blocks += 1
        cap = float(_st(settings, "scrape_backoff_max_s", 900))
        wait = None
        if retry_after:
            try:
                wait = float(retry_after)
            except ValueError:
                wait = None
        if wait is None:
            wait = min(cap, 15 * (2 ** (d.blocks - 1))) * random.uniform(0.8, 1.2)
        d.cooldown_until = time.time() + min(cap, wait)
        # هویت تازه: User-Agent، کوکی و پراکسی دیگر
        self.identity(url, settings, fresh=True)
        if d.blocks >= int(_st(settings, "scrape_circuit_after", 5)):
            d.circuit_until = time.time() + int(_st(settings, "scrape_circuit_minutes", 30)) * 60
            d.blocks = 0

    def reset(self, host: str | None = None) -> None:
        with self._lock:
            if host:
                self._d.pop(host.lower(), None)
            else:
                self._d.clear()

    def status(self) -> list[dict]:
        now = time.time()
        out = []
        for h, d in sorted(self._d.items()):
            out.append({"host": h, "requests": d.requests, "ok": d.ok, "blocks": d.blocks, "last_error": d.last_error,
                        "cooldown_s": max(0, int(d.cooldown_until - now)), "circuit_open_s": max(0, int(d.circuit_until - now)),
                        "user_agent": (d.ua or ("",))[0], "proxy": bool(d.proxy), "crawl_delay": d.crawl_delay})
        return out

    # --- robots.txt ---
    def robots_allows(self, url: str, ua: str, settings: dict | None = None, fetch=None) -> bool:
        if not _st(settings, "respect_robots", False):
            return True
        d = self.dom(url, settings)
        p = urlparse(url)
        if d.robots is None or time.time() - d.robots_at > 6 * 3600:
            rp = RobotFileParser()
            try:
                txt = fetch(f"{p.scheme}://{p.netloc}/robots.txt") if fetch else ""
                rp.parse((txt or "").splitlines())
            except Exception:  # noqa: BLE001 — robots در دسترس نیست = مجاز
                rp.parse([])
            d.robots, d.robots_at = rp, time.time()
            try:
                d.crawl_delay = float(rp.crawl_delay(ua) or rp.crawl_delay("*") or 0)
            except Exception:  # noqa: BLE001
                d.crawl_delay = 0.0
        return d.robots.can_fetch(ua, url)


GOVERNOR = Governor()


def read_limited(resp, settings: dict | None = None) -> bytes:
    """خواندن بدنه‌ی پاسخ requests (با stream=True) تا سقف حجم مجاز."""
    cap = int(float(_st(settings, "scrape_max_mb", 15)) * 1024 * 1024)
    cl = resp.headers.get("content-length")
    if cl and cl.isdigit() and int(cl) > cap:
        raise ScrapeError("http_error", f"پاسخ منبع بزرگ‌تر از سقف مجاز ({cap // 1048576} مگابایت) است.", resp.url)
    buf = bytearray()
    for chunk in resp.iter_content(65536):
        buf += chunk
        if len(buf) > cap:
            raise ScrapeError("http_error", f"پاسخ منبع بزرگ‌تر از سقف مجاز ({cap // 1048576} مگابایت) است.", resp.url)
    return bytes(buf)


# ابزار مرورگر: پنهان کردن نشانه‌های خودکارسازی رایج
STEALTH_JS = """
Object.defineProperty(navigator, 'webdriver', {get: () => undefined});
Object.defineProperty(navigator, 'languages', {get: () => ['fa-IR', 'fa', 'en-US', 'en']});
if (!navigator.plugins || navigator.plugins.length === 0) { Object.defineProperty(navigator, 'plugins', {get: () => [1, 2, 3]}); }
window.chrome = window.chrome || { runtime: {} };
"""
