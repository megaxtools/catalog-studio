#!/usr/bin/env bash
# ارتقای نصب سرور (systemd) به نسخه‌ی تازه: sudo bash deploy/scripts/upgrade-server.sh /path/to/catalog-studio-vX.zip
# سرویس متوقف، کد جایگزین (داده‌ی /var/lib/catalog-studio و .venv دست نمی‌خورند)، بسته‌ها فقط در صورت تغییر نصب، سرویس دوباره روشن.
# مهاجرت داده در نخستین اجرا خودکار و پس از پشتیبان کامل انجام می‌شود؛ مدل‌ها دوباره دانلود نمی‌شوند.
set -euo pipefail
SRC="${1:?مسیر فایل zip یا پوشه‌ی نسخه‌ی تازه را بدهید}"
APP=/opt/catalog-studio
set -a; [ -f /etc/catalog-studio.env ] && . /etc/catalog-studio.env; set +a
systemctl stop catalog-studio
sudo -u studio --preserve-env=CATALOG_STUDIO_DATA,PLAYWRIGHT_BROWSERS_PATH "$APP/.venv/bin/python" -m studio update "$SRC" || { systemctl start catalog-studio; exit 1; }
if [ -d "$APP/.ms-playwright" ]; then PLAYWRIGHT_BROWSERS_PATH="$APP/.ms-playwright" sudo -u studio --preserve-env=PLAYWRIGHT_BROWSERS_PATH "$APP/.venv/bin/python" -m playwright install chromium; fi
# پورت یکپارچه‌ی ۳.۸.۲ (8865): نصب‌هایی که با 8765 ساخته شده‌اند در فایل محیط و Nginx یک‌جا جابه‌جا می‌شوند (با نسخه‌ی پشتیبان .bak)
NGX=/etc/nginx/sites-available/catalog-studio
if [ -f /etc/catalog-studio.env ] && grep -q '^CATALOG_STUDIO_PORT=8765' /etc/catalog-studio.env; then
  cp /etc/catalog-studio.env /etc/catalog-studio.env.bak
  sed -i 's/^CATALOG_STUDIO_PORT=8765/CATALOG_STUDIO_PORT=8865/' /etc/catalog-studio.env
  echo "پورت استودیو در /etc/catalog-studio.env به 8865 رفت."
fi
if [ -f "$NGX" ] && grep -q '127.0.0.1:8765' "$NGX"; then
  cp "$NGX" "$NGX.bak"
  sed -i 's/127\.0\.0\.1:8765/127.0.0.1:8865/g' "$NGX"
  if nginx -t; then systemctl reload nginx; echo "Nginx به پورت 8865 وصل شد."; else cp "$NGX.bak" "$NGX"; [ -f /etc/catalog-studio.env.bak ] && cp /etc/catalog-studio.env.bak /etc/catalog-studio.env; echo "پیکربندی Nginx نامعتبر بود؛ پورت همان 8765 ماند." >&2; fi
fi
systemctl start catalog-studio
sleep 3
sudo -u studio --preserve-env=CATALOG_STUDIO_DATA "$APP/.venv/bin/python" -m studio upgrade-status || true
