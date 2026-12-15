# مدل داده

یک پایگاه داده‌ی SQLite (حالت WAL) در `CATALOG_STUDIO_DATA/studio.db`. جدول‌های هر ماژول پیشوند دارند و فقط با مهاجرت افزایشی
(`schema_migrations`) تغییر می‌کنند. جدول کامل ستون‌ها در [`03-database.md`](03-database.md)؛ این‌جا رابطه‌ها با نمودار آمده است.

## ۱. مسیر محصولات (نسخه‌ی پیشین؛ بدون تغییر)

```mermaid
erDiagram
  sources ||--o{ datasets : "استخراج"
  schemas ||--o{ datasets : "اسکیما"
  datasets ||--o{ items : "محصول خام"
  items ||--o{ incidents : "خطا"
  datasets }o--o{ wb_banks : "ورود به بانک تمیز"
  wb_banks ||--o{ wb_products : "محصول تمیز"
  ref_brands ||--o{ wb_products : "برند"
  ref_categories ||--o{ wb_products : "دسته"
  ref_categories ||--o{ ref_categories : "والد"
  tpl_outputs ||--o{ cat_catalogs : "الگوی خروجی"
  cat_catalogs ||--o{ cat_releases : "انتشار"
  cat_releases ||--o{ cat_release_items : "ردیف تغییرناپذیر"
  wb_products ||--o{ cat_release_items : ""
  wb_products ||--o{ dup_pairs : "تکراری"
```

## ۲. خودروها و گروه‌ها

```mermaid
erDiagram
  veh_brands ||--o{ veh_models : ""
  veh_models ||--o{ veh_trims : ""
  vsp_attrs ||--o{ vsp_dim_values : "مقدارهای طبقه (dim)"
  vsp_attrs ||--o{ vsp_values : "مقدار مشخصه"
  veh_brands ||--o{ vsp_values : "level=brand"
  veh_models ||--o{ vsp_values : "level=model"
  veh_trims ||--o{ vsp_values : "level=trim"
  vsp_sets ||--o{ vsp_sets : "گروهِ گروه‌ها (در rule)"
  vsp_values {
    string level "brand|model|trim"
    string key "مشخصه"
    string value
    string source "file|manual|ai"
    string status "ok|proposed"
  }
  vsp_sets {
    json rule "قاعده‌ی سازگاری؛ ممکن است به گروه‌های دیگر ارجاع دهد"
  }
```

- **واحد خودرو:** `t<trim_id>` یا برای مدل بی‌تیپ `m<model_id>`. مقدار مؤثر از برند ← مدل ← تیپ ارث می‌رسد.
- **قاعده‌ی سازگاری** (JSON، در رکوردها و گروه‌ها): `all | none | rules (groups[[cond]] + exclude) | set (set_ids) | derived`.
  شرط: `dim`، `attr`، `veh` و از ۳.۳ `set` (عضو یکی از گروه‌ها). گروه‌ها تودرتو و بدون دورند (`save_set` بررسی می‌کند).

## ۳. کاتالوگ خدمات و پکیج‌ها و دسته‌بندی‌ها

```mermaid
erDiagram
  tx_nodes ||--o{ tx_nodes : "والد"
  tx_relation_types ||--o{ tx_relations : "نوع"
  tx_nodes ||--o{ tx_relations : "a / b"
  tx_nodes ||--o{ c3_records : "category_id / group_id"
  c3_records ||--o{ c3_raw : "داده‌ی خام"
  c3_records ||--o{ c3_release_items : "نسخه‌ی کاتالوگ"
  c3_releases ||--o{ c3_release_items : ""
  c3_records }o--o{ vsp_sets : "compat_json (set)"
  c3_records {
    string kind "service|package"
    string stage "raw|editing|review|fix|ready|catalog"
    json values_json "فیلدهای پنل"
    json compat_json "قاعده‌ی سازگاری"
    json price_json "لایه‌ی قیمت و استانی"
    json components_json "اجزای پکیج"
  }
```

## ۴. رابط، کاربران و امنیت

```mermaid
erDiagram
  u3_kv {
    string key "col:services، stages، col:roles، user:<id>:…"
    json value
    int seq "ترتیب تغییر برای همگام‌سازی"
  }
  u3_passwords ||--|| u3_sessions : "user_id"
  u3_tokens }o--|| u3_passwords : "user_id"
  u3_map {
    string kind "vset، c3_service، dimv:<key>"
    string ui_id
    int domain_id
  }
```

- **`u3_kv`:** وضعیت رابط (همان مجموعه‌های پروتوتایپ) که برای همه‌ی کاربران مشترک است. پل داده (`ui3/bridge.py`) تغییرهای مجموعه‌های
  دامنه را روی جدول‌های بالا اعمال می‌کند و برعکس.
- **کاربران و نقش‌ها:** مجموعه‌های `col:users` و `col:roles` در `u3_kv`؛ رمز، نشست و کلید API در جدول‌های جدا (فقط هش).

## ۵. ردیابی و تاریخچه

| جدول | کار |
|---|---|
| `revisions` | عکس کامل و تفاوت هر ذخیره‌ی موجودیت نسخه‌دار، با کاربر و کانال؛ پایه‌ی بازگردانی |
| `history` | تغییر فیلدبه‌فیلد داده‌ی نسخه‌ی ۱ و رابطه‌های دسته‌بندی |
| `activity` | هر درخواست نوشتنی (رابط، API، MCP) با وضعیت و زمان |
| `logs`، `ai_calls` | گزارش رویدادها و هر درخواست هوش مصنوعی با هدف آن |
