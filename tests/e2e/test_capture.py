"""Nouvelle voie : photo, prises, reconnaissance."""
from conftest import add_gym, capture_route, route_count, tap_fraction


def save_new(page, grade="6A"):
    page.get_by_role("button", name="Continuer").click()
    page.get_by_label("Cotation").fill(grade)
    page.get_by_role("button", name="Enregistrer la voie").click()
    page.wait_for_url("**#/voie/*")


def test_toucher_une_prise_jaune_entoure_les_8(app, fixtures):
    add_gym(app)
    capture_route(app, fixtures)
    app.get_by_text("8 prises").wait_for()
    assert app.errors == []


def test_corriger_retirer_et_ajouter(app, fixtures):
    add_gym(app)
    canvas = capture_route(app, fixtures)
    app.get_by_text("8 prises").wait_for()
    tap_fraction(app, canvas, 0.55, 0.82)   # retire une prise
    app.get_by_text("7 prises").wait_for()
    tap_fraction(app, canvas, 0.70, 0.30)   # ajoute une prise à la main
    app.get_by_text("8 prises").wait_for()


def test_enregistrer_cree_la_voie_et_sa_photo(app, fixtures):
    add_gym(app)
    capture_route(app, fixtures)
    app.get_by_text("8 prises").wait_for()
    save_new(app, "6a+")
    res = app.evaluate("""async () => {
      const s = window.grimpe.store;
      const [r] = await s.all('routes');
      const ps = await s.byIndex('photos', 'routeId', r.id);
      return { grade: r.grade, type: r.type, color: r.colorName, wall: r.wallHeightM, n: ps.length,
               holds: ps[0].holds.length, fp: r.fingerprint.points.length, blob: ps[0].blob.size > 0 };
    }""")
    assert res == {"grade": "6A+", "type": "bloc", "color": "jaune", "wall": 4.5, "n": 1, "holds": 8, "fp": 8, "blob": True}


def test_cotation_invalide_refusee(app, fixtures):
    add_gym(app)
    capture_route(app, fixtures)
    app.get_by_text("8 prises").wait_for()
    app.get_by_role("button", name="Continuer").click()
    app.get_by_label("Cotation").fill("zz")
    app.get_by_role("button", name="Enregistrer la voie").click()
    app.get_by_text("Cotation non reconnue").wait_for()
    assert route_count(app) == 0


def test_voie_a_deux_photos(app, fixtures):
    add_gym(app)
    capture_route(app, fixtures, kind="Voie")
    app.get_by_text("8 prises").wait_for()
    app.get_by_role("button", name="Ajouter une photo plus haut").click()
    app.get_by_label("Prendre la photo").set_input_files(str(fixtures / "wall-crop.jpg"))
    app.get_by_text("Photo 2").wait_for()
    app.get_by_text("8 prises").last.wait_for()
    save_new(app, "6b")
    res = app.evaluate("""async () => {
      const s = window.grimpe.store; const [r] = await s.all('routes');
      const ps = (await s.byIndex('photos', 'routeId', r.id)).sort((a, b) => a.order - b.order);
      return { orders: ps.map(p => p.order), wall: r.wallHeightM };
    }""")
    assert res == {"orders": [0, 1], "wall": 15}


def test_meme_voie_reconnue(app, fixtures):
    add_gym(app)
    capture_route(app, fixtures)
    app.get_by_text("8 prises").wait_for()
    save_new(app)
    app.get_by_role("link", name="Voies").click()
    capture_route(app, fixtures, image="wall-crop.jpg", tap=(0.27, 0.94))
    app.get_by_text("8 prises").wait_for()
    app.get_by_role("button", name="Continuer").click()
    app.get_by_text("C'est une de ces voies ?").wait_for()
    app.get_by_role("button", name="Voie jaune").click()
    app.wait_for_url("**/essai")
    assert route_count(app) == 1


def test_autre_salle_pas_de_reconnaissance(app, fixtures):
    add_gym(app, "Salle A")
    capture_route(app, fixtures)
    app.get_by_text("8 prises").wait_for()
    save_new(app)
    app.get_by_role("link", name="Voies").click()
    app.get_by_label("Salle", exact=True).select_option(label="Nouvelle salle…")
    add_gym(app, "Salle B")
    capture_route(app, fixtures, image="wall-crop.jpg", tap=(0.27, 0.94))
    app.get_by_text("8 prises").wait_for()
    app.get_by_role("button", name="Continuer").click()
    app.get_by_label("Cotation").wait_for()
    assert app.get_by_text("C'est une de ces voies ?").count() == 0


def test_aucune_prise_trouvee(app, fixtures):
    add_gym(app)
    capture_route(app, fixtures, image="wall-blue-only.jpg", tap=(0.5, 0.5))
    app.get_by_text("Aucune prise trouvée").wait_for()


def test_double_toucher_sur_enregistrer_la_voie(app, fixtures):
    add_gym(app)
    capture_route(app, fixtures)
    app.get_by_text("8 prises").wait_for()
    app.get_by_role("button", name="Continuer").click()
    app.get_by_label("Cotation").fill("6A")
    app.get_by_role("button", name="Enregistrer la voie").evaluate("b => { b.click(); b.click(); b.click(); }")
    app.wait_for_url("**#/voie/*")
    app.wait_for_timeout(300)
    assert route_count(app) == 1
