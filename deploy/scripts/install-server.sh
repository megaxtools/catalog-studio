#!/usr/bin/env bash
# نصب روی سرور لینوکس (Ubuntu 22.04/24.04) بدون Docker: کاربر سیستمی، venv، Chromium، systemd و Nginx
# اجرا با sudo از ریشه‌ی مخزن:  sudo bash deploy/scripts/install-server.sh catalog.example.com
set -euo pipefail
DOMAIN="${1:?دامنه را بدهید: install-server.sh catalog.example.com}"
APP=/opt/catalog-studio
DATA=/var/lib/catalog-studio
apt-get update && apt-get install -y python3 python3-venv nginx certbot python3-certbot-nginx
id studio >/dev/null 2>&1 || useradd --system --home "$APP" --shell /usr/sbin/nologin studio
mkdir -p "$APP" "$DATA"
cp -r studio docs mcp_server.py requirements.txt constraints.txt update.sh deploy "$APP"/
python3 -m venv "$APP/.venv"
"$APP/.venv/bin/pip" install --upgrade pip
"$APP/.venv/bin/pip" install -r "$APP/requirements.txt" -c "$APP/constraints.txt"
(cd "$APP" && .venv/bin/python -c "from studio import upgrade; open('.venv/.req-sha','w').write(upgrade.req_sha())")
PLAYWRIGHT_BROWSERS_PATH="$APP/.ms-playwright" "$APP/.venv/bin/python" -m playwright install --with-deps chromium
chown -R studio:studio "$APP" "$DATA"
if [ ! -f /etc/catalog-studio.env ]; then
  sed -e "s#catalog.example.com#$DOMAIN#g" -e "s#^CATALOG_STUDIO_DATA=.*#CATALOG_STUDIO_DATA=$DATA#" .env.example > /etc/catalog-studio.env
  echo "PLAYWRIGHT_BROWSERS_PATH=$APP/.ms-playwright" >> /etc/catalog-studio.env
  chmod 600 /etc/catalog-studio.env
fi
cp deploy/systemd/catalog-studio.service /etc/systemd/system/
systemctl daemon-reload && systemctl enable --now catalog-studio
sed "s#catalog.example.com#$DOMAIN#g" deploy/nginx/catalog-studio.conf > /etc/nginx/sites-available/catalog-studio
ln -sf /etc/nginx/sites-available/catalog-studio /etc/nginx/sites-enabled/catalog-studio
echo "گواهی HTTPS:  certbot --nginx -d $DOMAIN   سپس  systemctl reload nginx"
echo "رمز آغازین مدیر: $DATA/initial-admin-password.txt (پس از اولین ورود عوضش کنید و فایل را پاک کنید)"
