"""Mise en ligne : liste du cache hors ligne et service depuis un sous-chemin (GitHub Pages)."""
import functools
import http.server
import re
import threading

from conftest import ROOT, QuietHandler

APP = ROOT / "app"


def test_tous_les_fichiers_sont_dans_le_cache():
    sw = (APP / "sw.js").read_text()
    assets = set(re.findall(r"'\./([^']*)'", sw))
    files = {p.relative_to(APP).as_posix() for p in APP.rglob("*") if p.is_file() and p.suffix != ".map" and p.name != "sw.js"}
    assert files - assets == set(), f"absents du cache : {sorted(files - assets)}"
    assert assets - files - {""} == set(), f"listés mais inexistants : {sorted(assets - files - {''})}"


def test_marche_depuis_un_sous_chemin(page, tmp_path):
    (tmp_path / "grimpe").symlink_to(APP, target_is_directory=True)
    httpd = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(QuietHandler, directory=str(tmp_path)))
    threading.Thread(target=httpd.serve_forever, daemon=True).start()
    missing = []
    page.on("response", lambda r: missing.append(r.url) if r.status >= 400 else None)
    try:
        page.goto(f"http://127.0.0.1:{httpd.server_address[1]}/grimpe/")
        page.wait_for_function("window.grimpe && window.grimpe.ready")
        page.get_by_label("Nom de ta salle").wait_for()
        page.evaluate("async () => { await navigator.serviceWorker.ready; }")
        assert missing == []
        assert page.errors == []
    finally:
        httpd.shutdown()


def test_ne_supprime_pas_les_caches_des_autres_applis(page, server):
    """Sur GitHub Pages, l'origine *.github.io est partagée avec d'autres sites."""
    page.goto(f"{server}/tests/e2e/harness.html")
    page.evaluate("async () => { await caches.open('autre-appli'); }")
    page.goto(f"{server}/app/index.html")
    page.wait_for_function("window.grimpe && window.grimpe.ready")
    page.evaluate("async () => { await navigator.serviceWorker.ready; }")
    page.wait_for_timeout(300)
    assert page.evaluate("caches.has('autre-appli')") is True


def test_les_mises_a_jour_arrivent_sur_le_telephone():
    """Le nom du cache change à chaque publication, sinon l'iPhone garde l'ancien code."""
    sw = (APP / "sw.js").read_text()
    workflow = (ROOT / ".github" / "workflows" / "pages.yml").read_text()
    assert "grimpe-v1" in sw
    assert "github.sha" in workflow and "app/sw.js" in workflow and "grimpe-v1" in workflow
    assert "cache: 'reload'" in sw
    assert "skipWaiting" not in sw
