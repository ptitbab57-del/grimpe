// Cotations : échelle française pour les voies, Fontainebleau pour les blocs.

const BLOC_SCALE = (() => {
  const list = ['3', '3+', '4', '4+', '5', '5+'];
  for (const n of [6, 7, 8]) for (const l of ['A', 'B', 'C']) list.push(`${n}${l}`, `${n}${l}+`);
  return list;
})();

const VOIE_RE = /^([3-9])([abc])(\+?)$/;

export function normalizeGrade(type, input) {
  if (typeof input !== 'string') return null;
  const raw = input.trim().replace(/\s+/g, '');
  if (!raw) return null;
  if (type === 'voie') {
    const g = raw.toLowerCase();
    return VOIE_RE.test(g) ? g : null;
  }
  const g = raw.toUpperCase();
  return BLOC_SCALE.includes(g) ? g : null;
}

export function gradeIndex(type, grade) {
  const g = normalizeGrade(type, grade);
  if (g === null) return null;
  if (type === 'voie') {
    const [, n, l, plus] = g.match(VOIE_RE);
    return (Number(n) - 3) * 6 + { a: 0, b: 2, c: 4 }[l] + (plus ? 1 : 0);
  }
  return BLOC_SCALE.indexOf(g);
}
