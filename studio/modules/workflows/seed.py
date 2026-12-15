"""جریان‌ها و چارچوب‌های ارزیابی آغازین (یک منبع برای رابط و موتور اجرا). رابط آن‌ها را از /v3/boot.js می‌گیرد و تغییرهای
کاربر در مجموعه‌های col:workflows و col:frameworks ذخیره‌ی مشترک می‌ماند."""
from __future__ import annotations


def _c(rows):
    # «n» در معیارهای کمّی آستانه است (همان قرارداد رابط)؛ نام معیار در «label» هم نگه داشته می‌شود
    return [{"id": f"c{i + 1}", "n": n, "label": n, "type": t, "field": f, "w": w, "req": req, **(extra[0] if extra else {})}
            for i, (n, t, f, w, req, *extra) in enumerate(rows)]


FRAMEWORKS = [
    {"id": "fw-service", "kind": "service", "n": "چارچوب خدمات", "th": 80, "human": True,
     "goal": "خدمتی که کاربر مگا کارز بتواند بدون پرسش اضافه رزرو کند و کسب‌وکار بداند دقیقاً چه چیزی را عرضه می‌کند.",
     "crit": _c([("عنوان", "filled", "title", 3, True), ("توضیح کوتاه دست‌کم ۴۰ نویسه", "minlen", "short", 2, False, {"n": 40}),
                 ("شرح کامل دست‌کم ۱۲۰ نویسه", "minlen", "long", 2, False, {"n": 120}), ("زیردسته‌ی کسب‌وکاری", "cat", None, 3, True),
                 ("دست‌کم سه قلم «شامل»", "mincount", "inc", 2, False, {"n": 3}), ("تصویر شاخص", "img", None, 3, True, {"n": 1}),
                 ("مدل قیمت", "price", None, 3, True), ("دست‌کم یک خودروی سازگار", "compat", None, 3, True, {"n": 1}),
                 ("بایدهای مشتری", "mincount", "udo", 1, False, {"n": 1}),
                 ("بدون نام رقیب یا «شعبه»", "forbidden", None, 1, True, {"words": ["شعبه", "دیجی‌کالا", "اسنپ"]})])},
    {"id": "fw-product", "kind": "product", "n": "چارچوب محصولات", "th": 80, "human": False,
     "goal": "محصولی که خریدار بتواند با اطمینان از سازگاری با خودرویش انتخاب کند.",
     "crit": _c([("عنوان", "filled", "title", 3, True), ("دست‌کم دو تصویر", "img", None, 3, True, {"n": 2}), ("تصویر تأییدشده", "imgok", None, 2, False),
                 ("توضیحات دست‌کم ۱۵۰ نویسه", "minlen", "long", 2, False, {"n": 150}), ("دسته‌ی کالا", "cat", None, 3, True),
                 ("برند", "filled", "brand", 2, True), ("مشخصات فنی", "mincount", "specs", 1, False, {"n": 1}),
                 ("خودروهای سازگار", "compat", None, 3, True, {"n": 1}), ("راهنمای قیمت", "price", None, 1, False),
                 ("بدون واژه‌ی ممنوع", "forbidden", None, 1, True, {"words": ["شعبه", "دیجی‌کالا"]})])},
    {"id": "fw-package", "kind": "package", "n": "چارچوب پکیج‌ها", "th": 85, "human": True,
     "goal": "پکیجی که اجزا، قیمت و خودروهای سازگارش بدون ابهام از اجزا ساخته شود.",
     "crit": _c([("دست‌کم دو جزء", "mincount", "comps", 2, False, {"n": 2}), ("قیمت", "price", None, 3, True),
                 ("خودروی سازگار از اجزا", "compat", None, 3, True, {"n": 1}), ("تصویر شاخص", "img", None, 2, False, {"n": 1}),
                 ("توضیح دست‌کم ۸۰ نویسه", "minlen", "long", 2, False, {"n": 80}), ("بایدهای مشتری", "mincount", "udo", 1, False, {"n": 1})])},
    {"id": "fw-vehicle", "kind": "vehicle", "n": "چارچوب خودروها", "th": 70, "human": False,
     "goal": "واحد خودرویی که خدمات و قطعات وابسته به مشخصه‌ها بتوانند درست به آن وصل شوند.",
     "crit": _c([("کلاس بدنه", "dim", "body", 3, True), ("تیپ کارواش", "dim", "carwash", 2, False), ("تیپ کارشناسی", "dim", "inspection", 2, False),
                 ("نوع سوخت", "attr", "fuel", 2, False), ("نوع گیربکس", "attr", "transmission", 2, False), ("تعداد سیلندر", "attr", "cylinders", 1, False),
                 ("سال شروع تولید", "attr", "year_from", 1, False)])},
]


def _n(i, t, x, y, cfg=None):
    return {"id": i, "type": t, "x": x, "y": y, "cfg": cfg or {}}


WORKFLOWS = [
    {"id": "wf1", "n": "پردازش محصول خام تا کاتالوگ", "kind": "product", "on": False, "trigger": "ورود داده‌ی خام",
     "desc": "استخراج از منبع، ساخت بانک تمیز، توضیحات با AI، ارزیابی، تأیید خودکار رکوردهای آماده و ساخت انتشار کاتالوگ.",
     "nodes": [_n("n1", "trig_import", 380, 30, {"src": "هر اسکرپر محصول"}), _n("n2", "extract", 380, 130), _n("n3", "bank", 380, 230, {"rembg": "1"}),
               _n("n4", "cond", 380, 330, {"expr": "images >= 1"}), _n("n5", "rembg", 140, 430), _n("n6", "ai_fill", 380, 530, {"fields": "short_description, long_description"}),
               _n("n7", "evaluate", 380, 630, {"fw": "fw-product"}), _n("n8", "cond", 380, 730, {"expr": "score >= 80 and not blocked"}),
               _n("n9", "human", 140, 840, {"role": "بازبین و تأییدکننده"}), _n("n10", "stage", 380, 950, {"stage": "ready"}), _n("n11", "catalog", 380, 1050)],
     "edges": [["n1", "n2"], ["n2", "n3"], ["n3", "n4"], ["n4", "n6", "yes"], ["n4", "n5", "no"], ["n5", "n6"], ["n6", "n7"], ["n7", "n8"],
               ["n8", "n10", "yes"], ["n8", "n9", "no"], ["n9", "n10"], ["n10", "n11"]]},
    {"id": "wf2", "n": "تأیید خودکار خدمت", "kind": "service", "on": False, "trigger": "ویرایش رکورد",
     "desc": "ارزیابی هر خدمت پس از ویرایش؛ بدون خطای اجباری ← بازبینی، با خطا ← نیازمند اصلاح.",
     "nodes": [_n("n1", "trig_edit", 380, 30), _n("n2", "evaluate", 380, 140, {"fw": "fw-service"}), _n("n3", "cond", 380, 250, {"expr": "not blocked"}),
               _n("n4", "stage", 140, 360, {"stage": "fix"}), _n("n5", "stage", 620, 360, {"stage": "review"})],
     "edges": [["n1", "n2"], ["n2", "n3"], ["n3", "n5", "yes"], ["n3", "n4", "no"]]},
    {"id": "wf3", "n": "تکمیل ویژگی‌های خودرو", "kind": "vehicle", "on": False, "trigger": "زمان‌بندی (هر شب ۰۲:۰۰)",
     "desc": "هر شب ویژگی‌های خالی را با AI پیشنهاد می‌دهد (مقدار «پیشنهادی») و به صف تأیید کارشناس داده‌ی خودرو می‌فرستد.",
     "nodes": [_n("n1", "trig_cron", 380, 30, {"cron": "0 2 * * *"}), _n("n2", "ai_fill", 380, 140, {"fields": "fuel, transmission", "limit": "20"}),
               _n("n3", "human", 380, 250, {"role": "کارشناس داده‌ی خودرو"}), _n("n4", "recompute", 380, 360)],
     "edges": [["n1", "n2"], ["n2", "n3"], ["n3", "n4"]]},
    {"id": "wf4", "n": "انتشار شبانه‌ی خدمات و پکیج‌ها", "kind": "service", "on": False, "trigger": "زمان‌بندی (هر شب ۰۳:۰۰)",
     "desc": "هر شب خدمات «آماده‌ی انتشار» را منتشر می‌کند و نتیجه را به Webhook می‌فرستد.",
     "nodes": [_n("n1", "trig_cron", 380, 30, {"cron": "0 3 * * *", "stage": "ready"}), _n("n2", "add_release", 380, 140), _n("n3", "notify", 380, 250, {"to": "مدیر محصول"})],
     "edges": [["n1", "n2"], ["n2", "n3"]]},
]
