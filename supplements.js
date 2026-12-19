'use strict';
// ---------- Module Supplementen + Dosing ----------
// Gegevens: state.supps = {
//   items: [{ id, name, brand, cat: 'supp'|'med'|'private', dose, unit, slot, days: 'daily'|'train'|[0..6],
//             status: 'active'|'planned'|'paused', inject, since, note, lib }],
//   log: { 'JJJJ-MM-DD': { itemId: { at: 'HH:MM', dose, site } } },
//   privateOn: false   // privé-deel (🔒) staat standaard uit
// }
// Persoonlijke middelen staan NOOIT in deze code (de repo is publiek); die komen enkel op het toestel.

const SP_SLOTS = [
  { id: 'morning', name: 'Morning', icon: '🌅' },
  { id: 'pre', name: 'Pre-workout', icon: '⚡' },
  { id: 'intra', name: 'Intra-workout', icon: '💧' },
  { id: 'post', name: 'Post-workout', icon: '✅' },
  { id: 'evening', name: 'Evening', icon: '🌙' },
  { id: 'bed', name: 'Before bed', icon: '😴' },
];
const SP_CATS = [
  { id: 'supp', name: 'Supplements' },
  { id: 'med', name: 'Medication' },
  { id: 'private', name: '🔒 Private' },
];
const SP_STATUS = [['active', 'Active'], ['planned', 'Planned'], ['paused', 'Paused']];
const SP_UNITS = ['serving', 'g', 'mg', 'mcg', 'IU', 'ml', 'caps', 'tab'];
const SP_WD = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const SP_SITES = ['Glute L', 'Glute R', 'Delt L', 'Delt R', 'Quad L', 'Quad R', 'Belly L', 'Belly R'];

// ---------- Fiches per supplement (algemene info op basis van overzichtsstudies, geen medisch advies) ----------
// level: 3 = strong, 2 = moderate, 1 = weak / mixed
const SP_LIB = {
  creatine: { name: 'Creatine monohydrate', claims: [['More strength and muscle with training', 3], ['Better recovery between sets', 3]],
    use: '3–5 g every day, any time. No loading phase needed.', expect: 'About 1–2 kg extra body weight in the first weeks (mostly water in the muscle) and a small extra gain in strength. Keep taking it during a cut.', src: 'ISSN position stand on creatine (Kreider et al., 2017)' },
  caffeine: { name: 'Caffeine', claims: [['Performance in strength and endurance', 3]],
    use: '3–6 mg per kg body weight, 30–60 min before training.', expect: 'A small boost in performance and focus. Late in the day it can hurt your sleep.', src: 'ISSN position stand on caffeine (Guest et al., 2021)' },
  citrulline: { name: 'L-citrulline / citrulline malate', claims: [['More reps and a bigger pump', 1]],
    use: '6–8 g citrulline malate, 30–60 min before training.', expect: 'Studies are mixed: at best a few extra reps. Harmless to try.', src: 'Meta-analyses on citrulline and resistance training (2019–2021)' },
  betaalanine: { name: 'Beta-alanine', claims: [['Performance in efforts of 1–4 minutes', 2]],
    use: '3–6 g per day, split over the day, for at least 4 weeks. The tingling is harmless.', expect: 'Helps high-rep sets and intervals a little. Little effect on heavy, low-rep work.', src: 'ISSN position stand on beta-alanine (Trexler et al., 2015)' },
  glycerol: { name: 'Glycerol', claims: [['Extra hydration for long sessions in the heat', 2], ['Bigger pump', 1]],
    use: 'Before training together with plenty of water.', expect: 'Mainly a fuller, more hydrated feeling. No effect on fat loss or muscle growth.', src: 'Reviews on glycerol hyperhydration (van Rosendal et al., 2010)' },
  eaa: { name: 'EAA (essential amino acids)', claims: [['Extra muscle growth when total protein is already high', 1]],
    use: 'Around training.', expect: 'With ~300 g protein per day the extra effect is very small. Total protein per day matters most.', src: 'ISSN position stand on protein and exercise (Jäger et al., 2017)' },
  electrolytes: { name: 'Electrolytes / sodium (salt)', claims: [['Hydration during long or hot sessions', 2]],
    use: 'During training; heavy sweaters need more sodium. Himalayan salt is almost the same as table salt.', expect: 'Fewer cramps and less fatigue from fluid loss. Keep an eye on blood pressure when you take a lot of salt.', src: 'ACSM position stand on fluid replacement (Sawka et al., 2007)' },
  cyclicdextrin: { name: 'Cyclic dextrin (carbs)', claims: [['Fuel for long sessions (60+ min)', 2], ['Benefit in short weight sessions', 1]],
    use: 'During training. Counts as carbs: log it in your Diary.', expect: 'Easy on the stomach. During a cut these carbs come out of your daily carb budget.', src: 'ISSN position stand on nutrient timing (Kerksick et al., 2017)' },
  vitamind: { name: 'Vitamin D3', claims: [['Fixing a deficiency', 3], ['Performance or immunity when levels are normal', 1]],
    use: '1000–4000 IU per day with a meal that has fat. Ask for 25-OH vitamin D in your blood test.', expect: 'Mainly useful in winter in Belgium or when your blood level is low.', src: 'Reviews on vitamin D and athletes; EFSA upper limit 4000 IU/day' },
  omega3: { name: 'Omega-3 (EPA + DHA)', claims: [['Lower triglycerides (2–4 g EPA+DHA)', 3], ['Less muscle soreness / joint pain', 1]],
    use: 'With a meal. Count the EPA + DHA, not the fish oil.', expect: 'Good for your blood fats, which matters for your heart. Little direct effect on muscle.', src: 'AHA science advisory on omega-3 and triglycerides (Skulas-Ray et al., 2019)' },
  magnesium: { name: 'Magnesium', claims: [['Fixing a deficiency', 3], ['Better sleep', 1], ['Fewer cramps', 1]],
    use: 'Evening. Bisglycinate is easy on the stomach; oxide is poorly absorbed.', expect: 'A small gain, mostly if you had a shortage. No effect on fat loss or muscle mass.', src: 'Cochrane review on magnesium for cramps (2020); reviews on sleep' },
  curcumin: { name: 'Curcumin (turmeric)', claims: [['Less joint pain', 2], ['Less muscle soreness', 1]],
    use: 'With food, in a form with piperine or better absorption; plain turmeric powder is barely absorbed.', expect: 'A mild effect on pain, comparable to a light painkiller in some studies. Rare reports of liver problems: tell your doctor you take it.', src: 'Meta-analyses on curcumin and osteoarthritis (2016–2021)' },
  zinc: { name: 'Zinc', claims: [['Fixing a deficiency', 3], ['More testosterone when levels are normal', 1]],
    use: '10–25 mg per day with food. Not long-term above 25 mg (EFSA upper limit).', expect: 'Only useful when you are low.', src: 'EFSA tolerable upper intake levels' },
  ashwagandha: { name: 'Ashwagandha', claims: [['Less stress, better sleep', 2], ['Small strength gain', 1]],
    use: '300–600 mg root extract per day.', expect: 'A calmer feeling for some people. Rare liver problems and effects on the thyroid: check with your doctor.', src: 'Systematic reviews on ashwagandha (2021–2022)' },
  melatonin: { name: 'Melatonin', claims: [['Falling asleep faster', 2]],
    use: '0.5–1 mg, 30–60 min before bed.', expect: 'Helps to shift your sleep time; it is not a sleeping pill.', src: 'Meta-analysis on melatonin for sleep onset (Ferracioli-Oda et al., 2013)' },
  carnitine: { name: 'L-carnitine (oral)', claims: [['More fat loss', 1]],
    use: 'Oral absorption is low.', expect: 'Little to no extra fat loss in healthy people. Fat loss comes from the calorie deficit.', src: 'Meta-analysis on L-carnitine and weight (Pooyandjoo et al., 2016)' },
  whey: { name: 'Whey / casein protein', claims: [['Helps reach your daily protein', 3]],
    use: 'Any time; casein is slower and fits before bed. Counts as food: log it in your Diary.', expect: 'Just convenient protein. No extra effect beyond your daily protein total.', src: 'ISSN position stand on protein and exercise (Jäger et al., 2017)' },
  hmb: { name: 'HMB', claims: [['Muscle growth in trained people', 1]],
    use: '3 g per day.', expect: 'Little to no effect in trained lifters who eat enough protein.', src: 'Meta-analyses on HMB in trained subjects (2018–2019)' },
  betaine: { name: 'Betaine', claims: [['Strength and power', 1]],
    use: '2.5 g per day.', expect: 'Small, inconsistent effects.', src: 'Systematic review on betaine and performance (2021)' },
  nitrate: { name: 'Beetroot / nitrate', claims: [['Endurance performance', 2]],
    use: '6–8 mmol nitrate (e.g. beetroot shot) 2–3 h before.', expect: 'Mainly helps cardio and endurance; can lower blood pressure a little.', src: 'IOC consensus statement on supplements (Maughan et al., 2018)' },
  bicarb: { name: 'Sodium bicarbonate', claims: [['Performance in hard 1–7 min efforts', 3]],
    use: '0.2–0.3 g per kg, 60–90 min before, with food.', expect: 'Works, but stomach trouble is common. A lot of sodium.', src: 'IOC consensus statement on supplements (Maughan et al., 2018)' },
  taurine: { name: 'Taurine', claims: [['Endurance and recovery', 1]],
    use: '1–3 g per day.', expect: 'Small or no effect on performance; safe at these doses.', src: 'Systematic reviews on taurine (2018–2021)' },
  tyrosine: { name: 'L-tyrosine', claims: [['Focus under stress or sleep loss', 1]],
    use: '2 g, 1 h before.', expect: 'A small effect at best. Check with your doctor alongside ADHD medication.', src: 'Reviews on tyrosine and cognition (Jongkees et al., 2015)' },
  theanine: { name: 'L-theanine', claims: [['Calm focus, together with caffeine', 2]],
    use: '100–200 mg, often with caffeine.', expect: 'Takes the edge off caffeine for some people.', src: 'Reviews on theanine and caffeine (2020)' },
  bcaa: { name: 'BCAA', claims: [['Extra muscle growth', 1]],
    use: 'Not needed when protein is high.', expect: 'No benefit on top of ~300 g protein per day; EAA or whey are better.', src: 'ISSN position stand on protein and exercise (Jäger et al., 2017)' },
  glutamine: { name: 'Glutamine', claims: [['Muscle growth or recovery', 1]],
    use: '5 g per day if you like it.', expect: 'No proven effect on muscle in healthy lifters.', src: 'Reviews on glutamine supplementation (2019)' },
  multivitamin: { name: 'Multivitamin', claims: [['Covering gaps in your diet', 2]],
    use: 'One per day with a meal.', expect: 'An insurance policy during a strict cut. No effect on performance.', src: 'IOC consensus statement on supplements (Maughan et al., 2018)' },
  vitaminc: { name: 'Vitamin C', claims: [['Shorter colds', 2], ['Performance', 1]],
    use: '200–500 mg per day. Very high doses around training may blunt adaptation.', expect: 'Small effect on cold duration.', src: 'Cochrane review on vitamin C and the common cold (2013)' },
  b12: { name: 'Vitamin B12', claims: [['Fixing a deficiency', 3]],
    use: 'Only useful when low; ask for it in your blood test.', expect: 'No extra energy when your level is normal.', src: 'EFSA scientific opinion on vitamin B12' },
  iron: { name: 'Iron', claims: [['Fixing a deficiency', 3]],
    use: 'Only after a blood test shows a shortage.', expect: 'Can be harmful without a shortage; men rarely need it. With a high hematocrit: do not take it without your doctor.', src: 'IOC consensus statement on supplements (Maughan et al., 2018)' },
  collagen: { name: 'Collagen + vitamin C', claims: [['Tendon and ligament health', 1]],
    use: '10–15 g with 50 mg vitamin C, 30–60 min before rehab or training.', expect: 'Promising but early research, relevant for tendon rehab (e.g. after a biceps tendon injury). Ask your physio.', src: 'Studies on gelatin/collagen and tendons (Shaw et al., 2017)' },
  glucosamine: { name: 'Glucosamine / chondroitin', claims: [['Less joint pain', 1]],
    use: '1500 mg glucosamine per day.', expect: 'Mixed results; some people feel a small effect after 2–3 months.', src: 'Cochrane and meta-analyses on osteoarthritis (2015–2018)' },
  nac: { name: 'NAC', claims: [['Antioxidant / liver support', 1]],
    use: '600–1200 mg per day.', expect: 'Used for liver support, but proof in healthy lifters is weak.', src: 'Reviews on N-acetylcysteine (2019–2021)' },
  coq10: { name: 'Coenzyme Q10', claims: [['Heart health / energy', 1]],
    use: '100–200 mg per day with fat.', expect: 'Little effect in healthy people; can interact with blood pressure medication.', src: 'Reviews on CoQ10 (2020)' },
  psyllium: { name: 'Fiber (psyllium)', claims: [['Lower LDL cholesterol', 3], ['Fuller feeling in a cut', 2]],
    use: '5–10 g per day with plenty of water.', expect: 'Helps cholesterol and digestion; handy during a cut.', src: 'FDA/EFSA health claims on psyllium and cholesterol' },
  probiotic: { name: 'Probiotics', claims: [['Fewer stomach issues / colds', 1]],
    use: 'Strain-specific; daily.', expect: 'Effects depend on the strain and are mostly small.', src: 'IOC consensus statement on supplements (Maughan et al., 2018)' },
  greentea: { name: 'Green tea extract', claims: [['More fat loss', 1]],
    use: 'Not recommended in high doses.', expect: 'Hardly any extra fat loss; high doses have caused liver damage.', src: 'EFSA opinion on green tea catechins (2018)' },
};

// Voorbeeldschema bij de eerste start: Noah's pre- en intra-workout-stacks (gewone supplementen).
function spDefaultItems() {
  const it = (name, brand, slot, lib, dose = 1, unit = 'serving') => ({ id: uid('s'), name, brand, cat: 'supp', dose, unit, slot, days: 'train', status: 'active', inject: false, since: '', note: '', lib, created: todayKey() });
  return [
    it('Pump Serum', 'Huge Supplements', 'pre', ''),
    it('Liquid glycerol', 'Huge Supplements', 'pre', 'glycerol'),
    it('Himalayan salt', '', 'pre', 'electrolytes', 200, 'mg'),
    it('Creatine', 'Train by GP', 'intra', 'creatine'),
    it('EAA', 'Train by GP', 'intra', 'eaa'),
    it('Electrolytes', 'Train by GP', 'intra', 'electrolytes'),
    it('Cyclic dextrin', 'Applied Nutrition', 'intra', 'cyclicdextrin'),
  ];
}

function sState() {
  if (!state.supps) state.supps = { items: null, log: {}, privateOn: false };
  const s = state.supps;
  if (!s.items) s.items = spDefaultItems();
  if (!s.log) s.log = {};
  return s;
}

let spSub = 'today';
let spDay = todayKey();
let spWeek = 0;

const spWdOf = k => (keyToDate(k).getDay() + 6) % 7;
const spMon = k => addDays(k, -spWdOf(k));
const spVisible = it => it.cat !== 'private' || sState().privateOn;
const spTrainDay = k => (typeof isTrainingDay === 'function' ? isTrainingDay(k) : true);

// Staat dit middel op deze dag op het schema?
function spDue(it, k) {
  if (it.status !== 'active' || !spVisible(it)) return false;
  if (it.since && k < it.since) return false;
  if (it.created && k < it.created) return false;
  if (it.days === 'daily') return true;
  if (it.days === 'train') return spTrainDay(k);
  return Array.isArray(it.days) && it.days.includes(spWdOf(k));
}

function spDays(it) {
  if (it.days === 'daily') return 'every day';
  if (it.days === 'train') return 'training days';
  const d = Array.isArray(it.days) ? it.days : [];
  if (d.length === 7) return 'every day';
  return d.length ? d.map(i => SP_WD[i]).join(', ') : 'no days set';
}
function spPerWeek(it) {
  if (it.days === 'daily') return 7;
  if (it.days === 'train') return null;
  return Array.isArray(it.days) ? it.days.length : 0;
}
const spDose = (d, u) => (d ? fmt(d, 2) + ' ' + (u === 'serving' ? (d === 1 ? 'serving' : 'servings') : u) : '');
const spSlot = id => SP_SLOTS.find(s => s.id === id) || SP_SLOTS[0];

// Volgende injectieplek: de plek na de laatst gebruikte.
function spNextSite(it, beforeK) {
  const keys = Object.keys(sState().log).filter(k => k < beforeK).sort().reverse();
  for (const k of keys) {
    const e = sState().log[k][it.id];
    if (e && e.site) return SP_SITES[(SP_SITES.indexOf(e.site) + 1) % SP_SITES.length];
  }
  return SP_SITES[0];
}

// ---------- Weergave ----------
function renderSupps() {
  sState();
  view.innerHTML = `
    <div class="brand"><img src="icons/header-steak.png" alt=""><span><b>NT</b> Supps</span></div>
    <div class="seg">
      ${[['today', 'Today'], ['schedule', 'Schedule'], ['week', 'Week'], ['info', 'Info']].map(([v, l]) => `<button data-sp="sub" data-v="${v}" class="${spSub === v ? 'active' : ''}">${l}</button>`).join('')}
    </div>
    ${spSub === 'today' ? spToday() : spSub === 'schedule' ? spSchedule() : spSub === 'week' ? spWeekView() : spInfo()}`;
}

function spToday() {
  const k = spDay, s = sState(), log = s.log[k] || {};
  const due = s.items.filter(it => spDue(it, k));
  // Ook genomen middelen die (nu) niet op het schema staan tonen.
  const extra = s.items.filter(it => log[it.id] && !due.includes(it) && spVisible(it));
  const all = [...due, ...extra];
  const done = all.filter(it => log[it.id]).length;
  const train = spTrainDay(k);
  const groups = SP_SLOTS.map(sl => ({ sl, items: all.filter(it => it.slot === sl.id) })).filter(g => g.items.length);
  return `
    <div class="datebar">
      <button class="iconbtn" data-sp="day" data-v="-1" aria-label="Previous day">‹</button>
      <div class="label"><strong>${dayLabel(k)}</strong><span class="muted small">${longDate(k)}${typeof isTrainingDay === 'function' ? ' · ' + (train ? 'training day' : 'rest day') : ''}</span></div>
      <button class="iconbtn" data-sp="day" data-v="1" aria-label="Next day">›</button>
    </div>
    <div class="card sp-prog">
      <div class="sp-progrow"><b>${done} / ${all.length} taken</b><span class="muted small">${all.length ? Math.round((done / all.length) * 100) : 0}%</span></div>
      <div class="bar"><span style="width:${all.length ? (done / all.length) * 100 : 0}%;background:#3ddc84"></span></div>
    </div>
    ${groups.length ? groups.map(({ sl, items }) => {
      const allDone = items.every(it => log[it.id]);
      return `<div class="card">
        <div class="sp-slothead"><h2>${sl.icon} ${sl.name}</h2>
          ${items.length > 1 ? `<button class="sp-mini" data-sp="all" data-slot="${sl.id}">${allDone ? 'Undo all' : 'Take all'}</button>` : ''}</div>
        <ul class="list sp-list">${items.map(it => spRow(it, k, log[it.id])).join('')}</ul>
      </div>`;
    }).join('') : `<div class="card"><p class="muted">Nothing on your schedule ${k === todayKey() ? 'today' : 'this day'}.</p><button class="btn block" data-sp="sub" data-v="schedule">Open schedule</button></div>`}`;
}

function spRow(it, k, e) {
  const site = it.inject ? (e && e.site) || spNextSite(it, k) : '';
  return `<li class="sp-item ${it.cat === 'private' ? 'priv' : ''}">
    <button class="t-check ${e ? 'on' : ''}" data-sp="take" data-id="${it.id}" aria-label="Taken: ${esc(it.name)}">✓</button>
    <div class="f-main" data-sp="edit" data-id="${it.id}">
      <div class="f-name">${it.cat === 'private' ? '🔒 ' : ''}${esc(it.name)}</div>
      <div class="f-sub">${esc([it.brand, e && e.at ? 'taken ' + e.at : ''].filter(Boolean).join(' · '))}</div>
    </div>
    <div class="sp-right">
      <span class="sp-dose">${esc(spDose(e ? e.dose : it.dose, it.unit))}</span>
      ${it.inject ? `<button class="sp-site" data-sp="site" data-id="${it.id}">${e ? '' : 'next: '}${esc(site)}</button>` : ''}
    </div>
  </li>`;
}

function spSchedule() {
  const s = sState();
  const cats = SP_CATS.filter(c => c.id !== 'private' || s.privateOn);
  return `
    ${cats.map(c => {
      const items = s.items.filter(it => it.cat === c.id);
      return `<div class="card">
        <h2>${c.name}</h2>
        ${items.length ? `<ul class="list sp-list">${items.map(it => `<li data-sp="edit" data-id="${it.id}" class="sp-sched ${it.status !== 'active' ? 'off' : ''}">
          <div class="f-main"><div class="f-name">${esc(it.name)}${it.status !== 'active' ? ` <span class="sp-badge">${it.status}</span>` : ''}</div>
          <div class="f-sub">${esc([spDose(it.dose, it.unit), spDays(it), spSlot(it.slot).name.toLowerCase()].filter(Boolean).join(' · '))}</div></div>
          <span class="muted">›</span></li>`).join('')}</ul>` : `<p class="muted small">Nothing here yet.</p>`}
      </div>`;
    }).join('')}
    <button class="btn primary block" data-sp="new">+ Add item</button>
    <div class="card sp-gap">
      <h2>For your doctor</h2>
      <p class="muted small">A clear list of everything you take, with dose, how often and since when. ${s.privateOn ? 'Includes the 🔒 private section.' : ''}</p>
      <button class="btn block" data-sp="doctor">Show list for doctor</button>
    </div>
    <div class="card">
      <div class="sp-toggle"><div><h2>🔒 Private section</h2><p class="muted small">For hormones and other compounds. Off by default; only on this phone.</p></div>
        <button class="sp-switch ${s.privateOn ? 'on' : ''}" data-sp="private" aria-label="Private section">${s.privateOn ? 'On' : 'Off'}</button></div>
      <div class="meal-actions"><button class="btn grow" data-sp="import">Import items</button></div>
      <input type="file" id="spfile" accept="application/json,.json" class="hidden">
    </div>`;
}

function spWeekView() {
  const s = sState();
  const mon = addDays(spMon(todayKey()), 7 * spWeek);
  const days = [...Array(7)].map((_, i) => addDays(mon, i));
  const items = s.items.filter(it => spVisible(it) && (days.some(k => spDue(it, k)) || days.some(k => (s.log[k] || {})[it.id])));
  let due = 0, hit = 0;
  const rows = items.map(it => {
    const cells = days.map(k => {
      const d = spDue(it, k), t = (s.log[k] || {})[it.id];
      if (d && k <= todayKey()) { due++; if (t) hit++; }
      return `<i class="sp-dot ${t ? 'on' : d ? (k <= todayKey() ? 'miss' : 'due') : ''}"></i>`;
    }).join('');
    return `<span class="sp-gname">${it.cat === 'private' ? '🔒 ' : ''}${esc(it.name)}</span>${cells}`;
  }).join('');
  const totals = items.map(it => {
    const sum = days.reduce((a, k) => { const e = (s.log[k] || {})[it.id]; return a + (e ? e.dose || 0 : 0); }, 0);
    return sum ? `<li><span>${esc(it.name)}</span><b>${esc(spDose(sum, it.unit))}</b></li>` : '';
  }).join('');
  const pct = due ? Math.round((hit / due) * 100) : null;
  return `
    <div class="datebar">
      <button class="iconbtn" data-sp="wk" data-v="-1" aria-label="Previous week">‹</button>
      <div class="label"><strong>${spWeek === 0 ? 'This week' : spWeek === -1 ? 'Last week' : 'Week of ' + shortDateSp(mon)}</strong><span class="muted small">${shortDateSp(mon)} – ${shortDateSp(addDays(mon, 6))}${typeof cutWeek === 'function' && cutWeek(mon) >= 1 ? ' · cut week ' + cutWeek(mon) : ''}</span></div>
      <button class="iconbtn" data-sp="wk" data-v="1" aria-label="Next week">›</button>
    </div>
    <div class="card">
      ${items.length ? `<div class="sp-grid"><span></span>${SP_WD.map(d => `<span class="sp-wd">${d[0]}</span>`).join('')}${rows}</div>
      <p class="muted small sp-legend"><i class="sp-dot on"></i> taken <i class="sp-dot miss"></i> missed <i class="sp-dot due"></i> planned</p>` : '<p class="muted">Nothing scheduled this week.</p>'}
    </div>
    <div class="card"><div class="sp-progrow"><h2>On schedule</h2><b>${pct == null ? '–' : pct + '%'}</b></div>
      <div class="bar"><span style="width:${pct || 0}%;background:#3ddc84"></span></div>
      <p class="muted small">${due ? `${hit} of ${due} planned doses taken so far.` : 'No planned doses yet this week.'}</p></div>
    ${totals ? `<div class="card"><h2>Total this week</h2><ul class="list sp-tot">${totals}</ul></div>` : ''}`;
}
const shortDateSp = k => keyToDate(k).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });

function spInfo() {
  const lvl = n => `<span class="sp-lvl l${n}">${'●'.repeat(n)}${'○'.repeat(3 - n)} ${['', 'weak', 'moderate', 'strong'][n]}</span>`;
  return `
    <p class="muted small sp-intro">Short summaries of what research says. General information, not medical advice: check with your doctor, especially with medication or blood pressure issues.</p>
    ${Object.entries(SP_LIB).map(([id, f]) => `<details class="card sp-fiche" id="lib-${id}">
      <summary><h2>${esc(f.name)}</h2><span class="muted">▾</span></summary>
      <div class="sp-sec">EVIDENCE</div>
      <ul class="list">${f.claims.map(([c, n]) => `<li><span>${esc(c)}</span>${lvl(n)}</li>`).join('')}</ul>
      <div class="sp-sec">HOW TO USE</div><p>${esc(f.use)}</p>
      <div class="sp-sec">WHAT TO EXPECT</div><p>${esc(f.expect)}</p>
      <p class="muted small">Source: ${esc(f.src)}</p>
      <button class="btn block" data-sp="addlib" data-lib="${id}">+ Add to my schedule</button>
    </details>`).join('')}`;
}

// ---------- Bewerken ----------
function spEditSheet(id, preset) {
  const s = sState();
  const isNew = !id;
  const orig = isNew ? null : s.items.find(x => x.id === id);
  if (!isNew && !orig) return;
  const it = isNew ? Object.assign({ id: uid('s'), name: '', brand: '', cat: 'supp', dose: 1, unit: 'serving', slot: 'morning', days: 'daily', status: 'active', inject: false, since: '', note: '', lib: '', created: todayKey() }, preset || {})
    : JSON.parse(JSON.stringify(orig));
  const cats = SP_CATS.filter(c => c.id !== 'private' || s.privateOn || it.cat === 'private');
  const draw = () => {
    const daysMode = Array.isArray(it.days) ? 'pick' : it.days;
    openSheet(`
      <div class="sheet-head"><button class="btn ghost" data-ss="close">Close</button><h2>${isNew ? 'Add item' : 'Edit item'}</h2><button class="btn ghost" data-ss="ok">Save</button></div>
      <div class="card">
        <label class="field"><span>Name</span><input id="sp-name" value="${esc(it.name)}" placeholder="e.g. Magnesium"></label>
        <label class="field"><span>Brand (optional)</span><input id="sp-brand" value="${esc(it.brand)}"></label>
        <div class="row2">
          <label class="field"><span>Dose</span><input id="sp-dose" type="text" inputmode="decimal" value="${it.dose ? fmt(it.dose, 3) : ''}"></label>
          <label class="field"><span>Unit</span><select id="sp-unit">${[...new Set([...SP_UNITS, it.unit])].map(u => `<option ${u === it.unit ? 'selected' : ''}>${esc(u)}</option>`).join('')}</select></label>
        </div>
      </div>
      <div class="card"><div class="muted small">Section</div>
        <div class="t-pills">${cats.map(c => `<button data-ss="cat" data-v="${c.id}" class="${it.cat === c.id ? 'on' : ''}">${c.name}</button>`).join('')}</div>
        <div class="muted small">When</div>
        <div class="t-pills">${SP_SLOTS.map(sl => `<button data-ss="slot" data-v="${sl.id}" class="${it.slot === sl.id ? 'on' : ''}">${sl.icon} ${sl.name}</button>`).join('')}</div>
        <div class="muted small">How often</div>
        <div class="seg">${[['daily', 'Every day'], ['train', 'Training days'], ['pick', 'Pick days']].map(([v, l]) => `<button data-ss="dmode" data-v="${v}" class="${daysMode === v ? 'active' : ''}">${l}</button>`).join('')}</div>
        ${daysMode === 'pick' ? `<div class="t-pills">${SP_WD.map((d, i) => `<button data-ss="wd" data-v="${i}" class="${it.days.includes(i) ? 'on' : ''}">${d}</button>`).join('')}</div>` : ''}
        ${daysMode === 'train' ? '<p class="muted small">Follows your Training schedule.</p>' : ''}
      </div>
      <div class="card"><div class="muted small">Status</div>
        <div class="seg">${SP_STATUS.map(([v, l]) => `<button data-ss="status" data-v="${v}" class="${it.status === v ? 'active' : ''}">${l}</button>`).join('')}</div>
        <p class="muted small">Planned and paused items stay on your list but are not on Today.</p>
        <div class="sp-toggle"><span>Injection (track site rotation)</span><button class="sp-switch ${it.inject ? 'on' : ''}" data-ss="inject">${it.inject ? 'On' : 'Off'}</button></div>
        <label class="field"><span>Taking it since (for your doctor)</span><input id="sp-since" type="date" value="${esc(it.since)}"></label>
        <label class="field"><span>Note</span><input id="sp-note" value="${esc(it.note)}"></label>
      </div>
      ${it.lib && SP_LIB[it.lib] ? `<button class="btn block" data-ss="fiche">ⓘ Read the ${esc(SP_LIB[it.lib].name)} sheet</button>` : ''}
      ${isNew ? '' : '<button class="btn danger block" data-ss="del">Delete this item</button>'}`);
  };
  // Invoervelden bewaren voor we opnieuw tekenen.
  const grab = () => {
    it.name = $('#sp-name', sheet).value.trim();
    it.brand = $('#sp-brand', sheet).value.trim();
    const d = num($('#sp-dose', sheet).value);
    it.dose = d > 0 ? d : 0;
    it.unit = $('#sp-unit', sheet).value;
    it.since = $('#sp-since', sheet).value;
    it.note = $('#sp-note', sheet).value.trim();
  };
  draw();
  sheet.onclick = e => {
    const el = e.target.closest('[data-ss]');
    if (!el) return;
    const a = el.dataset.ss;
    if (a === 'close') { closeSheet(); return; }
    grab();
    if (a === 'cat') it.cat = el.dataset.v;
    else if (a === 'slot') it.slot = el.dataset.v;
    else if (a === 'dmode') it.days = el.dataset.v === 'pick' ? (Array.isArray(it.days) ? it.days : [0, 2, 4]) : el.dataset.v;
    else if (a === 'wd') { const i = +el.dataset.v; it.days = it.days.includes(i) ? it.days.filter(x => x !== i) : [...it.days, i].sort(); }
    else if (a === 'status') it.status = el.dataset.v;
    else if (a === 'inject') it.inject = !it.inject;
    else if (a === 'fiche') { closeSheet(); spSub = 'info'; render(); spOpenLib(it.lib); return; }
    else if (a === 'del') {
      if (!confirm('Delete ' + (it.name || 'this item') + '? Your log for it is kept.')) return;
      s.items = s.items.filter(x => x.id !== it.id); save(); closeSheet(); render(); toast('Deleted'); return;
    }
    else if (a === 'ok') {
      if (!it.name) { toast('Enter a name'); return; }
      if (isNew) s.items.push(it); else Object.assign(orig, it);
      save(); closeSheet(); render(); toast('Saved'); return;
    }
    draw();
  };
}

function spOpenLib(id) {
  const d = document.getElementById('lib-' + id);
  if (d) { d.open = true; d.scrollIntoView({ block: 'start' }); }
}

// Lijst voor de dokter: tekst die je kunt delen, kopiëren of tonen.
function spDoctorText() {
  const s = sState();
  const items = s.items.filter(spVisible);
  const line = it => {
    const pw = spPerWeek(it);
    const week = it.dose && pw && pw < 7 ? ` (${spDose(it.dose * pw, it.unit)} per week)` : '';
    const parts = [spDose(it.dose, it.unit) + (it.dose ? ' · ' : '') + spDays(it) + week, spSlot(it.slot).name.toLowerCase()];
    if (it.inject) parts.push('injection');
    if (it.since) parts.push('since ' + keyToDate(it.since).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }));
    if (it.note) parts.push(it.note);
    return `- ${it.name}${it.brand ? ' (' + it.brand + ')' : ''}: ${parts.join(' · ')}`;
  };
  const sec = (title, st) => {
    const list = items.filter(it => it.status === st);
    if (!list.length) return '';
    const byCat = ['private', 'med', 'supp'].map(c => list.filter(it => it.cat === c)).flat();
    return `${title}\n${byCat.map(line).join('\n')}\n`;
  };
  const date = new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
  return [`Medication and supplements · ${date}`, sec('TAKING NOW', 'active'), sec('PLANNED', 'planned'), sec('PAUSED / STOPPED', 'paused')].filter(Boolean).join('\n').trim();
}

function spDoctorSheet() {
  const txt = spDoctorText();
  openSheet(`
    <div class="sheet-head"><button class="btn ghost" data-sd="close">Close</button><h2>List for doctor</h2><button class="btn ghost" data-sd="share">Share</button></div>
    <div class="card"><pre class="sp-pre">${esc(txt)}</pre></div>
    <p class="muted small">Tip: take a screenshot, or tap Share to send it to Notes or mail.</p>`);
  sheet.onclick = async e => {
    const el = e.target.closest('[data-sd]');
    if (!el) return;
    if (el.dataset.sd === 'close') closeSheet();
    else if (el.dataset.sd === 'share') {
      if (navigator.share) { try { await navigator.share({ text: txt }); return; } catch (err) { if (err.name === 'AbortError') return; } }
      try { await navigator.clipboard.writeText(txt); toast('Copied'); } catch (err) { toast('Could not share'); }
    }
  };
}

function spToggleTake(it, k) {
  const s = sState();
  const day = s.log[k] || (s.log[k] = {});
  if (day[it.id]) delete day[it.id];
  else {
    const now = new Date();
    day[it.id] = { at: k === todayKey() ? now.toTimeString().slice(0, 5) : '', dose: it.dose || 0 };
    if (it.inject) day[it.id].site = spNextSite(it, k);
  }
  if (!Object.keys(day).length) delete s.log[k];
}

// Items inladen uit een bestand (bv. je privé-protocol); bestaande items met dezelfde naam worden bijgewerkt.
function spImport(e) {
  const file = e.target.files[0];
  if (!file) return;
  const r = new FileReader();
  r.onload = () => {
    try {
      const data = JSON.parse(r.result);
      const list = Array.isArray(data) ? data : data.items;
      if (!Array.isArray(list)) throw new Error('no items found');
      const s = sState();
      let n = 0;
      for (const x of list) {
        if (!x || !x.name) continue;
        const clean = {
          name: String(x.name), brand: String(x.brand || ''), cat: ['supp', 'med', 'private'].includes(x.cat) ? x.cat : 'supp',
          dose: num(x.dose) > 0 ? num(x.dose) : 0, unit: String(x.unit || 'serving'), slot: SP_SLOTS.some(sl => sl.id === x.slot) ? x.slot : 'morning',
          days: x.days === 'daily' || x.days === 'train' ? x.days : Array.isArray(x.days) ? x.days.map(Number).filter(i => i >= 0 && i < 7) : 'daily',
          status: ['active', 'planned', 'paused'].includes(x.status) ? x.status : 'active', inject: !!x.inject,
          since: /^\d{4}-\d{2}-\d{2}$/.test(x.since || '') ? x.since : '', note: String(x.note || ''), lib: SP_LIB[x.lib] ? x.lib : '',
        };
        const ex = s.items.find(it => it.name.toLowerCase() === clean.name.toLowerCase());
        if (ex) Object.assign(ex, clean); else s.items.push({ id: uid('s'), ...clean, created: todayKey() });
        if (clean.cat === 'private') s.privateOn = true;
        n++;
      }
      save(); render(); toast(n + ' item' + (n === 1 ? '' : 's') + ' imported');
    } catch (err) { toast('Could not read the file: ' + err.message); }
  };
  r.readAsText(file);
  e.target.value = '';
}

// ---------- Acties ----------
view.addEventListener('click', e => {
  if (tab !== 'supps') return;
  const el = e.target.closest('[data-sp]');
  if (!el) return;
  const a = el.dataset.sp, s = sState();
  const it = el.dataset.id ? s.items.find(x => x.id === el.dataset.id) : null;
  if (a === 'sub') { spSub = el.dataset.v; render(); window.scrollTo(0, 0); }
  else if (a === 'day') { spDay = addDays(spDay, +el.dataset.v); render(); }
  else if (a === 'wk') { spWeek += +el.dataset.v; render(); }
  else if (a === 'take' && it) { spToggleTake(it, spDay); save(); render(); }
  else if (a === 'all') {
    const log = s.log[spDay] || {};
    const items = s.items.filter(x => x.slot === el.dataset.slot && (spDue(x, spDay) || log[x.id]));
    const allDone = items.every(x => log[x.id]);
    items.forEach(x => { if (!!log[x.id] === allDone) spToggleTake(x, spDay); });
    save(); render();
  }
  else if (a === 'site' && it) {
    const day = s.log[spDay] || {};
    if (day[it.id]) { day[it.id].site = SP_SITES[(SP_SITES.indexOf(day[it.id].site) + 1) % SP_SITES.length]; save(); render(); }
    else toast('Tick it first, then tap the site to change it');
  }
  else if (a === 'edit' && it) spEditSheet(it.id);
  else if (a === 'new') spEditSheet(null);
  else if (a === 'addlib') {
    const f = SP_LIB[el.dataset.lib];
    spEditSheet(null, { name: f.name, lib: el.dataset.lib });
  }
  else if (a === 'doctor') spDoctorSheet();
  else if (a === 'private') {
    if (!s.privateOn) { s.privateOn = true; toast('Private section on'); }
    else { s.privateOn = false; toast('Private section hidden'); }
    save(); render();
  }
  else if (a === 'import') { const f = $('#spfile'); if (f) f.click(); }
});

view.addEventListener('change', e => {
  if (tab === 'supps' && e.target.id === 'spfile') spImport(e);
});

MODULE_VIEWS.supps = renderSupps;
