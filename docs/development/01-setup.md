# راه‌اندازی محیط توسعه

## پیش‌نیاز

Python 3.11 تا 3.13، Git و (برای اسکرپ و آزمون رابط) Chromium پلی‌رایت.

```bash
git clone https://github.com/megaxtools/catalog-studio.git && cd catalog-studio
```

```bash
./install.sh
```

روی ویندوز `install.bat`. بعد:

```bash
./run.sh dev
```

(ویندوز: `run-dev.bat`). حالت `dev` با هر تغییر کد پایتون سرور را دوباره بالا می‌آورد؛ رابط بدون build است و با بارگذاری دوباره‌ی صفحه
تغییر می‌کند. اولین ورود: `admin` / `admin` (فقط در حالت محلی و توسعه).

## ساختار مخزن

| مسیر | محتوا |
|---|---|
| `studio/` | برنامه (Starlette + uvicorn)؛ `__main__.py` حالت‌های اجرا و فرمان‌ها |
| `studio/modules/` | ماژول‌ها (هر قابلیت تازه یک ماژول) |
| `studio/static/` | رابط نسخه‌ی پیشین (`/legacy`) |
| `studio/static3/` | رابط نسخه‌ی ۳ (همان پروتوتایپ ۳.۲ + `sync.js` + صفحه‌های تازه) |
| `studio/security.py` | لایه‌ی امنیتی |
| `studio/engine/` | موتور اسکرپ و `policy.py` |
| `tests/` | آزمون‌های سرتاسری |
| `deploy/` | Docker، Caddy، Nginx، systemd، اسکریپت‌ها |
| `docs/` | مستندات ([`../README.md`](../README.md)) |
| `prototype/` | پروتوتایپ مرجع ۳.۲ (مرجع قطعی رابط) |

## میان‌برها

`make dev`، `make local`، `make server`، `make check`، `make test`، `make docker-build`، `make docker-up`، `make backup`.

## آزمودن حالت سرور روی رایانه‌ی خود

```bash
CATALOG_STUDIO_MODE=server CATALOG_STUDIO_ADMIN_PASSWORD='Local-Test-Pass-1' CATALOG_STUDIO_ALLOWED_HOSTS=127.0.0.1 ./run.sh server
```
