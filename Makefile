# میان‌برهای توسعه و استقرار (لینوکس/WSL/macOS)
.PHONY: install dev local server test check docker-build docker-up docker-logs backup

install:        ## نصب وابستگی‌ها در .venv
	bash install.sh
dev:            ## حالت توسعه (بارگذاری دوباره‌ی خودکار)
	./run.sh dev
local:          ## حالت محلی
	./run.sh local
server:         ## آزمودن حالت سرور روی همین رایانه
	./run.sh server
check:          ## بررسی پیکربندی سرور
	CATALOG_STUDIO_MODE=server .venv/bin/python -m studio check
test:           ## همه‌ی آزمون‌ها (یکی‌یکی؛ هرگز هم‌زمان)
	for t in e2e e2e_features e2e_mcp e2e_ai13 e2e_align14 e2e_ai15 e2e_catalog16 e2e_defaults161 e2e_v2 e2e_ref21 e2e_v32 e2e_ui32 e2e_v33 e2e_v34 e2e_ui34 e2e_ui35 e2e_data36 e2e_status37; do .venv/bin/python tests/$$t.py || exit 1; done
docker-build:
	docker build -t mega-catalog-studio:3.8.2 .
docker-up:
	docker compose up -d --build
docker-logs:
	docker compose logs -f studio
backup:
	.venv/bin/python -m studio backup "پشتیبان دستی"
