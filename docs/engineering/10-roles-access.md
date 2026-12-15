# نقش‌ها و سطح دسترسی

## مدل

```mermaid
erDiagram
  USER ||--|| ROLE : "یک نقش"
  ROLE ||--o{ SECTION_LEVEL : "برای هر بخش"
  USER ||--o{ API_TOKEN : "کلیدهای API"
  USER ||--o{ SESSION : "نشست‌ها"
  SECTION_LEVEL {
    string section "dash، services، vsets، …"
    string level "none | view | edit | full"
  }
```

- **کاربر:** `col:users` در ذخیره‌ی مشترک (`u3_kv`) + کاربر آغازین `u1` (مدیر سیستم). رمز در `u3_passwords`، نشست در `u3_sessions`، کلید API در `u3_tokens`.
- **نقش:** `access.SEED_ROLES` + تغییرات `col:roles`. هر نقش: `id`، `n` (عنوان)، `d` (تعریف)، `color`، `lv` (سطح هر بخش). نقش `admin` قفل و همیشه `full` است.
- **بخش‌ها:** `access.SECTIONS` = همه‌ی اجزای منوی رابط + «رابط نسخه‌ی پیشین» (`legacy`).

## سطح‌ها

| سطح | کارهای رابط (`ACTION_LEVEL`) | API |
|---|---|---|
| `none` | بخش در منو نیست | ۴۰۳ |
| `view` | دیدن، خروجی | `GET` |
| `edit` | + ساختن، ویرایش، درون‌ریزی | + `POST`، `PUT`، `PATCH` |
| `full` | + تأیید، انتشار، حذف، ادغام | + `DELETE` و مسیرهای `release`، `merge`، `restore`، `revert`، `approve`، `stage`، `bulk` |

## اجرای سطح در سرور

```mermaid
sequenceDiagram
  participant C as کاربر/کلید API
  participant S as SecurityMiddleware
  participant A as access
  participant H as مسیر
  C->>S: PATCH /api/v3/catalog/service/12
  S->>S: کاربر از کوکی یا Bearer
  S->>A: section_for_path → services، need_for → edit
  A-->>S: سطح نقش برای services
  alt سطح کافی
    S->>H: اجرای درخواست
  else
    S-->>C: ۴۰۳ «نقش شما برای «خدمات» دسترسی «ویرایش» ندارد»
  end
```

- **ذخیره‌ی مشترک رابط:** `/api/v3/ui/ops` هر عملیات را با `access.section_for_key` می‌سنجد (افزودن و ویرایش رکورد: `edit`؛ حذف رکورد: `full`؛
  مرحله‌ی `ready`/`live`: `full`). خواندن (`boot.js`، `changes`، `kv`) فقط کلیدهای بخش‌هایی را می‌دهد که نقش دست‌کم «مشاهده» دارد.
- **کاربران و نقش‌ها:** فقط با `full` روی بخش `users`؛ هر کاربر فقط «آخرین ورود» و رمز خودش را می‌نویسد.
- **رابط:** `Auth.can(بخش، کار)` در `model.js` همان جدول سطح‌ها را دارد و منو و دکمه‌ها را پنهان می‌کند؛ ولی مرز امنیتی سرور است.

## API و MCP

| مسیر | کار |
|---|---|
| `GET /api/v3/auth/roles` | نقش‌ها با سطح، فهرست بخش‌ها و سطح‌ها |
| `POST /api/v3/auth/roles` | ساخت یا ویرایش نقش `{id?, n, d, color, lv: {بخش: سطح}}` |
| `DELETE /api/v3/auth/roles/{id}` | حذف نقشی که کاربر ندارد |
| `GET/POST /api/v3/auth/users` | فهرست، ساخت یا ویرایش کاربر `{id?, name, un, role, on, pw}` |
| `POST /api/v3/auth/password` | رمز خود (`current` روی سرور) یا رمز دیگران (مدیر) |
| `GET/POST /api/v3/auth/my-tokens`، `DELETE …/{id}` | کلیدهای API خود |
| `POST /api/v3/auth/sessions/logout-all` | بستن نشست‌ها |

ابزارهای MCP: `role_list`، `role_save`، `user_list`، `user_save` (در `studio/mcp_v3.py`).
