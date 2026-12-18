# استودیوی کاتالوگ مگا — ایمیج سرور (حالت server)
# ساخت:  docker build -t mega-catalog-studio:3.8.1 .
# اجرا:  docker compose up -d   (فایل docker-compose.yml و .env را ببینید)
FROM python:3.12-slim-bookworm

ENV PYTHONUNBUFFERED=1 PYTHONUTF8=1 PIP_NO_CACHE_DIR=1 \
    CATALOG_STUDIO_MODE=server CATALOG_STUDIO_HOST=0.0.0.0 CATALOG_STUDIO_PORT=8765 \
    CATALOG_STUDIO_DATA=/data PLAYWRIGHT_BROWSERS_PATH=/ms-playwright

WORKDIR /app
COPY requirements.txt constraints.txt ./
# libatomic1: درایور Node نسخه‌های تازه‌ی Playwright بدون آن در ایمیج slim اجرا نمی‌شود
RUN apt-get update && apt-get install -y --no-install-recommends libatomic1 \
 && pip install -r requirements.txt -c constraints.txt \
 && python -m playwright install --with-deps chromium \
 && rm -rf /var/lib/apt/lists/*

COPY studio ./studio
COPY docs ./docs
COPY mcp_server.py ./

# کاربر بدون دسترسی ریشه؛ داده فقط در /data
RUN useradd --system --uid 10001 --home /app studio && mkdir -p /data && chown -R studio:studio /data /ms-playwright
USER studio
VOLUME ["/data"]
EXPOSE 8765
HEALTHCHECK --interval=30s --timeout=5s --start-period=60s --retries=3 \
  CMD python -c "import urllib.request,sys; sys.exit(0 if urllib.request.urlopen('http://127.0.0.1:8765/api/health', timeout=4).status == 200 else 1)"
CMD ["python", "-m", "studio"]
