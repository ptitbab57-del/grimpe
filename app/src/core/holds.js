// Détection des prises d'une couleur donnée sur une photo.
import { rgbToHsv, hueDistance, isAchromatic } from './colors.js';

const MIN_AREA = 0.0004;
const MAX_AREA = 0.05;

function buildMask(img, target) {
  const { width, height, data } = img;
  const mask = new Uint8Array(width * height);
  const achro = isAchromatic(target);
  // seuil de saturation plafonné pour garder les prises pastel (peu saturées)
  const minS = Math.min(Math.max(0.25, 0.5 * target.s), 0.8 * target.s);
  for (let i = 0; i < width * height; i++) {
    const c = rgbToHsv(data[i * 4], data[i * 4 + 1], data[i * 4 + 2]);
    if (achro) {
      mask[i] = isAchromatic(c) && Math.abs(c.v - target.v) <= 0.15 ? 1 : 0;
    } else {
      mask[i] = hueDistance(c.h, target.h) <= 15 && c.s >= minS && c.v >= 0.15 ? 1 : 0;
    }
  }
  return mask;
}

// Érosion (all = true) ou dilatation (all = false) 3×3.
function morph(mask, width, height, all) {
  const out = new Uint8Array(mask.length);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      let hit = all ? 1 : 0;
      for (let dy = -1; dy <= 1 && (all ? hit : !hit); dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const xx = x + dx, yy = y + dy;
          const v = xx < 0 || yy < 0 || xx >= width || yy >= height ? 0 : mask[yy * width + xx];
          if (all && !v) { hit = 0; break; }
          if (!all && v) { hit = 1; break; }
        }
      }
      out[y * width + x] = hit;
    }
  }
  return out;
}

function components(mask, width, height) {
  const seen = new Uint8Array(mask.length);
  const comps = [];
  const stack = [];
  for (let start = 0; start < mask.length; start++) {
    if (!mask[start] || seen[start]) continue;
    let minX = width, minY = height, maxX = -1, maxY = -1, count = 0, sx = 0, sy = 0;
    stack.push(start);
    seen[start] = 1;
    while (stack.length) {
      const p = stack.pop();
      const x = p % width, y = (p - x) / width;
      count++; sx += x; sy += y;
      if (x < minX) minX = x; if (x > maxX) maxX = x;
      if (y < minY) minY = y; if (y > maxY) maxY = y;
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const xx = x + dx, yy = y + dy;
          if (xx < 0 || yy < 0 || xx >= width || yy >= height) continue;
          const q = yy * width + xx;
          if (mask[q] && !seen[q]) { seen[q] = 1; stack.push(q); }
        }
      }
    }
    comps.push({ minX, minY, maxX, maxY, count, sx, sy });
  }
  return comps;
}

export function detectHolds(img, target) {
  const { width, height } = img;
  const total = width * height;
  let mask = buildMask(img, target);
  mask = morph(morph(mask, width, height, true), width, height, false);
  const holds = components(mask, width, height)
    .filter((c) => c.count / total >= MIN_AREA && c.count / total <= MAX_AREA)
    .map((c) => ({
      x: c.minX / width,
      y: c.minY / height,
      w: (c.maxX - c.minX + 1) / width,
      h: (c.maxY - c.minY + 1) / height,
      cx: (c.sx / c.count + 0.5) / width,
      cy: (c.sy / c.count + 0.5) / height,
      area: c.count / total,
      manual: false,
    }))
    .sort((a, b) => b.cy - a.cy);
  return holds.map((h, i) => ({ id: `h${i + 1}`, ...h }));
}

export function holdAt(holds, x, y) {
  const pad = 0.01;
  let best = null;
  for (const h of holds) {
    const inside = x >= h.x - pad && x <= h.x + h.w + pad && y >= h.y - pad && y <= h.y + h.h + pad;
    if (inside && (!best || h.area < best.area)) best = h;
  }
  return best;
}

export function addManualHold(holds, cx, cy, size = 0.03) {
  const n = holds.filter((h) => h.manual).reduce((m, h) => Math.max(m, Number(h.id.slice(1)) || 0), 0) + 1;
  return [...holds, {
    id: `m${n}`, x: cx - size / 2, y: cy - size / 2, w: size, h: size, cx, cy, area: size * size, manual: true,
  }];
}

export function removeHold(holds, id) {
  return holds.filter((h) => h.id !== id);
}
