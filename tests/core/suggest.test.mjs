import { test } from 'node:test';
import assert from 'node:assert/strict';
import { suggestPath, DEFAULT_WALL_HEIGHT_M } from '../../app/src/core/suggest.js';

// Photo 1000×1500, mur de 4,5 m : x_m = cx*3, y_m = (1-cy)*4.5
const at = (id, xm, ym) => {
  const cx = xm / 3, cy = 1 - ym / 4.5;
  return { id, x: cx - 0.01, y: cy - 0.01, w: 0.02, h: 0.02, cx, cy, area: 0.0004, manual: false };
};
const climber = { heightCm: 175, armSpanCm: 178 };
const photo = (holds, id = 'p1', order = 0) => ({ id, order, width: 1000, height: 1500, holds });

test('valeurs par défaut des hauteurs de mur', () => {
  assert.deepEqual(DEFAULT_WALL_HEIGHT_M, { bloc: 4.5, voie: 15 });
});

test('échelle régulière : 6 mouvements, mains alternées, aucun passage difficile', () => {
  const ys = [0.5, 1.0, 1.5, 2.0, 2.5, 3.0];
  const holds = ys.map((y, i) => at(`h${i + 1}`, i % 2 ? 1.7 : 1.3, y));
  const r = suggestPath([photo(holds)], climber, 4.5);
  assert.deepEqual(r.moves.map((m) => m.holdId), ['h1', 'h2', 'h3', 'h4', 'h5', 'h6']);
  assert.deepEqual(r.moves.map((m) => m.limb), ['MG', 'MD', 'MG', 'MD', 'MG', 'MD']);
  assert.ok(r.moves.every((m) => m.photoId === 'p1'));
  assert.deepEqual(r.hardMoves, []);
});

test('un grand trou est signalé comme passage difficile mais la prise est quand même atteinte', () => {
  const ys = [0.5, 1.0, 1.5, 2.0, 3.6, 4.1];
  const holds = ys.map((y, i) => at(`h${i + 1}`, i % 2 ? 1.7 : 1.3, y));
  const r = suggestPath([photo(holds)], climber, 4.5);
  assert.equal(r.moves.length, 6);
  const idx = r.moves.findIndex((m) => m.holdId === 'h5');
  assert.equal(idx, 4);
  assert.deepEqual(r.hardMoves, [4]);
});

test('plusieurs photos : la photo du bas passe avant celle du haut', () => {
  const low = photo([at('a', 1.3, 0.5), at('b', 1.7, 1.0)], 'bas', 0);
  const high = photo([at('c', 1.3, 0.5), at('d', 1.7, 1.0)], 'haut', 1);
  const r = suggestPath([high, low], climber, 9);
  assert.deepEqual(r.moves.map((m) => m.photoId), ['bas', 'bas', 'haut', 'haut']);
});

test('aucune prise → aucun mouvement', () => {
  assert.deepEqual(suggestPath([photo([])], climber, 4.5), { moves: [], hardMoves: [] });
});
