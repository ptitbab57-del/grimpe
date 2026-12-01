// Outils de couleur : conversion RGB → HSV, distances, nom lisible.

export function rgbToHsv(r, g, b) {
  const rn = r / 255, gn = g / 255, bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const d = max - min;
  let h = 0;
  if (d !== 0) {
    if (max === rn) h = ((gn - bn) / d) % 6;
    else if (max === gn) h = (bn - rn) / d + 2;
    else h = (rn - gn) / d + 4;
    h *= 60;
    if (h < 0) h += 360;
  }
  const s = max === 0 ? 0 : d / max;
  return { h, s, v: max };
}

export function hueDistance(h1, h2) {
  const d = Math.abs(h1 - h2) % 360;
  return d > 180 ? 360 - d : d;
}

export function isAchromatic({ s, v }) {
  return s < 0.2 || v < 0.15;
}

function median(values) {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = sorted.length >> 1;
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

// Couleur représentative autour de (x, y) : médiane composante par composante
// en RGB (robuste aux pixels isolés), puis conversion en HSV.
export function sampleColor(img, x, y, radius = 3) {
  const rs = [], gs = [], bs = [];
  const x0 = Math.max(0, Math.round(x) - radius), x1 = Math.min(img.width - 1, Math.round(x) + radius);
  const y0 = Math.max(0, Math.round(y) - radius), y1 = Math.min(img.height - 1, Math.round(y) + radius);
  for (let yy = y0; yy <= y1; yy++) {
    for (let xx = x0; xx <= x1; xx++) {
      const i = (yy * img.width + xx) * 4;
      rs.push(img.data[i]); gs.push(img.data[i + 1]); bs.push(img.data[i + 2]);
    }
  }
  return rgbToHsv(median(rs), median(gs), median(bs));
}

export function colorName(hsv) {
  if (isAchromatic(hsv)) {
    if (hsv.v < 0.2) return 'noir';
    if (hsv.v > 0.8) return 'blanc';
    return 'gris';
  }
  const h = hsv.h;
  if (h < 15 || h >= 345) return 'rouge';
  if (h < 40) return 'orange';
  if (h < 70) return 'jaune';
  if (h < 165) return 'vert';
  if (h < 255) return 'bleu';
  if (h < 290) return 'violet';
  return 'rose';
}
