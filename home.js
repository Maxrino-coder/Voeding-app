'use strict';
// ---------- VANDAAG: startscherm dat alle modules samenbrengt ----------

function renderHome() {
  const k = todayKey();
  const week = cutWeek(k);
  const inCut = week >= 1 && week <= 20;
  const a7 = avg7(k);
  const line = lineAt(k);
  const startKg = cutStartKg();
  const goalKg = CUT.expected[CUT.expected.length - 1] + (startKg - CUT.planStartKg);
  const now = a7 != null ? a7 : startKg;
  const prog = Math.max(0, Math.min(1, (startKg - now) / (startKg - goalKg)));
  let status = 'Before the start', cls = '';
  if (inCut && a7 != null && line != null) {
    const d = a7 - line;
    status = Math.abs(d) <= CUT.band ? 'On track' : d > 0 ? fmtKg(d) + ' kg above the line' : fmtKg(-d) + ' kg below the line';
    cls = Math.abs(d) <= CUT.band ? 'ok' : 'warn';
  } else if (!inCut && week < 1) status = `Cut starts in ${daysBetween(k, CUT.start)} days`;
  const weighed = state.weights[k];

  // FUEL
  const t = dayTotals(k), g = dayGoals(k);
  // TRAIN
  let trainName = '–', trainSub = '';
  if (typeof tState === 'function') {
    const w = tState().workouts[k] || workoutFor(k, false);
    const type = typeById(w.type);
    trainName = type && w.ex.length ? type.name : 'Rest';
    const ct = carbTypeForDate(k);
    trainSub = `${ct.type === 'high' ? 'High' : 'Low'} carb · ${ct.c} g`;
  }
  // DOSE
  let doseVal = '–', doseSub = '';
  if (typeof sState === 'function') {
    const s = sState(), log = s.log[k] || {};
    const due = s.items.filter(it => spDue(it, k));
    doseVal = `${due.filter(it => log[it.id]).length} / ${due.length}`;
    doseSub = due.length ? 'taken today' : 'nothing due';
  }
  // VITAL
  const bp = typeof vLatestBp === 'function' ? vLatestBp() : null;
  const nextAppt = typeof vNextAppt === 'function' ? vNextAppt() : null;
  const isMonday = keyToDate(k).getDay() === 1;
  const ci = inCut && isMonday ? checkIn(k) : null;

  view.innerHTML = `
    ${head('VANDAAG', esc(weekday(k).toUpperCase()) + ' · ' + esc(longDate(k)))}

    <section class="tile hero" data-go="weight">
      <div class="cap acc-phase">Phase 01 · Cut${inCut ? ' · block ' + blockFor(week).n + ' · week ' + week : ''}</div>
      <div class="hero-num">${fmtKg(a7 != null ? a7 : weighed)}<span> kg</span></div>
      <div class="hero-sub ${cls}">${a7 != null ? '7-day average · ' : ''}${status}</div>
      <div class="prog"><i style="width:${(prog * 100).toFixed(1)}%"></i></div>
      <div class="prog-l"><span>${fmtKg(startKg)}</span><span>goal ${fmtKg(goalKg)} kg</span></div>
    </section>

    ${weighed ? '' : `<section class="tile quick">
      <div class="cap">Weigh in</div>
      <div class="w-input-row"><input id="hkg" type="text" inputmode="decimal" placeholder="${fmtKg(Object.values(state.weights).slice(-1)[0] || CUT.planStartKg)}" aria-label="Weight today in kg"><span class="w-unit">kg</span>
      <button class="btn primary" data-h="weigh">Save</button></div>
    </section>`}

    ${ci && ci.action && !state.cut.adj.some(a => a.date === ci.mon) ? `<section class="tile alert" data-go="weight"><div class="cap acc-phase">Monday check-in</div><div class="alert-t">${esc(ci.title)}</div><div class="muted small">Open PHASE to apply it.</div></section>` : ''}

    <div class="grid2">
      <button class="tile mini" data-go="dag"><div class="mini-h"><span class="cap">Fuel</span><span class="acc-fuel">${icon('fuel', 18)}</span></div>
        <div class="mini-n">${fmt(g.k ? Math.max(0, g.k - t.k) : t.k)}</div><div class="mini-s">${g.k ? 'kcal left of ' + fmt(g.k) : 'kcal today'}</div></button>
      <button class="tile mini" data-go="training"><div class="mini-h"><span class="cap">Train</span><span class="acc-train">${icon('train', 18)}</span></div>
        <div class="mini-n">${esc(trainName)}</div><div class="mini-s">${esc(trainSub)}</div></button>
      <button class="tile mini" data-go="supps"><div class="mini-h"><span class="cap">Dose</span><span class="acc-dose">${icon('dose', 18)}</span></div>
        <div class="mini-n">${doseVal}</div><div class="mini-s">${doseSub}</div></button>
      <button class="tile mini" data-go="vital"><div class="mini-h"><span class="cap">Vital</span><span class="acc-vital">${icon('vital', 18)}</span></div>
        <div class="mini-n">${bp ? bp.sys + '/' + bp.dia : '–'}</div><div class="mini-s">${bp ? 'blood pressure · ' + shortDate(bp.date) : 'no blood pressure yet'}</div></button>
    </div>

    <section class="tile macros-t" data-go="dag">
      <div class="cap">Macros today${g.src === 'phase' ? ' · from Phase' : ''}</div>
      <div class="mrow">
        ${[['Carbs', t.c, g.c, 'var(--c-carb)'], ['Protein', t.p, g.p, 'var(--c-prot)'], ['Fat', t.f, g.f, 'var(--c-fat)']].map(([n, v, gg, col]) => `
          <div><div class="mn">${n}</div><div class="mv">${fmt(v)}<span>${gg ? ' / ' + fmt(gg) : ''} g</span></div>
          <div class="thin"><i style="width:${gg ? Math.min(100, (v / gg) * 100) : 0}%;background:${col}"></i></div></div>`).join('')}
      </div>
    </section>

    ${nextAppt ? `<section class="tile next" data-go="vital"><div class="cap acc-vital">Next appointment</div><div class="next-t">${esc(nextAppt.what)}</div><div class="muted small">${esc(weekday(nextAppt.date))} ${esc(shortDate(nextAppt.date))}${nextAppt.time ? ' · ' + esc(nextAppt.time) : ''}</div></section>` : ''}
  `;
}

view.addEventListener('click', e => {
  if (tab !== 'home') return;
  const el = e.target.closest('[data-h]');
  if (!el) return;
  if (el.dataset.h === 'weigh') {
    const v = num($('#hkg').value);
    if (!(v > 30 && v < 300)) { toast('Enter a weight between 30 and 300 kg'); return; }
    state.weights[todayKey()] = Math.round(v * 10) / 10;
    save(); render(); toast('Saved ' + fmtKg(v) + ' kg');
  }
});
view.addEventListener('keydown', e => {
  if (tab === 'home' && e.key === 'Enter' && e.target.id === 'hkg') { e.preventDefault(); $('[data-h="weigh"]').click(); }
});

MODULE_VIEWS.home = renderHome;
