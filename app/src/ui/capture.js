// Nouvelle voie : type, photo(s), prises, reconnaissance, cotation.
import { h, button, header, toast, blobUrl, cssColor } from './components.js';
import { loadPhoto, drawHoldsOverlay } from '../media/image.js';
import { sampleColor, colorName } from '../core/colors.js';
import { detectHolds, holdAt, addManualHold, removeHold } from '../core/holds.js';
import { fingerprint, rankCandidates } from '../core/recognize.js';
import { normalizeGrade } from '../core/grades.js';
import { DEFAULT_WALL_HEIGHT_M } from '../core/suggest.js';

const plural = (n) => `${n} prise${n > 1 ? 's' : ''}`;

export async function render(root, { store, navigate }) {
  const settings = await store.getSettings();
  const gymId = settings.currentGymId;
  if (!gymId) { navigate('#/'); return; }
  const state = { type: null, color: null, photos: [] };
  const body = h('div', { class: 'stack' });
  root.append(header('Nouvelle voie', { back: () => navigate('#/') }), body);

  const show = (...nodes) => body.replaceChildren(...nodes);

  // 1. Type de voie
  const askType = () => show(
    h('p', {}, 'Tu grimpes quoi ?'),
    h('div', { class: 'row' },
      button('Bloc', () => { state.type = 'bloc'; askPhoto(); }, { variant: 'big' }),
      button('Voie', () => { state.type = 'voie'; askPhoto(); }, { variant: 'big' })),
  );

  // 2. Photo
  const askPhoto = () => {
    const n = state.photos.length + 1;
    const input = h('input', {
      id: 'photo-input', type: 'file', accept: 'image/*', capture: 'environment', hidden: true,
      onchange: async () => {
        const file = input.files?.[0];
        if (!file) return;
        status.textContent = 'Chargement de la photo…';
        try {
          const loaded = await loadPhoto(file);
          const photo = { id: crypto.randomUUID(), order: state.photos.length, ...loaded, holds: [] };
          photo.bitmap = await createImageBitmap(loaded.blob);
          state.photos.push(photo);
          editPhoto(photo);
        } catch (e) {
          console.error(e);
          status.textContent = "Impossible d'ouvrir cette photo. Essaie avec une autre.";
        }
      },
    });
    const status = h('p', { class: 'muted', role: 'status' });
    show(
      h('p', {}, n === 1
        ? (state.type === 'voie' ? 'Prends la voie en photo. Sur un grand mur, commence par le bas.' : 'Prends le bloc en photo, en entier.')
        : `Photo ${n} : prends la suite de la voie, plus haut.`),
      h('label', { for: 'photo-input', class: 'btn primary big', role: 'button', style: { textAlign: 'center', display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'var(--cobalt)', color: '#fff', borderColor: 'var(--cobalt)' } }, 'Prendre la photo'),
      input, status,
    );
  };

  // 3. Prises
  const editPhoto = async (photo) => {
    const canvas = h('canvas', { 'aria-label': `Photo ${photo.order + 1} de la voie` });
    const count = h('p', { role: 'status', class: 'count' });
    const hint = h('p', {});
    let mode = state.color ? 'correction' : 'couleur';
    if (state.color) photo.holds = detectHolds(photo.imageData, state.color);

    const redraw = async () => {
      await drawHoldsOverlay(canvas, photo, photo.holds, { stroke: state.color ? '#fff' : '#fff' });
      const label = `Photo ${photo.order + 1} : ${plural(photo.holds.length)}`;
      if (mode === 'couleur' && state.color && !photo.holds.length) {
        count.textContent = 'Aucune prise trouvée — touche une autre prise ou ajoute-les à la main';
      } else {
        count.textContent = mode === 'couleur' ? '' : label;
      }
      hint.textContent = mode === 'couleur'
        ? 'Touche une prise de ta voie : je repère toutes celles de la même couleur.'
        : 'Touche une prise entourée pour la retirer, ou ailleurs pour en ajouter une.';
      actions.hidden = mode === 'couleur' && !photo.holds.length && !manualBtn.dataset.on;
      manualBtn.hidden = !(mode === 'couleur' && state.color);
    };

    canvas.addEventListener('click', async (e) => {
      const rect = canvas.getBoundingClientRect();
      const fx = (e.clientX - rect.left) / rect.width;
      const fy = (e.clientY - rect.top) / rect.height;
      if (mode === 'couleur') {
        const px = fx * photo.width, py = fy * photo.height;
        const color = sampleColor(photo.imageData, px, py, Math.max(3, Math.round(photo.width / 200)));
        state.color = color;
        photo.holds = detectHolds(photo.imageData, color);
        if (photo.holds.length) mode = 'correction';
      } else {
        const hit = holdAt(photo.holds, fx, fy);
        photo.holds = hit ? removeHold(photo.holds, hit.id) : addManualHold(photo.holds, fx, fy);
      }
      await redraw();
    });

    const manualBtn = button('Ajouter les prises à la main', () => { mode = 'correction'; redraw(); }, { variant: 'quiet' });
    const actions = h('div', { class: 'stack' },
      button('Changer de couleur', () => {
        if (photo.order > 0) { toast('La couleur se choisit sur la première photo.'); return; }
        mode = 'couleur'; state.color = null; photo.holds = []; redraw();
      }, { variant: 'quiet' }),
      state.type === 'voie' ? button('Ajouter une photo plus haut', () => {
        if (!photo.holds.length) { toast('Repère au moins une prise sur cette photo.'); return; }
        askPhoto();
      }) : null,
      button('Continuer', () => {
        if (!state.photos.some((p) => p.holds.length)) { toast('Repère au moins une prise.'); return; }
        recognize();
      }, { variant: 'primary big' }));

    show(
      h('p', { class: 'muted' }, state.photos.length > 1 ? `Photo ${photo.order + 1}` : ''),
      hint,
      h('div', { class: 'wall' }, canvas),
      count, manualBtn, actions,
    );
    await redraw();
  };

  // 4. Reconnaissance
  const recognize = async () => {
    const first = state.photos[0];
    const probe = { gymId, type: state.type, color: state.color, fingerprint: fingerprint(first.holds) };
    const routes = await store.byIndex('routes', 'gymId', gymId);
    const candidates = rankCandidates(probe, routes);
    if (!candidates.length) { askGrade(); return; }
    const items = [];
    for (const { route } of candidates) {
      const photos = await store.byIndex('photos', 'routeId', route.id);
      const p0 = photos.sort((a, b) => a.order - b.order)[0];
      items.push(h('button', {
        type: 'button', class: 'route-card', style: { '--voie': cssColor(route.color), width: '100%', textAlign: 'left' },
        onclick: () => navigate(`#/voie/${route.id}/essai`),
      },
      p0 ? h('img', { src: blobUrl(p0.blob), alt: '' }) : h('span'),
      h('span', {}, h('strong', {}, `Voie ${route.colorName}`), h('br'), h('span', { class: 'meta' }, route.grade ?? 'sans cotation')),
      h('span', {})));
    }
    show(
      h('h2', {}, "C'est une de ces voies ?"),
      h('p', { class: 'muted' }, 'Elles se ressemblent. Choisis-la pour ajouter un essai.'),
      ...items,
      button("Non, c'est une nouvelle voie", askGrade, { variant: 'big' }),
    );
  };

  // 5. Cotation et enregistrement
  const askGrade = () => {
    const input = h('input', { id: 'grade', autocomplete: 'off', autocapitalize: 'off', placeholder: state.type === 'bloc' ? 'ex. 6A+' : 'ex. 6a+' });
    const error = h('p', { role: 'alert', style: { color: 'var(--danger)' } });
    let saving = false;
    const save = async (e) => {
      e?.preventDefault();
      if (saving) return;
      const raw = input.value.trim();
      const grade = raw ? normalizeGrade(state.type, raw) : null;
      if (raw && !grade) {
        error.textContent = `Cotation non reconnue (ex. ${state.type === 'bloc' ? '6A+ en bloc' : '6a+ en voie'}).`;
        return;
      }
      const route = {
        id: crypto.randomUUID(), gymId, type: state.type, color: state.color, colorName: colorName(state.color),
        grade, archived: false, createdAt: new Date().toISOString(), path: [], note: '',
        wallHeightM: DEFAULT_WALL_HEIGHT_M[state.type], fingerprint: fingerprint(state.photos[0].holds),
      };
      const photos = state.photos.map((p) => ({
        id: p.id, routeId: route.id, order: p.order, width: p.width, height: p.height, holds: p.holds, blob: p.blob,
      }));
      saving = true;
      try {
        await store.saveRouteBundle({ route, photos });
      } catch (err) {
        saving = false;
        error.textContent = err.code === 'plein'
          ? "Le stockage du téléphone est plein : libère de la place puis réessaie."
          : "La voie n'a pas pu être enregistrée. Réessaie.";
        return;
      }
      navigate(`#/voie/${route.id}`);
    };
    show(h('form', { class: 'stack', onsubmit: save },
      h('label', { for: 'grade' }, 'Cotation (facultatif)'),
      input, error,
      button('Enregistrer la voie', null, { variant: 'primary big', type: 'submit' })));
  };

  askType();
}
