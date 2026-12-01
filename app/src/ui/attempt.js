// Nouvel essai sur une voie.
import { h, button, header } from './components.js';
import { drawHoldsOverlay } from '../media/image.js';
import { pathNumbers } from './route.js';

export async function render(root, { store, params, navigate }) {
  const [id] = params;
  const route = await store.get('routes', id);
  if (!route) { navigate('#/'); return; }
  const photos = (await store.byIndex('photos', 'routeId', id)).sort((a, b) => a.order - b.order);
  for (const p of photos) p.bitmap = await createImageBitmap(p.blob);

  const state = { success: null, fallAt: null, video: null };
  const error = h('p', { role: 'alert', style: { color: 'var(--danger)' } });
  const numbers = pathNumbers(route.path);
  const canvases = new Map();

  const redraw = async () => {
    for (const p of photos) {
      await drawHoldsOverlay(canvases.get(p.id), p, p.holds, {
        numbers: numbers.get(p.id),
        fall: state.fallAt?.photoId === p.id ? state.fallAt : null,
      });
    }
  };

  const fallBox = h('div', { class: 'stack', hidden: true },
    h('p', {}, "Touche l'endroit où tu es tombé (facultatif)."));
  for (const p of [...photos].reverse()) {
    const c = h('canvas', { 'aria-label': `Photo ${p.order + 1} de la voie` });
    c.addEventListener('click', async (e) => {
      const r = c.getBoundingClientRect();
      state.fallAt = { photoId: p.id, x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height };
      await redraw();
    });
    canvases.set(p.id, c);
    fallBox.append(h('div', { class: 'wall' }, c));
  }

  const choice = (value, label) => h('button', {
    type: 'button', class: 'big', 'aria-pressed': 'false',
    onclick: (e) => {
      state.success = value;
      for (const b of e.currentTarget.parentElement.children) b.setAttribute('aria-pressed', String(b === e.currentTarget));
      fallBox.hidden = value;
      if (value) state.fallAt = null;
      error.textContent = '';
    },
  }, label);

  const note = h('textarea', { id: 'attempt-note', rows: 2 });
  const videoSlot = h('div', { id: 'video-slot' });

  let busy = false;
  let saving = false;
  const save = async () => {
    if (saving) return;
    if (busy) { error.textContent = 'Attends la fin de la compression de la vidéo.'; return; }
    if (state.success === null) { error.textContent = 'Dis si tu as réussi la voie.'; return; }
    const attempt = {
      id: crypto.randomUUID(), routeId: id, date: new Date().toISOString(), success: state.success,
      fallAt: state.success ? null : state.fallAt, note: note.value.trim(), videoId: state.video?.id ?? null,
    };
    saving = true;
    try {
      await store.saveAttempt({ attempt, video: state.video });
    } catch (e) {
      saving = false;
      error.textContent = e.code === 'plein'
        ? "Le stockage du téléphone est plein : l'essai n'a pas été enregistré. Libère de la place ou retire la vidéo."
        : "L'essai n'a pas pu être enregistré. Réessaie.";
      return;
    }
    navigate(`#/voie/${id}`);
  };

  root.append(
    header('Nouvel essai', { back: () => navigate(`#/voie/${id}`) }),
    h('p', { class: 'muted' }, `Voie ${route.colorName}${route.grade ? `, ${route.grade}` : ''}`),
    h('h2', {}, 'Réussie ?'),
    h('div', { class: 'row' }, choice(true, 'Oui'), choice(false, 'Non')),
    fallBox,
    h('label', { for: 'attempt-note' }, "Note de l'essai"),
    note,
    videoSlot,
    error,
    h('div', { style: { marginTop: '16px' } }, button("Enregistrer l'essai", save, { variant: 'primary big' })),
  );
  await redraw();

  const video = await import('./video-input.js').catch(() => null);
  if (video) {
    await video.render(videoSlot, {
      onVideo: (v) => { state.video = v; },
      onBusy: (b) => { busy = b; if (!b && error.textContent.startsWith('Attends')) error.textContent = ''; },
    });
  }
}
