import { test } from 'node:test';
import assert from 'node:assert/strict';
import { addMove, undoMove, removeHoldFromPath, progressAt } from '../../app/src/core/path.js';

const H = (id, cx, cy) => ({ id, x: cx - 0.02, y: cy - 0.02, w: 0.04, h: 0.04, cx, cy, area: 0.0016, manual: false });
const photos = [{ id: 'p1', order: 0, holds: [H('h1', 0.4, 0.9), H('h2', 0.6, 0.7), H('h3', 0.4, 0.5)] }];
const path3 = [
  { photoId: 'p1', holdId: 'h1', limb: 'MG' },
  { photoId: 'p1', holdId: 'h2', limb: 'MD' },
  { photoId: 'p1', holdId: 'h3', limb: 'MG' },
];

test('addMove ajoute sans modifier l’original', () => {
  const p = [];
  const p2 = addMove(p, path3[0]);
  assert.deepEqual(p2, [path3[0]]);
  assert.equal(p.length, 0);
});

test('undoMove retire le dernier mouvement', () => {
  const p2 = undoMove(path3);
  assert.deepEqual(p2, path3.slice(0, 2));
  assert.equal(path3.length, 3);
  assert.deepEqual(undoMove([]), []);
});

test('removeHoldFromPath retire tous les mouvements sur cette prise', () => {
  const p = [...path3, { photoId: 'p1', holdId: 'h2', limb: 'P' }];
  assert.deepEqual(removeHoldFromPath(p, 'p1', 'h2').map((m) => m.holdId), ['h1', 'h3']);
});

test('progressAt renvoie le mouvement le plus proche de la chute', () => {
  assert.equal(progressAt(path3, photos, { photoId: 'p1', x: 0.61, y: 0.7 }), 2);
  assert.equal(progressAt(path3, photos, { photoId: 'p1', x: 0.4, y: 0.48 }), 3);
});

test('progressAt vaut 0 sans chute ou sans chemin', () => {
  assert.equal(progressAt([], photos, { photoId: 'p1', x: 0.5, y: 0.5 }), 0);
  assert.equal(progressAt(path3, photos, null), 0);
});

test('progressAt ignore les mouvements d’une autre photo', () => {
  const two = [...photos, { id: 'p2', order: 1, holds: [H('h1', 0.6, 0.7)] }];
  const p = [...path3, { photoId: 'p2', holdId: 'h1', limb: 'MD' }];
  assert.equal(progressAt(p, two, { photoId: 'p2', x: 0.1, y: 0.1 }), 4);
});
