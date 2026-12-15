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
cd catalog-studio && git checkout v3.3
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
