import { test } from 'node:test';
import assert from 'node:assert/strict';
import { detectHolds, holdAt, addManualHold, removeHold } from '../../app/src/core/holds.js';
import { rgbToHsv } from '../../app/src/core/colors.js';
import { canvas, disc, pixel } from './helpers.mjs';

const BEIGE = [200, 180, 150];
const YELLOW = [230, 200, 30];
const BLUE = [30, 60, 220];

test('trouve 3 prises jaunes, ignore la bleue, triées du bas vers le haut', () => {
  const img = canvas(200, 300, BEIGE);
  disc(img, 50, 250, 8, YELLOW);
  disc(img, 150, 150, 8, YELLOW);
  disc(img, 80, 40, 8, YELLOW);
  disc(img, 120, 200, 8, BLUE);
  const holds = detectHolds(img, rgbToHsv(...YELLOW));
  assert.equal(holds.length, 3);
  assert.deepEqual(holds.map((h) => h.id), ['h1', 'h2', 'h3']);
  assert.ok(holds[0].cy > holds[1].cy && holds[1].cy > holds[2].cy);
  assert.ok(Math.abs(holds[0].cx - 0.25) < 0.02 && Math.abs(holds[0].cy - 250 / 300) < 0.02);
  assert.equal(holds[0].manual, false);
  for (const h of holds) {
    assert.ok(h.w > 0 && h.h > 0 && h.area > 0);
    assert.ok(h.x >= 0 && h.y >= 0 && h.x + h.w <= 1 && h.y + h.h <= 1);
  }
});

test('ignore le bruit de pixels isolés', () => {
  const img = canvas(200, 300, BEIGE);
  for (let i = 0; i < 40; i++) pixel(img, (i * 37) % 200, (i * 53) % 300, YELLOW);
  assert.equal(detectHolds(img, rgbToHsv(...YELLOW)).length, 0);
});

test('prise blanche : mode luminosité', () => {
  const img = canvas(200, 300, [60, 60, 60]);
  disc(img, 50, 250, 8, [245, 245, 245]);
  disc(img, 150, 100, 8, [245, 245, 245]);
  disc(img, 100, 180, 8, [140, 140, 140]);
  assert.equal(detectHolds(img, rgbToHsv(245, 245, 245)).length, 2);
});

test('aucune prise de la couleur → tableau vide', () => {
  const img = canvas(200, 300, BEIGE);
  disc(img, 100, 100, 8, BLUE);
  assert.deepEqual(detectHolds(img, rgbToHsv(...YELLOW)), []);
});

test('holdAt choisit la plus petite boîte quand plusieurs se recouvrent', () => {
  const big = { id: 'h1', x: 0.1, y: 0.1, w: 0.4, h: 0.4, cx: 0.3, cy: 0.3, area: 0.16, manual: false };
  const small = { id: 'h2', x: 0.25, y: 0.25, w: 0.1, h: 0.1, cx: 0.3, cy: 0.3, area: 0.01, manual: false };
  assert.equal(holdAt([big, small], 0.3, 0.3).id, 'h2');
  assert.equal(holdAt([big, small], 0.15, 0.15).id, 'h1');
  assert.equal(holdAt([big, small], 0.9, 0.9), null);
});

test('addManualHold puis removeHold', () => {
  let holds = addManualHold([], 0.5, 0.5);
  assert.equal(holds.length, 1);
  assert.equal(holds[0].manual, true);
  assert.equal(holds[0].id, 'm1');
  assert.ok(Math.abs(holds[0].w - 0.03) < 1e-9 && Math.abs(holds[0].x - 0.485) < 1e-9);
  holds = addManualHold(holds, 0.2, 0.2);
  assert.equal(holds[1].id, 'm2');
  const before = holds;
  holds = removeHold(holds, 'm1');
  assert.deepEqual(holds.map((h) => h.id), ['m2']);
  assert.equal(before.length, 2);
});

test('prises noires sous lumière chaude : mode luminosité malgré une saturation calculée élevée', () => {
  const img = canvas(200, 300, [170, 160, 150]);
  disc(img, 50, 250, 8, [30, 24, 20]);
  disc(img, 150, 100, 8, [28, 22, 19]);
  disc(img, 100, 180, 8, [120, 110, 100]);
  assert.equal(detectHolds(img, rgbToHsv(30, 24, 20)).length, 2);
});

test('prises pastel (peu saturées) détectées', () => {
  const img = canvas(200, 300, [120, 120, 125]);
  disc(img, 50, 250, 8, [200, 230, 180]);
  disc(img, 150, 100, 8, [200, 230, 180]);
  disc(img, 100, 180, 8, [230, 180, 200]);
  assert.equal(detectHolds(img, rgbToHsv(200, 230, 180)).length, 2);
});
