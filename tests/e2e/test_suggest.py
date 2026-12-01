"""« Propose-moi un chemin » : calcul local et conseils de l'IA (Gemini simulé)."""
import json

from conftest import H1, add_gym, create_route, tap_fraction

GEMINI = "**/generativelanguage.googleapis.com/**"
GOOD = {
    "etapes": [{"prise": 1, "membre": "MG", "conseil": "Départ"}, {"prise": 2, "membre": "MD", "conseil": "Croise"}],
    "passageCle": "Le jeté vers la 7",
    "conseils": ["Reste près du mur"],
}


def body(obj):
    return json.dumps({"candidates": [{"content": {"parts": [{"text": json.dumps(obj)}]}}]})


def path_len(page):
    return page.evaluate("async () => (await window.grimpe.store.all('routes'))[0].path.length")


def set_key(page, consent=False):
    page.evaluate(f"async () => window.grimpe.store.setSettings({{ geminiKey: 'CLE', geminiConsent: {str(consent).lower()} }})")
    page.reload()
    page.wait_for_function("window.grimpe && window.grimpe.ready")
    page.get_by_role("button", name="Propose-moi un chemin").wait_for()


def open_panel(page):
    page.get_by_role("button", name="Propose-moi un chemin").click()


def test_suggestion_locale_utilisee_comme_chemin(app, fixtures):
    add_gym(app)
    create_route(app, fixtures)
    open_panel(app)
    assert app.get_by_role("tab", name="Calcul de l'appli").get_attribute("aria-selected") == "true"
    app.get_by_text("Les pieds ne sont pas proposés").wait_for()
    app.get_by_role("button", name="Utiliser comme mon chemin").click()
    app.get_by_text("Mon chemin : 8 mouvements").wait_for()
    assert path_len(app) == 8
    assert app.errors == []


def test_remplacer_un_chemin_existant_demande_confirmation(app, fixtures):
    add_gym(app)
    create_route(app, fixtures)
    app.get_by_role("button", name="Tracer mon chemin").click()
    tap_fraction(app, app.locator(".wall canvas").first, *H1)
    app.get_by_text("Mon chemin : 1 mouvement").wait_for()
    open_panel(app)
    app.get_by_role("button", name="Utiliser comme mon chemin").click()
    app.get_by_role("dialog").get_by_role("button", name="Remplacer").click()
    app.get_by_text("Mon chemin : 8 mouvements").wait_for()


def test_sans_cle_explique_comment_en_creer_une(app, fixtures):
    add_gym(app)
    create_route(app, fixtures)
    open_panel(app)
    app.get_by_role("tab", name="Conseils de l'IA").click()
    app.get_by_text("il te faut une clé Gemini").wait_for()
    assert app.get_by_role("link", name="Réglages").count() >= 1


def test_consentement_demande_une_seule_fois_et_conseils_affiches(app, fixtures):
    calls = []

    def handler(route):
        calls.append(route.request.headers.get("x-goog-api-key"))
        route.fulfill(status=200, content_type="application/json", body=body(GOOD))

    app.route(GEMINI, handler)
    add_gym(app)
    create_route(app, fixtures)
    set_key(app)
    open_panel(app)
    app.get_by_role("tab", name="Conseils de l'IA").click()
    app.get_by_role("button", name="Demander à l'IA").click()
    dlg = app.get_by_role("dialog")
    dlg.get_by_text("Google").wait_for()
    dlg.get_by_role("button", name="Continuer").click()
    app.get_by_text("Le jeté vers la 7").wait_for()
    app.get_by_text("Reste près du mur").wait_for()
    app.get_by_role("button", name="Demander à l'IA").click()
    app.wait_for_timeout(500)
    assert app.get_by_role("dialog").count() == 0
    assert calls == ["CLE", "CLE"]
    app.get_by_role("button", name="Utiliser comme mon chemin").last.click()
    app.get_by_text("Mon chemin : 2 mouvements").wait_for()


def test_quota_depasse_bascule_sur_le_calcul_local(app, fixtures):
    app.route(GEMINI, lambda r: r.fulfill(status=429, body="{}"))
    add_gym(app)
    create_route(app, fixtures)
    set_key(app, consent=True)
    open_panel(app)
    app.get_by_role("tab", name="Conseils de l'IA").click()
    app.get_by_role("button", name="Demander à l'IA").click()
    app.get_by_text("Limite gratuite atteinte").wait_for()
    assert app.get_by_role("tab", name="Calcul de l'appli").get_attribute("aria-selected") == "true"
    app.get_by_text("Les pieds ne sont pas proposés").wait_for()


def test_hors_ligne(app, fixtures):
    app.route(GEMINI, lambda r: r.abort("internetdisconnected"))
    add_gym(app)
    create_route(app, fixtures)
    set_key(app, consent=True)
    open_panel(app)
    app.get_by_role("tab", name="Conseils de l'IA").click()
    app.get_by_role("button", name="Demander à l'IA").click()
    app.get_by_text("Pas de réseau").wait_for()
