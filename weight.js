'use strict';
// ---------- Module Gewicht: wegen, trendgrafiek, verwachte lijn en wekelijkse check-in ----------
// Gegevens: state.weights = { 'JJJJ-MM-DD': kg }, state.cut = { startKg, adj: [{ date, type }] }

const W_GREEN = '#c6f36b';
let wRange = '1m';

function wState() {
  if (!state.weights) state.weights = {};
  if (!state.cut) state.cut = { startKg: null, adj: [] };
  if (!state.cut.adj) state.cut.adj = [];
  return state;
}

const daysBetween = (a, b) => Math.round((keyToDate(b) - keyToDate(a)) / 86400000);
const fmtKg = x => (x == null || !isFinite(x) ? '–' : x.toLocaleString('en-GB', { minimumFractionDigits: 1, maximumFractionDigits: 1 }));
const shortDate = k => keyToDate(k).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });

function cutStartKg() { return wState().cut.startKg || CUT.planStartKg; }

// Verwachte lijn op een dag (null buiten de cut). Verschuift mee met het echte startgewicht.
function lineAt(k) {
  const w = daysBetween(CUT.start, k) / 7;
  if (w < 0 || w > CUT.expected.length - 1) return null;
  const i = Math.floor(w), fr = w - i;
  const e = CUT.expected[i] + (i + 1 < CUT.expected.length ? (CUT.expected[i + 1] - CUT.expected[i]) * fr : 0);
  return e + (cutStartKg() - CUT.planStartKg);
}

function cutWeek(k) { // 1 = eerste week van de cut; 0 of minder = ervoor
  return Math.floor(daysBetween(CUT.start, k) / 7) + 1;
}
function blockFor(week) {
  return CUT.blocks.find(b => week >= b.from && week <= b.to) || null;
}

// Gemiddelde van de gewogen dagen in de 7 dagen tot en met k.
function avg7(k, minN = 1) {
  const vals = [];
  for (let i = 0; i < 7; i++) { const v = state.weights[addDays(k, -i)]; if (v) vals.push(v); }
  return vals.length >= minN ? vals.reduce((a, b) => a + b, 0) / vals.length : null;
}

// Huidige plan: blok + bijsturingen uit eerdere check-ins.
function currentPlan(k) {
  const week = Math.max(1, cutWeek(k));
  const b = blockFor(week) || CUT.blocks[CUT.blocks.length - 1];
  const adj = wState().cut.adj.filter(a => a.date <= k);
  const dc = adj.reduce((s, a) => s + (a.type === 'carbs-' ? -25 : a.type === 'carbs+' ? 25 : 0), 0);
  const extra = adj.filter(a => a.type === 'cardio+').length;
  const c = Math.max(CUT.limits.minCarbs, b.c + dc);
  const times = Math.min(CUT.limits.maxCardio.times, b.cardio.times + extra);
  return { block: b, c, p: b.p, f: b.f, k: 4 * c + 4 * b.p + 9 * b.f, cardio: { times, min: b.cardio.min }, dc, extra };
}

// Wekelijkse check-in voor de maandag 'mon' (gemiddelde van de 7 dagen ervoor).
function checkIn(mon) {
  const week = cutWeek(mon) - 1;          // afgelopen week
  if (week < 1) return null;
  const end = addDays(mon, -1);
  const avg = avg7(end, 3);
  const n = [...Array(7)].filter((_, i) => state.weights[addDays(end, -i)]).length;
  const mid = addDays(end, -3);
  const line = lineAt(mid);
  const res = { mon, week, avg, n, line, diff: avg != null ? avg - line : null };
  if (avg == null) return { ...res, status: 'nodata', title: 'Not enough weigh-ins', text: `Only ${n} weigh-in${n === 1 ? '' : 's'} last week. Weigh in every morning so the check-in can work (at least 3 needed).` };
  if (week <= 2) return { ...res, status: 'ok', title: 'Week ' + week + ': change nothing', text: 'In the first two weeks water and glycogen move the scale a lot. Never adjust yet.' };
  const prev = avg7(addDays(end, -7), 3), prev2 = avg7(addDays(end, -14), 3);
  const prevLine = lineAt(addDays(mid, -7));
  const lossWeek = prev != null ? prev - avg : null;
  const loss2 = prev2 != null ? (prev2 - avg) / 2 : null;
  const above = res.diff > CUT.band, below = res.diff < -CUT.band;
  const aboveTwice = above && prev != null && prev - prevLine > CUT.band;
  if (below || (lossWeek != null && lossWeek > 1.2)) {
    return { ...res, status: 'fast', action: 'carbs+', title: 'Too fast: add 25 g carbs', text: below ? 'Your average is below the margin. Eat 25 g more carbs per day (+100 kcal) to protect muscle.' : `You lost ${fmtKg(lossWeek)} kg last week, more than 1,2 kg. Eat 25 g more carbs per day (+100 kcal).` };
  }
  if (aboveTwice || (loss2 != null && loss2 < 0.5)) {
    const slowCount = state.cut.adj.filter(a => a.type === 'cardio+' || a.type === 'carbs-').length;
    const plan = currentPlan(mon);
    let action = slowCount % 2 === 0 ? 'cardio+' : 'carbs-';
    if (action === 'cardio+' && plan.cardio.times >= CUT.limits.maxCardio.times) action = 'carbs-';
    if (action === 'carbs-' && plan.c - 25 < CUT.limits.minCarbs) action = plan.cardio.times < CUT.limits.maxCardio.times ? 'cardio+' : null;
    const why = aboveTwice ? 'Two weeks in a row above the margin.' : `Less than 0,5 kg per week over the last two weeks (${fmtKg(loss2)} kg).`;
    if (!action) return { ...res, status: 'slow', title: 'Too slow, but at the limits', text: why + ' Carbs and cardio are at their limits. Keep going and talk it through before changing more.' };
    return { ...res, status: 'slow', action, title: action === 'cardio+' ? 'Too slow: add one 30 min cardio session' : 'Too slow: 25 g fewer carbs', text: why + (action === 'cardio+' ? ' Add one cardio session of 30 minutes per week.' : ' Eat 25 g fewer carbs per day (−100 kcal).') };
  }
  if (above) return { ...res, status: 'watch', title: 'Above the margin: watch', text: 'One week above the margin. Change nothing yet; if next week is above too, you adjust.' };
  return { ...res, status: 'ok', title: 'On track: change nothing', text: 'Your 7-day average is within the margin around the line. Keep doing exactly what you do.' };
}

function lastMonday(k) {
  const d = keyToDate(k), wd = (d.getDay() + 6) % 7;
  return addDays(k, -wd);
}

// ---------- Weergave ----------
function renderWeight() {
  wState();
  const today = todayKey();
  const todayW = state.weights[today];
  const entries = Object.entries(state.weights).sort((a, b) => b[0].localeCompare(a[0]));
  const a7 = avg7(today);
  const a7prev = avg7(addDays(today, -7));
  const week = cutWeek(today);
  const line = lineAt(today);
  const before = week < 1;
  const daysToStart = daysBetween(today, CUT.start);

  let status = '';
  if (!before && line != null && a7 != null) {
    const d = a7 - line;
    const cls = Math.abs(d) <= CUT.band ? 'ok' : d > 0 ? 'slow' : 'fast';
    status = `<div class="w-pill ${cls}">${cls === 'ok' ? 'On track' : d > 0 ? fmtKg(d) + ' kg above the line' : fmtKg(-d) + ' kg below the line'}</div>`;
  }

  const ci = before ? null : checkIn(lastMonday(today));
  const applied = ci && ci.action && state.cut.adj.some(a => a.date === ci.mon);
  const plan = currentPlan(before ? CUT.start : today);

  view.innerHTML = `
    ${head('PHASE', 'Phase 01 · Cut')}

    <div class="card w-entry">
      <div class="muted small">${todayW ? 'Today, ' + weekday(today) : 'Weigh in today, ' + weekday(today)}</div>
      <div class="w-input-row">
        <input id="wkg" type="text" inputmode="decimal" placeholder="${fmtKg(entries[0] ? entries[0][1] : CUT.planStartKg)}" value="${todayW ? fmtKg(todayW) : ''}" aria-label="Weight in kg">
        <span class="w-unit">kg</span>
        <button class="btn primary w-save" data-w="save">${todayW ? 'Update' : 'Save'}</button>
      </div>
      <div class="muted small">Every morning after the toilet, before eating or drinking.</div>
    </div>

    <div class="card w-stats">
      <div><div class="muted small">7-day average</div><div class="w-big">${fmtKg(a7)} <span class="muted small">kg</span></div>
        <div class="small ${a7 != null && a7prev != null ? (a7 - a7prev < -0.05 ? 'w-good' : a7 - a7prev > 0.05 ? 'w-bad' : 'muted') : 'muted'}">${a7 != null && a7prev != null ? (Math.abs(a7 - a7prev) < 0.05 ? '= same as last week' : (a7 - a7prev < 0 ? '▼ ' : '▲ ') + fmtKg(Math.abs(a7 - a7prev)) + ' kg vs last week') : 'Needs two weeks of data'}</div></div>
      <div class="w-right">${before
        ? `<div class="muted small">Cut starts</div><div class="w-big">${daysToStart}<span class="muted small"> days</span></div><div class="muted small">Mon 1 Feb 2027</div>`
        : `<div class="muted small">Cut week ${Math.min(week, 20)} · line</div><div class="w-big">${fmtKg(line)} <span class="muted small">kg</span></div>${status}`}</div>
    </div>

    <div class="card">
      <div class="seg w-seg">
        ${[['1m', '1 month'], ['3m', '3 months'], ['cut', 'Whole cut']].map(([v, l]) => `<button data-w="range" data-v="${v}" class="${wRange === v ? 'active' : ''}">${l}</button>`).join('')}
      </div>
      <div id="wchart" class="w-chart"></div>
      <div class="w-legend small">
        <span><i class="dot" style="background:${W_GREEN}"></i>Weigh-in</span>
        <span><i class="ln" style="background:${W_GREEN}"></i>7-day average</span>
        <span><i class="ln dash"></i>Plan ±${fmtKg(CUT.band)} kg</span>
      </div>
    </div>

    ${before ? `
    <div class="card w-check">
      <h2>Weekly check-in</h2>
      <p class="muted">Starts on Monday 8 February, after the first week of the cut. Every Monday this card tells you what to change, using the rules of your cutplan.</p>
      <div class="w-start">
        <div><div class="muted small">Start weight for the line</div><div class="w-big">${fmtKg(cutStartKg())} <span class="muted small">kg</span></div><div class="muted small">${state.cut.startKg ? 'Set by you' : 'Assumed. Set your real weight at the end of January.'}</div></div>
        ${a7 != null ? `<button class="btn" data-w="setstart">Use my average<br><b>${fmtKg(a7)} kg</b></button>` : ''}
      </div>
    </div>` : ci ? `
    <div class="card w-check ${ci.status}">
      <div class="muted small">Check-in Monday ${shortDate(ci.mon)} · week ${ci.week}</div>
      <h2>${ci.title}</h2>
      <p>${ci.text}</p>
      ${ci.avg != null ? `<div class="w-cmp small"><span>Your average <b>${fmtKg(ci.avg)}</b></span><span>Line <b>${fmtKg(ci.line)}</b></span><span>Diff <b>${ci.diff > 0 ? '+' : ''}${fmtKg(ci.diff)}</b></span></div>` : ''}
      ${ci.action === 'cardio+' && typeof vCardioOk === 'function' && !vCardioOk().ok ? `<div class="fx-warn small"><b>VITAL:</b> ${esc(vCardioOk().why)} Check heart and blood pressure before you add cardio. <button class="btn ghost" data-go="vital">Open VITAL</button></div>` : ''}
      ${ci.action ? (applied ? `<div class="w-done">✓ Applied</div>` : `<button class="btn primary block" data-w="apply" data-mon="${ci.mon}" data-type="${ci.action}">I'll do this, apply it</button>`) : ''}
    </div>` : ''}

    <div class="card">
      <h2>${before ? 'Block 1 from 1 February' : 'This week: block ' + plan.block.n}</h2>
      <div class="w-plan">
        <div><b>${fmt(plan.k)}</b><span class="muted small">kcal</span></div>
        <div><b>${plan.c}</b><span class="muted small">carbs g</span></div>
        <div><b>${plan.p}</b><span class="muted small">protein g</span></div>
        <div><b>${plan.f}</b><span class="muted small">fat g</span></div>
        <div><b>${plan.cardio.times}×${plan.cardio.min}</b><span class="muted small">cardio min</span></div>
      </div>
      ${plan.dc || plan.extra ? `<div class="muted small">Includes your check-in changes: ${plan.dc ? (plan.dc > 0 ? '+' : '') + plan.dc + ' g carbs' : ''}${plan.dc && plan.extra ? ', ' : ''}${plan.extra ? '+' + plan.extra + ' cardio' : ''}.</div>` : ''}
      ${before ? '' : `<button class="btn block" data-w="togoals" style="margin-top:10px">Set these as my food goals</button>`}
    </div>

    <div class="card">
      <h2>History</h2>
      ${entries.length ? `<ul class="list w-hist">${entries.slice(0, 14).map(([k, v], i) => {
        const prev = entries[i + 1];
        const d = prev ? v - prev[1] : null;
        return `<li data-w="edit" data-k="${k}"><div class="f-main"><div class="f-name">${weekday(k)} ${shortDate(k)}</div></div>
          <span class="small ${d == null ? '' : d <= 0 ? 'w-good' : 'w-bad'}">${d == null ? '' : (d > 0 ? '+' : '') + fmtKg(d)}</span>
          <b class="w-hv">${fmtKg(v)} kg</b></li>`;
      }).join('')}</ul>` : '<p class="muted">No weigh-ins yet.</p>'}
      <button class="btn ghost block" data-w="other">+ Add a weigh-in for another day</button>
    </div>`;

  drawWeightChart();
}

function chartRange() {
  const today = todayKey();
  const keys = Object.keys(state.weights).sort();
  if (wRange === 'cut') {
    const from = keys[0] && keys[0] < CUT.start ? keys[0] : addDays(CUT.start, -7);
    return [from, addDays(CUT.start, 7 * (CUT.expected.length - 1))];
  }
  return [addDays(today, wRange === '1m' ? -29 : -89), today];
}

function drawWeightChart() {
  const box = $('#wchart');
  if (!box) return;
  const W = Math.max(280, box.clientWidth), H = 230;
  const L = 38, R = 8, T = 10, B = 24;
  const [from, to] = chartRange();
  const span = Math.max(1, daysBetween(from, to));
  const days = [];
  for (let i = 0; i <= span; i++) days.push(addDays(from, i));
  const pts = days.filter(k => state.weights[k]).map(k => [k, state.weights[k]]);
  const avgs = days.map(k => [k, state.weights[k] || pts.some(p => p[0] < k) ? avg7(k) : null]).filter(p => p[1] != null && p[0] <= todayKey());
  const lines = days.map(k => [k, lineAt(k)]).filter(p => p[1] != null);
  const ys = [...pts.map(p => p[1]), ...avgs.map(p => p[1]), ...lines.map(p => p[1] + CUT.band), ...lines.map(p => p[1] - CUT.band)];
  if (!ys.length) { box.innerHTML = '<p class="muted" style="text-align:center;padding:60px 0">Your graph appears after the first weigh-in.</p>'; return; }
  let lo = Math.floor(Math.min(...ys) - 0.5), hi = Math.ceil(Math.max(...ys) + 0.5);
  if (hi - lo < 3) { lo -= 1; hi += 1; }
  const x = k => L + (daysBetween(from, k) / span) * (W - L - R);
  const y = v => T + (1 - (v - lo) / (hi - lo)) * (H - T - B);
  const step = hi - lo > 12 ? 4 : hi - lo > 6 ? 2 : 1;
  let g = '';
  for (let v = Math.ceil(lo / step) * step; v <= hi; v += step) {
    g += `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" class="w-grid"/><text x="${L - 6}" y="${y(v) + 4}" text-anchor="end" class="w-ax">${v}</text>`;
  }
  const ticks = 4;
  for (let i = 0; i <= ticks; i++) {
    const k = addDays(from, Math.round((span * i) / ticks));
    g += `<text x="${x(k)}" y="${H - 6}" text-anchor="${i === 0 ? 'start' : i === ticks ? 'end' : 'middle'}" class="w-ax">${shortDate(k)}</text>`;
  }
  const path = arr => arr.map((p, i) => (i ? 'L' : 'M') + x(p[0]).toFixed(1) + ' ' + y(p[1]).toFixed(1)).join('');
  if (lines.length) {
    const up = lines.map(p => [p[0], p[1] + CUT.band]), dn = lines.map(p => [p[0], p[1] - CUT.band]).reverse();
    g += `<path d="${path(up)}${path(dn).replace('M', 'L')}Z" class="w-band"/>`;
    g += `<path d="${path(lines)}" class="w-line"/>`;
  }
  const today = todayKey();
  if (today >= from && today <= to) g += `<line x1="${x(today)}" x2="${x(today)}" y1="${T}" y2="${H - B}" class="w-today"/>`;
  if (avgs.length > 1) g += `<path d="${path(avgs)}" fill="none" stroke="${W_GREEN}" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"/>`;
  const r = span > 100 ? 2.5 : 4;
  g += pts.map(p => `<circle cx="${x(p[0])}" cy="${y(p[1])}" r="${r}" fill="${W_GREEN}" fill-opacity=".55" stroke="#fff" stroke-width="1"/>`).join('');
  box.innerHTML = `<svg viewBox="0 0 ${W} ${H}" width="100%" height="${H}" role="img" aria-label="Weight trend">${g}</svg>`;
}

function openWeightEdit(k) {
  const isNew = !k;
  k = k || addDays(todayKey(), -1);
  openSheet(`
    <div class="sheet-head">
      <button class="btn ghost" data-ws="close">Close</button>
      <h2>${isNew ? 'Add weigh-in' : 'Edit weigh-in'}</h2>
      <button class="btn ghost" data-ws="ok">Save</button>
    </div>
    <div class="card">
      <label class="field">Date<input id="wd" type="date" value="${k}" max="${todayKey()}"></label>
      <label class="field">Weight (kg)<input id="wv" type="text" inputmode="decimal" value="${state.weights[k] ? fmtKg(state.weights[k]) : ''}"></label>
    </div>
    ${isNew ? '' : '<button class="btn danger block" data-ws="del">Delete this weigh-in</button>'}`);
  sheet.onclick = e => {
    const el = e.target.closest('[data-ws]');
    if (!el) return;
    const s = el.dataset.ws;
    if (s === 'close') closeSheet();
    else if (s === 'del') { delete state.weights[k]; save(); closeSheet(); render(); toast('Deleted'); }
    else if (s === 'ok') {
      const d = $('#wd', sheet).value, v = num($('#wv', sheet).value);
      if (!d || !(v > 30 && v < 300)) { toast('Enter a weight between 30 and 300 kg'); return; }
      if (!isNew && d !== k) delete state.weights[k];
      state.weights[d] = Math.round(v * 10) / 10;
      save(); closeSheet(); render(); toast('Saved');
    }
  };
}

view.addEventListener('click', e => {
  if (tab !== 'weight') return;
  const el = e.target.closest('[data-w]');
  if (!el) return;
  const a = el.dataset.w;
  if (a === 'save') {
    const v = num($('#wkg').value);
    if (!(v > 30 && v < 300)) { toast('Enter a weight between 30 and 300 kg'); return; }
    state.weights[todayKey()] = Math.round(v * 10) / 10;
    save(); render(); toast('Saved ' + fmtKg(v) + ' kg');
  }
  else if (a === 'range') { wRange = el.dataset.v; render(); }
  else if (a === 'edit') openWeightEdit(el.dataset.k);
  else if (a === 'other') openWeightEdit(null);
  else if (a === 'setstart') {
    state.cut.startKg = Math.round(avg7(todayKey()) * 10) / 10;
    save(); render(); toast('Line starts at ' + fmtKg(state.cut.startKg) + ' kg');
  }
  else if (a === 'apply') {
    state.cut.adj.push({ date: el.dataset.mon, type: el.dataset.type });
    save(); render(); toast('Applied to your plan');
  }
  else if (a === 'togoals') {
    const p = currentPlan(todayKey());
    state.targets = { c: p.c, p: p.p, f: p.f, k: p.k };
    save(); toast('Food goals set to ' + fmt(p.k) + ' kcal');
  }
});

view.addEventListener('keydown', e => {
  if (tab === 'weight' && e.key === 'Enter' && e.target.id === 'wkg') { e.preventDefault(); $('[data-w="save"]').click(); }
});

let wResize = 0;
addEventListener('resize', () => { clearTimeout(wResize); wResize = setTimeout(() => { if (tab === 'weight') drawWeightChart(); }, 150); });

MODULE_VIEWS.weight = renderWeight;
