#!/usr/bin/env bash
# پشتیبان شبانه (cron): 30 2 * * * /opt/catalog-studio/deploy/scripts/backup.sh
set -euo pipefail
cd "$(dirname "$0")/../.."
set -a; [ -f /etc/catalog-studio.env ] && . /etc/catalog-studio.env; set +a
.venv/bin/python -m studio backup "پشتیبان شبانه"
