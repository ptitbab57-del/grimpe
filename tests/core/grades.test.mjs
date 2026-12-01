import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalizeGrade, gradeIndex } from '../../app/src/core/grades.js';

test('normalizeGrade voie : minuscules, espaces retirés', () => {
  assert.equal(normalizeGrade('voie', ' 6A+ '), '6a+');
});

test('normalizeGrade bloc : lettres en majuscules', () => {
  assert.equal(normalizeGrade('bloc', '6a+'), '6A+');
  assert.equal(normalizeGrade('bloc', '5+'), '5+');
});

test('normalizeGrade refuse une cotation inconnue', () => {
  assert.equal(normalizeGrade('voie', 'abc'), null);
  assert.equal(normalizeGrade('voie', ''), null);
  assert.equal(normalizeGrade('bloc', '9A'), null);
});

test('gradeIndex voie est ordonné', () => {
  assert.ok(gradeIndex('voie', '6a+') > gradeIndex('voie', '6a'));
  assert.ok(gradeIndex('voie', '6b') > gradeIndex('voie', '6a+'));
  assert.ok(gradeIndex('voie', '7a') > gradeIndex('voie', '6c+'));
  assert.equal(gradeIndex('voie', '10a'), null);
});

test('gradeIndex bloc est ordonné', () => {
  assert.ok(gradeIndex('bloc', '6A') > gradeIndex('bloc', '5+'));
  assert.ok(gradeIndex('bloc', '8C+') > gradeIndex('bloc', '8C'));
  assert.ok(gradeIndex('bloc', '4+') > gradeIndex('bloc', '4'));
  assert.equal(gradeIndex('bloc', null), null);
});
