"""Coquille de l'appli : accueil, réglages, hors ligne, chargement des photos."""
from conftest import add_gym


def test_accueil_vide_invite_a_ajouter_une_salle(app):
    assert app.get_by_label("Nom de ta salle").is_visible()
    assert app.get_by_role("button", name="Nouvelle voie").count() == 0
    assert app.errors == []


def test_ajouter_une_salle_la_selectionne(app):
    add_gym(app, "Arkose Montreuil")
    assert app.get_by_role("tab", name="En cours").is_visible()
    assert app.get_by_role("tab", name="Réussies").is_visible()
    assert app.get_by_role("tab", name="Démontées").is_visible()
    app.reload()
    app.wait_for_function("window.grimpe && window.grimpe.ready")
    assert app.get_by_label("Salle", exact=True).input_value() != ""
    assert "Arkose Montreuil" in app.get_by_label("Salle", exact=True).inner_text()


def test_reglages_enregistres_et_relus(app, server):
    app.get_by_role("link", name="Réglages").click()
    app.get_by_label("Taille (cm)").fill("182")
    app.get_by_label("Envergure (cm)").fill("186")
    app.get_by_label("Clé Gemini").fill("CLE-TEST")
    app.get_by_role("button", name="Enregistrer les réglages").click()
    app.get_by_text("Réglages enregistrés").wait_for()
    app.reload()
    app.wait_for_function("window.grimpe && window.grimpe.ready")
    app.get_by_label("Taille (cm)").wait_for()
    assert app.get_by_label("Taille (cm)").input_value() == "182"
    assert app.get_by_label("Envergure (cm)").input_value() == "186"
    assert app.get_by_label("Clé Gemini").input_value() == "CLE-TEST"


def test_fonctionne_hors_ligne(app, context):
    app.evaluate("async () => { await navigator.serviceWorker.ready; }")
    context.set_offline(True)
    app.reload()
    app.wait_for_function("window.grimpe && window.grimpe.ready")
    assert app.get_by_label("Nom de ta salle").is_visible()


def test_load_photo_reduit_et_redresse(app, server, fixtures):
    """Review Focus 1 : photo iPhone énorme avec orientation EXIF."""
    res = app.evaluate("""async (url) => {
      const { loadPhoto } = await import('/app/src/media/image.js');
      const blob = await (await fetch(url)).blob();
      const file = new File([blob], 'big.jpg', { type: 'image/jpeg' });
      const r = await loadPhoto(file);
      return { w: r.width, h: r.height, iw: r.imageData.width, ih: r.imageData.height, type: r.blob.type };
    }""", f"{server}/tests/fixtures/out/big-rotated.jpg")
    assert res["w"] <= 1600 and res["h"] <= 1600
    assert res["h"] > res["w"]
    assert (res["iw"], res["ih"]) == (res["w"], res["h"])
    assert res["type"] == "image/jpeg"
