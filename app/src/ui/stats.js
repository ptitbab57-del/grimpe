// Statistiques : bloc ou voie, toutes salles confondues.
import { h } from './components.js';
import { computeStats } from '../core/stats.js';
import { gradeIndex } from '../core/grades.js';

let currentType = 'bloc';
const SVG = 'http://www.w3.org/2000/svg';
const s = (tag, attrs = {}, text) => {
  const el = document.createElementNS(SVG, tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
  if (text !== undefined) el.textContent = text;
  return el;
};
const MOIS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
const monthLabel = (ym) => MOIS[Number(ym.slice(5, 7)) - 1];
const dayLabel = (d) => new Date(`${d}T12:00:00`).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });

function progressionChart(type, points) {
  const W = 340, H = 180, pad = { l: 44, r: 12, t: 12, b: 28 };
  const svg = s('svg', { class: 'progression', viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': 'Meilleure cotation réussie par mois', style: 'width:100%;height:auto;background:#fff;border-radius:14px' });
  const idx = points.map((p) => gradeIndex(type, p.meilleureCotation));
  const lo = Math.min(...idx) - 1, hi = Math.max(...idx) + 1;
  const x = (i) => pad.l + (points.length === 1 ? (W - pad.l - pad.r) / 2 : (i * (W - pad.l - pad.r)) / (points.length - 1));
  const y = (g) => pad.t + ((hi - g) * (H - pad.t - pad.b)) / (hi - lo);
  svg.append(s('line', { x1: pad.l, x2: W - pad.r, y1: H - pad.b, y2: H - pad.b, stroke: '#E2E5E2' }));
  if (points.length > 1) {
    svg.append(s('polyline', { points: points.map((_, i) => `${x(i)},${y(idx[i])}`).join(' '), fill: 'none', stroke: '#2747D6', 'stroke-width': 3 }));
  }
  points.forEach((p, i) => {
    svg.append(s('circle', { cx: x(i), cy: y(idx[i]), r: 5, fill: '#2747D6' }));
    svg.append(s('text', { x: x(i), y: y(idx[i]) - 10, 'text-anchor': 'middle', 'font-size': 13, 'font-weight': 800, fill: '#1F2428' }, p.meilleureCotation));
    svg.append(s('text', { x: x(i), y: H - 8, 'text-anchor': 'middle', 'font-size': 12, fill: '#626B70' }, monthLabel(p.mois)));
  });
  return svg;
}

export async function render(root, { store }) {
  const [routes, attempts] = await Promise.all([store.all('routes'), store.all('attempts')]);
  const stats = computeStats(routes, attempts);
  const body = h('div', {});

  const draw = () => {
    const t = stats[currentType];
    const tileEl = (label, value) => h('div', { class: 'tile', role: 'group', 'aria-label': label }, h('strong', {}, String(value)), h('span', { class: 'muted' }, label));
    body.replaceChildren(
      h('div', { class: 'tiles' },
        tileEl('Réussies', t.reussies), tileEl('En cours', t.enCours), tileEl('Essais', t.essais),
        tileEl('Meilleure cotation', t.meilleureCotation ?? '–')),
      h('h2', {}, 'Progression'),
      t.progression.length
        ? progressionChart(currentType, t.progression)
        : h('p', { class: 'empty muted' }, `Pas encore de voie réussie en ${currentType === 'bloc' ? 'bloc' : 'voie'}. Ta courbe apparaîtra ici.`),
    );
  };

  const toggle = h('div', { class: 'row', role: 'group', 'aria-label': 'Type' },
    ['bloc', 'voie'].map((type) => h('button', {
      type: 'button', 'aria-pressed': String(type === currentType),
      onclick: (e) => {
        currentType = type;
        for (const b of toggle.children) b.setAttribute('aria-pressed', String(b === e.currentTarget));
        draw();
      },
    }, type === 'bloc' ? 'Bloc' : 'Voie')));

  const seances = stats.dernieresSeances.length
    ? h('ul', { class: 'route-list seances' }, stats.dernieresSeances.map((d) => h('li', { class: 'tile', style: { marginBottom: '8px' } },
      h('strong', { style: { fontSize: '1rem' } }, dayLabel(d.date)),
      h('span', { class: 'muted' }, `${d.essais} essai${d.essais > 1 ? 's' : ''}, ${d.reussites} réussite${d.reussites > 1 ? 's' : ''}`))))
    : h('p', { class: 'muted' }, 'Aucune séance enregistrée pour l\'instant.');

  root.append(h('h1', {}, 'Mes stats'), toggle, h('div', { style: { height: '12px' } }), body,
    h('h2', {}, 'Dernières séances'), seances);
  draw();
}
