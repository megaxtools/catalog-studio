#!/usr/bin/env bash
# اجرای استودیو روی لینوکس / WSL / macOS
#   ./run.sh          حالت محلی (پیش‌فرض)
#   ./run.sh dev      حالت توسعه (بارگذاری دوباره‌ی خودکار کد)
#   ./run.sh server   حالت سرور (برای آزمودن پیکربندی استقرار؛ روی سرور از systemd یا Docker استفاده کنید)
cd "$(dirname "$0")"
export PYTHONUTF8=1
export CATALOG_STUDIO_MODE="${1:-${CATALOG_STUDIO_MODE:-local}}"
if [ -f .env ] && [ "$CATALOG_STUDIO_MODE" = "server" ]; then set -a; . ./.env; set +a; fi
PY=.venv/bin/python
[ -x "$PY" ] || PY=python3
exec "$PY" -m studio
