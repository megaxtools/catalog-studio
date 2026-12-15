# جریان کار، استخراج و ورود از رابط تازه (نسخه‌ی ۳.۴)

## نمای کلی

```mermaid
flowchart LR
  UI["رابط تازه\n(اجرا، گزارش، بازبینی)"] --> API["/api/v3/workflows"]
  MCP["ابزارهای MCP\nworkflow_*"] --> API
  CRON["زمان‌بند (هر ۲۰ ثانیه)\ncron، بانک خام تازه، c3_raw تازه"] --> R
  HOOK["Webhook\n/{wid}/hook?token="] --> R
  LIS["LISTENERS catalog3\n(ویرایش، تغییر مرحله)"] --> R
  API --> R["Runner\n(سقف ۳ اجرای هم‌زمان)"]
  R --> RUN["Run.walk\n(گراف گام‌ها)"]
  RUN -->|"engine.api: درخواست ASGI درون‌برنامه‌ای\nبا توکن داخلی و کانال workflow"| APP["مسیرهای خود استودیو\n(اعتبارسنجی، ریویژن، پل داده)"]
  RUN --> DB[("wf_runs، wf_tasks، wf_state")]
```

- ماژول `studio/modules/workflows/` (نیازمند `ui3`). جدول‌ها: `wf_runs` (پارامتر، زمینه، گزارش، آمار، نسخه‌ی تعریف)، `wf_tasks`
  (وظیفه‌ی بازبینی انسانی با گام بعد و رکورد)، `wf_state` (راز Webhook و شمارنده‌های «تازه دیده‌شده»).
- تعریف جریان‌ها: `seed.WORKFLOWS` + تغییرهای رابط در `col:workflows` (همان قالب پروتوتایپ: `nodes` با `type/x/y/cfg`، `edges`
  به شکل `[from, to, port]`). `/v3/boot.js` همان seed را به رابط می‌دهد تا هر دو سو یک منبع داشته باشند. چارچوب‌ها هم همین‌طور.
- **اجرای گام‌ها با API خود استودیو:** `engine.api()` درخواست ASGI می‌سازد؛ پس هر گام همان اعتبارسنجی، ریویژن (actor = `workflow`)،
  سیاست ضدمسدودی اسکرپ و پل داده‌ی مسیرهای عادی را دارد و راه میان‌بری برای نوشتن مستقیم در DB نیست.

## معنای اجرا

| نوع گام | رفتار |
|---|---|
| دسته‌ای (`extract`، `bank`، `catalog`، `add_release`، `price`، `recompute`، `hook_out`، `notify`، `wait`) | یک بار برای همه‌ی اجرا |
| رکوردی (`ai_fill`، `rembg`، `gen_image`، `compat_sug`، `evaluate`، `cond`، `stage`، `setfield`، `human`) | برای هر رکورد جدا؛ خطای یک رکورد فقط مسیر همان رکورد را می‌بندد |
| پیوند | گام دسته‌ای پس از گام‌های رکوردی صبر می‌کند تا همه‌ی مسیرها برسند (`JOIN_NODES`) |

- رکوردها: خدمات و پکیج‌ها از `record_ids` یا `stage` و `limit`؛ محصولات از بانک تمیز (`bank_id` یا خروجی گام `bank`)؛ خودروها
  واحدهایی که فیلدهای گام AI را ندارند (مقدار با `status=proposed`).
- `cond`: عبارت امن (`safe_expr`، فقط نام، عدد، مقایسه، and/or/not) روی `score`، `blocked`، `images`، … .
- `human`: وظیفه در `wf_tasks`؛ اجرا `waiting` می‌شود. `decide` (approve/reject) مسیر همان رکورد را از گام بعد ادامه می‌دهد.
- لغو: `cancel` پرچم را می‌زند و حلقه‌ها پیش از هر گام بررسی می‌کنند. اجرای نیمه‌کاره هنگام شروع دوباره‌ی استودیو `failed` می‌شود.

## API و MCP

| مسیر | کار |
|---|---|
| `GET/POST /api/v3/workflows` | فهرست با آخرین اجرا و تعداد؛ ذخیره (با ریویژن) |
| `POST /api/v3/workflows/{id}/run` | اجرا: `record_ids`، `stage`، `limit`، `url`، `source_id`، `dataset_id`، `bank_id`، `wait` |
| `GET /api/v3/workflows/runs[?wf=&active=1]`، `GET …/runs/{id}`، `POST …/runs/{id}/cancel` | اجراها، گزارش، لغو |
| `GET /api/v3/workflows/tasks`، `POST …/tasks/{id}` | وظیفه‌های بازبینی و تصمیم (بخش «صف بازبینی») |
| `POST /api/v3/workflows/{id}/hook?token=` | Webhook عمومی با توکن HMAC هر جریان |
| `POST /api/v3/io/import` | ورود فایل هر بخش (`dry_run` برای پیش‌نمایش) |
| `POST /api/v3/scrape/start`، `GET /api/v3/scrape/overview` | استخراج و نمای بانک‌ها، کاتالوگ‌ها و منابع |
| `/api/v3/pipe/*` | دروازه‌ی مسیرهای محصولات (`datasets`، `wb/*`، `cat/*`) با سطح بخش «منابع» یا «محصولات» |

MCP: `workflow_list`، `workflow_save`، `workflow_run`، `workflow_runs`، `workflow_tasks`، `workflow_task_decide`، `io_import`،
`scrape_start`، `scrape_overview`.

## رابط

- `static3/js/pages_pipeline.js`: صفحه‌های واقعی محصولات (`#/p/new`، `#/p/datasets[/ds-N]`، `#/p/clean[/wb-N]`، `#/p/catalogs`) که با
  `App.routes.unshift` پیش از مسیرهای پروتوتایپ ثبت می‌شوند؛ `runDialog` (پنجره‌ی اجرا بر اساس نوع جریان)، `runDrawer` (گزارش زنده)،
  `wfTasksHTML` (وظیفه‌ها بالای صف بازبینی)، `scrapeDialog` (کارت اسکرپرها).
- `editors.js` → `ioDialog`: فایل با FileReader به data URL، پیش‌نمایش سرور، سپس اعمال.
- `pages_flow.js`: آمار واقعی آخرین اجرا، دکمه‌ی «اجرا»، گام‌های `bank` و `catalog`.
- آزمون: `tests/e2e_v34.py` (موتور، محرک‌ها، API و MCP) و `tests/e2e_ui34.py` (رابط؛ پورت ۸۷۸۳).

## ویرایش محصول و ویرایشگر تصویر (۳.۵)

- `static3/js/pages_product.js`: صفحه‌ی `#/p/clean/wb-N/p-M` با چهار زبانه (اطلاعات، تصاویر، نسخه‌ها، داده‌ی خام). همه‌ی درخواست‌ها از
  دروازه‌ی `/api/v3/pipe/` می‌روند که حالا `wb/products/{id}/images/*`، `sources`، `revisions` (فقط `entity=product`)، `ref/brand|category`
  و `vehicles/search` را هم با سطح بخش «محصولات» باز می‌کند. بازگردانی نسخه «دسترسی کامل» می‌خواهد.
- تصاویر از `/api/v3/wbimg/{pid}/{iid}/{final|base|raw}` خوانده می‌شوند (سطح مشاهده‌ی محصولات؛ مسیر بیرون از پوشه‌ی workbench رد می‌شود).
- ویرایشگر تصویر (`mountImageEditor`، `openImageEditor`، `mediaEditor`) چیدمان «استودیوی تصویر» پروتوتایپ را دارد و دستور ویرایش سرور را
  می‌سازد؛ سرور (`modules/image_editor`) همان دستور را روی نسخه‌ی پیش از ویرایش (خام یا بدون پس‌زمینه) اجرا و تصویر نهایی را تراز می‌کند.
