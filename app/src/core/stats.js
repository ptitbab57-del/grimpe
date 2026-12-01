// Statut des voies et statistiques.
import { gradeIndex } from './grades.js';

export function routeStatus(route, attempts) {
  if (route.archived) return 'demontee';
  return attempts.some((a) => a.routeId === route.id && a.success) ? 'reussie' : 'en_cours';
}

const pad = (n) => String(n).padStart(2, '0');
const localDay = (iso) => {
  const d = new Date(iso);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

function bestGrade(type, grades) {
  let best = null, bestIdx = -1;
  for (const g of grades) {
    const idx = gradeIndex(type, g);
    if (idx !== null && idx > bestIdx) { best = g; bestIdx = idx; }
  }
  return best;
}

function typeStats(type, routes, attempts) {
  const rs = routes.filter((r) => r.type === type);
  const ids = new Set(rs.map((r) => r.id));
  const as = attempts.filter((a) => ids.has(a.routeId));
  const statuses = rs.map((r) => routeStatus(r, as));
  const firstSuccess = new Map();
  for (const a of [...as].sort((x, y) => x.date.localeCompare(y.date))) {
    if (a.success && !firstSuccess.has(a.routeId)) firstSuccess.set(a.routeId, a.date);
  }
  const succeeded = rs.filter((r) => firstSuccess.has(r.id));
  const byMonth = new Map();
  for (const r of succeeded) {
    const mois = localDay(firstSuccess.get(r.id)).slice(0, 7);
    if (!byMonth.has(mois)) byMonth.set(mois, []);
    byMonth.get(mois).push(r.grade);
  }
  const progression = [...byMonth.keys()].sort()
    .map((mois) => ({ mois, meilleureCotation: bestGrade(type, byMonth.get(mois)) }))
    .filter((p) => p.meilleureCotation !== null);
  return {
    total: rs.length,
    reussies: statuses.filter((s) => s === 'reussie').length,
    enCours: statuses.filter((s) => s === 'en_cours').length,
    demontees: statuses.filter((s) => s === 'demontee').length,
    essais: as.length,
    meilleureCotation: bestGrade(type, succeeded.map((r) => r.grade)),
    progression,
  };
}

export function computeStats(routes, attempts) {
  const days = new Map();
  for (const a of attempts) {
    const d = localDay(a.date);
    const s = days.get(d) ?? { date: d, essais: 0, reussites: 0 };
    s.essais++;
    if (a.success) s.reussites++;
    days.set(d, s);
  }
  return {
    bloc: typeStats('bloc', routes, attempts),
    voie: typeStats('voie', routes, attempts),
    dernieresSeances: [...days.values()].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 5),
  };
}
