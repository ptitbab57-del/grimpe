// Démarrage et routeur par hash.
import { openStore } from './db/store.js';
import { toast } from './ui/components.js';

const ROUTES = [
  [/^#?\/?$/, 'home', () => import('./ui/home.js')],
  [/^#\/nouvelle$/, 'home', () => import('./ui/capture.js')],
  [/^#\/voie\/([^/]+)$/, 'home', () => import('./ui/route.js')],
  [/^#\/voie\/([^/]+)\/essai$/, 'home', () => import('./ui/attempt.js')],
  [/^#\/stats$/, 'stats', () => import('./ui/stats.js')],
  [/^#\/reglages$/, 'settings', () => import('./ui/settings.js')],
];

const state = { store: null, ready: false, navigate, render };
window.grimpe = state;

function navigate(hash) {
  if (location.hash === hash) render();
  else location.hash = hash;
}

let renderId = 0;
async function render() {
  const id = ++renderId;
  const hash = location.hash || '#/';
  const match = ROUTES.map(([re, nav, load]) => [hash.match(re), nav, load]).find(([m]) => m);
  const [m, nav, load] = match ?? [[], 'home', ROUTES[0][2]];
  for (const a of document.querySelectorAll('#nav a')) {
    if (a.dataset.nav === nav) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  }
  const root = document.getElementById('app');
  try {
    const screen = await load();
    if (id !== renderId) return;
    const fresh = document.createElement('div');
    await screen.render(fresh, { store: state.store, params: m.slice(1), navigate });
    if (id !== renderId) return;
    root.replaceChildren(...fresh.childNodes);
    window.scrollTo(0, 0);
  } catch (e) {
    console.error(e);
    toast("Quelque chose s'est mal passé. Réessaie.");
  }
}

async function start() {
  state.store = await openStore();
  state.store.requestPersistence();
  window.addEventListener('hashchange', render);
  await render();
  state.ready = true;
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
}

start();
