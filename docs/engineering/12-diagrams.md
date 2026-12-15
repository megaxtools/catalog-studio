# نمودارهای فنی

## ۱. زمینه (Context)

```mermaid
flowchart TB
  subgraph users[کاربران]
    OP[اپراتور و ویراستار]
    AD[مدیر استودیو]
    AG[ایجنت هوش مصنوعی\nClaude Code، Cursor، …]
  end
  ST[استودیوی کاتالوگ مگا]
  SRC[فروشگاه‌ها و منابع داده]
  AI[سرویس‌های هوش مصنوعی\nOpenAI-compatible، Anthropic، Gemini]
  PANEL[پنل ادمین مگا کارز]
  OP & AD -->|مرورگر، HTTPS| ST
  AG -->|MCP، کلید API| ST
  ST -->|اسکرپ با سیاست ضدمسدودی| SRC
  ST -->|درخواست با برچسب هدف| AI
  ST -->|بسته‌ی انتشار JSON/CSV/Excel/ZIP| PANEL
```

## ۲. اجزا (Containers)

```mermaid
flowchart LR
  subgraph server[سرور]
    RP[Caddy / Nginx\nTLS، محدودیت نرخ]
    subgraph app[پروسه‌ی استودیو — uvicorn + Starlette]
      SEC[security.py]
      UI3[رابط ۳ — static3\nsync.js]
      LEG[رابط پیشین — static]
      API[مسیرهای API\napi.py، api_v2.py، ماژول‌ها]
      MCP[MCP — /mcp و SSE]
      MOD[ماژول‌ها\nvehicle_specs، taxonomy، catalog3، ui3، …]
      ENG[موتور اسکرپ\nfetcher + policy]
      JOB[کارهای پس‌زمینه\nصف، AI، تصویر، انتشار]
    end
    DB[(SQLite WAL\nstudio.db)]
    FS[(پوشه‌ی داده\nتصاویر، انتشارها، پشتیبان)]
  end
  RP --> SEC --> UI3 & LEG & API & MCP
  MCP -->|کلید کاربر| API
  API --> MOD --> DB
  MOD --> FS
  JOB --> ENG
  JOB --> DB
```

## ۳. جریان یک درخواست نوشتنی

```mermaid
sequenceDiagram
  participant B as مرورگر
  participant P as پراکسی
  participant S as SecurityMiddleware
  participant M as ماژول (مثلاً catalog3)
  participant R as revisions
  participant K as u3_kv (پل)
  B->>P: PATCH /api/v3/catalog/service/5 (کوکی + X-Studio-Client)
  P->>S: X-Forwarded-For/Proto
  S->>S: نرخ، کاربر، CSRF، سطح «ویرایش» برای «خدمات»
  S->>M: update()
  M->>R: record(snapshot، diff، کاربر)
  M->>K: LISTENERS → فیلدهای تغییرکرده در col:services
  M-->>B: رکورد تازه
  Note over K: مرورگرهای دیگر با /api/v3/ui/changes تغییر را می‌گیرند
```

## ۴. همگام‌سازی رابط

```mermaid
sequenceDiagram
  participant U1 as کاربر ۱ (رابط)
  participant SV as سرور
  participant BR as bridge.py
  participant U2 as کاربر ۲ (رابط)
  U1->>SV: GET /v3/boot.js (فقط کلیدهای مجاز نقش)
  U1->>U1: Col.update ← Store.save ← تفاوت به‌صورت عملیات col
  U1->>SV: POST /api/v3/ui/ops [{k:"col:services", op:"col", u:{svc-9:{title}}}]
  SV->>SV: check_ops (سطح بخش هر کلید)
  SV->>BR: on_ui_change → catalog3.update (+ ریویژن)
  loop هر ۴ ثانیه
    U2->>SV: GET /api/v3/ui/changes?since=seq
    SV-->>U2: کلیدهای تازه
    U2->>U2: rebuild مجموعه‌ها و نمایش دوباره
  end
```

## ۵. چرخه‌ی داده‌ی کاتالوگ

```mermaid
stateDiagram-v2
  [*] --> raw: داده‌ی خام (اسکرپ، فایل، AI، MCP)
  raw --> editing: ویرایش در کارگاه
  editing --> review
  review --> fix: معیار ارزیابی رد شد
  fix --> editing
  review --> ready: تأیید (دسترسی کامل)
  ready --> catalog: انتشار نسخه‌دار r<n>
  catalog --> editing: پیش‌نویس تازه (نسخه‌ی کاتالوگ تا انتشار بعد می‌ماند)
```

## ۶. حالت‌های اجرا

```mermaid
flowchart LR
  L[local\nویندوز/لینوکس/WSL\n127.0.0.1] --- D[dev\nبارگذاری دوباره‌ی کد]
  L --- S[server\nDocker یا systemd\nپشت HTTPS]
  S -->|ورود برای همه‌چیز| X[نقش و سطح، CSRF، نرخ، SSRF]
```
