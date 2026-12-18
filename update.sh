#!/usr/bin/env bash
# به‌روزرسانی درجا (لینوکس، مک، WSL و سرور با systemd): ./update.sh ~/Downloads/catalog-studio-vX.zip
# پوشه‌ی داده، .venv و .env دست نمی‌خورند؛ پیش از هر چیز پشتیبان ساخته می‌شود؛ مدل‌ها دوباره دانلود نمی‌شوند.
set -euo pipefail
cd "$(dirname "$0")"
export PYTHONUTF8=1
[ $# -ge 1 ] || { echo "نحوه‌ی استفاده: ./update.sh <فایل zip یا پوشه‌ی نسخه‌ی تازه>"; exit 2; }
PY=.venv/bin/python
[ -x "$PY" ] || PY=python3
"$PY" -m studio update "$1"
