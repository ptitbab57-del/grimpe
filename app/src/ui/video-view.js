// Lecture d'une vidéo d'essai.
import { h, blobUrl } from './components.js';

export async function render(store, videoId) {
  const v = await store.get('videos', videoId);
  if (!v) return h('p', { class: 'muted' }, 'Vidéo non sauvegardée.');
  return h('video', { src: blobUrl(v.blob), controls: true, playsinline: true, preload: 'metadata', style: { width: '100%', marginTop: '8px', borderRadius: '6px' } });
}
