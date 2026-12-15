# استقرار مستقیم روی لینوکس (systemd + Nginx)

برای سرورهایی که Docker ندارند. اسکریپت `deploy/scripts/install-server.sh` همه‌ی گام‌ها را انجام می‌دهد:

```bash
sudo bash deploy/scripts/install-server.sh catalog.example.com
```

## گام‌ها (همان کار اسکریپت)

1. کاربر سیستمی `studio` و پوشه‌های `/opt/catalog-studio` (برنامه) و `/var/lib/catalog-studio` (داده).
2. محیط مجازی پایتون، وابستگی‌ها و Chromium پلی‌رایت (`--with-deps`).
3. فایل تنظیمات `/etc/catalog-studio.env` از روی `.env.example` (دسترسی ۶۰۰).
4. سرویس systemd از `deploy/systemd/catalog-studio.service` (با سخت‌سازی: `ProtectSystem=strict`، `NoNewPrivileges`، …).
5. پیکربندی Nginx از `deploy/nginx/catalog-studio.conf` (TLS، HSTS، محدودیت نرخ ورود، SSE برای MCP).
6. گواهی HTTPS با certbot:

```bash
sudo certbot --nginx -d catalog.example.com
```

## رمز آغازین

اگر `CATALOG_STUDIO_ADMIN_PASSWORD` را در `/etc/catalog-studio.env` نگذاشته باشید، رمز تصادفی در
`/var/lib/catalog-studio/initial-admin-password.txt` نوشته می‌شود. پس از اولین ورود رمز را عوض کنید و فایل را پاک کنید. رمز را از خط
فرمان هم می‌شود تعیین کرد:

```bash
sudo -u studio env $(sudo cat /etc/catalog-studio.env | xargs) /opt/catalog-studio/.venv/bin/python -m studio passwd admin
```

## مدیریت سرویس

```bash
sudo systemctl status catalog-studio
```

```bash
sudo journalctl -u catalog-studio -f
```

```bash
sudo systemctl restart catalog-studio
```
