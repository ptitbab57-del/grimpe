// Format du fichier de sauvegarde « .grimpe ».
// MAGIC (8 octets) | longueur JSON (uint32 LE) | JSON UTF-8 | blobs à la suite.
// Construit et relu par morceaux de Blob : les vidéos ne sont jamais copiées
// en entier en mémoire.

export const BACKUP_MAGIC = 'GRIMPE1\n';
export const BACKUP_VERSION = 1;

export class BackupError extends Error {
  constructor(code) {
    super(`Sauvegarde invalide (${code})`);
    this.name = 'BackupError';
    this.code = code;
  }
}

export function packBackupBlob(data, blobs) {
  const entries = [];
  let offset = 0;
  for (const [id, blob] of blobs) {
    entries.push({ id, offset, size: blob.size, type: blob.type });
    offset += blob.size;
  }
  const json = new TextEncoder().encode(JSON.stringify({
    version: BACKUP_VERSION, exportedAt: new Date().toISOString(), data, blobs: entries,
  }));
  const len = new Uint8Array(4);
  new DataView(len.buffer).setUint32(0, json.length, true);
  return new Blob([new TextEncoder().encode(BACKUP_MAGIC), len, json, ...blobs.values()], { type: 'application/octet-stream' });
}

export async function unpackBackupFile(file) {
  if (!(file instanceof Blob) || file.size < 12) throw new BackupError('format');
  const head = new Uint8Array(await file.slice(0, 12).arrayBuffer());
  if (new TextDecoder().decode(head.subarray(0, 8)) !== BACKUP_MAGIC) throw new BackupError('format');
  const jsonLen = new DataView(head.buffer).getUint32(8, true);
  if (12 + jsonLen > file.size) throw new BackupError('tronque');
  let header;
  try {
    header = JSON.parse(new TextDecoder().decode(await file.slice(12, 12 + jsonLen).arrayBuffer()));
  } catch {
    throw new BackupError('format');
  }
  if (!header || typeof header !== 'object' || !Array.isArray(header.blobs)) throw new BackupError('format');
  if (header.version !== BACKUP_VERSION) throw new BackupError('version');
  const base = 12 + jsonLen;
  const blobs = new Map();
  for (const e of header.blobs) {
    if (base + e.offset + e.size > file.size) throw new BackupError('tronque');
    blobs.set(e.id, file.slice(base + e.offset, base + e.offset + e.size, e.type ?? ''));
  }
  return { data: header.data, blobs };
}
