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
systemctl start catalog-studio
sleep 3
sudo -u studio --preserve-env=CATALOG_STUDIO_DATA "$APP/.venv/bin/python" -m studio upgrade-status || true
