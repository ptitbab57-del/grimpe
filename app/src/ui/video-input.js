// « Joindre une vidéo » sur l'écran d'un nouvel essai.
import { h, button } from './components.js';
import { prepareVideo, VideoError } from '../media/video.js';

const MESSAGES = {
  trop_longue: 'Vidéo trop longue — coupe-la à environ 1 minute dans Photos, puis réessaie.',
  trop_lourde: 'Vidéo trop lourde pour être gardée. Coupe-la ou filme en qualité plus basse.',
  illisible: "Cette vidéo n'a pas pu être lue.",
};

export async function render(slot, { onVideo, onBusy = () => {} }) {
  const input = h('input', { id: 'video-input', type: 'file', accept: 'video/*', hidden: true });
  const status = h('p', { role: 'status', class: 'muted' });
  const bar = h('div', {});
  const progress = h('div', { class: 'progress', hidden: true }, bar);
  const remove = button('Retirer la vidéo', () => {
    onVideo(null);
    status.textContent = '';
    remove.hidden = true;
    input.value = '';
  }, { variant: 'quiet', hidden: true });

  input.addEventListener('change', async () => {
    const file = input.files?.[0];
    if (!file) return;
    onVideo(null);
    remove.hidden = true;
    progress.hidden = false;
    bar.style.width = '0%';
    status.textContent = 'Compression…';
    onBusy(true);
    try {
      const v = await prepareVideo(file, (p) => { bar.style.width = `${Math.round(p * 100)}%`; });
      onVideo({ id: crypto.randomUUID(), ...v });
      status.textContent = `Vidéo prête (${Math.round(v.durationSec)} s).`;
      remove.hidden = false;
    } catch (e) {
      status.textContent = e instanceof VideoError ? MESSAGES[e.code] : MESSAGES.illisible;
      input.value = '';
    } finally {
      progress.hidden = true;
      onBusy(false);
    }
  });

  slot.append(
    h('label', { for: 'video-input', class: 'btn', role: 'button', style: { display: 'flex', alignItems: 'center', justifyContent: 'center', marginTop: '16px' } }, 'Joindre une vidéo'),
    input, progress, status, remove,
  );
}
