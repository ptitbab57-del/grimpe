"""Écran d'une voie : chemin, essais, statut."""
from conftest import H1, H2, H3, add_gym, create_route, route_count, tap_fraction, capture_route


def trace(page, moves):
    page.get_by_role("button", name="Tracer mon chemin").click()
    canvas = page.locator(".wall canvas").first
    for limb, pos in moves:
        page.get_by_role("button", name=limb, exact=True).click()
        tap_fraction(page, canvas, *pos)
        page.wait_for_timeout(100)


def path_of(page):
    return page.evaluate("async () => (await window.grimpe.store.all('routes'))[0].path")


def test_tracer_le_chemin_et_le_retrouver(app, fixtures):
    add_gym(app)
    create_route(app, fixtures)
    trace(app, [("Main gauche", H1), ("Main droite", H2), ("Pied", H3)])
    app.get_by_text("3 mouvements").wait_for()
    app.reload()
    app.wait_for_function("window.grimpe && window.grimpe.ready")
    app.get_by_text("3 mouvements").wait_for()
    assert [(m["holdId"], m["limb"]) for m in path_of(app)] == [("h1", "MG"), ("h2", "MD"), ("h3", "P")]


def test_annuler_retire_le_dernier(app, fixtures):
    add_gym(app)
    create_route(app, fixtures)
    trace(app, [("Main gauche", H1), ("Main droite", H2)])
    app.get_by_role("button", name="Annuler").click()
    app.get_by_text("1 mouvement").wait_for()
    assert len(path_of(app)) == 1


def test_essai_rate_affiche_le_meilleur_point(app, fixtures):
    add_gym(app)
    create_route(app, fixtures)
    trace(app, [("Main gauche", H1), ("Main droite", H2), ("Main gauche", H3)])
    app.get_by_role("button", name="Nouvel essai").click()
    app.get_by_role("button", name="Non", exact=True).click()
    app.get_by_text("Touche l'endroit où tu es tombé").wait_for()
    tap_fraction(app, app.locator(".wall canvas").first, H2[0] + 0.02, H2[1])
    app.get_by_label("Note de l'essai").fill("Pied trop bas")
    app.get_by_role("button", name="Enregistrer l'essai").click()
    app.wait_for_function("!location.hash.endsWith('/essai')")
    app.get_by_text("Meilleur : 2").wait_for()
    app.get_by_text("Pied trop bas").wait_for()


def test_essai_reussi_passe_dans_reussies(app, fixtures):
    add_gym(app)
    create_route(app, fixtures)
    app.get_by_role("button", name="Nouvel essai").click()
    app.get_by_role("button", name="Oui", exact=True).click()
    app.get_by_role("button", name="Enregistrer l'essai").click()
    app.get_by_text("RÉUSSIE", exact=True).wait_for()
    app.get_by_role("link", name="Voies").click()
    app.get_by_role("tab", name="Réussies (1)").wait_for()


def test_enregistrer_sans_resultat_demande_de_choisir(app, fixtures):
    add_gym(app)
    create_route(app, fixtures)
    app.get_by_role("button", name="Nouvel essai").click()
    app.get_by_role("button", name="Enregistrer l'essai").click()
    app.get_by_text("Dis si tu as réussi la voie").wait_for()


def test_marquer_demontee_puis_plus_reconnue(app, fixtures):
    add_gym(app)
    create_route(app, fixtures)
    app.get_by_role("button", name="Marquer démontée").click()
    app.get_by_text("DÉMONTÉE", exact=True).wait_for()
    app.get_by_role("link", name="Voies").click()
    app.get_by_role("tab", name="Démontées (1)").wait_for()
    capture_route(app, fixtures)
    app.get_by_text("8 prises").wait_for()
    app.get_by_role("button", name="Continuer").click()
    app.get_by_label("Cotation").wait_for()
    assert app.get_by_text("C'est une de ces voies ?").count() == 0


def test_supprimer_la_voie(app, fixtures):
    add_gym(app)
    create_route(app, fixtures)
    app.get_by_role("button", name="Supprimer la voie").click()
    app.get_by_role("dialog").get_by_role("button", name="Supprimer").click()
    app.wait_for_url("**#/")
    assert route_count(app) == 0
    assert app.evaluate("async () => (await window.grimpe.store.all('photos')).length") == 0


def test_double_toucher_sur_enregistrer_l_essai(app, fixtures):
    add_gym(app)
    create_route(app, fixtures)
    app.get_by_role("button", name="Nouvel essai").click()
    app.get_by_role("button", name="Oui", exact=True).click()
    app.get_by_role("button", name="Enregistrer l'essai").evaluate("b => { b.click(); b.click(); b.click(); }")
    app.wait_for_function("!location.hash.endsWith('/essai')")
    app.wait_for_timeout(300)
    assert app.evaluate("async () => (await window.grimpe.store.all('attempts')).length") == 1
