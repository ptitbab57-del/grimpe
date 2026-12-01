// Images synthétiques pour les tests (format compatible ImageData).

export function canvas(w, h, rgb) {
  const data = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < w * h; i++) data.set([...rgb, 255], i * 4);
  return { width: w, height: h, data };
}

export function disc(img, cx, cy, r, rgb) {
  for (let y = Math.max(0, cy - r); y <= Math.min(img.height - 1, cy + r); y++) {
    for (let x = Math.max(0, cx - r); x <= Math.min(img.width - 1, cx + r); x++) {
      if ((x - cx) ** 2 + (y - cy) ** 2 <= r * r) img.data.set([...rgb, 255], (y * img.width + x) * 4);
    }
  }
  return img;
}

export function pixel(img, x, y, rgb) {
  img.data.set([...rgb, 255], (y * img.width + x) * 4);
  return img;
}

// Générateur pseudo-aléatoire à graine fixe.
export function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 2 ** 32;
  };
}
