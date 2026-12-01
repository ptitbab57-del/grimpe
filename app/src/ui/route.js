// Écran d'une voie : photos annotées, chemin, essais, actions.
import { h, button, header, toast, confirmDialog, cssColor, textOn, blobUrl } from './components.js';
import { drawHoldsOverlay } from '../media/image.js';
import { holdAt } from '../core/holds.js';
import { addMove, undoMove } from '../core/path.js';
import { progressAt } from '../core/path.js';
import { routeStatus } from '../core/stats.js';

const STATUS_LABEL = { en_cours: 'EN COURS', reussie: 'RÉUSSIE', demontee: 'DÉMONTÉE' };
const LIMBS = [['MG', '✋G', 'Main gauche'], ['MD', '✋D', 'Main droite'], ['P', '🦶', 'Pied']];
const dateFr = (iso) => new Date(iso).toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short' });

// Numéros du chemin par prise : Map(photoId → Map(holdId → [{text, limb}]))
export function pathNumbers(path) {
  const out = new Map();
  path.forEach((m, i) => {
    if (!out.has(m.photoId)) out.set(m.photoId, new Map());
    const per = out.get(m.photoId);
    if (!per.has(m.holdId)) per.set(m.holdId, []);
    per.get(m.holdId).push({ text: String(i + 1), limb: m.limb });
  });
  return out;
}

export async function render(root, { store, params, navigate }) {
  const [id] = params;
  let route = await store.get('routes', id);
  if (!route) { navigate('#/'); return; }
  const photos = (await store.byIndex('photos', 'routeId', id)).sort((a, b) => a.order - b.order);
  for (const p of photos) p.bitmap = await createImageBitmap(p.blob);
  const attempts = (await store.byIndex('attempts', 'routeId', id)).sort((a, b) => b.date.localeCompare(a.date));
  const status = routeStatus(route, attempts);
  const color = cssColor(route.color);
  root.style?.setProperty?.('--voie', color);

  let tracing = false;
  let limb = 'MG';
  const canvases = new Map();
  const moveCount = h('p', { role: 'status', class: 'muted' });

  const redraw = async (overlay = null) => {
    const numbers = pathNumbers(route.path);
    for (const p of photos) {
      await drawHoldsOverlay(canvases.get(p.id), p, p.holds, {
        numbers: overlay?.numbers?.get(p.id) ?? numbers.get(p.id),
        dashed: Boolean(overlay),
        hard: overlay?.hard?.get(p.id),
      });
    }
    const n = route.path.length;
    moveCount.textContent = n ? `Mon chemin : ${n} mouvement${n > 1 ? 's' : ''}` : 'Pas encore de chemin tracé.';
  };

  const savePath = async (path) => {
    route = { ...route, path };
    await store.put('routes', route);
    await redraw();
  };

  // Photos, du haut du mur vers le bas
  const wall = h('div', { class: 'stack' });
  for (const p of [...photos].reverse()) {
    const c = h('canvas', { 'aria-label': `Photo ${p.order + 1} de la voie` });
    c.addEventListener('click', async (e) => {
      if (!tracing) return;
      const r = c.getBoundingClientRect();
      const hold = holdAt(p.holds, (e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height);
      if (!hold) { toast('Touche une prise entourée.'); return; }
      await savePath(addMove(route.path, { photoId: p.id, holdId: hold.id, limb }));
    });
    canvases.set(p.id, c);
    wall.append(h('div', { class: 'wall' }, c));
  }

  // Outils de tracé
  const limbButtons = LIMBS.map(([key, icon, label]) => h('button', {
    type: 'button', 'aria-label': label, 'aria-pressed': String(key === limb),
    onclick: () => { limb = key; limbButtons.forEach((b, i) => b.setAttribute('aria-pressed', String(LIMBS[i][0] === key))); },
  }, icon));
  const traceTools = h('div', { class: 'stack', hidden: true },
    h('p', { class: 'muted' }, 'Choisis le membre, puis touche les prises dans l\'ordre.'),
    h('div', { class: 'row' }, limbButtons),
    h('div', { class: 'row' },
      button('Annuler', () => savePath(undoMove(route.path))),
      button('Effacer le chemin', async () => {
        if (await confirmDialog('Effacer tout ton chemin ?', { yes: 'Effacer', danger: true })) savePath([]);
      }, { variant: 'danger' })));
  const traceBtn = h('button', {
    type: 'button', 'aria-pressed': 'false',
    onclick: () => {
      tracing = !tracing;
      traceBtn.setAttribute('aria-pressed', String(tracing));
      traceBtn.textContent = tracing ? 'Terminer le tracé' : 'Tracer mon chemin';
      traceTools.hidden = !tracing;
    },
  }, 'Tracer mon chemin');

  // Note de la voie
  const note = h('textarea', { id: 'route-note', rows: 3, placeholder: 'ex. pied haut avant la 5' });
  note.value = route.note ?? '';
  note.addEventListener('change', async () => {
    route = { ...route, note: note.value };
    await store.put('routes', route);
    toast('Note enregistrée');
  });

  // Essais
  const videoSlot = await import('./video-view.js').catch(() => null);
  const attemptItems = [];
  for (const a of attempts) {
    const best = a.success ? null : progressAt(route.path, photos, a.fallAt);
    const li = h('li', { class: 'tile', style: { marginBottom: '8px' } },
      h('strong', { style: { fontSize: '1rem' } }, `${dateFr(a.date)} — ${a.success ? 'Réussie' : 'Pas encore'}`),
      best ? h('div', {}, `Meilleur : ${best}`) : null,
      a.note ? h('div', { class: 'muted' }, a.note) : null);
    if (a.videoId && videoSlot) li.append(await videoSlot.render(store, a.videoId));
    attemptItems.push(li);
  }

  const suggestSlot = h('div', { id: 'suggest-slot' });

  root.append(
    header(`Voie ${route.colorName}`, { back: () => navigate('#/') }),
    h('div', { class: 'row', style: { alignItems: 'center', marginBottom: '12px' } },
      h('span', { class: 'tag large', style: { '--voie': color, '--sur-voie': textOn(route.color), flex: '0 0 auto' } }, route.grade ?? '?'),
      h('div', {},
        h('strong', {}, STATUS_LABEL[status]),
        h('div', { class: 'muted' }, `${route.type === 'bloc' ? 'Bloc' : 'Voie'}, ${attempts.length} essai${attempts.length > 1 ? 's' : ''}`))),
    button('Nouvel essai', () => navigate(`#/voie/${id}/essai`), { variant: 'primary big' }),
    h('h2', {}, 'Le mur'),
    wall,
    moveCount,
    h('div', { class: 'stack' }, traceBtn, traceTools),
    suggestSlot,
    h('h2', {}, 'Note'),
    h('label', { for: 'route-note', class: 'muted', style: { fontWeight: 400 } }, 'Ce que tu veux te rappeler sur cette voie'),
    note,
    h('h2', {}, 'Essais'),
    attempts.length ? h('ul', { class: 'route-list' }, attemptItems) : h('p', { class: 'muted' }, 'Aucun essai pour l\'instant.'),
    h('h2', {}, 'Voie'),
    h('div', { class: 'stack' },
      button(route.archived ? 'Remettre en cours' : 'Marquer démontée', async () => {
        route = { ...route, archived: !route.archived };
        await store.put('routes', route);
        navigate(`#/voie/${id}`);
      }),
      button('Supprimer la voie', async () => {
        if (!(await confirmDialog('Supprimer cette voie, ses photos, ses essais et ses vidéos ?', { yes: 'Supprimer', danger: true }))) return;
        await store.deleteRoute(id);
        toast('Voie supprimée');
        navigate('#/');
      }, { variant: 'danger' })),
  );
  await redraw();

  const panel = await import('./suggest-panel.js').catch(() => null);
  if (panel) {
    await panel.render(suggestSlot, {
      store, route, photos,
      showOverlay: (overlay) => redraw(overlay),
      clearOverlay: () => redraw(),
      usePath: async (path) => {
        if (route.path.length && !(await confirmDialog('Remplacer ton chemin par cette proposition ?', { yes: 'Remplacer' }))) return false;
        await savePath(path);
        toast('Chemin mis à jour');
        return true;
      },
    });
  }
}
