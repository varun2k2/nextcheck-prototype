/* Version A: "Dashboard". Bottom tabs (Today, Guide, History); Today is a dashboard of stat cards
   (from the Stitch Patient Dashboard), with Test plan and Get ready as cards. */
(() => {
  const { t, esc, ms, stat, pill } = NC;
  const tabs = r => `${[['home', 'today', 'nav_today'], ['guide', 'menu_book', 'nav_guide'], ['history', 'history', 'nav_history']].map(([go, icon, k]) =>
    `<button data-go="${go}" ${r === go ? 'aria-current="page"' : ''}><span class="ico" aria-hidden="true"><span class="ms">${icon}</span></span>${t(k)}</button>`).join('')}`;

  function home() {
    const m = NC.M(), st = NC.statusOf(m), day = NC.dayOf(m), t0 = NC.today(), left = NC.diffDays(t0, day), nv = NC.vaxOf(m), lr = NC.lastOf(m);
    const planned = m.plannedDate && NC.parse(m.plannedDate) >= t0, done = NC.prepDone(m).length;
    const banner = st === 'paused' ? `<div class="banner banner-info"><span class="icon">${ms('pause_circle')}</span><span>${t('paused_banner')}</span></div>`
      : st === 'due' ? `<div class="banner banner-caution"><span class="icon">${ms('schedule')}</span><span>${t('rem_due')}</span></div>`
      : st === 'overdue' ? `<div class="banner banner-caution"><span class="icon">${ms('schedule')}</span><span>${t('rem_over')}</span></div>`
      : left <= 14 ? `<div class="banner banner-caution"><span class="icon">${ms('schedule')}</span><span>${t('rem_upcoming', { n: left })}</span></div>` : '';
    const stats = st === 'paused' ? stat(t('your_plan'), t('st_paused'), t('restarts'))
      : stat(t('next_test'), NC.fmtShort(day), NC.firstOf(m) ? t('first_name') : t('yearly'), pill(st))
        + stat(left > 0 ? t('days_to_go') : t('test_day'), left > 0 ? left : left === 0 ? t('today') : t('now'), planned ? t('you_picked') : t('guideline_date'))
        + (nv ? stat(t('vax'), NC.fmtShort(nv.date), t('vax_sub', { w: nv.weeks })) : lr ? stat(t('last_result'), NC.saidWord(lr.doctorSaid), `${t('doctor_said')} · ${NC.fmtShort(NC.parse(lr.testDate))}`) : '');
    return `<section class="st-greet"><div><h1 class="h-display">${NC.greet()}, ${esc(m.name)}</h1><p class="muted">${t('baby_is', { a: NC.babyAge(m.birthDate) })} · ${NC.treatWord(m.treatment)}</p></div>
        <button class="fl-avatar" data-go="settings" aria-label="${t('settings')}">${esc(m.name).charAt(0)}</button></section>
      ${banner}<div class="st-stats">${stats}</div>
      <div class="fl-actions">${st === 'paused'
        ? `<button class="btn btn-primary act" data-go="pregnant"><span class="ai" aria-hidden="true">${ms('child_friendly')}</span><span>${t('restart')}</span></button>`
        : `<button class="btn btn-primary act" data-go="pick"><span class="ai" aria-hidden="true">${ms('calendar_month')}</span><span>${planned ? t('change_day') : t('pick_day')}</span></button>
           <button class="btn btn-secondary act" data-go="result"><span class="ai" aria-hidden="true">${ms('add')}</span><span>${t('add_result')}</span></button>`}</div>
      ${st === 'paused' ? '' : `<div class="a-cards">
        <button class="fl-card c1" data-go="plan"><span class="ic" aria-hidden="true">${ms('clinical_notes')}</span><span><b>${t('plan_card')}</b><small>${t('plan_card_sub')}</small></span></button>
        <button class="fl-card c2" data-go="prep"><span class="ic" aria-hidden="true">${ms('checklist')}</span><span><b>${t('prep_card')}</b><small>${t('prep_card_sub', { n: done, m: NC.PREP.length })}</small></span></button></div>
      <section class="card card-accent stack"><div class="sec-head"><div><h2 class="h-card">${t('share_wa')}</h2><p class="small">${t('share_wa_sub')}</p></div>${ms('family_restroom').replace('class="ms"', 'class="ms sec-ic"')}</div>${NC.waShareBtn()}</section>`}`;
  }

  NC.start({
    key: 'nc3-a', isRoot: r => r === 'guide' || r === 'history',
    bottomnav: r => ['home', 'guide', 'history'].includes(r) ? tabs(r) : '',
    screens: { home: { bare: true, html: home } }
  });
})();
