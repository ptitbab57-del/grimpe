// Reconnaissance d'une voie déjà enregistrée par la disposition de ses prises.
import { hueDistance, isAchromatic } from './colors.js';

const MAX_POINTS = 40;
const MAX_SCORE = 0.12;

export function fingerprint(holds) {
  const kept = [...holds].sort((a, b) => b.area - a.area).slice(0, MAX_POINTS);
  if (!kept.length) return { points: [] };
  const xs = kept.map((h) => h.cx), ys = kept.map((h) => h.cy);
  const minX = Math.min(...xs), minY = Math.min(...ys);
  const scale = Math.max(Math.max(...xs) - minX, Math.max(...ys) - minY) || 1;
  return { points: kept.map((h) => [(h.cx - minX) / scale, (h.cy - minY) / scale]) };
}

function meanNearest(a, b) {
  let sum = 0;
  for (const [x, y] of a) {
    let best = Infinity;
    for (const [u, v] of b) best = Math.min(best, Math.hypot(x - u, y - v));
    sum += best;
  }
  return sum / a.length;
}

export function layoutDistance(fpA, fpB) {
  if (!fpA?.points?.length || !fpB?.points?.length) return Infinity;
  return (meanNearest(fpA.points, fpB.points) + meanNearest(fpB.points, fpA.points)) / 2;
}

function sameColor(a, b) {
  const aa = isAchromatic(a), ba = isAchromatic(b);
  if (aa && ba) return Math.abs(a.v - b.v) <= 0.2;
  if (aa || ba) return false;
  return hueDistance(a.h, b.h) <= 25;
}

export function rankCandidates(probe, routes) {
  return routes
    .filter((r) => r.gymId === probe.gymId && r.type === probe.type && !r.archived && sameColor(r.color, probe.color))
    .map((route) => ({ route, score: layoutDistance(probe.fingerprint, route.fingerprint) }))
    .filter((c) => c.score <= MAX_SCORE)
    .sort((a, b) => a.score - b.score)
    .slice(0, 3);
}
