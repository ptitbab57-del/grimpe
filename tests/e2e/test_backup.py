"""Sauvegarder / Restaurer."""
from conftest import add_gym, create_route

NO_SHARE = "delete Navigator.prototype.share; delete Navigator.prototype.canShare;"


def counts(page):
    return page.evaluate("""async () => { const s = window.grimpe.store; const n = async (k) => (await s.all(k)).length;
      return { routes: await n('routes'), photos: await n('photos'), attempts: await n('attempts'), videos: await n('videos') }; }""")


def setup_route_with_video(app, fixtures, video_file):
    app.add_init_script(NO_SHARE)
    app.reload()
    app.wait_for_function("window.grimpe && window.grimpe.ready")
    add_gym(app)
    create_route(app, fixtures)
    app.get_by_role("button", name="Nouvel essai").click()
    app.get_by_role("button", name="Oui", exact=True).click()
    app.get_by_label("Joindre une vidéo").set_input_files(str(video_file))
    app.get_by_text("Vidéo prête").wait_for(timeout=20000)
    app.get_by_role("button", name="Enregistrer l'essai").click()
    app.locator("video").first.wait_for()


def save_backup(app, tmp_path, choice):
    app.get_by_role("link", name="Réglages").click()
    app.get_by_role("button", name="Sauvegarder").click()
    app.get_by_role("dialog").get_by_role("button", name=choice).click()
    with app.expect_download() as dl:
        app.get_by_role("dialog").get_by_role("button", name="Partager la sauvegarde").click()
    download = dl.value
    assert download.suggested_filename.startswith("grimpe-") and download.suggested_filename.endswith(".grimpe")
    path = tmp_path / download.suggested_filename
    download.save_as(path)
    return path


def wipe(app):
    app.evaluate("async () => window.grimpe.store.replaceAll({ data: {}, blobs: new Map() })")


def restore(app, path):
    app.get_by_role("link", name="Réglages").click()
    app.get_by_label("Restaurer").set_input_files(str(path))


def test_aller_retour_avec_videos(app, fixtures, video_file, tmp_path):
    setup_route_with_video(app, fixtures, video_file)
    before = counts(app)
    path = save_backup(app, tmp_path, "Avec vidéos")
    wipe(app)
    assert counts(app)["routes"] == 0
    restore(app, path)
    app.get_by_role("dialog").get_by_role("button", name="Remplacer").click()
    app.get_by_text("Sauvegarde restaurée").wait_for()
    assert counts(app) == before == {"routes": 1, "photos": 1, "attempts": 1, "videos": 1}
    app.get_by_role("tab", name="Réussies").click()
    app.locator(".route-card").first.click()
    app.locator("video").first.wait_for()
    assert app.errors == []


def test_sans_videos(app, fixtures, video_file, tmp_path):
    setup_route_with_video(app, fixtures, video_file)
    path = save_backup(app, tmp_path, "Sans vidéos")
    wipe(app)
    restore(app, path)
    app.get_by_role("dialog").get_by_role("button", name="Remplacer").click()
    app.get_by_text("Sauvegarde restaurée").wait_for()
    assert counts(app) == {"routes": 1, "photos": 1, "attempts": 1, "videos": 0}
    app.get_by_role("tab", name="Réussies").click()
    app.locator(".route-card").first.click()
    app.get_by_text("Vidéo non sauvegardée").wait_for()
    assert app.errors == []


def test_fichier_corrompu_ne_touche_a_rien(app, fixtures, video_file, tmp_path):
    """Review Focus 4 : restaurer un fichier coupé en deux."""
    setup_route_with_video(app, fixtures, video_file)
    path = save_backup(app, tmp_path, "Sans vidéos")
    bad = tmp_path / "coupe.grimpe"
    data = path.read_bytes()
    bad.write_bytes(data[: len(data) // 2])
    before = counts(app)
    restore(app, bad)
    app.get_by_text("Ce fichier n'est pas une sauvegarde Grimpe valide").wait_for()
    assert counts(app) == before
    assert app.get_by_role("dialog").count() == 0


SHARE_OK = """navigator.canShare = () => true;
navigator.share = async ({ files }) => { window.__shared = files[0].name + ':' + files[0].size; };"""
SHARE_KO = """navigator.canShare = () => true;
navigator.share = async () => { throw new DOMException('trop tard', 'NotAllowedError'); };"""


def make_route(app, fixtures, init):
    app.add_init_script(init)
    app.reload()
    app.wait_for_function("window.grimpe && window.grimpe.ready")
    add_gym(app)
    create_route(app, fixtures)
    app.get_by_role("link", name="Réglages").click()
    app.get_by_role("button", name="Sauvegarder").click()
    app.get_by_role("dialog").get_by_role("button", name="Avec vidéos").click()
    app.get_by_role("dialog").get_by_role("button", name="Partager la sauvegarde").click()


def test_partage_reussi(app, fixtures):
    make_route(app, fixtures, SHARE_OK)
    app.get_by_text("Sauvegarde partagée").wait_for()
    assert app.evaluate("window.__shared").startswith("grimpe-")


def test_partage_refuse_ne_dit_pas_que_c_est_pret(app, fixtures):
    make_route(app, fixtures, SHARE_KO)
    app.get_by_text("Le partage n'a pas abouti").wait_for()
    assert app.get_by_text("Sauvegarde partagée").count() == 0
    assert app.get_by_text("Sauvegarde prête").count() == 0


def test_restaurer_sans_videos_previent_que_les_videos_seront_effacees(app, fixtures, video_file, tmp_path):
    setup_route_with_video(app, fixtures, video_file)
    path = save_backup(app, tmp_path, "Sans vidéos")
    restore(app, path)
    dlg = app.get_by_role("dialog")
    dlg.get_by_text("ne contient pas les vidéos").wait_for()
    dlg.get_by_role("button", name="Annuler").click()
    assert counts(app)["videos"] == 1
