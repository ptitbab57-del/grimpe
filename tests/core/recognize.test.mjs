import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fingerprint, layoutDistance, rankCandidates } from '../../app/src/core/recognize.js';
import { rng } from './helpers.mjs';

const hold = (i, cx, cy, area = 0.002) => ({ id: `h${i}`, x: cx - 0.02, y: cy - 0.02, w: 0.04, h: 0.04, cx, cy, area, manual: false });
const layout = (seed, n = 10) => {
  const r = rng(seed);
  return Array.from({ length: n }, (_, i) => hold(i + 1, 0.1 + r() * 0.8, 0.1 + r() * 0.8));
};
const transform = (holds, dx, dy, k) =>
  holds.map((h) => hold(h.id.slice(1), 0.05 + (h.cx - 0.1) * k * 0.7 + dx, 0.05 + (h.cy - 0.1) * k * 0.7 + dy, h.area));

test('même disposition décalée et agrandie → distance quasi nulle', () => {
  const a = layout(1);
  const b = transform(a, 0.1, 0.05, 1.3);
  assert.ok(layoutDistance(fingerprint(a), fingerprint(b)) < 0.02);
});

test('même disposition avec une prise en plus et une en moins → petite distance', () => {
  const a = layout(2, 14);
  // prise ajoutée à l'intérieur de la boîte englobante, une prise retirée
  const b = [...a.slice(1), hold(99, 0.5, 0.5)];
  // on garde les extrêmes pour ne pas changer la boîte : on retire une prise non extrême
  const xs = a.map((h) => h.cx), ys = a.map((h) => h.cy);
  const inner = a.findIndex((h) => h.cx !== Math.min(...xs) && h.cx !== Math.max(...xs) && h.cy !== Math.min(...ys) && h.cy !== Math.max(...ys));
  const c = [...a.filter((_, i) => i !== inner), hold(99, 0.5, 0.5)];
  assert.ok(b.length === c.length);
  assert.ok(layoutDistance(fingerprint(a), fingerprint(c)) < 0.06);
});

test('dispositions différentes → au-delà du seuil de reconnaissance', () => {
  for (const [s1, s2] of [[3, 4], [5, 6], [7, 8]]) {
    const d = layoutDistance(fingerprint(layout(s1, 8)), fingerprint(layout(s2, 8)));
    assert.ok(d > 0.12, `distance ${d}`);
  }
});

test('empreinte vide → distance infinie', () => {
  assert.equal(layoutDistance(fingerprint([]), fingerprint(layout(1))), Infinity);
});

test('fingerprint garde au plus 40 prises, les plus grandes', () => {
  const many = Array.from({ length: 50 }, (_, i) => hold(i + 1, (i % 10) / 10 + 0.05, Math.floor(i / 10) / 10 + 0.05, i < 40 ? 0.01 : 0.001));
  assert.equal(fingerprint(many).points.length, 40);
});

test('rankCandidates filtre et trie', () => {
  const base = layout(10);
  const fp = fingerprint(base);
  const yellow = { h: 55, s: 0.9, v: 0.9 };
  const route = (id, extra = {}) => ({
    id, gymId: 'g1', type: 'bloc', color: yellow, archived: false, fingerprint: fp, ...extra,
  });
  const routes = [
    route('ok-exact'),
    route('ok-proche', { fingerprint: fingerprint(transform(base, 0.02, 0, 1)) }),
    route('autre-salle', { gymId: 'g2' }),
    route('autre-type', { type: 'voie' }),
    route('demontee', { archived: true }),
    route('autre-couleur', { color: { h: 220, s: 0.9, v: 0.9 } }),
    route('autre-disposition', { fingerprint: fingerprint(layout(77)) }),
    route('ok-3', { color: { h: 70, s: 0.8, v: 0.8 } }),
    route('ok-4', { color: { h: 45, s: 0.8, v: 0.8 } }),
  ];
  const res = rankCandidates({ gymId: 'g1', type: 'bloc', color: yellow, fingerprint: fp }, routes);
  assert.equal(res.length, 3);
  const ids = res.map((r) => r.route.id);
  for (const bad of ['autre-salle', 'autre-type', 'demontee', 'autre-couleur', 'autre-disposition']) assert.ok(!ids.includes(bad));
  for (let i = 1; i < res.length; i++) assert.ok(res[i].score >= res[i - 1].score);
});

test('rankCandidates : couleurs sans teinte comparées par luminosité', () => {
  const fp = fingerprint(layout(11));
  const white = { h: 0, s: 0.05, v: 0.95 };
  const routes = [
    { id: 'blanche', gymId: 'g', type: 'bloc', color: white, archived: false, fingerprint: fp },
    { id: 'noire', gymId: 'g', type: 'bloc', color: { h: 0, s: 0.05, v: 0.1 }, archived: false, fingerprint: fp },
    { id: 'rouge', gymId: 'g', type: 'bloc', color: { h: 0, s: 0.9, v: 0.9 }, archived: false, fingerprint: fp },
  ];
  const res = rankCandidates({ gymId: 'g', type: 'bloc', color: { h: 30, s: 0.1, v: 0.9 }, fingerprint: fp }, routes);
  assert.deepEqual(res.map((r) => r.route.id), ['blanche']);
});
