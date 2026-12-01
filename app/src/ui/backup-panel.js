// Sauvegarder / Restaurer : un fichier .grimpe à garder dans iCloud Drive.
import { h, button, dialog, confirmDialog, toast } from './components.js';
import { packBackupBlob, unpackBackupFile } from '../core/backup.js';

const pad = (n) => String(n).padStart(2, '0');
const fileName = (d = new Date()) => `grimpe-${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}.grimpe`;
const mo = (bytes) => `${Math.max(1, Math.round(bytes / 1e6))} Mo`;

// Partage (iPhone : « Enregistrer dans Fichiers ») ou, à défaut, téléchargement.
// Appelé directement depuis un toucher, pour que Safari autorise le partage.
// Renvoie 'partagee' | 'telechargee' | 'annulee' | 'echec'.
async function deliver(file) {
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: 'Sauvegarde Grimpe' });
      return 'partagee';
    } catch (e) {
      return e.name === 'AbortError' ? 'annulee' : 'echec';
    }
  }
  const a = h('a', { href: URL.createObjectURL(file), download: file.name, hidden: true });
  document.body.append(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 60000);
  return 'telechargee';
}

export async function render(slot, { store, navigate }) {
  const error = h('p', { role: 'alert', style: { color: 'var(--danger)' } });

  const save = async () => {
    const choice = await dialog(
      h('div', {}, h('p', {}, 'Que veux-tu sauvegarder ?'),
        h('p', { class: 'muted' }, 'Sans les vidéos, le fichier est beaucoup plus léger.')),
      [['Annuler', null, 'quiet'], ['Sans vidéos', 'sans', ''], ['Avec vidéos', 'avec', 'primary']]);
    if (!choice) return;
    error.textContent = '';
    let file;
    try {
      const { data, blobs } = await store.exportAll({ withVideos: choice === 'avec' });
      file = new File([packBackupBlob(data, blobs)], fileName(), { type: 'application/octet-stream' });
    } catch (e) {
      console.error(e);
      error.textContent = "La sauvegarde n'a pas pu être créée. Réessaie.";
      return;
    }
    // Deuxième toucher : le partage doit partir directement d'un geste.
    let outcome = null;
    await dialog(
      h('div', {}, h('p', {}, `Ta sauvegarde est prête (${mo(file.size)}).`),
        h('p', { class: 'muted' }, 'Choisis « Enregistrer dans Fichiers », puis iCloud Drive.')),
      [['Annuler', null, 'quiet'], ['Partager la sauvegarde', 'go', 'primary']],
    ).then(async (v) => { if (v) outcome = await deliver(file); });
    if (outcome === 'partagee') toast('Sauvegarde partagée');
    else if (outcome === 'telechargee') toast('Sauvegarde téléchargée');
    else if (outcome === 'echec') error.textContent = "Le partage n'a pas abouti : aucune sauvegarde n'a été enregistrée. Réessaie.";
  };

  const input = h('input', { id: 'restore-input', type: 'file', accept: '.grimpe,application/octet-stream', hidden: true });
  input.addEventListener('change', async () => {
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    error.textContent = '';
    let backup;
    try {
      backup = await unpackBackupFile(file);
    } catch {
      error.textContent = "Ce fichier n'est pas une sauvegarde Grimpe valide.";
      return;
    }
    const videosHere = (await store.all('videos')).length;
    const videosInBackup = (backup.data?.videos ?? []).length;
    const message = videosHere && !videosInBackup
      ? `Cette sauvegarde ne contient pas les vidéos : ${videosHere > 1 ? `tes ${videosHere} vidéos actuelles seront effacées` : 'ta vidéo actuelle sera effacée'}. Remplacer toutes les données actuelles ?`
      : 'Remplacer toutes les données actuelles par cette sauvegarde ?';
    const ok = await confirmDialog(message, { yes: 'Remplacer', danger: true });
    if (!ok) return;
    try {
      await store.replaceAll(backup);
    } catch (e) {
      error.textContent = e.code === 'plein'
        ? 'Pas assez de place sur le téléphone pour restaurer. Tes données actuelles sont intactes.'
        : "La restauration a échoué. Tes données actuelles sont intactes.";
      return;
    }
    toast('Sauvegarde restaurée');
    navigate('#/');
  });

  slot.append(
    button('Sauvegarder', save, { variant: 'big' }),
    h('label', { for: 'restore-input', class: 'btn big', role: 'button', style: { display: 'flex', alignItems: 'center', justifyContent: 'center' } }, 'Restaurer'),
    input, error,
  );
}
