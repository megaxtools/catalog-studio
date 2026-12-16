# بسته‌ی داده‌ی واقعی (نسخه‌ی ۳.۶)

داده‌ی پایه‌ی استودیو از فایل‌های پنل مگا کارز می‌آید، نه از نمونه.

```mermaid
flowchart LR
  subgraph pack["studio/datapack (در گیت)"]
    C["categories.xlsx\n(scope: service، product، package)"]
    B["brands.xlsx"]
    S["services.xlsx"]
    P["package.xlsx"]
    O["products/engine-oil-r7\nproducts.json، تصاویر، سازگاری"]
  end
  C & S & P -->|"datapack build"| F["catalog3/data/services.json\nservice-packages.json\ntaxonomy/data/ia-3.9.json"]
  F -->|"seed نصب تازه / apply"| DB[("c3_records، tx_nodes")]
  C & B -->|"apply / seed"| REF[("ref_categories، ref_brands")]
  O -->|"apply / seed"| WB[("datasets، wb_banks، wb_products، cat_catalogs")]
  F --> UI["/v3/data.js رابط تازه"]
  O --> UI
```

## ساخت (`modules/datapack/build.py`)

| خروجی | از | قاعده |
|---|---|---|
| `services.json` | `services.xlsx` | ستون‌های پنل (نوع‌ها: بولی، پول با چهار رقم اعشار، عدد). `min_price` = `suggested_price_min`. `category_slug`، `image_keys`، `specifications` و `vehicle_class_ids` از رکورد قبلیِ هم‌اسلاگ. |
| `service-packages.json` | `package.xlsx` + دسته‌های `scope=package` | گروه از `category_id`؛ کد گروه از کد قبلی هم‌اسلاگ. اجزا، مدل قیمت، بازه‌ی اجرت، مدت، متغیرها و نرخ مصوب از پکیج قبلی هم‌اسلاگ. فرادادهٔ سند (انواع، مدل‌های قیمت، قواعد) می‌ماند. |
| `ia-3.9.json` | دسته‌های `scope=service` و `product` | کد گره (`G01`، `G01-C01`، `P03-C10` …) از گره قبلی هم‌اسلاگ؛ گره تازه کد تازه می‌گیرد. گره‌های خدمت فقط برای خدمت‌های موجود (شامل و شامل‌نشدن از ستون‌های پنل)؛ رابطه‌های گره‌های حذف‌شده می‌روند. |

ستون‌های نگه‌داشته‌ی هر رکورد در `_kept_from_previous` ثبت می‌شود؛ ساخت دوباره همان خروجی را می‌دهد (پایدار).

## جایگزینی (`modules/datapack/service.py`)

`apply(parts)` با بخش‌های `products`، `refs`، `taxonomy`، `catalog3` و `ui`:

1. پشتیبان کامل (`backup.create(auto=True)`).
2. **products:** حذف کاتالوگ‌ها و انتشارها، بانک‌های تمیز (با فایل‌ها) و بانک‌های داده‌ی خام.
3. **refs:** حذف برندها و دسته‌های فهرست مرجع (با ریویژن، برگ‌ها پیش از والد) و ورود از فایل (`refdata.import_rows`).
4. **taxonomy:** هم‌گام‌سازی با `ia-3.9.json` بر اساس (نوع، اسلاگ): به‌روزرسانی نام و ترتیب، جابه‌جایی، ساخت تازه‌ها، حذف بقیه و رابطه‌هایشان.
5. **catalog3:** حذف نرم همه‌ی خدمات و پکیج‌ها (ریویژن `delete`) و لایه‌ی خام، ورود دوباره با `import_r1(..., release_title=…)` و یک انتشار تازه.
6. **products (ورود):** بانک داده‌ی خام (نسخه‌ی صفر)، بانک تمیز «تأییدشده» با تصاویر (`_add_image`)، برند و دسته با `refdata.resolve`، سازگاری از `slug_path` بانک خودروها، کاتالوگ «روغن موتور» با الگوی پیش‌فرض.
7. **ui:** پاک کردن کلیدهای ذخیره‌ی مشترک این بخش‌ها و نشانهٔ `datapack` تا رابط‌های باز دوباره بارگذاری شوند.

«refs» بدون «products» رد می‌شود وقتی محصول بانک تمیز هست (برند و دسته به محصول وصل‌اند).

نصب تازه: `seed()` (در `init` ماژول) فهرست مرجع و محصولات را در پس‌زمینه وارد می‌کند؛ با `CATALOG_STUDIO_DATAPACK=off` نه.

## مسیرها

| مسیر | سطح |
|---|---|
| `GET /api/v3/datapack` | تنظیمات، مشاهده |
| `POST /api/v3/datapack/apply` | تنظیمات، دسترسی کامل |
| `GET /api/v3/datapack/file/{path}` | محصولات، مشاهده (فقط درون پوشه‌ی بسته) |

MCP: `datapack_status`، `datapack_apply` (مخرب). خط فرمان: `python -m studio datapack status|apply [بخش‌ها]|build`.
