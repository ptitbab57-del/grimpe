// Chargement des photos et dessin des prises.

export async function loadPhoto(file, maxSide = 1600) {
  const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' });
  const k = Math.min(1, maxSide / Math.max(bmp.width, bmp.height));
  const width = Math.max(1, Math.round(bmp.width * k));
  const height = Math.max(1, Math.round(bmp.height * k));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(bmp, 0, 0, width, height);
  bmp.close?.();
  const imageData = ctx.getImageData(0, 0, width, height);
  const blob = await new Promise((res) => canvas.toBlob(res, 'image/jpeg', 0.85));
  return { blob, imageData, width, height };
}

export async function blobToImageData(blob) {
  const bmp = await createImageBitmap(blob);
  const c = document.createElement('canvas');
  c.width = bmp.width; c.height = bmp.height;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(bmp, 0, 0);
  return ctx.getImageData(0, 0, c.width, c.height);
}

const LIMB_COLORS = { MG: '#2747D6', MD: '#C02B2B', P: '#1D7F48' };

// Dessine la photo + les prises + le chemin dans un canvas.
// opts: { highlight: Set<holdId>, numbers: Map<holdId, string[]>, dashed: boolean,
//         hard: Set<holdId>, fall: {x,y}|null, stroke: string }
export async function drawHoldsOverlay(canvas, photo, holds, opts = {}) {
  const bmp = photo.bitmap ?? await createImageBitmap(photo.blob);
  canvas.width = bmp.width;
  canvas.height = bmp.height;
  const ctx = canvas.getContext('2d');
  ctx.drawImage(bmp, 0, 0);
  const W = canvas.width, H = canvas.height;
  const unit = Math.max(W, H) / 400;
  ctx.lineWidth = 2.5 * unit;
  for (const hold of holds) {
    const cx = hold.cx * W, cy = hold.cy * H;
    const r = Math.max(hold.w * W, hold.h * H) / 2 + 4 * unit;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.setLineDash(hold.manual || opts.dashed ? [4 * unit, 3 * unit] : []);
    ctx.strokeStyle = opts.hard?.has(hold.id) ? '#C02B2B' : (opts.stroke ?? '#fff');
    ctx.shadowColor = 'rgba(0,0,0,.6)';
    ctx.shadowBlur = 3 * unit;
    ctx.stroke();
    ctx.shadowBlur = 0;
    const labels = opts.numbers?.get(hold.id);
    if (labels?.length) {
      const text = labels.map((l) => l.text).join(' ');
      ctx.font = `800 ${11 * unit}px system-ui, sans-serif`;
      const tw = ctx.measureText(text).width + 8 * unit;
      const bx = cx + r * 0.7, by = cy - r * 0.7 - 12 * unit;
      ctx.fillStyle = LIMB_COLORS[labels[labels.length - 1].limb] ?? '#1F2428';
      ctx.fillRect(bx, by, tw, 14 * unit);
      ctx.fillStyle = '#fff';
      ctx.fillText(text, bx + 4 * unit, by + 11 * unit);
    }
  }
  ctx.setLineDash([]);
  if (opts.fall) {
    const x = opts.fall.x * W, y = opts.fall.y * H, s = 8 * unit;
    ctx.strokeStyle = '#C02B2B';
    ctx.lineWidth = 4 * unit;
    ctx.beginPath(); ctx.moveTo(x - s, y - s); ctx.lineTo(x + s, y + s); ctx.moveTo(x + s, y - s); ctx.lineTo(x - s, y + s); ctx.stroke();
  }
  return canvas;
}

// Image pour l'IA : toutes les photos empilées (order 0 en bas), prises
// numérotées 1..n du bas vers le haut. Renvoie aussi la correspondance
// numéro → prise.
export async function annotatedJpegBase64(photos, maxWidth = 1024) {
  const ordered = [...photos].sort((a, b) => b.order - a.order); // haut d'abord
  const bitmaps = await Promise.all(ordered.map((p) => createImageBitmap(p.blob)));
  const width = Math.min(maxWidth, Math.max(...bitmaps.map((b) => b.width)));
  const heights = bitmaps.map((b) => Math.round(b.height * (width / b.width)));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = heights.reduce((a, b) => a + b, 0);
  const ctx = canvas.getContext('2d');
  // numérotation du bas vers le haut
  const numbering = [];
  const bottomFirst = [...ordered].reverse();
  for (const p of bottomFirst) {
    for (const hold of [...p.holds].sort((a, b) => b.cy - a.cy)) numbering.push({ photoId: p.id, holdId: hold.id });
  }
  let y = 0;
  ordered.forEach((p, i) => {
    ctx.drawImage(bitmaps[i], 0, y, width, heights[i]);
    for (const hold of p.holds) {
      const n = numbering.findIndex((e) => e.photoId === p.id && e.holdId === hold.id) + 1;
      const cx = hold.cx * width, cy = y + hold.cy * heights[i];
      const r = Math.max(hold.w * width, hold.h * heights[i]) / 2 + 6;
      ctx.lineWidth = 3; ctx.strokeStyle = '#ff00ff';
      ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke();
      ctx.font = '800 20px sans-serif';
      ctx.fillStyle = '#ff00ff'; ctx.fillRect(cx + r, cy - r - 22, ctx.measureText(String(n)).width + 8, 24);
      ctx.fillStyle = '#fff'; ctx.fillText(String(n), cx + r + 4, cy - r - 4);
    }
    y += heights[i];
  });
  bitmaps.forEach((b) => b.close?.());
  const blob = await new Promise((res) => canvas.toBlob(res, 'image/jpeg', 0.85));
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return { base64: btoa(bin), numbering };
}
