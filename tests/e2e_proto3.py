"""آزمون پروتوتایپ نسخه‌ی ۳ (prototype/index.html) با Playwright و Chromium.

اجرا: python tests/e2e_proto3.py [پوشه‌ی اسکرین‌شات]
همه‌ی صفحه‌ها باز می‌شوند، تعامل‌های اصلی امتحان می‌شود و خطای کنسول نباید باشد.
"""
import sys
from pathlib import Path

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
URL = (ROOT / "prototype" / "index.html").as_uri()
SHOTS = Path(sys.argv[1]) if len(sys.argv) > 1 else Path("/tmp/cs-proto3")
SHOTS.mkdir(parents=True, exist_ok=True)
errors = []


def ok(cond, msg):
    if not cond:
        print("❌", msg)
        sys.exit(1)
    print("✅", msg)


ROUTES = ["/", "/map", "/review", "/vehicles", "/vehicles/1", "/vehicle-attrs", "/vsets", "/c/product", "/c/service",
          "/c/package", "/c/service/S9", "/c/package/K1", "/c/product/R1", "/taxonomy", "/relations", "/pricing",
          "/import", "/workflows", "/workflows/wf1", "/evaluation", "/schemas", "/schemas/sch-svc-cat", "/media",
          "/outputs", "/users", "/settings", "/activity"]

with sync_playwright() as pw:
    b = pw.chromium.launch()
    page = b.new_page(viewport={"width": 1440, "height": 900})
    page.on("console", lambda m: m.type == "error" and errors.append(m.text))
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.goto(URL)
    page.wait_for_selector(".login")
    ok(page.locator(".demo-users button").count() >= 4, "صفحه‌ی ورود با کاربران نمونه نمایش داده شد")
    page.fill("#lu", "admin")
    page.click("[data-act=login]")
    page.wait_for_selector("#view .card")
    ok("پیشخوان" in page.inner_text("#pt"), "ورود مدیر کل و نمایش پیشخوان")

    for r in ROUTES:
        page.evaluate(f"location.hash = '#{r}'")
        page.wait_for_timeout(250)
        txt = page.inner_text("#view")
        ok(len(txt) > 20 and "پیدا نشد" not in page.inner_text("#pt"), f"صفحه‌ی {r} باز شد")
        page.screenshot(path=str(SHOTS / ((r.strip('/').replace('/', '_') or 'home') + ".png")))
    ok(not errors, "هیچ خطای کنسولی در باز کردن صفحه‌ها نبود" + (": " + " | ".join(errors[:3]) if errors else ""))

    # پرونده‌ی خودرو: خدمات قابل ارائه
    page.evaluate("location.hash = '#/vehicles/1'")
    page.wait_for_timeout(200)
    page.click(".tabs button[data-k=service]")
    ok(page.locator("#view .entity-row").count() > 10, "پرونده‌ی خودرو خدمات سازگار را نشان می‌دهد")

    # ویرایشگر خدمت: سازگاری و قیمت
    page.evaluate("location.hash = '#/c/service/S24'")
    page.wait_for_timeout(200)
    page.click(".tabs button[data-k=price]")
    ok(page.locator("table.tbl tbody tr").count() >= 8, "جدول نرخ مصوب روشویی بر اساس تیپ کارواش")
    page.click(".tabs button[data-k=compat]")
    page.click("[data-act=compat-edit]")
    page.click("[data-c=mode][data-k=rules]")
    page.click("[data-c=cadd]")
    page.locator("[data-c=cval]").first.check()
    page.wait_for_timeout(150)
    n_txt = page.inner_text(".modal .chip")
    ok("خودرو" in n_txt, "ویرایشگر سازگاری تعداد خودروها را زنده نشان می‌دهد")
    page.click("[data-c=save]")
    page.wait_for_timeout(150)
    ok(page.locator("[data-act=save]").count() == 1, "پس از تغییر سازگاری دکمه‌ی ذخیره ظاهر شد")
    page.click("[data-act=save]")
    page.wait_for_timeout(150)
    page.click(".tabs button[data-k=history]")
    ok("نسخه‌ی ۲" in page.inner_text("#eb"), "ذخیره نسخه‌ی تازه در تاریخچه ساخت")

    # پکیج: اجزا و سازگاری محاسبه‌شده
    page.evaluate("location.hash = '#/c/package/K1'")
    page.wait_for_timeout(200)
    page.click(".tabs button[data-k=components]")
    ok("سازگاری محاسبه‌شده" in page.inner_text("#eb"), "پکیج سازگاری را از اجزا محاسبه می‌کند")

    # جریان کار: اجرای آزمایشی
    page.evaluate("location.hash = '#/workflows/wf1'")
    page.wait_for_timeout(300)
    ok(page.locator(".gnode").count() >= 10, "بوم جریان کار گام‌ها را نشان می‌دهد")
    ok(page.locator("svg.links path").count() >= 10, "پیوندهای جریان کار رسم شد")
    page.click("[data-act=wrun]")
    page.wait_for_timeout(200)
    ok("پایان" in page.inner_text("#insp"), "اجرای آزمایشی جریان کار گزارش داد")
    page.screenshot(path=str(SHOTS / "workflow_run.png"))

    # اسکیما: پیش‌نمایش خروجی
    page.evaluate("location.hash = '#/schemas/sch-svc-cat'")
    page.wait_for_timeout(300)
    ok(page.locator("svg.links path").count() >= 8, "طراح اسکیما منابع را به فیلدها وصل نشان می‌دهد")
    page.click("[data-act=sview][data-k=json]")
    page.wait_for_timeout(200)
    ok("category_slug" in page.inner_text(".json"), "پیش‌نمایش JSON خروجی از اسکیما ساخته شد")

    # درخت دسته‌ها
    page.evaluate("location.hash = '#/taxonomy'")
    page.wait_for_timeout(200)
    ok(page.locator("#tree .node").count() >= 40, "درخت گروه‌های کسب‌وکاری و زیردسته‌ها")

    # جست‌وجو با رقم فارسی
    page.evaluate("location.hash = '#/vehicles'")
    page.wait_for_timeout(200)
    page.fill("[data-input=q]", "۲۰۶")
    page.wait_for_timeout(400)
    ok("206" in page.inner_text("#vt"), "جست‌وجوی «۲۰۶» با رقم فارسی خودروها را پیدا کرد")

    # سناریوی اصلی: تکمیل ویژگی خودرو، سازگاری خدمت وابسته را می‌سازد
    page.evaluate("location.hash = '#/c/service/S9'")
    page.wait_for_timeout(200)
    before = page.inner_text(".tabs button[data-k=compat] .tag")
    page.evaluate("location.hash = '#/vehicles/5'")
    page.wait_for_timeout(200)
    page.click(".tabs button[data-k=spec]")
    page.select_option("select[data-k=transmission]", "اتوماتیک")
    page.wait_for_timeout(300)
    page.evaluate("location.hash = '#/c/service/S9'")
    page.wait_for_timeout(300)
    after = page.inner_text(".tabs button[data-k=compat] .tag")
    ok(before == "۰" and after == "۱", f"با تعیین گیربکس اتوماتیک، خدمت گیربکس اتوماتیک به خودرو وصل شد ({before} ← {after})")

    # نقش‌ها: ورود با ویراستار و قفل بخش‌ها
    page.evaluate("location.hash = '#/users'")
    page.wait_for_timeout(200)
    ok(page.locator(".perm .pcell").count() == 15 * 6, "ماتریس دسترسی ۱۵ بخش در ۶ کار")
    page.click("[data-act=logout]")
    page.wait_for_selector(".login")
    page.click("[data-act=login-as][data-id='2']")
    page.wait_for_selector("#view")
    ok(page.locator(".nav a.locked").count() > 3, "برای ویراستار بخش‌های بی‌دسترسی قفل‌اند")
    page.evaluate("location.hash = '#/users'")
    page.wait_for_timeout(200)
    ok("دسترسی ندارید" in page.inner_text("#pt"), "ویراستار به کاربران و نقش‌ها دسترسی ندارد")

    ok(not errors, "در کل آزمون خطای کنسول نبود" + (": " + " | ".join(errors[:3]) if errors else ""))
    b.close()

print("همه‌ی آزمون‌ها موفق بود ✅")
