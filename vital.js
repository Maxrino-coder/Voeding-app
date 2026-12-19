'use strict';
// ---------- VITAL: bloeddruk, rusthartslag, slaap, bloedwaarden, afspraken, blessures ----------
// state.vital = { bp: [{ id, date, sys, dia, hr }], sleep: { 'JJJJ-MM-DD': uren },
//   labs: [{ id, date, key, value }], appts: [{ id, date, time, what, where, done }],
//   injuries: [{ id, name, since, status: 'active'|'healed', notes: [{ date, pain, strength, text }] }] }

// Gangbare referentiewaarden voor volwassen mannen (labo's verschillen: volg altijd het eigen verslag).
const V_LABS = [
  { key: 'hct', name: 'Hematocrit', unit: '%', lo: 40, hi: 52 },
  { key: 'hb', name: 'Hemoglobin', unit: 'g/dL', lo: 13.5, hi: 17.5 },
  { key: 'ldl', name: 'LDL cholesterol', unit: 'mg/dL', lo: 0, hi: 115 },
  { key: 'hdl', name: 'HDL cholesterol', unit: 'mg/dL', lo: 40, hi: 200 },
  { key: 'tg', name: 'Triglycerides', unit: 'mg/dL', lo: 0, hi: 150 },
  { key: 'alt', name: 'ALT (liver)', unit: 'U/L', lo: 0, hi: 45 },
  { key: 'ast', name: 'AST (liver)', unit: 'U/L', lo: 0, hi: 40 },
  { key: 'ggt', name: 'GGT (liver)', unit: 'U/L', lo: 0, hi: 60 },
  { key: 'crea', name: 'Creatinine (kidney)', unit: 'mg/dL', lo: 0.7, hi: 1.3 },
  { key: 'egfr', name: 'eGFR (kidney)', unit: 'mL/min', lo: 90, hi: 200 },
  { key: 'glu', name: 'Fasting glucose', unit: 'mg/dL', lo: 70, hi: 100 },
  { key: 'tsh', name: 'TSH (thyroid)', unit: 'mU/L', lo: 0.4, hi: 4.0 },
  { key: 'tt', name: 'Testosterone', unit: 'ng/dL', lo: 300, hi: 1000 },
  { key: 'e2', name: 'Estradiol', unit: 'pg/mL', lo: 10, hi: 40 },
  { key: 'lh', name: 'LH', unit: 'U/L', lo: 1.7, hi: 8.6 },
  { key: 'fsh', name: 'FSH', unit: 'U/L', lo: 1.5, hi: 12.4 },
  { key: 'prl', name: 'Prolactin', unit: 'ng/mL', lo: 4, hi: 15 },
  { key: 'psa', name: 'PSA', unit: 'ng/mL', lo: 0, hi: 4 },
];
const vLab = key => V_LABS.find(l => l.key === key);

let vSub = 'overview';

function vState() {
  if (!state.vital) state.vital = {};
  const v = state.vital;
  for (const [k, d] of [['bp', []], ['sleep', {}], ['labs', []], ['appts', []], ['injuries', []]]) if (!v[k]) v[k] = d;
  return v;
}

function vLatestBp() {
  const bp = vState().bp;
  return bp.length ? [...bp].sort((a, b) => a.date.localeCompare(b.date))[bp.length - 1] : null;
}
// Bloeddruk de laatste 30 dagen gemeten en niet hoog? Nodig voor PHASE voor je cardio opdrijft.
function vCardioOk() {
  const b = vLatestBp();
  if (!b || daysBetween(b.date, todayKey()) > 30) return { ok: false, why: 'No blood pressure measured in the last 30 days.' };
  if (b.sys >= 140 || b.dia >= 90) return { ok: false, why: `Last blood pressure ${b.sys}/${b.dia} is high.` };
  return { ok: true };
}
function vNextAppt() {
  const k = todayKey();
  return vState().appts.filter(a => !a.done && a.date >= k).sort((a, b) => (a.date + (a.time || '')).localeCompare(b.date + (b.time || '')))[0] || null;
}
function bpClass(b) {
  if (b.sys >= 140 || b.dia >= 90) return { cls: 'bad', label: 'High' };
  if (b.sys >= 130 || b.dia >= 85) return { cls: 'warn', label: 'High-normal' };
  return { cls: 'ok', label: 'Normal' };
}
function labClass(l, v) {
  const d = vLab(l);
  if (!d || !isFinite(v)) return '';
  return v < d.lo || v > d.hi ? 'bad' : 'ok';
}

function renderVital() {
  vState();
  view.innerHTML = `
    ${head('VITAL')}
    <nav class="seg">${[['overview', 'Overview'], ['blood', 'Bloodwork'], ['appts', 'Appointments'], ['injury', 'Injury']].map(([v, l]) => `<button data-v="sub" data-s="${v}" class="${vSub === v ? 'active' : ''}">${l}</button>`).join('')}</nav>
    ${vSub === 'overview' ? vOverview() : vSub === 'blood' ? vBlood() : vSub === 'appts' ? vAppts() : vInjury()}`;
  if (vSub === 'overview') drawBpChart();
}

function vOverview() {
  const v = vState(), b = vLatestBp(), k = todayKey();
  const c = b ? bpClass(b) : null, gate = vCardioOk();
  const sleepDays = Array.from({ length: 7 }, (_, i) => addDays(k, i - 6));
  const sl = sleepDays.map(d => v.sleep[d]).filter(Boolean);
  return `
    <section class="tile">
      <div class="cap acc-vital">Blood pressure</div>
      <div class="v-row">
        <div><div class="hero-num">${b ? b.sys + '<span>/</span>' + b.dia : '–'}</div>
        <div class="muted small">${b ? `${shortDate(b.date)}${b.hr ? ' · resting HR ' + b.hr : ''}` : 'Measure in the morning, seated, after 5 min rest.'}</div></div>
        ${c ? `<span class="v-pill ${c.cls}">${c.label}</span>` : ''}
      </div>
      <div id="bpchart" class="v-chart"></div>
      <div class="v-form">
        <input id="v-sys" type="text" inputmode="numeric" placeholder="SYS" aria-label="Systolic">
        <input id="v-dia" type="text" inputmode="numeric" placeholder="DIA" aria-label="Diastolic">
        <input id="v-hr" type="text" inputmode="numeric" placeholder="HR" aria-label="Resting heart rate">
        <button class="btn primary" data-v="bp">Save</button>
      </div>
    </section>
    <section class="tile ${gate.ok ? '' : 'alert'}">
      <div class="cap">Cardio clearance · linked to PHASE</div>
      <div class="v-gate">${gate.ok ? 'OK to increase cardio' : 'Check heart and blood pressure before you add cardio'}</div>
      <div class="muted small">${gate.ok ? 'Blood pressure measured recently and not high.' : esc(gate.why)}</div>
    </section>
    <section class="tile">
      <div class="cap">Sleep · last 7 nights</div>
      <div class="v-row"><div class="hero-num sm">${sl.length ? fmt(sl.reduce((a, b) => a + b, 0) / sl.length, 1) : '–'}<span> h avg</span></div></div>
      <div class="v-bars">${sleepDays.map(d => `<div><i style="height:${Math.min(100, ((v.sleep[d] || 0) / 10) * 100)}%"></i><span>${keyToDate(d).toLocaleDateString('en-GB', { weekday: 'narrow' })}</span></div>`).join('')}</div>
      <div class="v-form two"><input id="v-sleep" type="text" inputmode="decimal" placeholder="Hours last night" aria-label="Hours of sleep last night"><button class="btn primary" data-v="sleep">Save</button></div>
    </section>`;
}

function drawBpChart() {
  const box = $('#bpchart');
  if (!box) return;
  const pts = [...vState().bp].sort((a, b) => a.date.localeCompare(b.date)).slice(-20);
  if (pts.length < 2) { box.innerHTML = ''; return; }
  const W = Math.max(260, box.clientWidth), H = 120, L = 28, R = 6, T = 8, B = 16;
  const lo = Math.min(60, ...pts.map(p => p.dia)) - 5, hi = Math.max(150, ...pts.map(p => p.sys)) + 5;
  const x = i => L + (i / (pts.length - 1)) * (W - L - R), y = v => T + (1 - (v - lo) / (hi - lo)) * (H - T - B);
  const path = key => pts.map((p, i) => (i ? 'L' : 'M') + x(i).toFixed(1) + ' ' + y(p[key]).toFixed(1)).join('');
  let g = [80, 120, 140].map(v => `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" class="w-grid${v === 140 ? ' lim' : ''}"/><text x="${L - 5}" y="${y(v) + 4}" text-anchor="end" class="w-ax">${v}</text>`).join('');
  g += `<path d="${path('sys')}" class="v-l sys"/><path d="${path('dia')}" class="v-l dia"/>`;
  g += pts.map((p, i) => `<circle cx="${x(i)}" cy="${y(p.sys)}" r="3" class="v-d"/><circle cx="${x(i)}" cy="${y(p.dia)}" r="3" class="v-d"/>`).join('');
  box.innerHTML = `<svg viewBox="0 0 ${W} ${H}" width="100%" height="${H}" role="img" aria-label="Blood pressure trend">${g}</svg>`;
}

function vBlood() {
  const v = vState();
  const dates = [...new Set(v.labs.map(l => l.date))].sort().reverse();
  return `
    <section class="tile">
      <div class="cap acc-vital">Bloodwork</div>
      <p class="muted small">Enter the values from your lab report. Red means outside the usual range for adult men; your lab's own range on the report always wins. Ask for this panel fasting.</p>
      <button class="btn primary block" data-v="addlab">+ Add lab results</button>
    </section>
    ${dates.length ? dates.map(d => `<section class="tile">
      <div class="cap">${esc(longDate(d))}</div>
      <ul class="list">${v.labs.filter(l => l.date === d).map(l => { const def = vLab(l.key) || { name: l.key, unit: '' }; return `<li data-v="dellab" data-id="${l.id}">
        <div class="f-main"><div class="f-name">${esc(def.name)}</div><div class="f-sub">${def.lo != null ? 'range ' + def.lo + '–' + def.hi + ' ' + esc(def.unit) : ''}</div></div>
        <b class="v-lab ${labClass(l.key, l.value)}">${fmt(l.value, 2)} <span class="muted small">${esc(def.unit)}</span></b></li>`; }).join('')}</ul>
    </section>`).join('') : '<section class="tile"><p class="muted">No lab results yet.</p></section>'}`;
}

function openLabSheet() {
  openSheet(`
    <div class="sheet-head"><button class="btn ghost" data-vs="close">Close</button><h2>Lab results</h2><button class="btn ghost" data-vs="ok">Save</button></div>
    <section class="tile"><label class="field"><span>Date of the blood test</span><input id="vl-date" type="date" value="${todayKey()}" max="${todayKey()}"></label>
    <p class="muted small">Fill in only the values you have.</p>
    ${V_LABS.map(l => `<label class="field v-labin"><span>${esc(l.name)} <i class="muted">${esc(l.unit)}</i></span><input id="vl-${l.key}" type="text" inputmode="decimal"></label>`).join('')}</section>`);
  sheet.onclick = e => {
    const el = e.target.closest('[data-vs]');
    if (!el) return;
    if (el.dataset.vs === 'close') closeSheet();
    else if (el.dataset.vs === 'ok') {
      const d = $('#vl-date', sheet).value || todayKey();
      let n = 0;
      for (const l of V_LABS) {
        const val = num($('#vl-' + l.key, sheet).value);
        if (isFinite(val)) { vState().labs.push({ id: uid('l'), date: d, key: l.key, value: val }); n++; }
      }
      if (!n) { toast('Enter at least one value'); return; }
      save(); closeSheet(); render(); toast(n + ' values saved');
    }
  };
}

function vAppts() {
  const v = vState(), k = todayKey();
  const open = v.appts.filter(a => !a.done).sort((a, b) => a.date.localeCompare(b.date));
  const done = v.appts.filter(a => a.done).sort((a, b) => b.date.localeCompare(a.date)).slice(0, 10);
  const row = a => `<li><button class="t-check ${a.done ? 'on' : ''}" data-v="apptdone" data-id="${a.id}" aria-label="Done">✓</button>
    <div class="f-main"><div class="f-name">${esc(a.what)}</div><div class="f-sub">${esc(weekday(a.date))} ${esc(shortDate(a.date))}${a.time ? ' · ' + esc(a.time) : ''}${a.where ? ' · ' + esc(a.where) : ''}${!a.done && a.date < k ? ' · overdue' : ''}</div></div>
    <button class="t-mini del" data-v="apptdel" data-id="${a.id}" aria-label="Delete">✕</button></li>`;
  return `
    <section class="tile">
      <div class="cap acc-vital">New appointment</div>
      <label class="field"><span>What</span><input id="va-what" placeholder="e.g. GP, orthopedist, cardiologist"></label>
      <div class="row2"><label class="field"><span>Date</span><input id="va-date" type="date" value="${k}"></label><label class="field"><span>Time</span><input id="va-time" type="time"></label></div>
      <label class="field"><span>Where (optional)</span><input id="va-where"></label>
      <button class="btn primary block" data-v="addappt">Add</button>
    </section>
    <section class="tile"><div class="cap">Upcoming</div>${open.length ? `<ul class="list">${open.map(row).join('')}</ul>` : '<p class="muted">Nothing planned.</p>'}</section>
    ${done.length ? `<section class="tile"><div class="cap">Done</div><ul class="list">${done.map(row).join('')}</ul></section>` : ''}`;
}

function vInjury() {
  const v = vState();
  return `
    <section class="tile">
      <div class="cap acc-vital">Track an injury</div>
      <div class="row2"><label class="field"><span>Name</span><input id="vi-name" placeholder="e.g. left biceps"></label><label class="field"><span>Since</span><input id="vi-since" type="date" value="${todayKey()}"></label></div>
      <button class="btn primary block" data-v="addinj">Add</button>
    </section>
    ${v.injuries.map(j => {
      const last = j.notes[j.notes.length - 1];
      return `<section class="tile ${j.status === 'healed' ? 'off' : ''}">
        <div class="v-row"><div><div class="cap">${j.status === 'healed' ? 'Healed' : 'Active'} · day ${daysBetween(j.since, todayKey()) + 1}</div><div class="v-gate">${esc(j.name)}</div></div>
        <button class="t-mini" data-v="injtoggle" data-id="${j.id}">${j.status === 'healed' ? 'Reopen' : 'Healed'}</button></div>
        ${j.notes.length > 1 ? `<div class="v-spark">${j.notes.slice(-14).map(n => `<i title="${esc(n.date)}" style="height:${(n.strength || 0)}%"></i>`).join('')}</div><div class="muted small">Strength % over the last check-ins</div>` : ''}
        ${last ? `<div class="muted small" style="margin-top:6px">Last: ${esc(shortDate(last.date))} · pain ${last.pain}/10 · strength ${last.strength}%${last.text ? ' · ' + esc(last.text) : ''}</div>` : ''}
        ${j.status !== 'healed' ? `<div class="v-form inj"><input id="vin-pain-${j.id}" type="text" inputmode="numeric" placeholder="Pain 0-10" aria-label="Pain 0 to 10"><input id="vin-str-${j.id}" type="text" inputmode="numeric" placeholder="Strength %" aria-label="Strength percent">
          <input id="vin-txt-${j.id}" placeholder="Note" aria-label="Note"><button class="btn primary" data-v="injnote" data-id="${j.id}">Log</button></div>` : ''}
      </section>`;
    }).join('')}`;
}

view.addEventListener('click', e => {
  if (tab !== 'vital') return;
  const el = e.target.closest('[data-v]');
  if (!el) return;
  const a = el.dataset.v, v = vState(), k = todayKey();
  const val = id => $(id).value.trim();
  if (a === 'sub') { vSub = el.dataset.s; render(); }
  else if (a === 'bp') {
    const sys = num(val('#v-sys')), dia = num(val('#v-dia')), hr = num(val('#v-hr'));
    if (!(sys > 70 && sys < 250 && dia > 40 && dia < 150 && sys > dia)) { toast('Enter systolic and diastolic, e.g. 125 and 80'); return; }
    v.bp.push({ id: uid('b'), date: k, sys: Math.round(sys), dia: Math.round(dia), hr: hr > 25 && hr < 220 ? Math.round(hr) : null });
    save(); render(); toast('Blood pressure saved');
  }
  else if (a === 'sleep') {
    const h = num(val('#v-sleep'));
    if (!(h > 0 && h <= 16)) { toast('Enter hours, e.g. 7,5'); return; }
    v.sleep[addDays(k, 0)] = Math.round(h * 10) / 10;
    save(); render(); toast('Sleep saved');
  }
  else if (a === 'addlab') openLabSheet();
  else if (a === 'dellab') {
    const l = v.labs.find(x => x.id === el.dataset.id);
    if (l && confirm('Delete ' + ((vLab(l.key) || {}).name || 'this value') + '?')) { v.labs = v.labs.filter(x => x !== l); save(); render(); }
  }
  else if (a === 'addappt') {
    const what = val('#va-what'), date = val('#va-date');
    if (!what || !date) { toast('Enter what and when'); return; }
    v.appts.push({ id: uid('a'), what, date, time: val('#va-time'), where: val('#va-where'), done: false });
    save(); render(); toast('Appointment added');
  }
  else if (a === 'apptdone') { const x = v.appts.find(y => y.id === el.dataset.id); if (x) { x.done = !x.done; save(); render(); } }
  else if (a === 'apptdel') { v.appts = v.appts.filter(y => y.id !== el.dataset.id); save(); render(); }
  else if (a === 'addinj') {
    const name = val('#vi-name');
    if (!name) { toast('Give the injury a name'); return; }
    v.injuries.push({ id: uid('i'), name, since: val('#vi-since') || k, status: 'active', notes: [] });
    save(); render();
  }
  else if (a === 'injtoggle') { const j = v.injuries.find(y => y.id === el.dataset.id); if (j) { j.status = j.status === 'healed' ? 'active' : 'healed'; save(); render(); } }
  else if (a === 'injnote') {
    const id = el.dataset.id, j = v.injuries.find(y => y.id === id);
    const pain = num(val('#vin-pain-' + id)), str = num(val('#vin-str-' + id));
    if (!(pain >= 0 && pain <= 10) || !(str >= 0 && str <= 100)) { toast('Pain 0–10 and strength 0–100 %'); return; }
    j.notes = j.notes.filter(n => n.date !== k);
    j.notes.push({ date: k, pain: Math.round(pain), strength: Math.round(str), text: val('#vin-txt-' + id) });
    save(); render(); toast('Logged');
  }
});

MODULE_VIEWS.vital = renderVital;
