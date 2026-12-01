// Accueil : salle courante, voies par statut.
import { h, button, blobUrl, cssColor, textOn } from './components.js';
import { routeStatus } from '../core/stats.js';

const TABS = [['en_cours', 'En cours'], ['reussie', 'Réussies'], ['demontee', 'Démontées']];
let currentTab = 'en_cours';

function gymForm(store, rerender, { first }) {
  const input = h('input', { id: 'gym-name', autocomplete: 'off', placeholder: 'ex. Arkose Montreuil' });
  const add = async () => {
    const name = input.value.trim();
    if (!name) { input.focus(); return; }
    const gym = { id: crypto.randomUUID(), name };
    await store.put('gyms', gym);
    await store.setSettings({ currentGymId: gym.id });
    rerender();
  };
  return h('form', { class: first ? 'empty stack' : 'stack', onsubmit: (e) => { e.preventDefault(); add(); } },
    first ? h('p', {}, 'Commence par ta salle : tes voies y seront rangées.') : null,
    h('label', { for: 'gym-name' }, 'Nom de ta salle'),
    input,
    button('Ajouter la salle', null, { variant: 'primary', type: 'submit' }));
}

function routeCard(route, photo, attempts) {
  const color = cssColor(route.color);
  const n = attempts.length;
  return h('li', {},
    h('a', { class: 'route-card', href: `#/voie/${route.id}`, style: { '--voie': color } },
      photo ? h('img', { src: blobUrl(photo.blob), alt: '' }) : h('img', { alt: '' }),
      h('div', {},
        h('strong', {}, `Voie ${route.colorName}`),
        h('div', { class: 'meta' }, `${route.type === 'bloc' ? 'Bloc' : 'Voie'}, ${n} essai${n > 1 ? 's' : ''}`)),
      h('span', { class: 'tag', style: { '--voie': color, '--sur-voie': textOn(route.color) } }, route.grade ?? '?')));
}

export async function render(root, { store, navigate }) {
  const rerender = () => navigate('#/');
  const [gyms, settings] = await Promise.all([store.all('gyms'), store.getSettings()]);
  root.append(h('h1', {}, 'Mes voies'));
  if (!gyms.length) {
    root.append(gymForm(store, rerender, { first: true }));
    return;
  }
  const gymId = gyms.some((g) => g.id === settings.currentGymId) ? settings.currentGymId : gyms[0].id;
  const select = h('select', {
    id: 'gym-select',
    onchange: async (e) => {
      if (e.target.value === '__new') { addBox.hidden = false; addBox.querySelector('input').focus(); return; }
      await store.setSettings({ currentGymId: e.target.value });
      rerender();
    },
  }, gyms.map((g) => h('option', { value: g.id, selected: g.id === gymId }, g.name)),
  h('option', { value: '__new' }, 'Nouvelle salle…'));
  const addBox = gymForm(store, rerender, { first: false });
  addBox.hidden = true;
  root.append(h('label', { for: 'gym-select' }, 'Salle'), select, addBox);

  root.append(button('Nouvelle voie', () => navigate('#/nouvelle'), { variant: 'primary big', style: { marginTop: '16px' } }));

  const routes = await store.byIndex('routes', 'gymId', gymId);
  const attempts = await store.all('attempts');
  const byStatus = new Map(TABS.map(([k]) => [k, []]));
  for (const r of routes) byStatus.get(routeStatus(r, attempts)).push(r);

  const list = h('ul', { class: 'route-list' });
  const fill = async () => {
    list.replaceChildren();
    const items = byStatus.get(currentTab).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    if (!items.length) {
      list.append(h('li', { class: 'empty muted' }, {
        en_cours: 'Aucune voie en cours. Prends une voie en photo pour la suivre.',
        reussie: 'Pas encore de voie réussie ici.',
        demontee: 'Aucune voie démontée.',
      }[currentTab]));
      return;
    }
    for (const r of items) {
      const photos = await store.byIndex('photos', 'routeId', r.id);
      const first = photos.sort((a, b) => a.order - b.order)[0];
      list.append(routeCard(r, first, attempts.filter((a) => a.routeId === r.id)));
    }
  };
  const tabs = h('div', { role: 'tablist', 'aria-label': 'Statut des voies' },
    TABS.map(([key, label]) => h('button', {
      type: 'button', role: 'tab', 'aria-selected': String(key === currentTab),
      onclick: async (e) => {
        currentTab = key;
        for (const t of tabs.children) t.setAttribute('aria-selected', String(t === e.currentTarget));
        await fill();
      },
    }, `${label} (${byStatus.get(key).length})`)));
  root.append(tabs, list);
  await fill();
}
