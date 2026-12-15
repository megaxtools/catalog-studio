# حالت‌های اجرا

استودیو یک برنامه است که در سه حالت اجرا می‌شود. حالت با متغیر محیطی `CATALOG_STUDIO_MODE` تعیین می‌شود.

| حالت | برای | نشانی | ورود | چطور اجرا کنم |
|---|---|---|---|---|
| `local` (پیش‌فرض) | کار روی رایانه‌ی خودتان (ویندوز، لینوکس، WSL) | `http://127.0.0.1:8765` | رابط تازه با رمز؛ رابط پیشین و MCP محلی بدون ورود | ویندوز: `install.bat` سپس `run.bat`. لینوکس/WSL: `./install.sh` سپس `./run.sh` |
| `dev` | توسعه‌دهنده | `http://127.0.0.1:8765` | مثل local | ویندوز: `run-dev.bat`. لینوکس: `./run.sh dev` یا `make dev` (با تغییر کد، خودکار دوباره بارگذاری می‌شود) |
| `server` | استقرار برای تیم | دامنه‌ی شما با HTTPS | همه‌چیز با ورود و سطح دسترسی نقش | Docker: [`02-docker.md`](02-docker.md)؛ بدون Docker: [`03-linux-systemd-nginx.md`](03-linux-systemd-nginx.md) |

## تفاوت حالت سرور

- همه‌ی مسیرها (رابط تازه، رابط پیشین، API، MCP) ورود یا کلید API لازم دارند و سطح دسترسی نقش اعمال می‌شود.
- رمز `admin`/`admin` پذیرفته نمی‌شود؛ رمز آغازین از `.env` یا فایل `initial-admin-password.txt`.
- کوکی امن، سرآیندهای امنیتی، محدودیت نرخ، بررسی Origin، سقف حجم درخواست.
- اسکرپر به نشانی‌های داخلی شبکه نمی‌رود (SSRF).
- باز کردن پوشه روی رایانه و خواندن فایل بیرون از پوشه‌ی داده بسته است.
- مرورگر خودکار باز نمی‌شود و پورت جایگزین انتخاب نمی‌شود.

## متغیرهای محیطی

همه در [`.env.example`](../../.env.example) با توضیح آمده‌اند. مهم‌ترین‌ها:

| متغیر | پیش‌فرض | توضیح |
|---|---|---|
| `CATALOG_STUDIO_MODE` | `local` | `local` / `dev` / `server` |
| `CATALOG_STUDIO_DATA` | `data/` | پوشه‌ی پایگاه داده، تصاویر، انتشارها و پشتیبان‌ها |
| `CATALOG_STUDIO_HOST`، `CATALOG_STUDIO_PORT` | `127.0.0.1` (سرور: `0.0.0.0`)، `8765` | نشانی گوش دادن |
| `CATALOG_STUDIO_PUBLIC_URL` | — | نشانی عمومی، مثل `https://catalog.example.com` |
| `CATALOG_STUDIO_ALLOWED_HOSTS` | — | میزبان‌های مجاز (با ویرگول) |
| `CATALOG_STUDIO_ADMIN_PASSWORD` | — | رمز آغازین مدیر کل روی سرور |
| `CATALOG_STUDIO_TRUST_PROXY` | سرور: `1` | خواندن IP و HTTPS از پراکسی معکوس |
| `CATALOG_STUDIO_SESSION_HOURS` | `12` | عمر نشست |
| `CATALOG_STUDIO_RATE_LIMIT` | سرور: `600` | درخواست در دقیقه برای هر IP (۰ = بدون محدودیت) |
| `CATALOG_STUDIO_MAX_BODY_MB` | `60` | سقف حجم درخواست |
| `CATALOG_STUDIO_SCRAPE_PROXIES` | — | پراکسی‌های اسکرپر |
| `CATALOG_STUDIO_SCRAPE_ALLOW_HOSTS` | — | میزبان‌های داخلی که اسکرپر روی سرور مجاز است ببیند |

## فرمان‌های مدیریتی

```bash
python -m studio check            # بررسی پیکربندی (با CATALOG_STUDIO_MODE=server)
python -m studio passwd admin     # تعیین رمز یک کاربر از خط فرمان
python -m studio backup "یادداشت" # پشتیبان دستی
python -m studio version
```
