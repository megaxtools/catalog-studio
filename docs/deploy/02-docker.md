# استقرار با Docker Compose (پیشنهادی)

استودیو و Caddy (برای HTTPS خودکار) در دو کانتینر. داده در یک volume می‌ماند.

## پیش‌نیاز

- سرور لینوکس (Ubuntu 22.04 یا 24.04) با دست‌کم ۲ هسته، ۴ گیگابایت حافظه و ۲۰ گیگابایت دیسک.
- Docker و افزونه‌ی Compose (`docker compose version`).
- یک دامنه یا زیردامنه (مثلاً `catalog.example.com`) که رکورد A آن به IP سرور اشاره کند؛ درگاه‌های ۸۰ و ۴۴۳ باز باشند.

## گام‌ها

```bash
git clone https://github.com/megaxtools/catalog-studio.git
```

```bash
cd catalog-studio && git checkout v3.8
```

```bash
cp .env.example .env && chmod 600 .env
```

در `.env` این‌ها را پر کنید: `STUDIO_DOMAIN`، `CATALOG_STUDIO_PUBLIC_URL`، `CATALOG_STUDIO_ALLOWED_HOSTS` و `CATALOG_STUDIO_ADMIN_PASSWORD`
(دست‌کم ۱۰ نویسه). سپس:

```bash
docker compose up -d --build
```

```bash
docker compose logs -f studio
```

بعد از چند ثانیه `https://catalog.example.com` را باز کنید، با `admin` و رمز `.env` وارد شوید، از منوی کاربر رمز را عوض کنید و از
«سیستم ← کاربران و نقش‌ها» نقش‌ها و کاربران تیم را بسازید.

## داده‌ی واقعی

در نخستین اجرا دسته‌ها، برندها، خدمات، پکیج‌ها و محصولات روغن موتور از بسته‌ی داده‌ی واقعی (فایل‌های پنل) خودکار وارد می‌شوند (حدود یک دقیقه).
اگر استودیو را روی داده‌ی نسخه‌ی قبلی به‌روز کرده‌اید، داده‌ی قبلی این بخش‌ها را یک بار جایگزین کنید (پیش از آن خودکار پشتیبان گرفته می‌شود):

```bash
docker compose exec studio python -m studio datapack apply
```

همین کار از رابط هم ممکن است: «سیستم ← تنظیمات ← داده ← جایگزینی با بسته‌ی داده».

## چه چیزی کجاست

| مورد | محل |
|---|---|
| پایگاه داده، تصاویر، انتشارها، پشتیبان‌ها | volume `studio-data` (در کانتینر: `/data`) |
| گواهی HTTPS | volume `caddy-data` |
| پیکربندی Caddy | `deploy/caddy/Caddyfile` |

## سخت‌سازی کانتینر

کانتینر استودیو با کاربر بدون دسترسی ریشه (`uid 10001`)، فایل‌سیستم فقط‌خواندنی (جز `/data` و `/tmp`)، بدون قابلیت‌های لینوکس
(`cap_drop: ALL`) و `no-new-privileges` اجرا می‌شود و درگاه آن فقط برای Caddy باز است.

## به‌روزرسانی

```bash
docker compose exec studio python -m studio backup "پیش از به‌روزرسانی"
```

```bash
git pull && docker compose up -d --build
```

مهاجرت پایگاه داده افزایشی است و هنگام شروع خودکار اجرا می‌شود.

## رفع اشکال ساخت

- **`429 Too Many Requests` هنگام دریافت `python` یا `caddy` از Docker Hub:** سقف دریافت ناشناس پر شده است. یا با `docker login` وارد شوید،
  یا ایمیج پایه را از آینه بگیرید و برچسب بزنید و ساخت را بدون دریافت دوباره اجرا کنید:

```bash
docker pull mirror.gcr.io/library/python:3.12-slim-bookworm && docker tag mirror.gcr.io/library/python:3.12-slim-bookworm python:3.12-slim-bookworm
```

```bash
docker pull mirror.gcr.io/library/caddy:2.8 && docker tag mirror.gcr.io/library/caddy:2.8 caddy:2.8
```

```bash
docker compose build --pull=false && docker compose up -d
```

- **`libatomic.so.1: cannot open shared object file`:** در نسخه‌ی ۳.۵.۱ رفع شده است (Dockerfile آن را نصب می‌کند).
- **سلامت کانتینر:** `docker compose ps` باید کنار `studio` عبارت `healthy` را نشان دهد؛ اگر نه، `docker compose logs studio` را ببینید.
