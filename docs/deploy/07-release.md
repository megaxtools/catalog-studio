# انتشار نسخه

1. **شاخه:** هر نسخه شاخه‌ی خودش را دارد (`v3.2`، `v3.3`، …). نسخه‌ی minor برای قابلیت تازه، patch برای اصلاح.
2. **شماره‌ی نسخه:** `studio/config.py` (`VERSION`) و `studio/mcp_core.py` (`SERVER_VERSION`) با هم؛ `Dockerfile`/`docker-compose.yml` (برچسب ایمیج).
3. **آزمون:** همه‌ی مجموعه‌ها سبز (`make test`؛ یکی‌یکی، هرگز هم‌زمان).
4. **مستندات:** «تازه‌های نسخه» و «ساختار کد» در README، جدول وضعیت در `docs/product/README.md`، راهنمای کاربر و مستندات مهندسی.
5. **بسته‌ی نصبی:**

```bash
git archive --format=zip --prefix=catalog-studio-v3.3.0/ -o catalog-studio-v3.3.0.zip v3.3
```

6. **ایمیج:**

```bash
docker build -t mega-catalog-studio:3.3.0 .
```

7. **یادداشت انتشار:** تغییرها، مهاجرت‌ها و گام‌های به‌روزرسانی برای مدیر سرور.
