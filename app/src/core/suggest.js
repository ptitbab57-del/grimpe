// Suggestion de chemin calculée localement (sans réseau).
// Ne propose que les mains ; les pieds sont laissés au grimpeur.

export const DEFAULT_WALL_HEIGHT_M = { bloc: 4.5, voie: 15 };

export function suggestPath(photos, climber, wallHeightM) {
  const ordered = [...photos].sort((a, b) => a.order - b.order);
  if (!ordered.length) return { moves: [], hardMoves: [] };
  const coveredH = wallHeightM / ordered.length;

  // Repère commun en mètres : photos empilées, order 0 en bas.
  const points = [];
  ordered.forEach((p, idx) => {
    for (const h of p.holds) {
      points.push({
        photoId: p.id,
        holdId: h.id,
        x: h.cx * coveredH * (p.width / p.height),
        y: idx * coveredH + (1 - h.cy) * coveredH,
      });
    }
  });
  if (!points.length) return { moves: [], hardMoves: [] };

  const reach = (climber.armSpanCm / 100) * 0.55;
  const moves = [];
  const hardMoves = [];
  const toMove = (pt, limb) => ({ photoId: pt.photoId, holdId: pt.holdId, limb });

  let remaining = [...points].sort((a, b) => a.y - b.y);
  const start = remaining.slice(0, 2).sort((a, b) => a.x - b.x);
  remaining = remaining.slice(2);
  const hands = { MG: start[0], MD: start[1] ?? start[0] };
  moves.push(toMove(start[0], 'MG'));
  if (start[1]) moves.push(toMove(start[1], 'MD'));

  while (remaining.length) {
    const limb = hands.MD.y < hands.MG.y ? 'MD' : 'MG';
    const other = hands[limb === 'MG' ? 'MD' : 'MG'];
    const dist = (p) => Math.hypot(p.x - other.x, p.y - other.y);
    const candidates = remaining.filter((p) => p.y > hands[limb].y - 0.1 && dist(p) <= reach);
    const target = candidates.length ? candidates[0] : remaining[0];
    if (dist(target) > 0.8 * reach) hardMoves.push(moves.length);
    moves.push(toMove(target, limb));
    hands[limb] = target;
    remaining = remaining.filter((p) => p !== target);
  }
  return { moves, hardMoves };
}
