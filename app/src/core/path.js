// Chemin tracé par le grimpeur : liste ordonnée de mouvements.
// Move = { photoId, holdId, limb: 'MG' | 'MD' | 'P' }

export function addMove(path, move) {
  return [...path, move];
}

export function undoMove(path) {
  return path.slice(0, -1);
}

export function removeHoldFromPath(path, photoId, holdId) {
  return path.filter((m) => !(m.photoId === photoId && m.holdId === holdId));
}

// Numéro (à partir de 1) du mouvement dont la prise est la plus proche du
// point de chute, sur la même photo. À égalité, le plus avancé gagne.
export function progressAt(path, photos, fallAt) {
  if (!fallAt || !path.length) return 0;
  const photo = photos.find((p) => p.id === fallAt.photoId);
  if (!photo) return 0;
  let best = 0, bestDist = Infinity;
  path.forEach((m, i) => {
    if (m.photoId !== fallAt.photoId) return;
    const hold = photo.holds.find((h) => h.id === m.holdId);
    if (!hold) return;
    const d = Math.hypot(hold.cx - fallAt.x, hold.cy - fallAt.y);
    if (d <= bestDist) { bestDist = d; best = i + 1; }
  });
  return best;
}
