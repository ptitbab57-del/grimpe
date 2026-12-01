"""Écran des statistiques (données injectées comme dans tests/core/stats.test.mjs)."""

SEED = """async () => {
  const day = (y, m, d) => new Date(y, m - 1, d, 12).toISOString();
  const route = (id, type, grade, archived = false) => ({ id, gymId: 'g', type, color: { h: 0, s: 1, v: 1 },
    colorName: 'rouge', grade, archived, createdAt: day(2026, 10, 1), path: [], note: '', wallHeightM: 4.5,
    fingerprint: { points: [] } });
  let n = 0;
  const att = (routeId, date, success) => ({ id: 'a' + (++n), routeId, date, success, fallAt: null, note: '', videoId: null });
  await window.grimpe.store.replaceAll({ blobs: new Map(), data: {
    gyms: [{ id: 'g', name: 'Arkose' }],
    routes: [route('b1', 'bloc', '6A'), route('b2', 'bloc', '5+'), route('v1', 'voie', '6b', true), route('v2', 'voie', '6a+')],
    photos: [], videos: [],
    attempts: [att('b1', day(2026, 11, 20), false), att('b1', day(2026, 11, 28), true), att('b2', day(2026, 11, 28), false),
      att('v1', day(2026, 11, 15), false), att('v1', day(2026, 11, 20), false),
      att('v2', day(2026, 10, 10), true), att('v2', day(2026, 11, 28), true)],
    settings: { currentGymId: 'g' } } });
}"""


def tile(page, name):
    return page.get_by_role("group", name=name).locator("strong").inner_text()


def open_stats(app):
    app.get_by_role("link", name="Stats").click()
    app.get_by_role("heading", name="Mes stats").wait_for()


def test_tuiles_bloc_puis_voie(app):
    app.evaluate(SEED)
    open_stats(app)
    assert app.get_by_role("button", name="Bloc", exact=True).get_attribute("aria-pressed") == "true"
    assert tile(app, "Réussies") == "1"
    assert tile(app, "En cours") == "1"
    assert tile(app, "Essais") == "3"
    assert tile(app, "Meilleure cotation") == "6A"
    app.get_by_role("button", name="Voie", exact=True).click()
    assert tile(app, "Réussies") == "1"
    assert tile(app, "En cours") == "0"
    assert tile(app, "Essais") == "4"
    assert tile(app, "Meilleure cotation") == "6a+"
    assert app.locator("svg.progression").count() == 1
    assert app.errors == []


def test_dernieres_seances(app):
    app.evaluate(SEED)
    open_stats(app)
    items = app.locator(".seances li")
    assert items.count() == 4
    assert "3 essais" in items.first.inner_text() and "2 réussites" in items.first.inner_text()


def test_sans_donnees(app):
    open_stats(app)
    app.get_by_text("Pas encore de voie réussie").wait_for()
    assert tile(app, "Meilleure cotation") == "–"
