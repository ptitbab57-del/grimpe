import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  GEMINI_ENDPOINT, DEFAULT_GEMINI_MODEL, buildGeminiRequest, parseGeminiResponse, askGemini,
} from '../../app/src/core/gemini.js';

const wrap = (text) => ({ candidates: [{ content: { parts: [{ text }] } }] });
const good = {
  etapes: [
    { prise: 1, membre: 'MG', conseil: 'Départ assis' },
    { prise: 2, membre: 'MD', conseil: 'Crochète' },
    { prise: 3, membre: 'P', conseil: 'Pied haut' },
  ],
  passageCle: 'Entre la 2 et la 3',
  conseils: ['Reste près du mur'],
};
const args = {
  apiKey: 'CLE', model: DEFAULT_GEMINI_MODEL, jpegBase64: 'AAAA', holdCount: 5,
  route: { type: 'bloc', grade: '6A' }, climber: { heightCm: 175, armSpanCm: 178 },
};
const fakeFetch = (status, body, calls = []) => async (url, init) => {
  calls.push({ url, init });
  return { ok: status >= 200 && status < 300, status, json: async () => body };
};

test('buildGeminiRequest contient l’image, la consigne en français et le JSON demandé', () => {
  const body = buildGeminiRequest(args);
  const parts = body.contents[0].parts;
  const img = parts.find((p) => p.inlineData);
  assert.deepEqual(img.inlineData, { mimeType: 'image/jpeg', data: 'AAAA' });
  const txt = parts.find((p) => p.text).text;
  assert.match(txt, /numérotées de 1 à 5/);
  assert.match(txt, /type bloc, cotation 6A/);
  assert.match(txt, /175 cm pour 178 cm d'envergure/);
  assert.equal(body.generationConfig.responseMimeType, 'application/json');
});

test('cotation absente → « inconnue »', () => {
  const txt = buildGeminiRequest({ ...args, route: { type: 'voie', grade: null } }).contents[0].parts.find((p) => p.text).text;
  assert.match(txt, /type voie, cotation inconnue/);
});

test('réponse valide', async () => {
  const calls = [];
  const r = await askGemini({ ...args, fetchFn: fakeFetch(200, wrap(JSON.stringify(good)), calls) });
  assert.equal(r.ok, true);
  assert.equal(r.suggestion.etapes.length, 3);
  assert.equal(r.suggestion.passageCle, 'Entre la 2 et la 3');
  assert.equal(calls[0].url, `${GEMINI_ENDPOINT}${DEFAULT_GEMINI_MODEL}:generateContent`);
  assert.equal(calls[0].init.method, 'POST');
  assert.equal(calls[0].init.headers['x-goog-api-key'], 'CLE');
});

test('JSON entouré de ```json``` → parsé', () => {
  const s = parseGeminiResponse(wrap('Voici :\n```json\n' + JSON.stringify(good) + '\n```'), 5);
  assert.equal(s.etapes.length, 3);
});

test('étapes invalides ignorées, autres gardées', () => {
  const bad = { ...good, etapes: [...good.etapes, { prise: 0, membre: 'MG' }, { prise: 9, membre: 'MD' }, { prise: 2, membre: 'X' }, { prise: '2', membre: 'MG' }] };
  const s = parseGeminiResponse(wrap(JSON.stringify(bad)), 5);
  assert.equal(s.etapes.length, 3);
});

test('aucune étape valide mais des conseils → conseils gardés', () => {
  const s = parseGeminiResponse(wrap(JSON.stringify({ etapes: [{ prise: 99, membre: 'MG' }], conseils: ['Pousse sur les pieds'] })), 5);
  assert.deepEqual(s.etapes, []);
  assert.deepEqual(s.conseils, ['Pousse sur les pieds']);
  assert.equal(s.passageCle, '');
});

test('texte libre → reponse_invalide', async () => {
  const r = await askGemini({ ...args, fetchFn: fakeFetch(200, wrap('Je pense que tu devrais grimper.')) });
  assert.deepEqual(r, { ok: false, reason: 'reponse_invalide' });
});

test('réponse sans candidats → reponse_invalide', async () => {
  const r = await askGemini({ ...args, fetchFn: fakeFetch(200, {}) });
  assert.deepEqual(r, { ok: false, reason: 'reponse_invalide' });
});

test('erreurs réseau et HTTP', async () => {
  const offline = async () => { throw new TypeError('Failed to fetch'); };
  assert.equal((await askGemini({ ...args, fetchFn: offline })).reason, 'hors_ligne');
  assert.equal((await askGemini({ ...args, fetchFn: fakeFetch(429, {}) })).reason, 'quota');
  assert.equal((await askGemini({ ...args, fetchFn: fakeFetch(403, {}) })).reason, 'cle_invalide');
  assert.equal((await askGemini({ ...args, fetchFn: fakeFetch(400, {}) })).reason, 'cle_invalide');
  assert.equal((await askGemini({ ...args, fetchFn: fakeFetch(500, {}) })).reason, 'indisponible');
});
