/* سیستم: کاربران و نقش‌ها، اتصال‌ها (AI، MCP، API، استودیوی تصویر)، گزارش فعالیت */
(function () {
  const P = window.P, esc = P.esc;
  const uui = (P.S.ui.users = { tab: 'roles', role: 'editor' });

  P.pages.users = {
    title: 'کاربران و نقش‌ها', crumb: 'نقش‌های دلخواه با دسترسی جدا برای دیدن، ساختن، ویرایش، تأیید، انتشار و حذف در هر بخش', sec: 'users',
    top: () => `<button class="btn primary sm" data-act="${uui.tab === 'roles' ? 'rnew' : 'unew'}" ${P.can('users', 'create') ? '' : 'disabled'}>${P.icon('plus')} ${uui.tab === 'roles' ? 'نقش تازه' : 'کاربر تازه'}</button>`,
    render() {
      const R = P.S.persist.roles, U = P.S.persist.users, ed = P.can('users', 'edit');
      const tabs = P.tabs([['roles', 'نقش‌ها و دسترسی‌ها', P.fa(R.length)], ['users', 'کاربران', P.fa(U.length)]], uui.tab, 'utab');
      if (uui.tab === 'users') return `<div class="card">${tabs}<div class="tbl-wrap"><table class="tbl"><thead><tr><th>کاربر</th><th>نام کاربری</th><th>نقش</th><th>وضعیت</th><th></th></tr></thead><tbody>
        ${U.map((u) => `<tr><td><div class="row"><span class="avatar">${esc(u.n[0])}</span><b>${esc(u.n)}</b></div></td><td class="ltr mono">${esc(u.u)}</td>
          <td><select class="inp sm" style="width:200px" data-change="urole" data-id="${u.id}" ${ed && u.id !== 1 ? '' : 'disabled'}>${P.opts(R.map((r) => [r.id, r.n]), u.role)}</select></td>
          <td><label class="check"><input type="checkbox" data-change="uact" data-id="${u.id}" ${u.active ? 'checked' : ''} ${ed && u.id !== 1 ? '' : 'disabled'}> فعال</label></td>
          <td><button class="btn xs" data-act="upass" data-id="${u.id}" ${ed ? '' : 'disabled'}>${P.icon('key', 13)} تعیین رمز</button></td></tr>`).join('')}</tbody></table></div>
        <div class="card-b"><div class="hint">ورود با نام کاربری و رمز عبور. رمزها به‌صورت هش ذخیره می‌شوند؛ قفل موقت پس از چند تلاش ناموفق. همه‌ی فعالیت‌های هر کاربر در «گزارش فعالیت» با نام او ثبت می‌شود.</div></div></div>`;
      const r = R.find((x) => x.id === uui.role) || R[0];
      return `<div class="card">${tabs}<div class="grid g-list" style="padding:16px">
        <div class="col">${R.map((x) => `<div class="pick ${x.id === r.id ? 'on' : ''}" data-act="rsel" data-id="${x.id}" style="border:1px solid var(--z-200);border-radius:12px">${x.locked ? P.icon('lock', 14) : P.icon('users', 14)} ${esc(x.n)}<span class="cnt">${P.fa(U.filter((u) => u.role === x.id).length)} کاربر</span></div>`).join('')}</div>
        <div><div class="row mb"><div class="field" style="flex:1"><label>نام نقش</label><input class="inp" data-change="rname" value="${esc(r.n)}" ${r.locked || !ed ? 'disabled' : ''}></div><div class="field" style="flex:2"><label>شرح</label><input class="inp" data-change="rdesc" value="${esc(r.d || '')}" ${r.locked || !ed ? 'disabled' : ''}></div></div>
          ${r.locked ? '<div class="alert mb">نقش «مدیر کل» همیشه دسترسی کامل دارد و قابل تغییر نیست.</div>' : ''}
          <div class="tbl-wrap"><table class="tbl perm"><thead><tr><th>بخش</th>${P.ACTIONS.map(([, n]) => `<th>${n}</th>`).join('')}<th>همه</th></tr></thead><tbody>
          ${P.SECTIONS.map(([s, n]) => `<tr><td>${n}</td>${P.ACTIONS.map(([a]) => { const on = (r.perms[s] || []).includes(a); return `<td><span class="pcell ${on ? 'on' : ''} ${r.locked || !ed ? 'dis' : ''}" data-act="pt" data-s="${s}" data-a="${a}">${on ? P.icon('check', 14) : ''}</span></td>`; }).join('')}
            <td><button class="btn ghost xs" data-act="prow" data-s="${s}" ${r.locked || !ed ? 'disabled' : ''}>همه/هیچ</button></td></tr>`).join('')}</tbody></table></div>
          <div class="hint mt-s">«تأیید» یعنی تغییر وضعیت به تأییدشده و بالاتر. دسترسی در API و MCP هم همین است. در نسخه‌ی اصلی می‌توان دسترسی را تا سطح فیلد (مثلاً فقط قیمت) محدود کرد.</div>
          ${!r.locked ? `<div class="btns mt"><button class="btn danger sm" data-act="rdel" ${P.can('users', 'delete') ? '' : 'disabled'}>${P.icon('trash', 14)} حذف نقش</button><button class="btn sm" data-act="rtry">${P.icon('eye', 14)} ورود آزمایشی با این نقش</button></div>` : ''}</div></div></div>`;
    },
    act: {
      utab: (el) => { uui.tab = el.dataset.k; P.rerender(); },
      rsel: (el) => { uui.role = el.dataset.id; P.rerender(); },
      pt: (el) => { const r = P.S.persist.roles.find((x) => x.id === uui.role); if (r.locked || !P.can('users', 'edit')) return; const s = el.dataset.s, a = el.dataset.a; r.perms[s] = r.perms[s] || []; r.perms[s] = r.perms[s].includes(a) ? r.perms[s].filter((x) => x !== a) : [...r.perms[s], a]; if (a !== 'view' && r.perms[s].length && !r.perms[s].includes('view')) r.perms[s].push('view'); P.log('تغییر دسترسی نقش', r.n); P.save(); P.rerender(); },
      prow: (el) => { const r = P.S.persist.roles.find((x) => x.id === uui.role); const s = el.dataset.s; r.perms[s] = (r.perms[s] || []).length === P.ACTIONS.length ? [] : P.ACTIONS.map(([a]) => a); P.save(); P.rerender(); },
      rnew: () => P.prompt('نام نقش تازه', '', (n) => { const id = P.uid('role'); P.S.persist.roles.push({ id, n, d: '', perms: { dashboard: ['view'] } }); uui.role = id; P.log('ساخت نقش', n); P.save(); P.rerender(); }, 'مثلاً «ویراستار خدمات»'),
      rdel: () => { const r = P.S.persist.roles.find((x) => x.id === uui.role); if (P.S.persist.users.some((u) => u.role === r.id)) return P.toast('این نقش کاربر دارد؛ ابتدا نقش کاربران را عوض کنید', 'err'); P.S.persist.roles = P.S.persist.roles.filter((x) => x.id !== r.id); uui.role = 'super'; P.save(); P.rerender(); },
      rtry: () => { const r = P.S.persist.roles.find((x) => x.id === uui.role); let u = P.S.persist.users.find((x) => x.role === r.id && x.active); if (!u) { u = { id: Date.now() % 100000, u: 'test-' + r.id, n: 'آزمایشی ' + r.n, role: r.id, active: true }; P.S.persist.users.push(u); } P.S.persist.session = u.id; P.save(); P.toast('اکنون با نقش «' + r.n + '» وارد شده‌اید', 'ok'); P.go('#/'); },
      unew: () => {
        const l = P.openLayer('modal', `${P.modalHead('کاربر تازه')}<div class="card-b form-grid">
          <div class="field"><label>نام</label><input class="inp" id="un"></div><div class="field"><label>نام کاربری</label><input class="inp ltr" id="uu"></div>
          <div class="field"><label>رمز عبور</label><input class="inp ltr" type="password" id="up"></div><div class="field"><label>نقش</label><select class="inp" id="ur">${P.opts(P.S.persist.roles.map((r) => [r.id, r.n]), 'editor')}</select></div></div>
          <div class="modal-f"><button class="btn primary" data-ok>ساخت</button><button class="btn" data-act="close-layer">انصراف</button></div>`);
        l.querySelector('[data-ok]').onclick = () => { const n = l.querySelector('#un').value.trim(), u = l.querySelector('#uu').value.trim(); if (!n || !u) return P.toast('نام و نام کاربری لازم است', 'err'); if (P.S.persist.users.some((x) => x.u === u)) return P.toast('این نام کاربری هست', 'err'); P.S.persist.users.push({ id: Date.now() % 1000000, u, n, role: l.querySelector('#ur').value, active: true }); l.remove(); P.log('ساخت کاربر', u); P.save(); P.rerender(); };
      },
      upass: () => P.prompt('رمز عبور تازه', '', () => P.toast('رمز تعیین شد (نمایشی)', 'ok')),
    },
    change: {
      urole: (el) => { const u = P.S.persist.users.find((x) => x.id === +el.dataset.id); u.role = el.value; P.log('تغییر نقش کاربر', u.u); P.save(); },
      uact: (el) => { const u = P.S.persist.users.find((x) => x.id === +el.dataset.id); u.active = el.checked; P.save(); },
      rname: (el) => { P.S.persist.roles.find((x) => x.id === uui.role).n = el.value; P.save(); P.rerender(); },
      rdesc: (el) => { P.S.persist.roles.find((x) => x.id === uui.role).d = el.value; P.save(); },
    },
  };

  P.pages.settings = {
    title: 'هوش مصنوعی، MCP و API', crumb: 'اتصال سرویس‌های AI، ایجنت‌ها، API و استودیوی تصویر', sec: 'settings',
    render() {
      return `<div class="grid g2">
        <div class="card"><div class="card-h"><h3>${P.icon('spark')} سرویس‌های هوش مصنوعی</h3></div><div class="card-b tight">
          ${[['OpenAI-compatible', 'متن و تصویر', 'ok'], ['Anthropic', 'متن', 'idle'], ['Gemini', 'متن و تصویر', 'idle']].map(([n, d, s]) => `<div class="entity-row"><b>${n}</b><span class="xs muted">${d}</span><span class="sp"></span>${s === 'ok' ? P.chip('ok', 'متصل') : P.chip('idle', 'تنظیم‌نشده')}<button class="btn xs">تنظیم</button></div>`).join('')}
          <div class="card-b"><div class="hint">مثل نسخه‌ی ۲: هر درخواست AI با هدف، رکورد و کاربر ثبت می‌شود؛ توقف و خطای قطعی رعایت می‌شود. کلیدها فقط روی سرور و رمزگذاری‌شده نگه داشته می‌شوند.</div></div></div></div>
        <div class="card"><div class="card-h"><h3>${P.icon('bot')} MCP برای ایجنت‌ها</h3></div><div class="card-b stack small">
          <div class="kv"><dt>انتقال</dt><dd>stdio، HTTP و SSE</dd><dt>احراز هویت</dt><dd>توکن کاربر؛ دسترسی همان نقش</dd><dt>ابزارها</dt><dd>خودروها، محصولات، خدمات، پکیج‌ها، دسته‌ها، قیمت، تصویر، جریان کار، ارزیابی، اسکیما، خروجی</dd></div>
          <div class="json">{ "mcpServers": { "mega-catalog": { "url": "https://studio.local/mcp", "headers": { "Authorization": "Bearer ••••" } } } }</div></div></div>
        <div class="card"><div class="card-h"><h3>${P.icon('plug')} API</h3></div><div class="card-b small stack"><div>همه‌ی کارهای رابط از API در دسترس است (REST با JSON). کلید API برای هر کاربر یا سرویس، با همان نقش و ثبت در گزارش.</div><div class="btns"><button class="btn sm">${P.icon('key', 14)} ساخت کلید API</button><button class="btn sm">مستندات (OpenAPI)</button></div></div></div>
        <div class="card"><div class="card-h"><h3>${P.icon('cube')} استودیوی تصویر</h3></div><div class="card-b small stack"><div class="kv"><dt>نشانی</dt><dd class="ltr">http://127.0.0.1:4317</dd><dt>نسخه</dt><dd>۳.۰.۰</dd><dt>وضعیت</dt><dd>${P.chip('idle', 'نمایشی')}</dd></div><div class="hint">استودیوی تصویر جدا اجرا می‌شود و استودیوی کاتالوگ از راه HTTP و MCP به آن سفارش تصویر می‌دهد.</div></div></div>
      </div>`;
    },
  };

  P.pages.activity = {
    title: 'گزارش فعالیت', crumb: 'هر تغییر با کاربر، زمان و موضوع ثبت می‌شود', sec: 'settings',
    render() {
      return `<div class="card"><div class="tbl-wrap"><table class="tbl"><thead><tr><th>زمان</th><th>کاربر</th><th>کار</th><th>موضوع</th></tr></thead><tbody>
        ${P.S.persist.activity.map((a) => `<tr><td class="xs nowrap">${P.jtime(a.at)}</td><td>${esc(a.by)}</td><td>${esc(a.action)}</td><td class="small muted">${esc(a.target || '')}</td></tr>`).join('') || '<tr><td colspan="4"><div class="empty">فعالیتی نیست</div></td></tr>'}
      </tbody></table></div></div>`;
    },
  };
})();
