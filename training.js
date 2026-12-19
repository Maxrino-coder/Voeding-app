'use strict';
// ---------- Module Training + Cardio (NTraining) ----------
// Gegevens:
//   state.training = { schedule: [7 × { type, carb }], types: [{ id, name, ex: [exId] }],
//                      exercises: { exId: { name, paused, target? } }, workouts: { 'JJJJ-MM-DD': { type, ex: [{ id, sets: [{ kg, reps, done }] }] } } }
//   state.cardio = [{ id, date, kind, level, min, extra, hr }]
//   state.steps = { 'JJJJ-MM-DD': aantal }
// schedule[0] = maandag … schedule[6] = zondag. carb: 'auto' | 'high' | 'low'.

const T_DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const CARDIO_KINDS = [
  { id: 'stairmaster', name: 'Stairmaster', extra: 'Steps' },
  { id: 'crosstrainer', name: 'Crosstrainer', extra: 'km' },
  { id: 'bike', name: 'Bike', extra: 'km' },
  { id: 'walk', name: 'Walk', extra: 'km' },
  { id: 'treadmill', name: 'Treadmill', extra: 'km' },
];
const STEP_GOAL = 10000;
let tSub = 'today';
let tDay = todayKey();
let cKind = null;

// Noah's eigen weekschema. Bovenlichaam staat op pauze (linkerarm).
function defaultTraining() {
  const ex = {}, types = [];
  const add = (id, name, list) => {
    types.push({ id, name, ex: list.map(([n, paused, target]) => {
      const exId = 'x-' + norm(n).replace(/[^a-z0-9]+/g, '-');
      ex[exId] = { name: n, paused: !!paused };
      if (target) ex[exId].target = target;
      return exId;
    }) });
  };
  // Noah's week (19 dec 2026). 1 = on pause for the left arm (also heavy grip work like deadlifts and RDLs).
  add('push-a', 'Push A', [['Smith flat bench press', 1, '3–4 × 8–12'], ['Smith incline bench press (30°)', 1], ['Dip machine (chest)', 1], ['Fly machine', 1],
    ['Seated dumbbell lateral raise', 1], ['EZ-bar overhead triceps extension (bench 60°)', 1], ['Reverse-grip V-bar pushdown', 1], ['Dip machine (triceps, upstairs)', 1]]);
  add('pull', 'Pull', [['Barbell bent-over row (heavy)', 1], ['Deadlift', 1], ['Underhand-grip machine row', 1], ['Bent-over cable rope pullover', 1],
    ['Seated dumbbell curl (bench 60–70°)', 1]]);
  add('legs-a', 'Legs A', [['Single-leg leg extension'], ['Pendulum squat (heavy)'], ['Hack squat or leg press'], ['Lying hamstring curl'],
    ['Smith RDL (heavy, 30 cm deficit)', 1], ['Hip abduction'], ['Hip adduction'], ['Seated calf raise']]);
  add('upper', 'Upper', [['Upper chest fly machine', 1], ['Incline chest press machine', 1], ['Flat chest press machine', 1], ['Single-arm lat pulldown', 1],
    ['Reverse-grip lat pulldown', 1], ['Underhand-grip machine row', 1], ['Bent-over cable rope pullover', 1], ['Seated dumbbell curl (bench 60–70°)', 1],
    ['EZ-bar behind-the-neck extension', 1], ['Rear delt fly machine', 1], ['Seated dumbbell lateral raise', 1]]);
  add('legs-b', 'Legs B', [['Lying hamstring curl'], ['Seated hamstring curl'], ['Smith RDL (heavy, 30 cm deficit)', 1], ['Single-leg leg extension'],
    ['Pendulum squat (heavy)'], ['Leg press'], ['Hip abduction'], ['Hip adduction'], ['Calf raise']]);
  const s = t => ({ type: t, carb: 'auto' });
  return { schedule: [s('push-a'), s('pull'), s('rest'), s('legs-a'), s('upper'), s('legs-b'), s('rest')], types, exercises: ex, workouts: {} };
}

function tState() {
  if (!state.training || !state.training.schedule) state.training = defaultTraining();
  if (!state.training.workouts) state.training.workouts = {};
  if (!Array.isArray(state.cardio)) state.cardio = [];
  if (!state.steps) state.steps = {};
  return state.training;
}

const wdOf = k => (keyToDate(k).getDay() + 6) % 7;
const mondayOf = k => addDays(k, -wdOf(k));
const typeById = id => tState().types.find(t => t.id === id) || null;
const exName = id => (tState().exercises[id] || {}).name || '?';
const round5 = x => Math.round(x / 5) * 5;

function plannedType(k) {
  const w = tState().workouts[k];
  return w ? w.type : tState().schedule[wdOf(k)].type;
}
function activeEx(typeId) {
  const t = typeById(typeId);
  return t ? t.ex.filter(id => tState().exercises[id] && !tState().exercises[id].paused) : [];
}
function isTrainingDay(k) { return plannedType(k) !== 'rest' && activeEx(plannedType(k)).length > 0; }
function carbKind(k) {
  const c = tState().schedule[wdOf(k)].carb;
  if (c === 'high' || c === 'low') return c;
  return isTrainingDay(k) ? 'high' : 'low';
}

// High of low carb voor een dag. Het weektotaal blijft 7 × het daggemiddelde van het blok.
// Verschil tussen high en low: 70 g, kleiner bij weinig koolhydraten (30 % van het gemiddelde).
function carbTypeForDate(k) {
  const plan = currentPlan(k);
  const avg = plan.c;
  const mon = mondayOf(k);
  const kinds = T_DAYS.map((_, i) => carbKind(addDays(mon, i)));
  const nH = kinds.filter(x => x === 'high').length, nL = 7 - nH;
  const kind = kinds[wdOf(k)];
  let high = avg, low = avg;
  if (nH && nL) {
    const gap = Math.min(70, round5(avg * 0.3));
    low = Math.max(CUT.limits.minCarbs, round5(avg - gap * nH / 7));
    high = Math.round((7 * avg - nL * low) / nH);
  }
  const c = kind === 'high' ? high : low;
  return { type: kind, c, high, low, avg, nHigh: nH, kcal: kcalOf({ c, p: plan.p, f: plan.f }), p: plan.p, f: plan.f };
}

// Vorige keer dat een oefening gedaan werd, vóór dag k.
function lastFor(exId, k) {
  const ws = tState().workouts;
  const keys = Object.keys(ws).filter(d => d < k).sort().reverse();
  for (const d of keys) {
    const e = (ws[d].ex || []).find(x => x.id === exId);
    const sets = e ? e.sets.filter(s => s.kg > 0 || s.reps > 0) : [];
    if (sets.length) return { date: d, sets };
  }
  return null;
}
function fmtSets(sets) {
  const best = sets.reduce((a, s) => ((s.kg || 0) > (a.kg || 0) ? s : a), sets[0]);
  return `${sets.length} × ${best.reps || '–'} · ${fmt(best.kg || 0, 1)} kg`;
}

// Workout van dag k; maakt ze aan zodra er iets ingevuld wordt.
function workoutFor(k, create) {
  const t = tState();
  if (t.workouts[k]) return t.workouts[k];
  const type = t.schedule[wdOf(k)].type;
  const w = { type, ex: activeEx(type).map(id => ({ id, sets: [{}, {}, {}] })) };
  if (create) t.workouts[k] = w;
  return w;
}

function cardioWeek(k) {
  const mon = mondayOf(k), sun = addDays(mon, 6);
  return state.cardio.filter(c => c.date >= mon && c.date <= sun);
}

// ---------- Weergave ----------
function renderTraining() {
  tState();
  view.innerHTML = `
    <div class="brand"><img src="icons/header-steak.png" alt=""><span><b>NT</b>raining</span></div>
    <div class="seg t-seg">
      ${[['today', 'Workout'], ['schedule', 'Schedule'], ['cardio', 'Cardio']].map(([v, l]) => `<button data-t="sub" data-v="${v}" class="${tSub === v ? 'active' : ''}">${l}</button>`).join('')}
    </div>
    ${tSub === 'today' ? tToday() : tSub === 'schedule' ? tSchedule() : tCardio()}`;
}

function injuryBanner() {
  const paused = Object.values(tState().exercises).filter(e => e.paused).length;
  return paused ? `<div class="t-alert"><b>${paused} exercise${paused === 1 ? '' : 's'} on pause.</b> Left arm rests until the orthopedist agrees. Switch them back on in Schedule.</div>` : '';
}

function tToday() {
  const k = tDay, t = tState();
  const w = t.workouts[k] || workoutFor(k, false);
  const type = typeById(w.type);
  const ct = carbTypeForDate(k);
  const cw = cardioWeek(k), plan = currentPlan(k);
  const dayCardio = state.cardio.filter(c => c.date === k);
  const rest = !type || w.ex.length === 0;
  return `
    <div class="datebar">
      <button class="iconbtn" data-t="day" data-v="-1" aria-label="Previous day">‹</button>
      <div class="label"><strong>${dayLabel(k)}</strong><span class="muted small">${longDate(k)}</span></div>
      <button class="iconbtn" data-t="day" data-v="1" aria-label="Next day">›</button>
    </div>
    <div class="card t-day">
      <div class="muted small">${k === todayKey() ? 'TODAY' : 'THIS DAY'}${t.workouts[k] && t.workouts[k].type !== t.schedule[wdOf(k)].type ? ' · changed' : ''}</div>
      <div class="t-dayrow">
        <button class="t-dayname" data-t="pick">${type ? esc(type.name) : 'Rest'} <span class="muted">▾</span></button>
        <span class="t-carb ${ct.type}">${ct.type === 'high' ? 'High' : 'Low'} carb · ${ct.c} g</span>
      </div>
      <div class="muted small">Food today: ${fmt(ct.kcal)} kcal · C ${ct.c} · P ${ct.p} · F ${ct.f}</div>
    </div>
    ${injuryBanner()}
    ${rest ? `<div class="card"><h2>Rest day</h2><p class="muted">${type ? 'All exercises of this workout are on pause.' : 'No weights today.'} Cardio this week: ${cw.length} of ${plan.cardio.times} sessions.</p>
      <button class="btn block" data-t="sub" data-v="cardio">Log cardio</button></div>` : ''}
    ${w.ex.map((e, i) => {
      const last = lastFor(e.id, k);
      return `<div class="card t-ex">
        <div class="t-exhead"><h2>${esc(exName(e.id))}</h2><span class="muted small">${last ? 'Last: ' + fmtSets(last.sets) : 'First time'}</span></div>
        ${t.exercises[e.id] && t.exercises[e.id].target ? `<div class="muted small t-target">Target ${esc(t.exercises[e.id].target)}</div>` : ''}
        <div class="t-set t-sethead muted small"><span>Set</span><span>kg</span><span>reps</span><span></span></div>
        ${e.sets.map((s, j) => {
          const p = last && last.sets[j] ? last.sets[j] : {};
          return `<div class="t-set">
            <span class="t-n">${j + 1}</span>
            <input type="text" inputmode="decimal" data-tin="kg" data-e="${i}" data-s="${j}" value="${s.kg ? fmt(s.kg, 2) : ''}" placeholder="${p.kg ? fmt(p.kg, 2) : 'kg'}" aria-label="Set ${j + 1} kg">
            <input type="text" inputmode="numeric" data-tin="reps" data-e="${i}" data-s="${j}" value="${s.reps || ''}" placeholder="${p.reps || 'reps'}" aria-label="Set ${j + 1} reps">
            <button class="t-check ${s.done ? 'on' : ''}" data-t="done" data-e="${i}" data-s="${j}" aria-label="Set ${j + 1} done">✓</button>
          </div>`;
        }).join('')}
        <div class="t-exfoot">
          <button class="btn ghost" data-t="addset" data-e="${i}">+ Set</button>
          ${e.sets.length > 1 ? `<button class="btn ghost" data-t="delset" data-e="${i}">− Set</button>` : ''}
          ${prDiff(e, last)}
        </div>
      </div>`;
    }).join('')}
    ${dayCardio.length ? `<div class="card"><h2>Cardio this day</h2><ul class="list">${dayCardio.map(cardioLi).join('')}</ul></div>` : ''}`;
}

function prDiff(e, last) {
  if (!last) return '';
  const now = Math.max(0, ...e.sets.map(s => s.kg || 0));
  const before = Math.max(0, ...last.sets.map(s => s.kg || 0));
  if (!now || !before || now === before) return '';
  return `<span class="small ${now > before ? 't-up' : 'muted'}">${now > before ? '↑ ' : '↓ '}${fmt(Math.abs(now - before), 1)} kg vs last time</span>`;
}

function tSchedule() {
  const t = tState();
  const mon = mondayOf(todayKey());
  const days = T_DAYS.map((d, i) => ({ d, i, k: addDays(mon, i), s: t.schedule[i] }));
  const ct = carbTypeForDate(todayKey());
  const nL = 7 - ct.nHigh;
  return `
    ${t.example ? `<div class="card t-note"><b>Example schedule.</b> Tap a day to set your own workout and high/low carb. <button class="btn ghost" data-t="noexample">Got it</button></div>` : ''}
    <div class="card">
      <h2>Week</h2>
      <ul class="list t-week">${days.map(({ d, i, k, s }) => {
        const ty = typeById(s.type), c = carbTypeForDate(k);
        const allPaused = ty && activeEx(ty.id).length === 0;
        return `<li data-t="editday" data-i="${i}">
          <span class="t-wd">${d}</span>
          <div class="f-main"><div class="f-name ${allPaused ? 't-strike' : ''}">${ty ? esc(ty.name) : 'Rest'}</div>
            <div class="f-sub">${allPaused ? 'On pause' : ty ? activeEx(ty.id).length + ' exercises' : 'No weights'}${s.carb !== 'auto' ? ' · carbs set by you' : ''}</div></div>
          <span class="t-carb ${c.type}">${c.type === 'high' ? 'High' : 'Low'} · ${c.c} g</span>
        </li>`;
      }).join('')}</ul>
    </div>
    <div class="card">
      <h2>Carbs this week</h2>
      <div class="split t-split"><span style="flex:${ct.nHigh * ct.high};background:var(--c-carb)"></span><span style="flex:${nL * ct.low};background:var(--line)"></span></div>
      <p class="small">${ct.nHigh && nL ? `${ct.nHigh} high × ${ct.high} g + ${nL} low × ${ct.low} g = <b>${ct.nHigh * ct.high + nL * ct.low} g</b>. ` : ''}Same week total as 7 × ${ct.avg} g from your cutplan (block ${currentPlan(todayKey()).block.n}).</p>
      <p class="muted small">Auto: a day with weights is high carb, a rest day low. Tap a day to choose yourself.</p>
    </div>
    <div class="card">
      <h2>Workouts</h2>
      <ul class="list">${t.types.map(ty => `<li data-t="edittype" data-id="${ty.id}"><div class="f-main"><div class="f-name">${esc(ty.name)}</div>
        <div class="f-sub">${ty.ex.map(id => esc(exName(id)) + (t.exercises[id] && t.exercises[id].paused ? ' (pause)' : '')).join(', ') || 'No exercises yet'}</div></div><span class="muted">›</span></li>`).join('')}</ul>
      <button class="btn ghost block" data-t="newtype">+ New workout</button>
    </div>`;
}

function cardioLi(c) {
  const kind = CARDIO_KINDS.find(x => x.id === c.kind) || { name: c.kind, extra: '' };
  const bits = [shortDay(c.date), c.min + ' min'];
  if (c.extra) bits.push(kind.extra === 'km' ? fmt(c.extra, 1) + ' km' : fmt(c.extra) + ' ' + kind.extra.toLowerCase());
  if (c.hr) bits.push(c.hr + ' bpm');
  return `<li data-t="editcardio" data-id="${c.id}"><div class="f-main"><div class="f-name">${esc(kind.name)}${c.level ? ' · level ' + esc(c.level) : ''}</div><div class="f-sub">${bits.join(' · ')}</div></div><span class="muted">›</span></li>`;
}
const shortDay = k => keyToDate(k).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });

function tCardio() {
  const today = todayKey();
  const plan = currentPlan(today);
  const cw = cardioWeek(today);
  const minDone = cw.reduce((a, c) => a + (c.min || 0), 0);
  const frac = Math.min(1, cw.length / plan.cardio.times);
  const C = 2 * Math.PI * 34;
  const last = state.cardio.slice().sort((a, b) => (b.date + b.id).localeCompare(a.date + a.id));
  const kind = CARDIO_KINDS.find(x => x.id === (cKind || (last[0] && last[0].kind) || 'stairmaster')) || CARDIO_KINDS[0];
  const prevSame = last.find(c => c.kind === kind.id) || {};
  const steps = state.steps[today] || 0;
  return `
    <div class="card t-goal">
      <svg width="84" height="84" viewBox="0 0 84 84" role="img" aria-label="${cw.length} of ${plan.cardio.times} sessions"><circle cx="42" cy="42" r="34" class="ring-bg"/>
        <circle cx="42" cy="42" r="34" fill="none" stroke="var(--accent)" stroke-width="12" stroke-linecap="round" stroke-dasharray="${(C * frac).toFixed(1)} ${C.toFixed(1)}" transform="rotate(-90 42 42)"/>
        <text x="42" y="49" text-anchor="middle" fill="#fff" font-size="19" font-weight="800">${cw.length}/${plan.cardio.times}</text></svg>
      <div><h2>This week: ${plan.cardio.times} × ${plan.cardio.min} min</h2>
        <div class="muted small">${minDone} min done. ${cutWeek(today) < 1 ? 'Block 1 target, starts 1 February.' : 'From block ' + plan.block.n + (plan.extra ? ', +' + plan.extra + ' from check-ins' : '') + '.'}</div></div>
    </div>
    <div class="card">
      <h2>New session</h2>
      <div class="t-pills">${CARDIO_KINDS.map(x => `<button data-t="kind" data-v="${x.id}" class="${x.id === kind.id ? 'on' : ''}">${x.name}</button>`).join('')}</div>
      <div class="t-grid3">
        <label class="field"><span>Level</span><input id="clevel" type="text" inputmode="decimal" placeholder="${esc(prevSame.level || '')}"></label>
        <label class="field"><span>Minutes</span><input id="cmin" type="text" inputmode="numeric" placeholder="${prevSame.min || plan.cardio.min}"></label>
        <label class="field"><span>${kind.extra}</span><input id="cextra" type="text" inputmode="decimal" placeholder="${prevSame.extra ? fmt(prevSame.extra, 1) : ''}"></label>
      </div>
      <label class="field"><span>Average heart rate (optional)</span><input id="chr" type="text" inputmode="numeric" placeholder="bpm"></label>
      <label class="field"><span>Date</span><input id="cdate" type="date" value="${today}" max="${today}"></label>
      <button class="btn primary block" data-t="savecardio">Save</button>
      <p class="muted small">Empty fields take the grey value from last time. Machine kcal are not counted: your weekly weight trend tells the truth.</p>
    </div>
    <div class="card">
      <div class="t-steps"><h2>Steps today</h2><span class="muted">${fmt(steps)} / ${fmt(STEP_GOAL)}</span></div>
      <div class="split"><span style="width:${Math.min(100, steps / STEP_GOAL * 100)}%;background:#3ddc84"></span></div>
      <div class="w-input-row t-stepin"><input id="steps" type="text" inputmode="numeric" placeholder="Steps from your phone" aria-label="Steps today"><button class="btn primary" data-t="savesteps">Save</button></div>
    </div>
    <div class="card"><h2>Recent</h2>${last.length ? `<ul class="list">${last.slice(0, 15).map(cardioLi).join('')}</ul>` : '<p class="muted">No cardio logged yet.</p>'}</div>`;
}

// ---------- Sheets ----------
function pickWorkoutSheet() {
  const t = tState(), k = tDay, cur = plannedType(k);
  openSheet(`
    <div class="sheet-head"><button class="btn ghost" data-ts="close">Close</button><h2>${dayLabel(k)}: workout</h2><span style="min-width:70px"></span></div>
    <ul class="list card">${[...t.types, { id: 'rest', name: 'Rest' }].map(ty => `<li data-ts="pick" data-id="${ty.id}"><div class="f-main"><div class="f-name">${esc(ty.name)}</div></div>${ty.id === cur ? '<b>✓</b>' : ''}</li>`).join('')}</ul>
    <p class="muted small">Only changes this day. Your week schedule stays the same.</p>`);
  sheet.onclick = e => {
    const el = e.target.closest('[data-ts]');
    if (!el) return;
    if (el.dataset.ts === 'pick') {
      const id = el.dataset.id;
      const old = t.workouts[k];
      const kept = old ? old.ex.filter(x => x.sets.some(s => s.kg || s.reps)) : [];
      t.workouts[k] = { type: id, ex: id === 'rest' ? [] : activeEx(id).map(x => kept.find(o => o.id === x) || { id: x, sets: [{}, {}, {}] }) };
      if (id === t.schedule[wdOf(k)].type && !kept.length) delete t.workouts[k];
      save();
    }
    closeSheet(); render();
  };
}

function editDaySheet(i) {
  const t = tState(), s = t.schedule[i];
  let type = s.type, carb = s.carb;
  const draw = () => {
    openSheet(`
      <div class="sheet-head"><button class="btn ghost" data-ts="close">Close</button><h2>Every ${['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'][i]}</h2><button class="btn ghost" data-ts="ok">Save</button></div>
      <div class="card"><div class="muted small">Workout</div>
        <div class="t-pills">${[...t.types, { id: 'rest', name: 'Rest' }].map(ty => `<button data-ts="type" data-id="${ty.id}" class="${ty.id === type ? 'on' : ''}">${esc(ty.name)}</button>`).join('')}</div></div>
      <div class="card"><div class="muted small">Carbs</div>
        <div class="seg">${[['auto', 'Auto'], ['high', 'High'], ['low', 'Low']].map(([v, l]) => `<button data-ts="carb" data-v="${v}" class="${carb === v ? 'active' : ''}">${l}</button>`).join('')}</div>
        <p class="muted small">Auto: high on a day with weights, low on a rest day.</p></div>`);
  };
  draw();
  sheet.onclick = e => {
    const el = e.target.closest('[data-ts]');
    if (!el) return;
    const a = el.dataset.ts;
    if (a === 'type') { type = el.dataset.id; draw(); }
    else if (a === 'carb') { carb = el.dataset.v; draw(); }
    else if (a === 'ok') { t.schedule[i] = { type, carb }; t.example = false; save(); closeSheet(); render(); toast('Schedule saved'); }
    else if (a === 'close') closeSheet();
  };
}

function editTypeSheet(id) {
  const t = tState();
  const isNew = !id;
  const ty = isNew ? { id: uid('w'), name: '', ex: [] } : JSON.parse(JSON.stringify(typeById(id)));
  const paused = {};
  ty.ex.forEach(x => { paused[x] = !!(t.exercises[x] && t.exercises[x].paused); });
  const fresh = {};
  const draw = () => {
    const nm = $('#tname', sheet) ? $('#tname', sheet).value : ty.name;
    ty.name = nm;
    openSheet(`
      <div class="sheet-head"><button class="btn ghost" data-ts="close">Close</button><h2>${isNew ? 'New workout' : 'Edit workout'}</h2><button class="btn ghost" data-ts="ok">Save</button></div>
      <div class="card"><label class="field"><span>Name</span><input id="tname" type="text" value="${esc(ty.name)}" placeholder="e.g. Upper, Chest + back"></label></div>
      <div class="card"><h2>Exercises</h2>
        <ul class="list">${ty.ex.map((x, j) => `<li><div class="f-main"><div class="f-name ${paused[x] ? 't-strike' : ''}">${esc(fresh[x] || exName(x))}</div></div>
          <button class="t-mini ${paused[x] ? 'on' : ''}" data-ts="pause" data-j="${j}">${paused[x] ? 'Paused' : 'Pause'}</button>
          ${j ? `<button class="t-mini" data-ts="up" data-j="${j}" aria-label="Move up">↑</button>` : ''}
          <button class="t-mini del" data-ts="del" data-j="${j}" aria-label="Remove">✕</button></li>`).join('')}</ul>
        <div class="w-input-row"><input id="exnew" type="text" placeholder="Add exercise" list="exlist" aria-label="Exercise name"><button class="btn primary" data-ts="add">Add</button></div>
        <datalist id="exlist">${Object.values(t.exercises).map(x => `<option value="${esc(x.name)}">`).join('')}</datalist>
        <p class="muted small">Paused exercises stay in the list but are skipped in your workout, for example during an injury.</p>
      </div>
      ${isNew ? '' : '<button class="btn danger block" data-ts="deltype">Delete this workout</button>'}`);
  };
  draw();
  sheet.onclick = e => {
    const el = e.target.closest('[data-ts]');
    if (!el) return;
    const a = el.dataset.ts, j = +el.dataset.j;
    if (a === 'close') { closeSheet(); return; }
    if (a === 'pause') { paused[ty.ex[j]] = !paused[ty.ex[j]]; draw(); }
    else if (a === 'del') { ty.ex.splice(j, 1); draw(); }
    else if (a === 'up') { [ty.ex[j - 1], ty.ex[j]] = [ty.ex[j], ty.ex[j - 1]]; draw(); }
    else if (a === 'add') {
      const n = $('#exnew', sheet).value.trim();
      if (!n) return;
      let exId = Object.keys(t.exercises).find(x => norm(t.exercises[x].name) === norm(n));
      if (!exId) { exId = uid('x'); fresh[exId] = n; }
      if (!ty.ex.includes(exId)) { ty.ex.push(exId); paused[exId] = !!(t.exercises[exId] && t.exercises[exId].paused); }
      draw();
      $('#exnew', sheet).focus();
    }
    else if (a === 'deltype') {
      if (!confirm('Delete workout "' + ty.name + '"? Days that use it become rest days. Logged workouts stay.')) return;
      t.types = t.types.filter(x => x.id !== ty.id);
      t.schedule.forEach(s => { if (s.type === ty.id) s.type = 'rest'; });
      save(); closeSheet(); render(); toast('Deleted');
    }
    else if (a === 'ok') {
      ty.name = $('#tname', sheet).value.trim();
      if (!ty.name) { toast('Give the workout a name'); return; }
      for (const [x, n] of Object.entries(fresh)) if (ty.ex.includes(x)) t.exercises[x] = { name: n, paused: false };
      ty.ex.forEach(x => { t.exercises[x].paused = !!paused[x]; });
      const i = t.types.findIndex(x => x.id === ty.id);
      if (i >= 0) t.types[i] = ty; else t.types.push(ty);
      save(); closeSheet(); render(); toast('Workout saved');
    }
  };
}

function editCardioSheet(id) {
  const c = state.cardio.find(x => x.id === id);
  if (!c) return;
  const kind = CARDIO_KINDS.find(x => x.id === c.kind) || CARDIO_KINDS[0];
  openSheet(`
    <div class="sheet-head"><button class="btn ghost" data-ts="close">Close</button><h2>${esc(kind.name)}</h2><button class="btn ghost" data-ts="ok">Save</button></div>
    <div class="card">
      <label class="field"><span>Date</span><input id="edate" type="date" value="${c.date}" max="${todayKey()}"></label>
      <div class="t-grid3">
        <label class="field"><span>Level</span><input id="elevel" type="text" inputmode="decimal" value="${esc(c.level || '')}"></label>
        <label class="field"><span>Minutes</span><input id="emin" type="text" inputmode="numeric" value="${c.min || ''}"></label>
        <label class="field"><span>${kind.extra}</span><input id="eextra" type="text" inputmode="decimal" value="${c.extra ? fmt(c.extra, 1) : ''}"></label>
      </div>
      <label class="field"><span>Average heart rate</span><input id="ehr" type="text" inputmode="numeric" value="${c.hr || ''}"></label>
    </div>
    <button class="btn danger block" data-ts="del">Delete this session</button>`);
  sheet.onclick = e => {
    const el = e.target.closest('[data-ts]');
    if (!el) return;
    const a = el.dataset.ts;
    if (a === 'close') closeSheet();
    else if (a === 'del') { state.cardio = state.cardio.filter(x => x.id !== id); save(); closeSheet(); render(); toast('Deleted'); }
    else if (a === 'ok') {
      const min = num($('#emin', sheet).value);
      if (!(min > 0 && min < 600)) { toast('Enter the minutes'); return; }
      Object.assign(c, { date: $('#edate', sheet).value || c.date, level: $('#elevel', sheet).value.trim(), min: Math.round(min),
        extra: num($('#eextra', sheet).value) || 0, hr: Math.round(num($('#ehr', sheet).value)) || 0 });
      save(); closeSheet(); render(); toast('Saved');
    }
  };
}

// ---------- Acties ----------
view.addEventListener('click', e => {
  if (tab !== 'training') return;
  const el = e.target.closest('[data-t]');
  if (!el) return;
  const a = el.dataset.t, t = tState();
  if (a === 'sub') { tSub = el.dataset.v; render(); window.scrollTo(0, 0); }
  else if (a === 'day') { tDay = addDays(tDay, +el.dataset.v); render(); }
  else if (a === 'pick') pickWorkoutSheet();
  else if (a === 'done' || a === 'addset' || a === 'delset') {
    const w = workoutFor(tDay, true), ex = w.ex[+el.dataset.e];
    if (a === 'done') {
      const s = ex.sets[+el.dataset.s];
      // Leeg vinkje: neem de waarden van vorige keer over.
      if (!s.done && !s.kg && !s.reps) {
        const last = lastFor(ex.id, tDay), p = last && (last.sets[+el.dataset.s] || last.sets[last.sets.length - 1]);
        if (p) { s.kg = p.kg; s.reps = p.reps; }
      }
      s.done = !s.done;
    }
    else if (a === 'addset') { const l = ex.sets[ex.sets.length - 1] || {}; ex.sets.push({ kg: l.kg, reps: l.reps }); }
    else if (a === 'delset') ex.sets.pop();
    save(); render();
  }
  else if (a === 'noexample') { t.example = false; save(); render(); }
  else if (a === 'editday') editDaySheet(+el.dataset.i);
  else if (a === 'edittype') editTypeSheet(el.dataset.id);
  else if (a === 'newtype') editTypeSheet(null);
  else if (a === 'kind') { cKind = el.dataset.v; render(); }
  else if (a === 'editcardio') editCardioSheet(el.dataset.id);
  else if (a === 'savecardio') {
    const kind = cKind || ($('[data-t="kind"].on') || {}).dataset.v;
    const val = id => { const i = $('#' + id); return i.value.trim() || i.placeholder; };
    const min = num(val('cmin'));
    if (!(min > 0 && min < 600)) { toast('Enter the minutes'); return; }
    const lv = val('clevel'), ex = num(val('cextra')), hr = num($('#chr').value);
    state.cardio.push({ id: uid('c'), date: $('#cdate').value || todayKey(), kind, level: lv === 'bpm' ? '' : lv, min: Math.round(min), extra: ex > 0 ? ex : 0, hr: hr > 0 ? Math.round(hr) : 0 });
    save(); render(); toast('Cardio saved');
  }
  else if (a === 'savesteps') {
    const n = num($('#steps').value);
    if (!(n >= 0 && n < 100000)) { toast('Enter your steps'); return; }
    state.steps[todayKey()] = Math.round(n);
    save(); render(); toast('Steps saved');
  }
});

// kg en reps bewaren zodra je het veld verlaat.
view.addEventListener('change', e => {
  if (tab !== 'training') return;
  const el = e.target.closest('[data-tin]');
  if (!el) return;
  const w = workoutFor(tDay, true), s = w.ex[+el.dataset.e].sets[+el.dataset.s];
  const v = num(el.value);
  s[el.dataset.tin] = v > 0 ? (el.dataset.tin === 'reps' ? Math.round(v) : Math.round(v * 100) / 100) : 0;
  save();
});

// Terug naar vandaag als de app na middernacht weer opent.
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && tDay < todayKey() && tab !== 'training') tDay = todayKey();
});

MODULE_VIEWS.training = renderTraining;
