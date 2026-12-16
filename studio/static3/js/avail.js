/* وضعیت عرضه‌ی رکوردها (نسخه‌ی ۳.۷) — مشترک خدمات، پکیج‌ها و محصولات؛ همتای studio/availability.py.
   جدا از «مرحله»ی کار است: می‌گوید رکورد در پنل عرضه می‌شود یا نه و چرا. فقط «فعال» در پنل active است. */
'use strict';
const AVAIL = [
  ['active', 'فعال', 'ok', 'عرضه می‌شود'],
  ['draft', 'پیش‌نویس', '', 'هنوز عرضه نشده'],
  ['inactive', 'غیرفعال', '', 'موقتاً عرضه نمی‌شود'],
  ['needs_edit', 'نیازمند ویرایش', 'warn', 'تا اصلاح عرضه نمی‌شود'],
  ['blocked', 'مسدود', 'err', 'به تصمیم مدیریت عرضه نمی‌شود'],
  ['archived', 'بایگانی', '', 'دیگر استفاده نمی‌شود'],
];
const AVAIL_MAP = Object.fromEntries(AVAIL.map((a) => [a[0], a]));
const AVAIL_REASON = new Set(['needs_edit', 'blocked']);
const AVAIL_FULL = new Set(['active', 'blocked', 'archived']); // تصمیم مدیریتی: «دسترسی کامل»
const availOf = (r) => r?.avail?.s || (r?.panelStatus ? (r.panelStatus === 'active' ? 'active' : 'draft') : r?.kind === 'product' ? 'active' : 'draft');
const availChip = (s, reason = '') => { const a = AVAIL_MAP[s] || AVAIL_MAP.draft; return `<span class="chip ${a[2]}" title="${esc(reason || a[3])}">${esc(a[1])}${reason ? ' ' + icon('info', 11) : ''}</span>`; };
const recAvailChip = (r) => availChip(availOf(r), r?.avail?.reason || '');
const canAvail = (col, s) => Auth.can(col, AVAIL_FULL.has(s) ? 'approve' : 'edit');

/* پنجره‌ی انتخاب وضعیت؛ نتیجه {s, reason} یا undefined */
function availDialog({ cur = 'draft', count = 1, col = 'services' } = {}) {
  return new Promise((resolve) => {
    let done = false, s = cur;
    const m = modal({ title: count > 1 ? `وضعیت ${fa(count)} رکورد` : 'وضعیت عرضه', body: '<div id="avd"></div>' });
    const draw = () => {
      $('#avd', m.body).innerHTML = `<div class="col gap4">${AVAIL.map(([k, n, cls, d]) => `<label class="chk" style="padding:6px 0;${canAvail(col, k) ? '' : 'opacity:.5'}"><input type="radio" name="avs" value="${k}" ${k === s ? 'checked' : ''} ${canAvail(col, k) ? '' : 'disabled'} data-ch="pick"> <span class="chip ${cls}">${n}</span> <span class="small muted">${d}</span></label>`).join('')}</div>
        <div class="field mt12"><label>دلیل ${AVAIL_REASON.has(s) ? '<span style="color:var(--err)">*</span>' : '(اختیاری)'}</label><textarea class="inp" id="avr" rows="2" placeholder="برای تیم نمایش داده می‌شود و در تاریخچه می‌ماند"></textarea></div>
        <p class="small muted">فقط «فعال» در پنل عرضه می‌شود؛ بقیه در خروجی پنل «draft» هستند. «فعال»، «مسدود» و «بایگانی» دسترسی کامل می‌خواهند. هر تغییر در تاریخچه ثبت و برگشت‌پذیر است.</p>
        <div class="row mt12"><button class="btn primary" data-act="ok">${icon('check', 15)} ثبت وضعیت</button><button class="btn" data-act="x">انصراف</button></div>`;
    };
    bind(m.body, {
      pick: (el) => { const r = $('#avr', m.body).value; s = el.value; draw(); $('#avr', m.body).value = r; },
      ok: () => { const reason = $('#avr', m.body).value.trim(); if (AVAIL_REASON.has(s) && !reason) { toast('برای این وضعیت دلیل لازم است.', { icon: 'alert' }); return; } done = true; m.close(); resolve({ s, reason }); },
      x: () => m.close(),
    });
    new MutationObserver((_, o) => { if (!document.body.contains(m.el)) { o.disconnect(); if (!done) resolve(undefined); } }).observe(document.body, { childList: true });
    draw();
  });
}

/* ثبت وضعیت روی رکوردهای رابط تازه (خدمت، پکیج، محصول کاتالوگ)؛ پل داده آن را به سرور (با ریویژن) می‌رساند */
function setAvailRecs(recs, { s, reason }) {
  const av = { s, reason, by: Auth.user?.name || '', at: new Date().toISOString() };
  let n = 0;
  for (const r of recs) {
    const patch = { avail: av };
    if (r.kind !== 'product') patch.panelStatus = s === 'active' ? 'active' : 'draft';
    if (saveRecord(r, patch, `وضعیت: ${AVAIL_MAP[s][1]}${reason ? ' — ' + reason : ''}`)) n++;
  }
  return n;
}
