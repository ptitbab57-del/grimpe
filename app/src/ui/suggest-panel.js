// « Propose-moi un chemin » : calcul local (hors ligne) et conseils de l'IA (Gemini).
import { h, button, dialog } from './components.js';
import { suggestPath } from '../core/suggest.js';
import { askGemini } from '../core/gemini.js';
import { annotatedJpegBase64 } from '../media/image.js';
import { pathNumbers } from './route.js';

const LIMB_TEXT = { MG: 'main gauche', MD: 'main droite', P: 'pied' };
const FAILURES = {
  hors_ligne: "Pas de réseau : les conseils de l'IA ont besoin d'internet. Voici le calcul de l'appli.",
  quota: "Limite gratuite atteinte pour aujourd'hui. Voici le calcul de l'appli en attendant.",
  cle_invalide: 'Clé Gemini invalide — vérifie-la dans les Réglages. Voici le calcul de l\'appli.',
};
const CONSENT = "Ta photo sera envoyée à Google (Gemini). Dans l'offre gratuite, Google peut l'utiliser pour améliorer ses produits. Continuer ?";

function overlayFor(moves, hardMoves = []) {
  const hard = new Map();
  for (const i of hardMoves) {
    const m = moves[i];
    if (!hard.has(m.photoId)) hard.set(m.photoId, new Set());
    hard.get(m.photoId).add(m.holdId);
  }
  return { numbers: pathNumbers(moves), hard };
}

export async function render(slot, { store, route, photos, showOverlay, clearOverlay, usePath }) {
  const panel = h('section', { class: 'stack', hidden: true, 'aria-label': 'Propositions de chemin' });
  const notice = h('p', { role: 'alert', style: { color: 'var(--danger)' } });
  const content = h('div', { class: 'stack' });
  let tab = 'local';

  const tabs = h('div', { role: 'tablist', 'aria-label': 'Type de proposition' },
    h('button', { type: 'button', role: 'tab', 'data-tab': 'local', onclick: () => select('local') }, "Calcul de l'appli"),
    h('button', { type: 'button', role: 'tab', 'data-tab': 'ia', onclick: () => select('ia') }, "Conseils de l'IA"));

  const useButton = (moves) => button('Utiliser comme mon chemin', async () => {
    if (await usePath(moves)) close();
  }, { variant: 'primary big' });

  const showLocal = async () => {
    const s = await store.getSettings();
    const res = suggestPath(photos, { heightCm: s.heightCm, armSpanCm: s.armSpanCm }, route.wallHeightM);
    if (!res.moves.length) {
      content.replaceChildren(h('p', {}, 'Aucune prise repérée sur cette voie : impossible de proposer un chemin.'));
      return;
    }
    await showOverlay(overlayFor(res.moves, res.hardMoves));
    content.replaceChildren(
      h('p', {}, `Proposition en ${res.moves.length} mouvements, en pointillés sur la photo. Calculée avec ta taille et ton envergure.`),
      h('p', { class: 'muted' }, 'Les pieds ne sont pas proposés — à toi de les placer.'),
      res.hardMoves.length
        ? h('p', {}, h('strong', {}, 'Passage clé probable : '), res.hardMoves.map((i) => `mouvement ${i + 1}`).join(', '), ' (entouré en rouge).')
        : null,
      useButton(res.moves),
    );
  };

  const askIa = async () => {
    let s = await store.getSettings();
    if (!s.geminiConsent) {
      const ok = await dialog(CONSENT, [['Annuler', false, ''], ['Continuer', true, 'primary']]);
      if (!ok) return;
      s = await store.setSettings({ geminiConsent: true });
    }
    content.replaceChildren(h('p', { role: 'status' }, "L'IA réfléchit…"));
    const { base64, numbering } = await annotatedJpegBase64(photos);
    const res = await askGemini({
      apiKey: s.geminiKey, model: s.geminiModel, jpegBase64: base64, holdCount: numbering.length,
      route: { type: route.type, grade: route.grade }, climber: { heightCm: s.heightCm, armSpanCm: s.armSpanCm },
    });
    if (!res.ok) {
      notice.textContent = FAILURES[res.reason] ?? "L'IA n'est pas disponible. Voici le calcul de l'appli.";
      await select('local');
      return;
    }
    const { etapes, passageCle, conseils } = res.suggestion;
    const moves = etapes.map((e) => ({ ...numbering[e.prise - 1], limb: e.membre }));
    if (moves.length) await showOverlay(overlayFor(moves));
    content.replaceChildren(
      passageCle ? h('p', {}, h('strong', {}, 'Passage clé : '), passageCle) : null,
      etapes.length ? h('ol', {}, etapes.map((e) => h('li', {}, `Prise ${e.prise}, ${LIMB_TEXT[e.membre]}${e.conseil ? ` : ${e.conseil}` : ''}`))) : null,
      conseils.length ? h('ul', {}, conseils.map((c) => h('li', {}, c))) : null,
      h('p', { class: 'muted' }, "Conseils de l'IA : à essayer, pas à suivre les yeux fermés."),
      moves.length ? useButton(moves) : null,
      button("Demander à l'IA", askIa),
    );
  };

  const showIa = async () => {
    await clearOverlay();
    const s = await store.getSettings();
    if (!s.geminiKey) {
      content.replaceChildren(
        h('p', {}, "Pour les conseils de l'IA, il te faut une clé Gemini gratuite : crée-la sur Google AI Studio avec ton compte Google, puis colle-la dans les ",
          h('a', { href: '#/reglages' }, 'Réglages'), '.'),
      );
      return;
    }
    content.replaceChildren(
      h('p', {}, "L'IA regarde la photo et propose un enchaînement avec des conseils de technique. Il faut du réseau."),
      button("Demander à l'IA", askIa, { variant: 'primary big' }),
    );
  };

  async function select(next) {
    tab = next;
    for (const t of tabs.children) t.setAttribute('aria-selected', String(t.dataset.tab === tab));
    if (tab === 'local') await showLocal();
    else { notice.textContent = ''; await showIa(); }
  }

  const close = async () => {
    panel.hidden = true;
    openBtn.hidden = false;
    notice.textContent = '';
    await clearOverlay();
  };

  const openBtn = button('Propose-moi un chemin', async () => {
    panel.hidden = false;
    openBtn.hidden = true;
    await select('local');
  });

  panel.append(h('h2', {}, 'Propositions de chemin'), notice, tabs, content, button('Fermer les propositions', close, { variant: 'quiet' }));
  slot.append(openBtn, panel);
}
