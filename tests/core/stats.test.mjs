import { test } from 'node:test';
import assert from 'node:assert/strict';
import { routeStatus, computeStats } from '../../app/src/core/stats.js';

const day = (y, m, d) => new Date(y, m - 1, d, 12).toISOString();
const route = (id, type, grade, archived = false) => ({
  id, gymId: 'g', type, color: { h: 0, s: 1, v: 1 }, colorName: 'rouge', grade, archived,
  createdAt: day(2026, 10, 1), path: [], note: '', wallHeightM: 4.5, fingerprint: { points: [] },
});
let n = 0;
const att = (routeId, date, success) => ({ id: `a${++n}`, routeId, date, success, fallAt: null, note: '', videoId: null });

const routes = [route('b1', 'bloc', '6A'), route('b2', 'bloc', '5+'), route('v1', 'voie', '6b', true), route('v2', 'voie', '6a+')];
const attempts = [
  att('b1', day(2026, 11, 20), false), att('b1', day(2026, 11, 28), true),
  att('b2', day(2026, 11, 28), false),
  att('v1', day(2026, 11, 15), false), att('v1', day(2026, 11, 20), false),
  att('v2', day(2026, 10, 10), true), att('v2', day(2026, 11, 28), true),
];

test('routeStatus : démontée > réussie > en cours', () => {
  assert.equal(routeStatus(routes[0], attempts), 'reussie');
  assert.equal(routeStatus(routes[1], attempts), 'en_cours');
  assert.equal(routeStatus(routes[2], attempts), 'demontee');
  assert.equal(routeStatus({ ...routes[0], archived: true }, attempts), 'demontee');
  assert.equal(routeStatus(route('x', 'bloc', null), []), 'en_cours');
});

test('computeStats par type', () => {
  const s = computeStats(routes, attempts);
  assert.deepEqual(s.bloc, {
    total: 2, reussies: 1, enCours: 1, demontees: 0, essais: 3, meilleureCotation: '6A',
    progression: [{ mois: '2026-11', meilleureCotation: '6A' }],
  });
  assert.deepEqual(s.voie, {
    total: 2, reussies: 1, enCours: 0, demontees: 1, essais: 4, meilleureCotation: '6a+',
    progression: [{ mois: '2026-10', meilleureCotation: '6a+' }],
  });
});

test('dernières séances : jours avec essais, du plus récent au plus ancien', () => {
  assert.deepEqual(computeStats(routes, attempts).dernieresSeances, [
    { date: '2026-11-28', essais: 3, reussites: 2 },
    { date: '2026-11-20', essais: 2, reussites: 0 },
    { date: '2026-11-15', essais: 1, reussites: 0 },
    { date: '2026-10-10', essais: 1, reussites: 1 },
  ]);
});

test('au plus 5 séances', () => {
  const many = Array.from({ length: 8 }, (_, i) => att('b2', day(2026, 9, i + 1), false));
  assert.equal(computeStats(routes, many).dernieresSeances.length, 5);
});

test('une cotation vide est ignorée pour la meilleure cotation', () => {
  const rs = [route('a', 'bloc', null), route('b', 'bloc', '5')];
  const as = [att('a', day(2026, 11, 1), true), att('b', day(2026, 11, 2), true)];
  const s = computeStats(rs, as);
  assert.equal(s.bloc.meilleureCotation, '5');
  assert.equal(s.bloc.reussies, 2);
});

test('aucune donnée', () => {
  const s = computeStats([], []);
  assert.equal(s.bloc.meilleureCotation, null);
  assert.deepEqual(s.voie.progression, []);
  assert.deepEqual(s.dernieresSeances, []);
});
