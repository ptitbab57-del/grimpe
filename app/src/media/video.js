// Vidéos des essais : vérification de la durée et compression.

export const MAX_VIDEO_SECONDS = 75;
export const TARGET_HEIGHT = 720;
export const TARGET_BITRATE = 2_500_000;
export const MAX_RAW_BYTES = 150 * 1024 * 1024;
const SKIP_BELOW_BYTES = 25 * 1024 * 1024;

export class VideoError extends Error {
  constructor(code) {
    super(`Vidéo refusée (${code})`);
    this.name = 'VideoError';
    this.code = code;
  }
}

// Durée réelle d'une vidéo, y compris pour les fichiers sans durée dans
// l'en-tête (enregistrements MediaRecorder).
export function probeDuration(blob, timeoutMs = 10000) {
  return new Promise((resolve, reject) => {
    const v = document.createElement('video');
    v.preload = 'metadata';
    v.muted = true;
    const url = URL.createObjectURL(blob);
    const done = (fn, arg) => { clearTimeout(timer); URL.revokeObjectURL(url); v.removeAttribute('src'); fn(arg); };
    const check = () => {
      if (Number.isFinite(v.duration) && v.duration > 0) done(resolve, v.duration);
    };
    const timer = setTimeout(() => done(reject, new VideoError('illisible')), timeoutMs);
    v.addEventListener('loadedmetadata', () => {
      if (Number.isFinite(v.duration) && v.duration > 0) check();
      else v.currentTime = 1e101; // force le calcul de la durée
    });
    v.addEventListener('durationchange', check);
    v.addEventListener('timeupdate', check);
    v.addEventListener('error', () => done(reject, new VideoError('illisible')));
    v.src = url;
  });
}

function rawOrRefuse(file, durationSec) {
  if (file.size > MAX_RAW_BYTES) throw new VideoError('trop_lourde');
  return { blob: file, mimeType: file.type || 'video/mp4', durationSec };
}

async function reencode(file, durationSec, onProgress, stallMs) {
  const v = document.createElement('video');
  v.muted = true;
  v.playsInline = true;
  const url = URL.createObjectURL(file);
  v.src = url;
  try {
    await new Promise((res, rej) => {
      v.onloadedmetadata = res;
      v.onerror = () => rej(new VideoError('illisible'));
    });
    const k = Math.min(1, TARGET_HEIGHT / Math.min(v.videoWidth, v.videoHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(2, Math.round((v.videoWidth * k) / 2) * 2);
    canvas.height = Math.max(2, Math.round((v.videoHeight * k) / 2) * 2);
    const ctx = canvas.getContext('2d');
    const mimeType = MediaRecorder.isTypeSupported('video/mp4') ? 'video/mp4' : 'video/webm';
    const rec = new MediaRecorder(canvas.captureStream(30), { mimeType, videoBitsPerSecond: TARGET_BITRATE });
    const chunks = [];
    rec.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
    const stopped = new Promise((res) => { rec.onstop = res; });

    let running = true;
    const draw = () => {
      if (!running) return;
      ctx.drawImage(v, 0, 0, canvas.width, canvas.height);
      if (v.requestVideoFrameCallback) v.requestVideoFrameCallback(draw);
      else requestAnimationFrame(draw);
    };
    v.ontimeupdate = () => onProgress?.(Math.min(0.99, v.currentTime / durationSec));
    // Si iOS met la page en pause (écran verrouillé, appli en arrière-plan), la
    // vidéo cachée s'arrête : on la relance, et si elle n'avance plus, on abandonne.
    let lastTime = -1, lastMove = Date.now(), watchdog;
    const resume = () => { if (!document.hidden && !v.ended) v.play().catch(() => {}); };
    const ended = new Promise((res, rej) => {
      v.onended = res;
      v.onerror = () => rej(new VideoError('illisible'));
      watchdog = setInterval(() => {
        if (v.currentTime !== lastTime) { lastTime = v.currentTime; lastMove = Date.now(); return; }
        const idle = Date.now() - lastMove;
        if (idle > stallMs) rej(new Error('compression bloquée'));
        else if (idle > stallMs / 2) resume();
      }, Math.min(250, stallMs / 4));
    });
    document.addEventListener('visibilitychange', resume);
    rec.start(1000);
    try {
      await v.play();
      draw();
      await ended;
    } finally {
      running = false;
      clearInterval(watchdog);
      document.removeEventListener('visibilitychange', resume);
      v.pause();
      if (rec.state !== 'inactive') rec.stop();
    }
    await stopped;
    const blob = new Blob(chunks, { type: mimeType });
    if (!blob.size) throw new Error('enregistrement vide');
    return { blob, mimeType, durationSec };
  } finally {
    URL.revokeObjectURL(url);
    v.removeAttribute('src');
  }
}

export async function prepareVideo(file, onProgress, { skipBelowBytes = SKIP_BELOW_BYTES, stallMs = 8000 } = {}) {
  const durationSec = await probeDuration(file);
  if (durationSec > MAX_VIDEO_SECONDS) throw new VideoError('trop_longue');
  if (file.size <= skipBelowBytes) {
    onProgress?.(1);
    return { blob: file, mimeType: file.type || 'video/mp4', durationSec };
  }
  const canRecord = typeof MediaRecorder !== 'undefined' && 'captureStream' in HTMLCanvasElement.prototype;
  if (!canRecord) {
    const out = rawOrRefuse(file, durationSec);
    onProgress?.(1);
    return out;
  }
  try {
    const out = await reencode(file, durationSec, onProgress, stallMs);
    onProgress?.(1);
    return out;
  } catch (e) {
    if (e instanceof VideoError && e.code === 'illisible') throw e;
    const out = rawOrRefuse(file, durationSec);
    onProgress?.(1);
    return out;
  }
}
