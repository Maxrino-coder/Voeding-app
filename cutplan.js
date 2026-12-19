'use strict';
// Cutplan februari–juni 2027. Gedeeld door alle modules (gewicht, voeding, cardio).
// Verwachte lijn per week (week 0 = maandag 1 februari 2027), uitgaande van 108,0 kg start.
const CUT = {
  start: '2027-02-01',
  planStartKg: 108.0,
  band: 0.7,
  expected: [108.0, 106.1, 105.1, 104.6, 104.1, 103.3, 102.6, 101.8, 101.2, 100.3, 99.4,
    98.6, 97.8, 96.9, 95.9, 95.1, 94.2, 93.2, 92.2, 91.2, 90.3],
  blocks: [
    { n: 1, from: 1, to: 4, k: 2700, p: 300, f: 60, c: 240, cardio: { times: 4, min: 30 } },
    { n: 2, from: 5, to: 8, k: 2450, p: 300, f: 60, c: 175, cardio: { times: 5, min: 30 } },
    { n: 3, from: 9, to: 12, k: 2250, p: 300, f: 55, c: 140, cardio: { times: 5, min: 40 } },
    { n: 4, from: 13, to: 16, k: 2050, p: 300, f: 55, c: 90, cardio: { times: 6, min: 40 } },
    { n: 5, from: 17, to: 20, k: 1850, p: 280, f: 50, c: 70, cardio: { times: 6, min: 45 } },
  ],
  limits: { minFat: 50, minCarbs: 70, maxCardio: { times: 7, min: 45 } },
};
