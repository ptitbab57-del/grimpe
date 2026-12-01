import { test } from 'node:test';
import assert from 'node:assert/strict';
import { rgbToHsv, hueDistance, isAchromatic, sampleColor, colorName } from '../../app/src/core/colors.js';

const round = (c) => ({ h: Math.round(c.h), s: Math.round(c.s * 100) / 100, v: Math.round(c.v * 100) / 100 });

test('rgbToHsv rouge pur', () => {
  assert.deepEqual(round(rgbToHsv(255, 0, 0)), { h: 0, s: 1, v: 1 });
});

test('rgbToHsv bleu pur a une teinte de 240', () => {
  assert.equal(round(rgbToHsv(0, 0, 255)).h, 240);
});

test('rgbToHsv gris a une saturation nulle', () => {
  const c = rgbToHsv(128, 128, 128);
  assert.equal(c.s, 0);
});

test('hueDistance est circulaire', () => {
  assert.equal(hueDistance(350, 10), 20);
  assert.equal(hueDistance(10, 350), 20);
  assert.equal(hueDistance(0, 180), 180);
});

test('isAchromatic', () => {
  assert.equal(isAchromatic({ h: 0, s: 0.1, v: 0.9 }), true);
  assert.equal(isAchromatic({ h: 0, s: 0.8, v: 0.1 }), true);
  assert.equal(isAchromatic({ h: 50, s: 0.8, v: 0.8 }), false);
});

test('colorName', () => {
  assert.equal(colorName({ h: 55, s: 0.9, v: 0.9 }), 'jaune');
  assert.equal(colorName({ h: 0, s: 0.05, v: 0.95 }), 'blanc');
  assert.equal(colorName({ h: 0, s: 0.05, v: 0.5 }), 'gris');
  assert.equal(colorName({ h: 0, s: 0.5, v: 0.1 }), 'noir');
  assert.equal(colorName({ h: 355, s: 0.9, v: 0.9 }), 'rouge');
  assert.equal(colorName({ h: 210, s: 0.9, v: 0.9 }), 'bleu');
  assert.equal(colorName({ h: 120, s: 0.9, v: 0.9 }), 'vert');
  assert.equal(colorName({ h: 320, s: 0.9, v: 0.9 }), 'rose');
});

function solid(w, h, [r, g, b]) {
  const data = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < w * h; i++) data.set([r, g, b, 255], i * 4);
  return { width: w, height: h, data };
}

test('sampleColor ignore un pixel isolé', () => {
  const img = solid(10, 10, [255, 0, 0]);
  img.data.set([0, 255, 0, 255], (5 * 10 + 5) * 4);
  const c = sampleColor(img, 5, 5);
  assert.ok(hueDistance(c.h, 0) < 10, `teinte ${c.h}`);
  assert.ok(c.s > 0.9);
});

test('sampleColor au bord de l’image ne plante pas', () => {
  const img = solid(4, 4, [0, 0, 255]);
  const c = sampleColor(img, 0, 0);
  assert.equal(Math.round(c.h), 240);
});
