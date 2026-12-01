// Réglages : grimpeur, IA, salles, sauvegarde.
import { h, button, toast } from './components.js';

const field = (id, label, input) => [h('label', { for: id }, label), Object.assign(input, { id })];

export async function render(root, { store, navigate }) {
  const s = await store.getSettings();
  const height = h('input', { type: 'number', inputmode: 'numeric', min: '100', max: '230', value: String(s.heightCm) });
  const span = h('input', { type: 'number', inputmode: 'numeric', min: '100', max: '250', value: String(s.armSpanCm) });
  const key = h('input', { type: 'password', autocomplete: 'off', value: s.geminiKey });
  const model = h('input', { autocomplete: 'off', value: s.geminiModel });

  const save = async (e) => {
    e.preventDefault();
    const num = (el, fallback) => {
      const n = Math.round(Number(el.value));
      return Number.isFinite(n) && n >= 100 && n <= 250 ? n : fallback;
    };
    await store.setSettings({
      heightCm: num(height, s.heightCm),
      armSpanCm: num(span, s.armSpanCm),
      geminiKey: key.value.trim(),
      geminiModel: model.value.trim() || s.geminiModel,
    });
    toast('Réglages enregistrés');
  };

  root.append(h('h1', {}, 'Réglages'));
  root.append(h('form', { onsubmit: save },
    h('h2', {}, 'Toi'),
    h('p', { class: 'muted' }, 'Ta taille et ton envergure servent à proposer des chemins à ta portée.'),
    ...field('height', 'Taille (cm)', height),
    ...field('span', 'Envergure (cm)', span),
    h('h2', {}, "Conseils de l'IA"),
    h('p', { class: 'muted' },
      'Pour les conseils de Gemini, crée une clé gratuite avec ton compte Google sur ',
      h('a', { href: 'https://aistudio.google.com/apikey', target: '_blank', rel: 'noopener' }, 'Google AI Studio'),
      ', puis colle-la ici.'),
    ...field('gemini-key', 'Clé Gemini', key),
    ...field('gemini-model', 'Modèle Gemini', model),
    h('div', { style: { marginTop: '16px' } }, button('Enregistrer les réglages', null, { variant: 'primary big', type: 'submit' }))));

  const gyms = await store.all('gyms');
  if (gyms.length) {
    root.append(h('h2', {}, 'Mes salles'));
    for (const g of gyms) {
      const input = h('input', { value: g.name, 'aria-label': `Nom de la salle ${g.name}` });
      root.append(h('div', { class: 'row', style: { marginBottom: '8px' } }, input,
        button('Renommer', async () => {
          const name = input.value.trim();
          if (!name) return;
          await store.put('gyms', { ...g, name });
          toast('Salle renommée');
        }, { style: { flex: '0 0 auto' } })));
    }
  }

  root.append(h('h2', {}, 'Sauvegarde'),
    h('p', { class: 'muted' }, 'Tes voies ne sont que sur ce téléphone. Sauvegarde-les régulièrement dans iCloud Drive.'),
    h('div', { id: 'backup', class: 'stack' }));
  const backup = await import('./backup-panel.js').catch(() => null);
  if (backup) await backup.render(root.querySelector('#backup'), { store, navigate });
}
