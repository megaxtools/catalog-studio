# مستندات استودیوی کاتالوگ مگا

مستندات در پنج پوشه‌ی جدا نگه‌داری می‌شود. هر پوشه برای یک مخاطب است.

| پوشه | مخاطب | محتوا |
|---|---|---|
| [`guide/`](guide/01-start-here.md) | اپراتور و مدیر محتوا | راهنمای ساده‌ی کار با استودیو، قدم‌به‌قدم (داخل استودیو هم از دکمه‌ی «؟» باز می‌شود) |
| [`product/`](product/README.md) | مدیر محصول | سند محصول نسخه‌ی ۳ (چشم‌انداز، خودروها، سازگاری، قیمت، نقش‌ها، …)، داده‌ی مرجع و جدول وضعیت پیاده‌سازی |
| [`development/`](development/01-setup.md) | توسعه‌دهنده | راه‌اندازی محیط توسعه، حالت‌های اجرا، قواعد کد، ماژول تازه، رابط، آزمون‌ها و روند انتشار نسخه |
| [`engineering/`](engineering/01-architecture.md) | مهندس و معمار | معماری، ماژول‌ها، پایگاه داده و مدل داده، API و MCP، امنیت، نقش‌ها، سیاست اسکرپ، جریان کار، نمودارها |
| [`deploy/`](deploy/01-run-modes.md) | مدیر سرور | حالت‌های اجرا، استقرار با Docker یا systemd و Nginx، فهرست امنیتی، پشتیبان، به‌روزرسانی و نگه‌داری |

## نقشه‌ی سریع

- **می‌خواهم استودیو را روی رایانه‌ی خودم اجرا کنم:** [`deploy/01-run-modes.md`](deploy/01-run-modes.md) ← حالت `local`.
- **می‌خواهم روی سرور برای تیم مستقر کنم:** [`deploy/02-docker.md`](deploy/02-docker.md) یا [`deploy/03-linux-systemd-nginx.md`](deploy/03-linux-systemd-nginx.md)، سپس [`deploy/04-security-checklist.md`](deploy/04-security-checklist.md).
- **می‌خواهم نقش و کاربر تعریف کنم:** [`guide/11-users-roles.md`](guide/11-users-roles.md).
- **می‌خواهم کد را تغییر دهم:** [`development/01-setup.md`](development/01-setup.md) و [`engineering/01-architecture.md`](engineering/01-architecture.md).
- **نمودارها:** [`engineering/12-diagrams.md`](engineering/12-diagrams.md) (معماری، جریان درخواست، همگام‌سازی) و [`engineering/11-data-model.md`](engineering/11-data-model.md) (مدل داده).
