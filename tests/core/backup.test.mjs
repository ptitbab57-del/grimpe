import { test } from 'node:test';
import assert from 'node:assert/strict';
import { packBackupBlob, unpackBackupFile, BackupError, BACKUP_MAGIC, BACKUP_VERSION } from '../../app/src/core/backup.js';

const data = { routes: [{ id: 'r1', note: 'pied haut — avant la ⑤' }], attempts: [] };
const blobs = new Map([
  ['photo1', new Blob([new Uint8Array([1, 2, 3, 4, 5])], { type: 'image/jpeg' })],
  ['vide', new Blob([])],
  ['video1', new Blob([new Uint8Array(1000).map((_, i) => i % 251)], { type: 'video/mp4' })],
]);
const bytesOf = async (b) => new Uint8Array(await b.arrayBuffer());

test('aller-retour complet, sans tout charger en mémoire', async () => {
  const file = packBackupBlob(data, blobs);
  assert.ok(file instanceof Blob);
  assert.equal(new TextDecoder().decode(await bytesOf(file.slice(0, 8))), BACKUP_MAGIC);
  const out = await unpackBackupFile(file);
  assert.deepEqual(out.data, data);
  assert.equal(out.blobs.size, 3);
  for (const [id, b] of blobs) assert.deepEqual(await bytesOf(out.blobs.get(id)), await bytesOf(b));
});

async function code(promise) {
  try { await promise; } catch (e) { assert.ok(e instanceof BackupError, String(e)); return e.code; }
  assert.fail('aucune erreur levée');
}

const header = (json) => {
  const enc = new TextEncoder();
  const j = enc.encode(json);
  const len = new Uint8Array(4);
  new DataView(len.buffer).setUint32(0, j.length, true);
  return new Blob([enc.encode(BACKUP_MAGIC), len, j]);
};

test('mauvais magic → format', async () => {
  const bytes = await bytesOf(packBackupBlob(data, blobs));
  bytes[0] = 0x58;
  assert.equal(await code(unpackBackupFile(new Blob([bytes]))), 'format');
});

test('fichier trop court → format', async () => {
  assert.equal(await code(unpackBackupFile(new Blob([new Uint8Array([1, 2])]))), 'format');
});

test('autre version → version', async () => {
  const json = JSON.stringify({ version: BACKUP_VERSION + 1, exportedAt: '', data: {}, blobs: [] });
  assert.equal(await code(unpackBackupFile(header(json))), 'version');
});

test('fichier coupé → tronque', async () => {
  const file = packBackupBlob(data, blobs);
  assert.equal(await code(unpackBackupFile(file.slice(0, file.size - 10))), 'tronque');
  assert.equal(await code(unpackBackupFile(file.slice(0, 20))), 'tronque');
});

test('JSON illisible → format', async () => {
  assert.equal(await code(unpackBackupFile(header('{pas du json'))), 'format');
});
