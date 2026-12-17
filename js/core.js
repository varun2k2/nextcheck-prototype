/* NextCheck v3 core: state, rules, the shared screens and the care team.
   Each version (shell-a/b/c.js) adds its own home screen and navigation and calls NC.start(...).
   Plain JS, prototype only: made-up data kept in this browser. */
(() => {
  /* ---------- Dates ---------- */
  const DAY = 864e5;
  const today = () => { const d = new Date(); d.setHours(0, 0, 0, 0); return d; };
  const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const parse = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
  const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
  const addYears = (d, n) => { const x = new Date(d); x.setFullYear(x.getFullYear() + n); return x; };
  const diffDays = (a, b) => Math.round((b - a) / DAY);
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  /* ---------- State ---------- */
  let KEY = 'nc3', S, SHELL, route;
  const fresh = lang => ({ lang: lang || 'en', accounts: [], cur: null, m: {}, clinics: {}, qrs: [], notes: {}, draft: null, authRole: 'mother', lastRoute: null });
  const load = () => { try { S = JSON.parse(localStorage.getItem(KEY)) || fresh(); } catch (e) { S = fresh(); } };
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { /* storage blocked: keep working in memory */ } };
  const acct = () => S.accounts.find(a => a.email === S.cur);
  const M = () => S.m[S.cur];
  const findAcct = email => S.accounts.find(a => a.email === String(email).toLowerCase());

  /* ---------- Words ---------- */
  const T = window.NC_TEXT;
  const t = (k, v = {}) => { const e = T[k]; let s = e ? (S.lang === 'hi' && e[1] ? e[1] : e[0]) : k; for (const [a, b] of Object.entries(v)) s = s.split('{' + a + '}').join(b); return s; };
  const loc = () => S.lang === 'hi' ? 'hi-IN' : 'en-IN';
  const fmt = d => d.toLocaleDateString(loc(), { day: 'numeric', month: 'short', year: 'numeric' });
  const fmtShort = d => d.toLocaleDateString(loc(), { day: 'numeric', month: 'short' });
  const fmtLong = d => d.toLocaleDateString(loc(), { weekday: 'long', day: 'numeric', month: 'long', year: d.getFullYear() === today().getFullYear() ? undefined : 'numeric' });
  const fmtEn = d => d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
  const TREAT = [['Diet', 'tr_diet'], ['Tablets', 'tr_tab'], ['Insulin', 'tr_ins'], ['Not sure', 'tr_ns']];
  const treatWord = v => { const x = TREAT.find(p => p[0] === v); return x ? t(x[1]) : esc(v || ''); };
  const SAID = [['Normal', 'r_normal', 's1'], ['A little high', 'r_little', 's2'], ['Diabetes', 'r_diab', 's3'], ['Something else', 'r_other', 's4']];
  const saidWord = v => { const x = SAID.find(p => p[0] === v); return x ? t(x[1]) : esc(v || ''); };

  /* ---------- Test rules (India 2018 guideline: OGTT 6 weeks after birth, then yearly) ---------- */
  const resultsOf = m => (m.results || []).filter(r => r.testDate >= m.birthDate).sort((a, b) => a.testDate < b.testDate ? -1 : 1);
  const lastOf = m => resultsOf(m).slice(-1)[0];
  const firstOf = m => !lastOf(m);
  const dueOf = m => { const r = lastOf(m); return r ? parse(r.nextTestDate) : addDays(parse(m.birthDate), 42); };
  const dayOf = m => m.plannedDate && parse(m.plannedDate) >= today() ? parse(m.plannedDate) : dueOf(m);
  // Upcoming until the test day; "due" for 14 days after it (follow-up reminders at +7 and +14); then overdue.
  const statusOf = m => { if (m.paused) return 'paused'; const d = dayOf(m), t0 = today(); if (t0 < d) return 'upcoming'; return diffDays(d, t0) <= 14 ? 'due' : 'overdue'; };
  const vaxOf = m => { if (!firstOf(m)) return null; for (const w of [6, 10, 14]) { const d = addDays(parse(m.birthDate), w * 7); if (d >= today()) return { weeks: w, date: d }; } return null; };
  const PREP = ['k1', 'k2', 'k3', 'k4', 'k5', 'k6'];
  const prepDone = m => ((m.prep || {})[iso(dayOf(m))] || []);
  const pill = st => `<span class="pill pill-${st}">${t('st_' + st)}</span>`;
  const babyAge = b => { const d = diffDays(parse(b), today()); return d < 14 ? t('age_d', { n: d }) : d < 112 ? t('age_w', { n: Math.floor(d / 7) }) : t('age_m', { n: Math.floor(d / 30.4) }); };
  const greet = () => { const h = new Date().getHours(); return t(h < 12 ? 'greet_m' : h < 17 ? 'greet_a' : 'greet_e'); };
  const maskMobile = n => n ? `+91 ${n.slice(0, 2)}••• ••${n.slice(-3)}` : '';

  /* ---------- Small UI parts ---------- */
  const LOGO = `<svg viewBox="0 0 32 32" aria-hidden="true"><circle cx="16" cy="16" r="15" fill="#004549"/><path d="M10 17l4 4 8-9" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
  const GOOGLE = `<svg class="g-logo" viewBox="0 0 48 48" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/><path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/><path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/><path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/></svg>`;
  const ms = n => `<span class="ms" aria-hidden="true">${n}</span>`;
  const stat = (label, val, sub, extra = '') => `<article class="stat"><header><h2>${label}</h2>${extra}</header><b class="${/\d/.test(String(val)) ? 'num' : 'word'}">${val}</b><p>${sub}</p></article>`;
  const secHead = (title, sub, right) => `<div class="sec-head"><div><h2 class="h-card">${title}</h2>${sub ? `<p class="small muted">${sub}</p>` : ''}</div>${right || ''}</div>`;
  const secIcon = n => `<span class="ms sec-ic" aria-hidden="true">${n}</span>`;
  const err = id => `<span class="error" id="${id}" hidden></span>`;
  const field = (id, label, type, ac, icon, value = '', hint = '', extra = '') => `<div class="field"><label for="${id}">${label}</label><div class="input-icon">${ms(icon)}<input id="${id}" class="input" type="${type}" autocomplete="${ac}" value="${esc(value)}" ${extra}>${type === 'password' ? `<button type="button" class="eye" data-action="eye" data-for="${id}" aria-label="${t('show_pw')}">${ms('visibility')}</button>` : ''}</div>${hint ? `<span class="hint">${hint}</span>` : ''}${err('e-' + id.slice(2))}</div>`;
  const choices = (name, legend, opts, picked) => `<fieldset class="choices"><legend>${legend}</legend>${opts.map(([v, label]) => `<label class="choice"><input type="radio" name="${name}" value="${esc(v)}" ${picked === v ? 'checked' : ''}><span>${label}</span></label>`).join('')}</fieldset>`;
  const langSelect = () => `<label class="lang">${ms('translate')}<select data-lang aria-label="${t('lang_label')}"><option value="en" ${S.lang === 'en' ? 'selected' : ''}>English</option><option value="hi" ${S.lang === 'hi' ? 'selected' : ''}>हिन्दी</option></select></label>`;
  const authShell = inner => `<div class="st-auth"><div class="st-auth-top"><button class="st-brand" data-go="welcome" aria-label="NextCheck">${LOGO}<span>NextCheck</span></button>${langSelect()}</div><div class="st-auth-card">${inner}</div><p class="st-auth-foot">${ms('shield')}${S.lang === 'hi' ? 'आपका स्वास्थ्य डेटा एन्क्रिप्टेड है और भारत में रखा जाता है।' : 'Your health data is encrypted and stored in India.'}</p></div>`;
  const roleSwitch = () => `<div class="role-switch" role="tablist" aria-label="Account type">${[['mother', t('role_mother')], ['clinician', 'Care team']].map(([r, l]) => `<button type="button" role="tab" aria-selected="${S.authRole === r}" data-action="auth-role" data-role="${r}">${l}</button>`).join('')}</div>`;
  const MAPS = 'https://www.google.com/maps/search/?api=1&query=diagnostic+lab+near+me';
  const waShareBtn = (cls = 'btn btn-secondary btn-block') => `<button type="button" class="${cls}" data-action="share-wa">${ms('share')}${t('share_wa')}</button>`;

  /* ---------- Toast and sheets ---------- */
  let toastTimer;
  function toast(msg) {
    const el = document.createElement('div'); el.className = 'toast'; el.setAttribute('role', 'status'); el.textContent = msg;
    document.querySelectorAll('.toast').forEach(x => x.remove()); document.body.appendChild(el);
    clearTimeout(toastTimer); toastTimer = setTimeout(() => el.remove(), 3200);
  }
  const overlay = () => document.getElementById('overlay');
  function sheet(html, onOpen) {
    const ov = overlay();
    ov.innerHTML = `<div class="scrim" role="dialog" aria-modal="true"><div class="sheet">${html}</div></div>`;
    ov.querySelector('.scrim').onclick = e => { if (e.target.classList.contains('scrim')) closeSheet(); };
    if (onOpen) onOpen(ov);
  }
  const closeSheet = () => { overlay().innerHTML = ''; };
  function confirmSheet(title, body, ok, danger, onOk) {
    sheet(`<h2 class="h-card">${title}</h2><p class="muted">${body}</p><button class="btn ${danger ? 'btn-danger' : 'btn-primary'} btn-block" id="sheet-ok">${ok}</button><button class="btn btn-ghost btn-block" id="sheet-cancel">${t('cancel')}</button>`, ov => {
      ov.querySelector('#sheet-cancel').onclick = closeSheet;
      ov.querySelector('#sheet-ok').onclick = () => { closeSheet(); onOk(); };
      ov.querySelector('#sheet-ok').focus();
    });
  }
  const showErr = (id, msg) => { const e = document.getElementById(id); if (!e) return false; e.hidden = !msg; if (msg) e.textContent = msg; return !msg; };

  /* ---------- Month calendar ---------- */
  function calendar(host, input, o) {
    const t0 = today(), minM = new Date(o.min.getFullYear(), o.min.getMonth(), 1), maxM = new Date(o.max.getFullYear(), o.max.getMonth(), 1);
    const sel0 = input.value ? parse(input.value) : (o.start || o.min);
    let view = new Date(sel0.getFullYear(), sel0.getMonth(), 1);
    const draw = () => {
      const y = view.getFullYear(), mo = view.getMonth(), first = new Date(y, mo, 1).getDay(), n = new Date(y, mo + 1, 0).getDate();
      let cells = '<span class="cal-blank"></span>'.repeat(first);
      for (let d = 1; d <= n; d++) {
        const dt = new Date(y, mo, d), k = iso(dt);
        const cls = ['cal-day', k === iso(t0) ? 'is-today' : '', k === o.sug ? 'is-suggested' : '', k === o.vax ? 'is-vax' : ''].join(' ');
        cells += `<button type="button" class="${cls}" data-day="${k}" aria-pressed="${k === input.value}" aria-label="${fmtLong(dt)}" ${dt < o.min || dt > o.max ? 'disabled' : ''}><i class="mk" aria-hidden="true"></i><span>${d}</span></button>`;
      }
      const months = Array.from({ length: 12 }, (_, i) => new Date(2000, i, 1).toLocaleDateString(loc(), { month: 'long' }));
      const years = []; for (let yy = o.max.getFullYear(); yy >= o.min.getFullYear(); yy--) years.push(yy);
      const title = o.jump
        ? `<div class="cal-jump"><select data-jump="m" aria-label="Month">${months.map((mm, i) => `<option value="${i}" ${i === mo ? 'selected' : ''}>${mm}</option>`).join('')}</select><select data-jump="y" aria-label="Year">${years.map(yy => `<option ${yy === y ? 'selected' : ''}>${yy}</option>`).join('')}</select></div>`
        : `<h2>${view.toLocaleDateString(loc(), { month: 'long', year: 'numeric' })}</h2>`;
      const dows = Array.from({ length: 7 }, (_, i) => new Date(2023, 0, 1 + i).toLocaleDateString(loc(), { weekday: 'short' }));
      host.innerHTML = `<div class="cal-head">${title}<div class="cal-nav"><button type="button" data-step="-1" aria-label="${t('prev_month')}" ${view <= minM ? 'disabled' : ''}>‹</button><button type="button" data-step="1" aria-label="${t('next_month')}" ${view >= maxM ? 'disabled' : ''}>›</button></div></div>
        <div class="cal-dow">${dows.map(x => `<span>${x}</span>`).join('')}</div><div class="cal-grid">${cells}</div>
        <div class="cal-legend"><span><i class="k-today"></i>${t('today')}</span>${o.sug ? `<span><i class="k-sugg"></i>${t('suggested')}</span>` : ''}${o.vax ? `<span><i class="k-vax"></i>${t('cal_vax')}</span>` : ''}<span><i class="k-pick"></i>${o.pickLabel}</span></div>`;
      o.onPick(input.value ? parse(input.value) : null);
    };
    const clamp = d => { view = d < minM ? minM : d > maxM ? maxM : d; };
    host.onclick = e => {
      const b = e.target.closest('button'); if (!b || b.disabled) return;
      if (b.dataset.step) { clamp(new Date(view.getFullYear(), view.getMonth() + Number(b.dataset.step), 1)); draw(); }
      else if (b.dataset.day) { input.value = b.dataset.day; draw(); if (o.afterPick) o.afterPick(); }
    };
    host.onchange = e => { const j = e.target.dataset.jump; if (!j) return; clamp(j === 'm' ? new Date(view.getFullYear(), Number(e.target.value), 1) : new Date(Number(e.target.value), view.getMonth(), 1)); draw(); };
    draw();
    return { set: k => { input.value = k; if (k) { const d = parse(k); clamp(new Date(d.getFullYear(), d.getMonth(), 1)); } draw(); } };
  }
  // A picked-date card above an always-open calendar (birth dates).
  function birthCalendar(v, calId, inputId, cardId, label, extraLine) {
    const host = v.querySelector('#' + calId); if (!host) return;
    const t0 = today();
    calendar(host, v.querySelector('#' + inputId), { min: addYears(t0, -5), max: t0, start: t0, sug: '', vax: '', jump: true, pickLabel: t('birth_date_lbl'),
      onPick: sel => { v.querySelector('#' + cardId).innerHTML = sel
        ? `<span class="ic" aria-hidden="true">${sel.getDate()}</span><span><small>${label}</small><b>${fmtLong(sel)}</b>${extraLine ? `<span class="small muted">${extraLine(sel)}</span>` : ''}</span>`
        : `<span class="ic empty" aria-hidden="true">${ms('calendar_month')}</span><span><small>${label}</small><b>${t('f_choose')}</b><span class="small muted">${t('f_tap_cal')}</span></span>`; } });
  }
  // A tappable date card that opens its calendar and closes after a pick (Add a result).
  function dateCard(v, btnId, calId, input, label, o) {
    const btn = v.querySelector('#' + btnId), host = v.querySelector('#' + calId);
    const toggle = open => { host.hidden = !open; btn.setAttribute('aria-expanded', open); };
    btn.onclick = () => toggle(host.hidden);
    return calendar(host, input, { ...o, pickLabel: label, afterPick: () => { toggle(false); btn.focus(); if (o.after) o.after(); },
      onPick: sel => { btn.innerHTML = sel
        ? `<span class="ic" aria-hidden="true">${sel.getDate()}</span><span><small>${label}</small><b>${fmtLong(sel)}</b></span><span class="chg">${t('change')}</span>`
        : `<span class="ic empty" aria-hidden="true">${ms('calendar_month')}</span><span><small>${label}</small><b>${t('f_choose')}</b></span><span class="chg">${t('choose')}</span>`; } });
  }

  /* ---------- Fake QR picture (prototype: not scannable) ---------- */
  function qrSvg(id) {
    let h = 0; for (const c of id) h = (h * 31 + c.charCodeAt(0)) >>> 0;
    const n = 21, cells = [];
    const finder = (x, y) => (x >= 0 && x < 7 && y >= 0 && y < 7) ? (x === 0 || y === 0 || x === 6 || y === 6 || (x > 1 && x < 5 && y > 1 && y < 5)) : null;
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      let f = finder(x, y); if (f === null) f = finder(x - 14, y); if (f === null) f = finder(x, y - 14);
      if (f === null) { h = (h * 1103515245 + 12345) >>> 0; f = (h >>> 16) % 2 === 1; }
      if (f) cells.push(`<rect x="${x}" y="${y}" width="1" height="1"/>`);
    }
    return `<svg class="qr" viewBox="-2 -2 25 25" role="img" aria-label="QR code (prototype, not scannable)"><rect x="-2" y="-2" width="25" height="25" fill="#fff"/><g fill="#0F1E1F">${cells.join('')}</g></svg>`;
  }

  /* ---------- Clinics, demo mothers ---------- */
  function ensureClinic(name) {
    const hit = Object.values(S.clinics).find(c => c.name.toLowerCase() === name.toLowerCase());
    if (hit) return hit.code;
    const ini = name.split(/\s+/).filter(w => /^[A-Za-z]/.test(w)).map(w => w[0].toUpperCase()).join('').slice(0, 3) || 'NC';
    let code; do { code = `${ini}-${1000 + Math.floor(Math.random() * 9000)}`; } while (S.clinics[code]);
    S.clinics[code] = { code, name }; return code;
  }
  const DEMO = () => { const b = n => iso(addDays(today(), -n)), d = n => iso(addDays(today(), n));
    return [
      { id: 'demo1', name: 'Ananya Rao', birthDate: b(46), treatment: 'Insulin', results: [] },
      { id: 'demo2', name: 'Fatima Shaikh', birthDate: b(130), treatment: 'Tablets', results: [] },
      { id: 'demo3', name: 'Lakshmi Reddy', birthDate: b(420), treatment: 'Diet', results: [{ testDate: b(55), doctorSaid: 'Normal', fasting: '88', twoHour: '126', nextTestDate: d(310) }] },
      { id: 'demo4', name: 'Sneha Patil', birthDate: b(30), treatment: 'Diet', results: [] },
      { id: 'demo5', name: 'Kavya Nair', birthDate: b(400), treatment: 'Insulin', results: [{ testDate: b(340), doctorSaid: 'A little high', fasting: '104', twoHour: '162', nextTestDate: d(-70) }] }
    ]; };
  const CPILL = { upcoming: ['pill-upcoming', 'Upcoming'], due: ['pill-due', 'Due now'], overdue: ['pill-late', 'Overdue'], paused: ['pill-paused', 'Paused'] };
  const cpill = st => `<span class="pill ${CPILL[st][0]}">${CPILL[st][1]}</span>`;
  const myMothers = () => { const a = acct(); return Object.entries(S.m).filter(([, m]) => m.clinic && m.clinic === a.clinic && m.sharedAt).map(([email, m]) => ({ ...m, id: email, real: true })); };
  const cohort = () => [...myMothers(), ...DEMO().map(x => ({ ...x, real: false }))];
  const findMother = id => cohort().find(x => x.id === id);

  /* ---------- Accounts ---------- */
  function signIn(a) { S.cur = a.email; S.authRole = a.role; S.draft = null; save(); go(a.role === 'clinician' ? 'c-home' : 'home'); }
  function startSignup(extra = {}) { S.draft = { step: 1, ...extra }; S.authRole = 'mother'; save(); go('signup'); }
  function finishSignup() {
    const d = S.draft, email = d.email.toLowerCase();
    S.accounts.push({ email, pw: d.google ? 'google' : d.pw, name: d.name, role: 'mother' });
    S.m[email] = { name: d.name, mobile: d.mobile, birthDate: d.birth, treatment: d.treat, hospital: d.hosp || '', consentAt: iso(today()), clinic: null, sharedAt: null, paused: false, plannedDate: null, results: [], questions: '', prep: {}, bag: [], toldFamily: false };
    if (d.qrId) { const q = S.qrs.find(x => x.id === d.qrId); if (q) q.usedBy = email; }
    S.cur = email; S.authRole = 'mother';
    if (d.qrId) { d.step = 4; save(); render(); return; }
    S.draft = null; save(); go('home'); toast(t('plan_ready'));
  }
  const waText = () => t('wa_text', { d: fmtLong(dayOf(M())) });

  /* ---------- Google-style picker (prototype stand-in for Google sign-in) ---------- */
  function googlePicker() {
    const known = S.accounts.filter(a => a.pw === 'google' && a.role === 'mother');
    sheet(`<div class="g-sheet stack"><div class="g-head">${GOOGLE}<span>${t('g_head')}</span></div>
      <h2 class="g-title">${t('g_title')}</h2><p class="g-sub">${t('g_sub')}</p>
      ${known.length ? `<div class="g-list">${known.map(a => `<button type="button" class="g-acct" data-email="${esc(a.email)}"><span class="g-av" aria-hidden="true">${esc(a.name.charAt(0).toUpperCase())}</span><span><b>${esc(a.name)}</b><small>${esc(a.email)}</small></span></button>`).join('')}</div><p class="g-or">${t('g_other')}</p>` : ''}
      <form id="g-form" class="stack" novalidate>
        <div class="field"><label for="g-name">${t('f_name')}</label><input id="g-name" class="input" autocomplete="given-name"></div>
        <div class="field"><label for="g-email">${t('g_email')}</label><input id="g-email" class="input" type="email" inputmode="email" autocomplete="email" placeholder="name@gmail.com">${err('e-g')}</div>
        <button class="btn g-next" type="submit">${t('a_next')}</button></form>
      <p class="g-note">${t('g_note')}</p><button type="button" class="btn btn-ghost btn-block" id="g-cancel">${t('cancel')}</button></div>`, ov => {
      ov.querySelector('#g-cancel').onclick = closeSheet;
      ov.querySelectorAll('.g-acct').forEach(b => b.onclick = () => { const a = findAcct(b.dataset.email); closeSheet(); signIn(a); toast(t('welcome_back', { n: a.name })); });
      ov.querySelector('#g-form').onsubmit = e => {
        e.preventDefault();
        const name = ov.querySelector('#g-name').value.trim(), email = ov.querySelector('#g-email').value.trim().toLowerCase();
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return showErr('e-g', t('e_email'));
        const a = findAcct(email);
        if (a) { if (a.role !== 'mother') return showErr('e-g', t('e_kind')); closeSheet(); signIn(a); toast(t('welcome_back', { n: a.name })); return; }
        if (!name) return showErr('e-g', t('e_name'));
        closeSheet();
        const keep = S.draft && S.draft.qrId ? S.draft : {};
        S.draft = { ...keep, step: 1, google: true, name, email }; S.authRole = 'mother'; save(); go('signup');
      };
      ov.querySelector('#g-name').focus();
    });
  }
  function otpSheet(onOk) {
    sheet(`<form id="otp-form" class="stack" novalidate><h2 class="h-card">${t('otp_title')}</h2><p class="muted">${t('otp_body', { m: maskMobile(S.draft.mobile) })}</p>
      <div class="field"><label for="otp">${t('otp_btn')}</label><input id="otp" class="input otp" inputmode="numeric" autocomplete="one-time-code" maxlength="6">${err('e-otp')}<span class="hint">${t('otp_hint')}</span></div>
      <button class="btn btn-primary btn-block" type="submit">${t('otp_btn')}</button><button type="button" class="btn btn-ghost btn-block" id="otp-cancel">${t('cancel')}</button></form>`, ov => {
      ov.querySelector('#otp-cancel').onclick = closeSheet;
      ov.querySelector('#otp-form').onsubmit = e => { e.preventDefault(); if (!/^\d{6}$/.test(ov.querySelector('#otp').value.trim())) return showErr('e-otp', t('e_otp')); closeSheet(); onOk(); };
      ov.querySelector('#otp').focus();
    });
  }

  /* ---------- Shared screens ---------- */
  const guideHtml = () => `<div class="guide stack">
      <div class="card gc c1"><h3><span class="ic" aria-hidden="true"><span class="ms">science</span></span>${t('gw_t')}</h3><p>${t('gw_b')}</p></div>
      <div class="card gc c2"><h3><span class="ic" aria-hidden="true"><span class="ms">favorite</span></span>${t('gy_t')}</h3><p>${t('gy_b')}</p></div>
      <div class="card gc c3"><h3><span class="ic" aria-hidden="true"><span class="ms">bedtime</span></span>${t('gp_t')}</h3><p>${t('gp_b')}</p></div>
      <div class="card gc c4"><h3><span class="ic" aria-hidden="true"><span class="ms">location_on</span></span>${t('gwh_t')}</h3><p>${t('gwh_b')}</p><a class="btn btn-secondary" href="${MAPS}" target="_blank" rel="noopener">${t('labs')}</a></div>
      <div class="banner banner-info"><span class="icon">${ms('info')}</span><span>${t('g_note')}</span></div></div>`;

  const screens = {
    /* ---- Front door ---- */
    welcome: { bare: true, html: () => `<div class="fl-welcome">
        <div class="w-top"><div class="fl-brand">${LOGO}NextCheck</div>${langSelect()}</div>
        <h1 class="h-screen">${t('w_title')}</h1><p class="lead">${t('w_lead')}</p>
        <div class="fl-demo" aria-hidden="true"><div><small>${t('w_demo_over')}</small><strong>${t('w_demo_days')}</strong><small>${t('w_demo_under')}</small></div></div>
        <button class="btn btn-primary btn-block" data-action="start-signup">${t('w_create')}</button>
        <button class="btn btn-secondary btn-block" data-action="to-login" data-role="mother">${t('w_login')}</button>
        <button class="btn btn-ghost btn-block" data-go="qr-pick">${ms('qr_code_scanner')}${t('w_qr')}</button>
        <p class="small center"><a href="#" data-action="to-login" data-role="clinician">${t('w_staff')}</a></p>
        <p class="small muted center">${t('w_proto')} <a href="#" data-action="reset">${t('reset')}</a>${S.lang === 'hi' ? ' ' + t('draft_hi') : ''}</p>
        <p class="small center"><a href="#" data-action="page" data-page="page-privacy">${t('privacy')}</a> · <a href="#" data-action="page" data-page="page-terms">${t('terms')}</a></p></div>` },

    'qr-pick': { title: () => t('qr_pick_title'), back: 'welcome', html: () => {
      const open = S.qrs.filter(q => !q.usedBy && parse(q.expires) >= today());
      return `<h1 class="h-screen">${t('qr_pick_title')}</h1><p class="muted">${t('qr_pick_body')}</p>
        ${open.length ? `<div class="list">${open.map(q => `<button class="list-row" data-action="use-qr" data-id="${q.id}">${ms('qr_code_2')}<span>${t('qr_for', { n: esc(q.name), c: esc(S.clinics[q.clinic]?.name || '') })}</span><span class="chev" aria-hidden="true">›</span></button>`).join('')}</div>` : `<div class="banner banner-note"><span class="icon">${ms('info')}</span><span>${t('qr_none')}</span></div>`}`;
    } },

    login: { bare: true, html: () => { const clin = S.authRole === 'clinician'; return authShell(`<form id="login-form" class="stack" novalidate>
        <header class="auth-head"><h1 class="h-screen">${clin ? 'Welcome back' : t('a_login_title')}</h1><p class="muted small">${clin ? 'Log in to see the mothers you follow up.' : t('a_login_sub')}</p></header>
        ${roleSwitch()}
        ${field('f-lemail', clin ? 'Email' : t('f_email'), 'email', 'email', 'mail')}
        <div class="field"><div class="label-row"><label for="f-lpw">${clin ? 'Password' : t('f_pw')}</label><a href="#" class="small" data-action="forgot">${clin ? 'Forgot password?' : t('a_forgot')}</a></div>
          <div class="input-icon">${ms('lock')}<input id="f-lpw" class="input" type="password" autocomplete="current-password"><button type="button" class="eye" data-action="eye" data-for="f-lpw" aria-label="${t('show_pw')}">${ms('visibility')}</button></div></div>
        ${err('e-login')}
        <button class="btn btn-primary btn-block" type="submit">${clin ? 'Log in' : t('a_login_btn')}</button>
        <div class="or"><span>${clin ? 'or' : t('or')}</span></div>
        ${clin ? `<button class="btn btn-secondary btn-block" type="button" data-action="sso">${ms('verified_user')}Continue with hospital login</button>` : `<button class="btn btn-google btn-block" type="button" data-action="google">${GOOGLE}<span>${t('a_google')}</span></button>`}
        <p class="small center muted">${clin ? 'New here?' : t('a_new')} <a href="#" data-action="${clin ? 'to-csignup' : 'start-signup'}">${clin ? 'Create a care team account' : t('w_create')}</a></p></form>`); } },

    signup: { bare: true, html: () => {
      const d = S.draft || (S.draft = { step: 1 }), total = d.qrId ? 4 : 3, q = d.qrId ? S.qrs.find(x => x.id === d.qrId) : null;
      const clinicName = q ? (S.clinics[q.clinic]?.name || '') : '';
      const bar = `<div class="steps-bar" aria-label="${t('a_step', { n: d.step, m: total })}">${Array.from({ length: total }, (_, i) => `<i class="${i < d.step ? 'on' : ''}"></i>`).join('')}<span>${t('a_step', { n: d.step, m: total })}</span></div>`;
      const back = d.step > 1 && d.step < 4 ? `<button type="button" class="link-back" data-action="step-back">${ms('arrow_back')}${t('a_back')}</button>` : '';
      const banner = q && d.step < 4 ? `<div class="banner banner-info"><span class="icon">${ms('qr_code_2')}</span><span>${t('qr_banner', { c: esc(clinicName) })}</span></div>` : '';
      let body = '';
      if (d.step === 1) body = `<form id="s1-form" class="stack" novalidate>
          <header class="auth-head"><h1 class="h-screen">${t('a_create_title')}</h1><p class="muted small">${t('a_create_sub')}</p></header>${banner}
          ${d.google ? `<div class="g-done">${GOOGLE}<span>${t('a_google_as', { e: esc(d.email) })}</span></div>${field('f-sname', t('f_name'), 'text', 'given-name', 'person', d.name || '')}`
            : `<button class="btn btn-google btn-block" type="button" data-action="google">${GOOGLE}<span>${t('a_google')}</span></button><div class="or"><span>${t('a_or_email')}</span></div>
               ${field('f-sname', t('f_name'), 'text', 'given-name', 'person', d.name || '')}${field('f-semail', t('f_email'), 'email', 'email', 'mail', d.email || '', '', 'inputmode="email"')}${field('f-spw', t('f_pw'), 'password', 'new-password', 'lock', '', t('f_pw_hint'))}`}
          <div class="field"><label for="f-mobile">${t('f_mobile')}</label><div class="input-icon phone">${ms('smartphone')}<span class="cc">+91</span><input id="f-mobile" class="input" inputmode="numeric" autocomplete="tel-national" maxlength="10" value="${esc(d.mobile || '')}"></div><span class="hint">${t('f_mobile_hint')}</span>${err('e-mobile')}</div>
          <label class="agree"><input type="checkbox" id="f-adult" ${d.adult ? 'checked' : ''}><span class="box" aria-hidden="true"></span><span>${t('c_adult')}</span></label>${err('e-adult')}
          <button class="btn btn-primary btn-block" type="submit">${t('a_next')}</button>
          <p class="small center muted">${t('a_have')} <a href="#" data-action="to-login" data-role="mother">${t('w_login')}</a></p></form>`;
      if (d.step === 2) body = `<form id="s2-form" class="stack" novalidate>${back}<header class="auth-head"><h1 class="h-screen">${t('s2_title')}</h1></header>${banner}
          <div class="field"><span class="label-text">${t('f_birth')}</span><div id="birth-card" class="cal-picked" aria-live="polite"></div><div id="cal-birth" class="cal" role="group" aria-label="${t('f_birth')}"></div><input type="hidden" id="f-birth" value="${esc(d.birth || '')}">${err('e-birth')}</div>
          ${choices('treat', t('f_treat'), TREAT.map(([v, k]) => [v, t(k)]), d.treat)}${err('e-treat')}
          <div class="field"><label for="f-hosp">${t('f_hosp')}</label><input id="f-hosp" class="input" value="${esc(d.hosp || '')}"></div>
          <button class="btn btn-primary btn-block" type="submit">${t('a_next')}</button></form>`;
      if (d.step === 3) body = `<form id="s3-form" class="stack" novalidate>${back}<header class="auth-head"><h1 class="h-screen">${t('s3_title')}</h1></header>
          <div class="tile tile-row">${ms('inventory_2')}<div><b>${t('p1_t')}</b><p class="small muted">${t('p1')}</p></div></div>
          <div class="tile tile-row">${ms('lock')}<div><b>${t('p2_t')}</b><p class="small muted">${t('p2')}</p></div></div>
          <div class="tile tile-row">${ms('block')}<div><b>${t('p3_t')}</b><p class="small muted">${t('p3')} ${t('p4')}</p></div></div>
          <label class="agree"><input type="checkbox" id="f-consent"><span class="box" aria-hidden="true"></span><span>${t('c_consent')}</span></label>${err('e-consent')}
          <p class="small"><a href="#" data-action="page" data-page="page-privacy">${t('privacy')}</a> · <a href="#" data-action="page" data-page="page-terms">${t('terms')}</a></p>
          <button class="btn btn-primary btn-block" type="submit">${t('s3_btn')}</button></form>`;
      if (d.step === 4) { const doc = S.accounts.find(a => a.email === q?.by); body = `<div class="stack"><header class="auth-head"><span class="share-ic">${ms('local_hospital')}</span><h1 class="h-screen">${t('share_title')}</h1></header>
          <p>${t('share_body', { d: esc(doc ? doc.name : 'Your care team'), c: esc(clinicName) })}</p>
          <div class="tile"><small>${t('share_sees')}</small><span>${ms('check')} ${t('share_s1')}</span><span>${ms('check')} ${t('share_s2')}</span><span>${ms('close')} ${t('share_not')}</span></div>
          <button class="btn btn-primary btn-block" data-action="share-clinic" data-yes="1">${t('share_yes')}</button>
          <button class="btn btn-ghost btn-block" data-action="share-clinic" data-yes="">${t('share_no')}</button></div>`; }
      return authShell(bar + body);
    } },

    /* ---- Mother: shared main screens (each version adds its own 'home') ---- */
    guide: { title: () => t('nav_guide'), main: 'guide', html: () => `<h1 class="h-screen">${t('g_h')}</h1>${guideHtml()}` },

    history: { title: () => t('nav_history'), main: 'history', html: () => {
      const m = M(), rs = [...(m.results || [])].sort((a, b) => a.testDate < b.testDate ? 1 : -1);
      return `<h1 class="h-screen">${t('hist_title')}</h1>
        <dl class="kv card"><dt>${t('name_lbl')}</dt><dd>${esc(m.name)}</dd><dt>${t('born')}</dt><dd>${fmt(parse(m.birthDate))}</dd><dt>${t('treated')}</dt><dd>${treatWord(m.treatment)}</dd></dl>
        ${rs.length ? `<div class="timeline">${rs.map(r => `<div class="timeline-item"><span class="dot" aria-hidden="true"></span><div class="card stack">
          <div class="row"><strong class="num">${fmt(parse(r.testDate))}</strong><span class="spacer"></span>${pill('done')}</div>
          <p>${t('doctor_said')}: <strong>${saidWord(r.doctorSaid)}</strong></p>
          ${r.fasting || r.twoHour ? `<p class="small muted">${t('fasting')} ${esc(r.fasting || '–')} · ${t('twoh')} ${esc(r.twoHour || '–')}</p>` : ''}
          ${r.note ? `<p class="small">${esc(r.note)}</p>` : ''}
          ${r.prescription ? `<p class="small rx-line">${ms('description')} ${t('prescription')}: <b>${esc(r.prescription)}</b></p>` : ''}
          ${r.addedBy ? `<span class="tag">${ms('stethoscope')}${t('added_by', { n: esc(r.addedBy) })}</span>` : ''}
          <p class="small muted">${t('next_test_line', { d: fmt(parse(r.nextTestDate)) })}</p></div></div>`).join('')}</div>`
          : `<div class="empty"><p>${t('hist_empty')}</p></div>`}
        <div class="banner banner-info"><span class="icon">${ms('info')}</span><span>${t('hist_note')}</span></div>`;
    } },

    plan: { title: () => t('plan_card'), back: 'home', html: () => {
      const m = M(), st = statusOf(m), lr = lastOf(m), first = addDays(parse(m.birthDate), 42), fr = resultsOf(m)[0], d = dayOf(m), t0 = today();
      const tiles = [[t('t_first'), fr ? t('st_done') : fmtShort(first), fr ? `${t('doctor_said')}: ${saidWord(fr.doctorSaid)}` : t('t_6w')], [t('t_then'), t('t_yearly'), t('t_asadv')], [t('t_next'), m.paused ? t('st_paused') : fmtShort(d), t('st_' + st)]];
      const rem = [[-7, 'r7'], [-1, 'r1'], [7, 'rp7'], [14, 'rp14']].map(([n, k]) => { const x = addDays(d, n); return `<li class="${x < t0 ? 'past' : ''}"><span class="num">${fmt(x)}</span><span>${t(k)}${x < t0 ? ` · ${t('sent')}` : ''}</span></li>`; }).join('');
      const vis = [];
      if (!m.paused) vis.push({ t: t('my_test'), d, sub: m.plannedDate ? t('you_picked') : t('guideline_date'), tag: t('tag_lab'), btn: `<button class="btn btn-secondary btn-sm" data-go="pick">${m.plannedDate ? t('change_day') : t('pick_day')}</button>` });
      if (firstOf(m)) for (const w of [6, 10, 14]) { const x = addDays(parse(m.birthDate), w * 7); if (x >= t0) vis.push({ t: t('baby_vax_w', { w }), d: x, sub: t('at_clinic'), tag: t('tag_baby'), cls: 'tag-orange' }); }
      vis.sort((a, b) => a.d - b.d);
      return `<div class="page-head"><h1 class="h-screen">${t('plan_title')}</h1><p class="muted">${t('plan_sub')}</p>${pill(st)}</div>
        <section class="card stack">${secHead(t('sched'), t('sched_sub'), secIcon('clinical_notes'))}
          <div class="tiles3">${tiles.map(([l, v, s]) => `<div class="tile"><small>${l}</small><b class="num">${v}</b><span>${s}</span></div>`).join('')}</div>
          <div class="tile tile-row">${ms('stethoscope')}<div><b>${t('doctor_adv')}</b><p class="small muted">${lr && lr.note ? esc(lr.note) : t('adv_none')}</p></div></div></section>
        ${m.paused ? '' : `<section class="card stack">${secHead(t('reminders'), t('rem_sub', { m: maskMobile(m.mobile) }), secIcon('notifications'))}<ul class="rem-list">${rem}</ul><p class="small muted">${t('rem_stop')}</p></section>`}
        <section class="card stack">${secHead(t('visits'), '', secIcon('calendar_month'))}
          ${vis.length ? vis.map(x => `<article class="act-card"><header><div><h3>${x.t}</h3><p class="small muted num">${fmt(x.d)}</p></div><span class="tag ${x.cls || ''}">${x.tag}</span></header><p class="small muted">${x.sub}</p>${x.btn || ''}</article>`).join('') : `<p class="muted small">${t('no_visits')}</p>`}</section>
        <section class="card stack"><h2 class="h-card">${t('questions')}</h2><form id="q-form" class="stack" novalidate><div class="field"><label for="f-q">${t('q_label')}</label><textarea id="f-q" class="input" placeholder="${t('q_ph')}">${esc(m.questions || '')}</textarea><span class="hint">${t('q_private')}</span></div><button class="btn btn-primary btn-block" type="submit">${t('q_save')}</button></form></section>`;
    } },

    // "Get ready" uses the Stitch Food Log layout: stat cards, a checklist, quick-add chips into a tray.
    prep: { title: () => t('prep_card'), html: () => {
      const m = M(), done = prepDone(m), bag = m.bag || [];
      return `<div class="page-head"><h1 class="h-screen">${t('prep_title')}</h1><p class="muted">${t('prep_sub')}</p></div>
        <div class="st-stats two">${stat(t('prep_ready'), `${done.length}/${PREP.length}`, t('prep_card_sub', { n: done.length, m: PREP.length }))}${stat(t('test_day'), fmtShort(dayOf(m)), m.plannedDate ? t('you_picked') : t('guideline_date'))}</div>
        <section class="card stack">${secHead(t('checklist'), '', `<span class="num sec-count" id="prep-count">${done.length} / ${PREP.length}</span>`)}
          <ul class="checks">${PREP.map((k, i) => `<li><label><input type="checkbox" data-prep="${i}" ${done.includes(i) ? 'checked' : ''}><span>${t(k)}</span></label>${k === 'k3' ? waShareBtn('btn btn-ghost btn-sm wa-inline') : ''}</li>`).join('')}</ul></section>
        <section class="card stack">${secHead(t('bag'), '', `<span class="small muted">${t('items_n', { n: bag.length })}</span>`)}
          <div class="field"><span class="label-text">${t('quick')}</span><div class="chips">${['b1', 'b2', 'b3', 'b4', 'b5', 'b6'].map(k => `<button type="button" class="chip" data-action="bag-add" data-item="${k}">${ms('add')}${t(k)}</button>`).join('')}</div></div>
          <div class="field"><label for="f-other">${t('other')}</label><div class="row-input"><input id="f-other" class="input" placeholder="${t('other_ph')}"><button type="button" class="btn btn-secondary" data-action="bag-custom">${t('add')}</button></div></div>
          <div class="tray" aria-live="polite">${bag.length ? bag.map((x, i) => `<div class="tray-item"><span>${/^b\d$/.test(x) ? t(x) : esc(x)}</span><button type="button" class="icon-btn" data-action="bag-rm" data-i="${i}" aria-label="${t('remove')}">${ms('close')}</button></div>`).join('') : `<p class="small muted">${t('bag_empty')}</p>`}</div></section>
        <button class="btn btn-primary btn-block" data-action="prep-next">${t('a_next')}</button>`;
    } },

    pick: { title: () => t('pick_day'), back: 'home', html: () => {
      const m = M(), due = dueOf(m), nv = vaxOf(m), t0 = today();
      const sug = m.plannedDate || iso(due > t0 ? due : nv ? nv.date : t0);
      return `<form id="pick-form" class="stack" novalidate><h1 class="h-screen">${t('pick_title')}</h1>
        ${nv ? `<div class="banner banner-helper"><span class="icon">${ms('vaccines')}</span><span>${t('vax_banner', { w: nv.weeks, d: fmt(nv.date) })}<br><button type="button" class="btn btn-secondary btn-sm vax-pick" id="pick-vax" data-day="${iso(nv.date)}">${t('pick_vax', { d: fmtShort(nv.date) })}</button></span></div>` : ''}
        <div id="pick-card" class="cal-picked" aria-live="polite"></div><div id="cal-pick" class="cal" role="group" aria-label="${t('your_day')}"></div>
        <input type="hidden" id="f-plan" value="${sug}"><p class="hint">${t('morning_hint')}</p>${err('e-plan')}
        <button class="btn btn-primary btn-block" type="submit" id="plan-save">${t('save_day')}</button></form>
        ${m.plannedDate ? `<section class="card stack">${secHead(t('next_steps'), '', secIcon('task_alt'))}<button class="btn btn-secondary" data-action="add-cal">${ms('event')}${t('add_cal')}</button>${waShareBtn('btn btn-secondary')}<a class="btn btn-ghost" href="${MAPS}" target="_blank" rel="noopener">${t('labs')}</a></section>` : ''}`;
    } },

    result: { title: () => t('add_result'), back: 'home', html: () => resultForm(false) },

    settings: { title: () => t('settings'), back: 'home', html: () => {
      const m = M(), a = acct(), c = m.clinic && m.sharedAt ? S.clinics[m.clinic] : null;
      return `<div class="list">
          <button class="list-row" data-go="edit">${ms('edit')}<span>${t('s_edit')}</span><span class="chev" aria-hidden="true">›</span></button>
          <button class="list-row" data-go="pregnant">${ms('pregnant_woman')}<span>${t('s_pregnant')}</span><span class="chev" aria-hidden="true">›</span></button></div>
        <section class="card stack">${secHead(t('s_clinic'), '', secIcon('local_hospital'))}
          ${c ? `<p><b>${t('s_clinic_on', { c: esc(c.name) })}</b><br><span class="small muted">${t('s_clinic_sees')}</span></p><button class="btn btn-danger btn-sm" data-action="stop-share">${t('s_stop')}</button>`
              : `<p class="small muted">${t('s_none')}</p><form id="link-form" class="row-input" novalidate><input id="f-code" class="input" placeholder="ABC-1234" aria-label="${t('s_code_label')}" autocapitalize="characters"><button class="btn btn-secondary" type="submit">${t('s_link')}</button></form>${err('e-code')}`}</section>
        <div class="field"><span class="label-text">${t('lang_label')}</span>${langSelect()}</div>
        <p class="small muted">${t('s_logged', { e: esc(a.email) })}</p>
        <button class="btn btn-secondary" data-action="signout">${t('s_logout')}</button>
        <button class="btn btn-danger" data-action="delete">${t('s_delete')}</button>
        <button class="btn btn-ghost" data-action="reset">${t('s_reset')}</button>
        <p class="small muted"><a href="#" data-action="page" data-page="page-privacy">${t('privacy')}</a> · <a href="#" data-action="page" data-page="page-terms">${t('terms')}</a></p>`;
    } },

    edit: { title: () => t('edit_title'), back: 'settings', html: () => { const m = M(); return `<form id="edit-form" class="stack" novalidate>
        ${field('f-ename', t('f_name'), 'text', 'given-name', 'person', m.name)}
        <div class="field"><label for="f-emobile">${t('f_mobile')}</label><div class="input-icon phone">${ms('smartphone')}<span class="cc">+91</span><input id="f-emobile" class="input" inputmode="numeric" maxlength="10" value="${esc(m.mobile)}"></div>${err('e-emobile')}</div>
        <div class="field"><span class="label-text">${t('f_birth')}</span><div id="ebirth-card" class="cal-picked"></div><div id="cal-ebirth" class="cal"></div><input type="hidden" id="f-ebirth" value="${m.birthDate}">${err('e-ebirth')}</div>
        ${choices('etreat', t('f_treat'), TREAT.map(([v, k]) => [v, t(k)]), m.treatment)}
        <button class="btn btn-primary btn-block" type="submit">${t('save')}</button></form>`; } },

    pregnant: { title: () => t('s_pregnant'), back: 'settings', html: () => M().paused ? `<form id="restart-form" class="stack" novalidate><h1 class="h-screen">${t('restart_title')}</h1><p class="muted">${t('restart_body')}</p>
        <div class="field"><span class="label-text">${t('new_birth')}</span><div id="nbirth-card" class="cal-picked"></div><div id="cal-nbirth" class="cal"></div><input type="hidden" id="f-nbirth" value="">${err('e-nbirth')}</div>
        <button class="btn btn-primary btn-block" type="submit">${t('restart')}</button></form>`
      : `<h1 class="h-screen">${t('preg_title')}</h1><p class="muted">${t('preg_body')}</p><button class="btn btn-primary btn-block" data-action="pause">${t('preg_btn')}</button>` },

    'page-privacy': { title: () => t('priv_page'), back: () => S.lastRoute || 'welcome', html: () => `<div class="banner banner-note"><span class="icon">${ms('edit_note')}</span><span>${t('student_draft')}</span></div><h1 class="h-screen">${t('priv_page')}</h1>
        <div class="card stack"><p><b>${t('p1_t')}:</b> ${t('p1')}</p><p><b>${t('p2_t')}:</b> ${t('p2')}</p><p><b>${t('p3_t')}:</b> ${t('p3')}</p><p>${t('p4')}</p></div>` },
    'page-terms': { title: () => t('terms_page'), back: () => S.lastRoute || 'welcome', html: () => `<div class="banner banner-note"><span class="icon">${ms('edit_note')}</span><span>${t('student_draft')}</span></div><h1 class="h-screen">${t('terms_page')}</h1><div class="card"><p>${t('terms_body')}</p></div>` },

    /* ---- Care team (English only, decision Q19) ---- */
    'c-signup': { bare: true, html: () => authShell(`<form id="cs-form" class="stack" novalidate>
        <header class="auth-head"><h1 class="h-screen">Create a care team account</h1><p class="muted small">For doctors, nurses and counsellors who follow up mothers after sugar in pregnancy.</p></header>
        ${field('f-cname', 'Full name', 'text', 'name', 'person')}${field('f-cemail', 'Work email', 'email', 'email', 'mail')}${field('f-cclinic', 'Clinic or hospital', 'text', 'organization', 'local_hospital')}
        ${choices('crole', 'Your role', [['Doctor', 'Doctor'], ['Nurse', 'Nurse'], ['Counsellor', 'Counsellor']], 'Doctor')}
        ${field('f-creg', 'Registration number', 'text', 'off', 'badge', '', 'Your medical or nursing council number. Counsellors can leave it empty.')}
        ${field('f-cpw', 'Password', 'password', 'new-password', 'lock', '', 'At least 8 characters.')}
        <button class="btn btn-primary btn-block" type="submit">Create care team account</button>
        <p class="small center muted">Already have an account? <a href="#" data-action="to-login" data-role="clinician">Log in</a></p></form>`) },

    'c-home': { title: 'NextCheck Care Team', clin: true, html: () => {
      const a = acct(), c = S.clinics[a.clinic], all = cohort().map(x => ({ ...x, st: statusOf(x) })), fl = S.cFilter || 'all', q = (S.cQuery || '').toLowerCase();
      const n = s => all.filter(x => x.st === s).length;
      const list = all.filter(x => (fl === 'all' || x.st === fl) && (!q || (x.name + ' ' + x.treatment).toLowerCase().includes(q)));
      return `<div class="page-head"><h1 class="h-screen">Mothers</h1><p class="muted">${esc(c?.name || '')} · clinic code <b class="num">${esc(a.clinic)}</b></p><p class="small muted">${esc(a.name)} · ${esc(a.staffRole || '')}${a.regNo ? ' · Reg. ' + esc(a.regNo) : ''}</p></div>
        <div class="banner banner-info"><span class="icon">${ms('verified')}</span><span>Verified instantly in this prototype. The real product checks your registration before you can see mothers.</span></div>
        <button class="btn btn-primary btn-block" data-go="c-qr">${ms('qr_code_2')}New discharge QR</button>
        ${n('overdue') ? `<div class="banner banner-error" role="alert"><span class="icon">${ms('priority_high')}</span><span>${n('overdue')} mothers are past their follow-up test date.</span><button class="btn btn-sm btn-error" data-action="c-filter" data-f="overdue">Show</button></div>` : ''}
        <div class="kpis"><div class="kpi"><small>Mothers</small><b class="num">${all.length}</b></div><div class="kpi"><small>Due now</small><b class="num">${n('due')}</b></div><div class="kpi"><small>Overdue</small><b class="num">${n('overdue')}</b></div></div>
        <section class="card stack">
          <div class="input-icon">${ms('search')}<input id="c-search" class="input" type="search" placeholder="Search by name or treatment" value="${esc(S.cQuery || '')}" aria-label="Search mothers"></div>
          <div class="chips" role="group" aria-label="Filter mothers">${[['all', 'All', all.length], ['due', 'Due now', n('due')], ['overdue', 'Overdue', n('overdue')], ['upcoming', 'Upcoming', n('upcoming')]].map(([k, l, cnt]) => `<button type="button" class="chip" aria-pressed="${fl === k}" data-action="c-filter" data-f="${k}">${l} (${cnt})</button>`).join('')}</div>
          <div class="tlist">${list.length ? list.map(x => `<button class="trow" data-action="c-open" data-id="${esc(x.id)}"><span class="who"><b>${esc(x.name)}${x.real ? '' : ' <span class="tag tag-example">Example</span>'}</b><small>Baby ${babyAgeEn(x.birthDate)} · ${esc(x.treatment)}</small><small class="num">Next test ${fmtEn(dayOf(x))}</small></span>${cpill(x.st)}</button>`).join('') : '<p class="muted small">No mothers match.</p>'}</div>
        </section>
        <p class="small muted center">Example mothers are made up. Real mothers appear once they link with your QR or clinic code and say yes to sharing.</p>`;
    } },

    'c-record': { title: "Mother's record", back: 'c-home', clin: true, html: () => {
      const x = findMother(S.cSel); if (!x) return '<p>Not found.</p>';
      const st = statusOf(x), last = lastOf(x), rs = [...(x.results || [])].sort((a, b) => a.testDate < b.testDate ? 1 : -1), notes = S.notes[x.id] || [];
      return `<div class="page-head"><h1 class="h-screen">${esc(x.name)}</h1><p class="muted">Baby born ${fmtEn(parse(x.birthDate))} · ${esc(x.treatment)}${x.real && x.mobile ? ' · +91 ' + esc(x.mobile) : ''}</p>${cpill(st)}</div>
        ${x.real ? '' : '<div class="banner banner-note"><span class="icon">' + ms('info') + '</span><span>Example record. Adding results and notes works for real linked mothers.</span></div>'}
        <div class="st-stats">${stat('Next sugar test', fmtEn(dayOf(x)), firstOf(x) ? 'First test · 6 weeks after birth' : 'Yearly test')}${stat('Tests done', resultsOf(x).length, 'Since the birth')}${stat('Last result', last ? esc(last.doctorSaid) : 'None', last ? 'Doctor said · ' + fmtEn(parse(last.testDate)) : 'No test yet')}</div>
        ${x.real ? `<button class="btn btn-primary btn-block" data-go="c-result">${ms('add')}Add a result</button>` : ''}
        <section class="card stack">${secHead('Test history', '', secIcon('history'))}
          ${rs.length ? `<div class="tbl-wrap"><table class="tbl"><thead><tr><th>Date</th><th>Doctor said</th><th>Fasting</th><th>2-hour</th><th>Added by</th></tr></thead><tbody>${rs.map(r => `<tr><td class="num">${fmtEn(parse(r.testDate))}</td><td>${esc(r.doctorSaid)}</td><td class="num">${esc(r.fasting || '–')}</td><td class="num">${esc(r.twoHour || '–')}</td><td>${esc(r.addedBy || 'Mother')}</td></tr>`).join('')}</tbody></table></div><p class="small muted">mg/dL, as written on the report. Never coloured or graded.</p>` : '<p class="muted small">No tests recorded yet.</p>'}</section>
        <section class="card stack">${secHead('Care notes', '', secIcon('edit_note'))}
          ${notes.length ? notes.slice().reverse().map(nn => `<article class="act-card"><p>${esc(nn.text)}</p><p class="small muted">${esc(nn.by)} · ${fmtEn(parse(nn.at))}</p></article>`).join('') : '<p class="muted small">No notes yet.</p>'}
          ${x.real ? `<form id="cnote-form" class="stack" novalidate><div class="field"><label for="f-cnote">Add a care note</label><textarea id="f-cnote" class="input" placeholder="For example: called, test booked at the 10-week vaccine visit"></textarea><span class="hint">Saved under your name. The mother does not see care notes.</span>${err('e-cnote')}</div><div class="row"><button class="btn btn-primary" type="submit">Save note</button><button class="btn btn-secondary" type="button" data-action="c-remind">Send reminder</button></div></form>` : ''}</section>`;
    } },

    'c-result': { title: 'Add a result', back: 'c-record', clin: true, html: () => resultForm(true) },

    'c-qr': { title: 'New discharge QR', back: 'c-home', clin: true, html: () => {
      const a = acct(), open = S.qrs.filter(q => q.clinic === a.clinic && !q.usedBy && parse(q.expires) >= today());
      return `<form id="qr-form" class="stack" novalidate><h1 class="h-screen">New discharge QR</h1><p class="muted">Fill this in at discharge. The mother scans the code, signs up with these details filled in, and is asked whether to share with your clinic.</p>
        ${field('f-qname', "Mother's first name", 'text', 'off', 'person')}
        <div class="field"><span class="label-text">Baby's birth date</span><div id="qbirth-card" class="cal-picked"></div><div id="cal-qbirth" class="cal"></div><input type="hidden" id="f-qbirth" value="">${err('e-qbirth')}</div>
        ${choices('qtreat', 'How was her sugar managed in pregnancy?', TREAT.map(([v]) => [v, v]), '')}${err('e-qtreat')}
        <button class="btn btn-primary btn-block" type="submit">Make QR code</button></form>
        ${qrList(open)}`;
    } },

    'c-qr-show': { title: 'Discharge QR', back: 'c-home', clin: true, html: () => {
      const q = S.qrs.find(x => x.id === S.qrSel); if (!q) return '<p>Not found.</p>';
      return `<div class="qr-box">${qrSvg(q.id)}<p class="num code-big">${q.id}</p><p><b>For ${esc(q.name)}</b> · baby born ${fmtEn(parse(q.birthDate))} · ${esc(q.treatment)}</p><p class="small muted">Works once · expires ${fmtEn(parse(q.expires))} · ${esc(S.clinics[q.clinic]?.name || '')}</p></div>
        <p class="small muted center">Prototype picture, not scannable. In the real product the mother scans it with her phone camera.</p>
        <button class="btn btn-primary btn-block" data-action="open-as-mother" data-id="${q.id}">${ms('smartphone')}Open as the mother (prototype)</button>
        <button class="btn btn-secondary btn-block" data-action="c-print">Print</button>
        <button class="btn btn-ghost btn-block" data-go="c-home">Done</button>`;
    } },

    'c-settings': { title: 'Care team settings', back: 'c-home', clin: true, html: () => {
      const a = acct(), c = S.clinics[a.clinic], open = S.qrs.filter(q => q.clinic === a.clinic && !q.usedBy && parse(q.expires) >= today());
      return `<section class="card stack">${secHead('Clinic code', esc(c?.name || ''), secIcon('local_hospital'))}<p class="num code-big">${esc(a.clinic)}</p><p class="small muted">Mothers who signed up themselves enter this code in Settings → My clinic to link with you.</p></section>
        ${qrList(open)}
        <section class="card stack">${secHead('Your account', '', secIcon('badge'))}<p>${esc(a.name)}<br><span class="small muted">${esc(a.staffRole || '')}${a.regNo ? ' · Reg. ' + esc(a.regNo) : ''} · ${esc(a.email)}</span></p></section>
        <button class="btn btn-secondary" data-action="signout">Log out</button><button class="btn btn-ghost" data-action="reset">Reset prototype data</button>`;
    } }
  };
  const babyAgeEn = b => { const d = diffDays(parse(b), today()); return d < 14 ? `${d} days` : d < 112 ? `${Math.floor(d / 7)} weeks` : `${Math.floor(d / 30.4)} months`; };
  const qrList = open => `<section class="card stack">${secHead('Unused QR codes', 'Each works once and expires after 30 days', secIcon('qr_code_2'))}
      ${open.length ? open.map(q => `<article class="act-card"><header><div><h3>${esc(q.name)}</h3><p class="small muted num">${q.id} · expires ${fmtEn(parse(q.expires))}</p></div><span class="tag">Unused</span></header><div class="row"><button class="btn btn-secondary btn-sm" data-action="qr-show" data-id="${q.id}">Show</button><button class="btn btn-ghost btn-sm" data-action="qr-cancel" data-id="${q.id}">Cancel</button></div></article>`).join('') : '<p class="muted small">None right now.</p>'}</section>`;

  // Add a result: the mother's form (Hindi or English) and the doctor's form (English), same fields.
  function resultForm(doc) {
    const L = (k, en) => doc ? en : t(k);
    return `<form id="res-form" class="stack" novalidate><h1 class="h-screen">${L('res_title', doc ? `Add a result for ${esc(findMother(S.cSel)?.name || '')}` : '')}</h1>
      <div class="field"><button type="button" class="cal-picked date-toggle" id="t-tdate" aria-expanded="false"></button><div id="cal-tdate" class="cal" hidden></div><input type="hidden" id="f-tdate" value="${iso(today())}">${err('e-tdate')}</div>
      ${doc ? '' : `<div class="field"><label class="cal-picked date-toggle rx-card" for="f-rx"><span class="ic empty" id="rx-ic" aria-hidden="true">${ms('description')}</span><span><small>${t('rx')}</small><b id="rx-name">${t('rx_up')}</b></span><span class="chg" id="rx-chg">${t('upload')}</span></label><input type="file" id="f-rx" class="rx-input" accept="image/*,application/pdf"></div>`}
      <fieldset class="choices answer-grid"><legend>${L('said_label', 'The doctor said her sugar is…')}</legend>${SAID.map(([v, k, sh]) => `<label class="choice"><input type="radio" name="said" value="${v}"><span><i class="shp ${sh}" aria-hidden="true"></i>${doc ? v : t(k)}</span></label>`).join('')}</fieldset>${err('e-said')}
      <details class="card"><summary style="cursor:pointer;font-weight:600">${L('nums', 'Add the numbers from the report (optional)')}</summary><div class="stack" style="margin-top:12px">
        <div class="field"><label for="f-fast">${L('fasting', 'Fasting value (mg/dL)')}</label><input id="f-fast" class="input" inputmode="numeric"></div>
        <div class="field"><label for="f-2h">${L('twoh', '2-hour value (mg/dL)')}</label><input id="f-2h" class="input" inputmode="numeric"></div>${err('e-vals')}
        <p class="hint">${L('nums_hint', 'Saved as typed. NextCheck does not interpret them.')}</p></div></details>
      <div class="field"><label for="f-note">${L('advice', "Doctor's advice (optional)")}</label><textarea id="f-note" class="input" placeholder="${L('advice_ph', 'For example: repeat in one year, walk 30 minutes a day')}"></textarea></div>
      <div class="field"><button type="button" class="cal-picked date-toggle" id="t-next" aria-expanded="false"></button><div id="cal-next" class="cal" hidden></div><input type="hidden" id="f-next" value=""><span class="hint" id="h-next">${L('next_hint_0', 'For a normal result, the guideline says one year later.')}</span>${err('e-next')}</div>
      <button class="btn btn-primary btn-block" type="submit">${L('save_result', 'Save result')}</button></form>`;
  }

  /* ---------- Render ---------- */
  const screen = r => (SHELL.screens && SHELL.screens[r]) || screens[r];
  const homeFor = () => !S.cur ? 'welcome' : (acct()?.role === 'clinician' ? 'c-home' : 'home');
  function go(r) { route = r; render(); window.scrollTo(0, 0); const v = document.getElementById('view'); if (v) v.focus({ preventScroll: true }); }
  function render() {
    if (!screen(route)) route = homeFor();
    const sc = screen(route), top = document.getElementById('topbar');
    document.documentElement.lang = S.lang;
    const title = typeof sc.title === 'function' ? sc.title() : (sc.title || '');
    let back = typeof sc.back === 'function' ? sc.back() : sc.back;
    if (sc.main && SHELL.isRoot && SHELL.isRoot(sc.main)) back = '';
    else if (sc.main && !back) back = 'home';
    top.hidden = !!sc.bare;
    top.innerHTML = `${back ? `<button class="icon-btn" data-go="${back}" aria-label="${sc.clin ? 'Back' : t('a_back')}">${ms('arrow_back')}</button>` : ''}<span class="title">${title}</span>
      ${sc.clin ? `<span class="top-right">${route === 'c-home' ? `<button class="icon-btn" data-go="c-settings" aria-label="Care team settings">${ms('settings')}</button>` : ''}<button class="icon-btn" data-action="signout" aria-label="Log out">${ms('logout')}</button></span>` : (SHELL.topRight ? `<span class="top-right">${SHELL.topRight(route)}</span>` : '')}`;
    const view = document.getElementById('view'); view.innerHTML = sc.html();
    const sub = document.getElementById('subnav'); const subHtml = (!sc.clin && SHELL.subnav) ? SHELL.subnav(route) : ''; sub.innerHTML = subHtml; sub.hidden = !subHtml;
    const nav = document.getElementById('bottomnav'); const navHtml = (!sc.clin && SHELL.bottomnav) ? SHELL.bottomnav(route) : ''; nav.innerHTML = navHtml; nav.hidden = !navHtml;
    document.body.dataset.route = route;
    bind(view);
    if (SHELL.bind) SHELL.bind(view, route);
  }

  /* ---------- Wiring for each screen ---------- */
  function bind(v) {
    const f = id => v.querySelector('#' + id);
    v.querySelectorAll('select[data-lang]').forEach(s => s.onchange = () => { S.lang = s.value; save(); render(); });
    document.querySelectorAll('#topbar select[data-lang]').forEach(s => s.onchange = () => { S.lang = s.value; save(); render(); });

    if (f('login-form')) f('login-form').onsubmit = e => {
      e.preventDefault();
      const email = f('f-lemail').value.trim(), pw = f('f-lpw').value, a = findAcct(email), clin = S.authRole === 'clinician';
      if (!a || a.pw !== pw || (a.role === 'clinician') !== clin) return showErr('e-login', clin ? "That email and password don't match a care team account." : t('e_login'));
      signIn(a); toast(clin ? `Welcome back, ${a.name}.` : t('welcome_back', { n: a.name }));
    };

    if (f('s1-form')) f('s1-form').onsubmit = e => {
      e.preventDefault(); const d = S.draft;
      ['e-sname', 'e-semail', 'e-spw', 'e-mobile', 'e-adult'].forEach(id => showErr(id, ''));
      const name = f('f-sname').value.trim(), mobile = f('f-mobile').value.replace(/\D/g, '');
      let ok = true;
      if (!name) ok = showErr('e-sname', t('e_name'));
      if (!d.google) {
        const email = f('f-semail').value.trim().toLowerCase(), pw = f('f-spw').value;
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) ok = showErr('e-semail', t('e_email'));
        else if (findAcct(email)) ok = showErr('e-semail', t('e_exists'));
        if (pw.length < 8) ok = showErr('e-spw', t('e_pw'));
        if (ok) { d.email = email; d.pw = pw; }
      }
      if (!/^[6-9]\d{9}$/.test(mobile)) ok = showErr('e-mobile', t('e_mobile'));
      if (!f('f-adult').checked) ok = showErr('e-adult', t('e_adult'));
      if (!ok) return;
      d.name = name; d.mobile = mobile; d.adult = true; save();
      otpSheet(() => { d.step = 2; save(); render(); });
    };
    if (f('cal-birth')) birthCalendar(v, 'cal-birth', 'f-birth', 'birth-card', t('f_birth'), sel => t('first_test', { d: fmt(addDays(sel, 42)) }));
    if (f('s2-form')) f('s2-form').onsubmit = e => {
      e.preventDefault(); const d = S.draft, b = f('f-birth').value, tr = (v.querySelector('input[name=treat]:checked') || {}).value;
      let ok = showErr('e-birth', '') & showErr('e-treat', '');
      if (!b) ok = showErr('e-birth', t('e_birth'));
      if (!tr) ok = showErr('e-treat', t('e_treat'));
      if (!ok) return;
      d.birth = b; d.treat = tr; d.hosp = f('f-hosp').value.trim(); d.step = 3; save(); render();
    };
    if (f('s3-form')) f('s3-form').onsubmit = e => {
      e.preventDefault(); showErr('e-consent', '');
      if (!f('f-consent').checked) return showErr('e-consent', t('e_consent'));
      finishSignup();
    };

    if (f('q-form')) f('q-form').onsubmit = e => { e.preventDefault(); M().questions = f('f-q').value.trim(); save(); toast(t('q_saved')); };
    v.querySelectorAll('[data-prep]').forEach(cb => cb.onchange = () => {
      const m = M(), k = iso(dayOf(m)); m.prep = m.prep || {};
      m.prep[k] = [...v.querySelectorAll('[data-prep]:checked')].map(x => Number(x.dataset.prep)); save();
      if (f('prep-count')) f('prep-count').textContent = `${m.prep[k].length} / ${PREP.length}`;
    });
    if (f('f-other')) f('f-other').onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); v.querySelector('[data-action="bag-custom"]').click(); } };

    if (f('cal-pick')) {
      const m = M(), t0 = today(), saveBtn = f('plan-save'), nv = vaxOf(m), due = dueOf(m);
      const cal = calendar(f('cal-pick'), f('f-plan'), { min: t0, max: addYears(t0, 1), sug: due >= t0 ? iso(due) : '', vax: nv ? iso(nv.date) : '', pickLabel: t('your_day'),
        onPick: sel => { f('pick-card').innerHTML = sel ? `<span class="ic" aria-hidden="true">${sel.getDate()}</span><span><small>${t('your_day')}</small><b>${fmtLong(sel)}</b></span>` : ''; saveBtn.textContent = sel ? t('save_d', { d: fmtShort(sel) }) : t('save_day'); } });
      if (f('pick-vax')) f('pick-vax').onclick = () => { cal.set(f('pick-vax').dataset.day); toast(t('picked_vax')); };
      f('pick-form').onsubmit = e => { e.preventDefault(); const d = f('f-plan').value; if (!d) return showErr('e-plan', t('e_plan')); M().plannedDate = d; save(); render(); toast(t('planned_for', { d: fmt(parse(d)) })); };
    }

    if (f('res-form')) {
      const doc = route === 'c-result', m = doc ? findMother(S.cSel) : M(), t0 = today(), next = f('f-next'), tdate = f('f-tdate');
      const L = (k, en) => doc ? en : t(k);
      let nextCal;
      const suggest = () => { const said = (v.querySelector('input[name=said]:checked') || {}).value;
        if (said === 'Normal' && tdate.value) { nextCal.set(iso(addYears(parse(tdate.value), 1))); f('h-next').textContent = L('next_hint_n', 'One year later, as the guideline says. Change it if the doctor gave another date.'); }
        else if (said) { nextCal.set(''); f('h-next').textContent = L('next_hint_o', 'Add the date the doctor gave.'); } };
      dateCard(v, 't-tdate', 'cal-tdate', tdate, L('test_date', 'Test date'), { min: parse(m.birthDate), max: t0, sug: '', vax: '', after: suggest });
      nextCal = dateCard(v, 't-next', 'cal-next', next, L('next_date', 'Next test date'), { min: addDays(t0, 1), max: addYears(t0, 3), start: addYears(t0, 1), sug: '', vax: '' });
      v.querySelectorAll('input[name=said]').forEach(r => r.onchange = suggest);
      const rx = f('f-rx');
      if (rx) rx.onchange = () => { const file = rx.files[0]; if (!file) return; const ic = f('rx-ic'); ic.classList.remove('empty');
        if (file.type.startsWith('image/')) ic.innerHTML = `<img src="${URL.createObjectURL(file)}" alt="">`; else ic.textContent = 'PDF';
        f('rx-name').textContent = file.name; f('rx-chg').textContent = t('change'); };
      f('res-form').onsubmit = e => {
        e.preventDefault(); ['e-tdate', 'e-said', 'e-vals', 'e-next'].forEach(id => showErr(id, ''));
        const said = (v.querySelector('input[name=said]:checked') || {}).value, vals = [f('f-fast').value.trim(), f('f-2h').value.trim()];
        let ok = true;
        if (!tdate.value) ok = showErr('e-tdate', L('e_tdate', 'Add the date of the test.'));
        if (!said) ok = showErr('e-said', L('e_said', 'Choose what the doctor said.'));
        if (vals.some(x => x && !/^\d{2,3}$/.test(x))) ok = showErr('e-vals', L('e_nums', 'Type numbers only, as written on the report.'));
        if (!next.value) ok = showErr('e-next', L('e_next', 'Add the next test date.'));
        else if (tdate.value && next.value <= tdate.value) ok = showErr('e-next', L('e_next_after', 'The next test must be after this one.'));
        if (!ok) return;
        const a = acct(), r = { testDate: tdate.value, doctorSaid: said, fasting: vals[0], twoHour: vals[1], note: f('f-note').value.trim(), nextTestDate: next.value };
        if (doc) { r.addedBy = `${a.name} (${a.staffRole || 'Care team'})`; const target = S.m[S.cSel]; target.results.push(r); target.plannedDate = null; save(); go('c-record'); toast('Result added. It shows in her history.'); }
        else { r.prescription = rx && rx.files[0] ? rx.files[0].name : ''; m.results.push(r); m.plannedDate = null; save(); go('home'); toast(t('result_saved')); }
      };
    }

    if (f('link-form')) f('link-form').onsubmit = e => {
      e.preventDefault(); const code = f('f-code').value.trim().toUpperCase(), c = S.clinics[code];
      if (!c) return showErr('e-code', t('e_code'));
      const m = M(); m.clinic = code; m.sharedAt = iso(today()); save(); render(); toast(t('linked', { c: c.name }));
    };
    if (f('cal-ebirth')) birthCalendar(v, 'cal-ebirth', 'f-ebirth', 'ebirth-card', t('f_birth'));
    if (f('edit-form')) f('edit-form').onsubmit = e => {
      e.preventDefault(); const m = M(), name = f('f-ename').value.trim(), mob = f('f-emobile').value.replace(/\D/g, '');
      let ok = showErr('e-ename', '') & showErr('e-emobile', '');
      if (!name) ok = showErr('e-ename', t('e_name'));
      if (!/^[6-9]\d{9}$/.test(mob)) ok = showErr('e-emobile', t('e_mobile'));
      if (!ok) return;
      m.name = name; m.mobile = mob; m.birthDate = f('f-ebirth').value || m.birthDate; m.treatment = (v.querySelector('input[name=etreat]:checked') || {}).value || m.treatment;
      const a = acct(); a.name = name; save(); go('settings'); toast(t('saved'));
    };
    if (f('cal-nbirth')) birthCalendar(v, 'cal-nbirth', 'f-nbirth', 'nbirth-card', t('new_birth'));
    if (f('restart-form')) f('restart-form').onsubmit = e => {
      e.preventDefault(); const m = M(), b = f('f-nbirth').value;
      if (!b) return showErr('e-nbirth', t('e_birth'));
      if (b <= m.birthDate) return showErr('e-nbirth', t('e_newbirth'));
      m.birthDate = b; m.paused = false; m.plannedDate = null; save(); go('home'); toast(t('plan_ready'));
    };

    if (f('cs-form')) f('cs-form').onsubmit = e => {
      e.preventDefault(); ['e-cname', 'e-cemail', 'e-cclinic', 'e-creg', 'e-cpw'].forEach(id => showErr(id, ''));
      const name = f('f-cname').value.trim(), email = f('f-cemail').value.trim().toLowerCase(), clinic = f('f-cclinic').value.trim(), role = (v.querySelector('input[name=crole]:checked') || {}).value, reg = f('f-creg').value.trim().toUpperCase(), pw = f('f-cpw').value;
      let ok = true;
      if (!name) ok = showErr('e-cname', 'Add your full name.');
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) ok = showErr('e-cemail', 'Enter an email like name@hospital.org.');
      else if (findAcct(email)) ok = showErr('e-cemail', 'An account with this email already exists. Log in instead.');
      if (!clinic) ok = showErr('e-cclinic', 'Add your clinic or hospital.');
      if ((role !== 'Counsellor' || reg) && !/^[A-Z0-9\/-]{4,20}$/.test(reg)) ok = showErr('e-creg', 'Add your registration number: 4 to 20 letters, numbers, / or -.');
      if (pw.length < 8) ok = showErr('e-cpw', 'Use at least 8 characters.');
      if (!ok) return;
      const a = { email, pw, name, role: 'clinician', staffRole: role, regNo: reg, clinic: ensureClinic(clinic) };
      S.accounts.push(a); signIn(a); toast(`Welcome, ${name}.`);
    };
    if (f('c-search')) f('c-search').oninput = e => { S.cQuery = e.target.value; const pos = e.target.selectionStart; render(); const s = document.getElementById('c-search'); s.focus(); s.setSelectionRange(pos, pos); };
    if (f('cnote-form')) f('cnote-form').onsubmit = e => {
      e.preventDefault(); const text = f('f-cnote').value.trim(); if (!text) return showErr('e-cnote', 'Write a note first.');
      const a = acct(); (S.notes[S.cSel] = S.notes[S.cSel] || []).push({ text, by: `${a.name} (${a.staffRole || 'Care team'})`, at: iso(today()) }); save(); render(); toast('Care note saved.');
    };
    if (f('cal-qbirth')) { const t0 = today(); calendar(f('cal-qbirth'), f('f-qbirth'), { min: addDays(t0, -60), max: t0, start: t0, sug: '', vax: '', pickLabel: 'Birth date',
      onPick: sel => { f('qbirth-card').innerHTML = sel ? `<span class="ic" aria-hidden="true">${sel.getDate()}</span><span><small>Baby's birth date</small><b>${fmtEn(sel)}</b></span>` : `<span class="ic empty" aria-hidden="true">${ms('calendar_month')}</span><span><small>Baby's birth date</small><b>Choose a date</b></span>`; } }); }
    if (f('qr-form')) f('qr-form').onsubmit = e => {
      e.preventDefault(); ['e-qname', 'e-qbirth', 'e-qtreat'].forEach(id => showErr(id, ''));
      const name = f('f-qname').value.trim(), b = f('f-qbirth').value, tr = (v.querySelector('input[name=qtreat]:checked') || {}).value;
      let ok = true;
      if (!name) ok = showErr('e-qname', "Add the mother's first name.");
      if (!b) ok = showErr('e-qbirth', "Add the baby's birth date.");
      if (!tr) ok = showErr('e-qtreat', 'Choose one.');
      if (!ok) return;
      const a = acct(); let id; do { id = 'NC-' + Math.random().toString(36).slice(2, 8).toUpperCase(); } while (S.qrs.some(q => q.id === id));
      S.qrs.push({ id, clinic: a.clinic, by: a.email, name, birthDate: b, treatment: tr, created: iso(today()), expires: iso(addDays(today(), 30)), usedBy: null });
      S.qrSel = id; save(); go('c-qr-show'); toast('QR code ready.');
    };
  }

  /* ---------- Actions ---------- */
  const acts = {
    'start-signup': () => startSignup(),
    'to-login': a => { S.authRole = a.dataset.role || 'mother'; S.draft = null; save(); go('login'); },
    'to-csignup': () => go('c-signup'),
    'auth-role': a => { S.authRole = a.dataset.role; save(); render(); },
    page: a => { S.lastRoute = route; go(a.dataset.page); },
    eye: a => { const i = document.getElementById(a.dataset.for), show = i.type === 'password'; i.type = show ? 'text' : 'password'; a.querySelector('.ms').textContent = show ? 'visibility_off' : 'visibility'; },
    forgot: () => toast(S.authRole === 'clinician' ? 'Prototype: the real app emails you a reset link.' : t('a_forgot_toast')),
    google: () => googlePicker(),
    sso: () => { const email = 'dr.demo@hospital.example'; let a = findAcct(email);
      if (!a) { a = { email, pw: 'sso', name: 'Dr. Meera Iyer', role: 'clinician', staffRole: 'Doctor', regNo: 'DEMO-12345', clinic: ensureClinic("City Women's Hospital, Hyderabad") }; S.accounts.push(a); }
      signIn(a); toast(`Welcome, ${a.name}.`); },
    'step-back': () => { S.draft.step = Math.max(1, S.draft.step - 1); save(); render(); },
    'use-qr': a => { const q = S.qrs.find(x => x.id === a.dataset.id); startSignup({ qrId: q.id, name: q.name, birth: q.birthDate, treat: q.treatment, hosp: S.clinics[q.clinic]?.name || '' }); },
    'share-clinic': a => { const d = S.draft, q = S.qrs.find(x => x.id === d.qrId), m = M();
      if (a.dataset.yes) { m.clinic = q.clinic; m.sharedAt = iso(today()); }
      S.draft = null; save(); go('home'); toast(a.dataset.yes ? t('linked', { c: S.clinics[q.clinic].name }) : t('plan_ready')); },
    'share-wa': () => { const m = M(); m.toldFamily = true; save(); toast(t('proto_wa')); if (!window.NC_ARTIFACT) window.open('https://wa.me/?text=' + encodeURIComponent(waText()), '_blank', 'noopener'); if (SHELL.onShare) SHELL.onShare(); else render(); },
    // Get ready has no back arrow: Next goes to Pick a test day until one is picked, then to her home screen.
    'prep-next': () => { const m = M(); go(m.plannedDate && parse(m.plannedDate) >= today() ? 'home' : 'pick'); },
    'add-cal': () => toast(t('cal_proto', { d: fmt(dayOf(M())) })),
    'bag-add': a => { const m = M(); m.bag = [...(m.bag || []), a.dataset.item]; save(); render(); },
    'bag-custom': () => { const i = document.getElementById('f-other'), x = i.value.trim(); if (!x) { i.focus(); return; } const m = M(); m.bag = [...(m.bag || []), x]; save(); render(); },
    'bag-rm': a => { const m = M(); m.bag = (m.bag || []).filter((_, i) => i !== Number(a.dataset.i)); save(); render(); },
    'stop-share': () => { const c = S.clinics[M().clinic]; confirmSheet(t('stop_title', { c: esc(c.name) }), t('stop_body'), t('s_stop'), true, () => { const m = M(); m.clinic = null; m.sharedAt = null; save(); render(); toast(t('stopped')); }); },
    pause: () => { const m = M(); m.paused = true; m.plannedDate = null; save(); go('home'); toast(t('paused_msg')); },
    signout: () => { S.cur = null; S.draft = null; save(); go('welcome'); toast(S.lang === 'hi' ? t('logged_out') : 'You are logged out.'); },
    delete: () => confirmSheet(t('del_title'), t('del_body'), t('del_btn'), true, () => { const e = S.cur; delete S.m[e]; S.accounts = S.accounts.filter(a => a.email !== e); delete S.notes[e]; S.cur = null; save(); go('welcome'); toast(t('deleted')); }),
    reset: () => confirmSheet(t('reset_title'), t('reset_body'), t('reset_btn'), true, () => { S = fresh(S.lang); save(); go('welcome'); }),
    'c-filter': a => { S.cFilter = a.dataset.f; save(); render(); },
    'c-open': a => { S.cSel = a.dataset.id; save(); go('c-record'); },
    'c-remind': () => toast('Prototype: the real app sends her a reminder by SMS or WhatsApp in her language.'),
    'c-print': () => toast('Prototype: the real app prints the QR on the discharge sheet.'),
    'qr-show': a => { S.qrSel = a.dataset.id; save(); go('c-qr-show'); },
    'qr-cancel': a => { S.qrs = S.qrs.filter(q => q.id !== a.dataset.id); save(); render(); toast('QR code cancelled.'); },
    'open-as-mother': a => { const q = S.qrs.find(x => x.id === a.dataset.id); S.cur = null; save(); startSignup({ qrId: q.id, name: q.name, birth: q.birthDate, treat: q.treatment, hosp: S.clinics[q.clinic]?.name || '' }); toast('Now you are the mother, signing up from the QR.'); }
  };
  document.addEventListener('click', e => {
    const g = e.target.closest('[data-go]'); if (g) { e.preventDefault(); go(g.dataset.go); return; }
    const a = e.target.closest('[data-action]'); if (!a) return;
    const fn = acts[a.dataset.action] || (SHELL.acts && SHELL.acts[a.dataset.action]);
    if (fn) { e.preventDefault(); fn(a); }
  });

  /* ---------- Public ---------- */
  window.NC = {
    start(shell) { SHELL = shell; KEY = shell.key; load(); route = homeFor(); render(); },
    go, render, save, t, esc, fmt, fmtShort, fmtLong, parse, iso, today, addDays, diffDays,
    get S() { return S; }, M, acct, ms, stat, secHead, secIcon, pill, greet, babyAge, treatWord, saidWord,
    dayOf, dueOf, statusOf, lastOf, firstOf, vaxOf, prepDone, PREP, waShareBtn, langSelect, sheet, closeSheet, toast, LOGO
  };
})();
