import functools
import http.server
import mimetypes
import threading
from pathlib import Path

import pytest
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[2]
mimetypes.add_type("application/manifest+json", ".webmanifest")
mimetypes.add_type("text/javascript", ".js")
mimetypes.add_type("text/javascript", ".mjs")


class QuietHandler(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()


@pytest.fixture(scope="session")
def server():
    handler = functools.partial(QuietHandler, directory=str(ROOT))
    httpd = http.server.ThreadingHTTPServer(("127.0.0.1", 0), handler)
    t = threading.Thread(target=httpd.serve_forever, daemon=True)
    t.start()
    yield f"http://127.0.0.1:{httpd.server_address[1]}"
    httpd.shutdown()


@pytest.fixture(scope="session")
def pw():
    with sync_playwright() as p:
        yield p


@pytest.fixture(scope="session")
def browser(pw):
    b = pw.chromium.launch(channel="chrome")
    yield b
    b.close()


@pytest.fixture
def context(pw, browser):
    device = pw.devices.get("iPhone 15 Pro") or pw.devices["iPhone 13 Pro"]
    ctx = browser.new_context(**device)
    yield ctx
    ctx.close()


@pytest.fixture
def page(context):
    pg = context.new_page()
    pg.set_default_timeout(8000)
    pg.errors = []
    pg.on("pageerror", lambda e: pg.errors.append(str(e)))
    yield pg


@pytest.fixture
def harness(page, server):
    page.goto(f"{server}/tests/e2e/harness.html")
    return page


@pytest.fixture(scope="session")
def fixtures():
    import sys
    sys.path.insert(0, str(ROOT / "tests" / "fixtures"))
    import make_fixtures
    return make_fixtures.build()


@pytest.fixture
def app(page, server):
    """Ouvre l'appli et attend qu'elle soit prête."""
    page.goto(f"{server}/app/index.html")
    page.wait_for_function("window.grimpe && window.grimpe.ready")
    return page


def add_gym(page, name="Arkose"):
    page.get_by_label("Nom de ta salle").fill(name)
    page.get_by_role("button", name="Ajouter la salle").click()
    page.get_by_role("button", name="Nouvelle voie").wait_for()


def tap_fraction(page, locator, fx, fy):
    """Touche un point de l'élément, en le faisant défiler au milieu de l'écran (hors de la barre du bas)."""
    box = locator.bounding_box()
    y = box["y"] + fy * box["height"]
    page.evaluate("dy => window.scrollBy(0, dy)", y - page.viewport_size["height"] / 2)
    page.wait_for_timeout(50)
    box = locator.bounding_box()
    page.mouse.click(box["x"] + fx * box["width"], box["y"] + fy * box["height"])


def capture_route(page, fixtures, image="wall.jpg", kind="Bloc", tap=(0.30, 0.92)):
    """Parcours « Nouvelle voie » jusqu'au toucher de couleur inclus."""
    page.get_by_role("button", name="Nouvelle voie").click()
    page.get_by_role("button", name=kind, exact=True).click()
    page.get_by_label("Prendre la photo").set_input_files(str(fixtures / image))
    canvas = page.locator(".wall canvas").last
    canvas.wait_for()
    page.get_by_text("Touche une prise de ta voie").wait_for()
    tap_fraction(page, canvas, *tap)
    return canvas


def route_count(page):
    return page.evaluate("async () => (await window.grimpe.store.all('routes')).length")


def create_route(page, fixtures, grade="6A", kind="Bloc"):
    """Crée une voie jaune (8 prises) par l'interface et renvoie son id."""
    capture_route(page, fixtures, kind=kind)
    page.get_by_text("8 prises").wait_for()
    page.get_by_role("button", name="Continuer").click()
    page.get_by_label("Cotation").fill(grade)
    page.get_by_role("button", name="Enregistrer la voie").click()
    page.wait_for_url("**#/voie/*")
    page.locator(".wall canvas").first.wait_for()
    return page.url.rsplit("/", 1)[-1]


# positions des prises jaunes de wall.jpg (h1 = la plus basse)
H1, H2, H3 = (0.30, 0.92), (0.55, 0.82), (0.35, 0.70)


@pytest.fixture(scope="session")
def video_file(browser, fixtures):
    """Vidéo MP4 de 3 s, enregistrée une fois par Chrome (canvas + MediaRecorder)."""
    import base64
    path = fixtures / "essai-3s.mp4"
    if not path.exists():
        pg = browser.new_page()
        pg.set_content("<canvas width=320 height=480></canvas>")
        b64 = pg.evaluate("""async () => {
          const c = document.querySelector('canvas'); const ctx = c.getContext('2d');
          const rec = new MediaRecorder(c.captureStream(30), { mimeType: 'video/mp4' });
          const chunks = []; rec.ondataavailable = (e) => chunks.push(e.data);
          const done = new Promise((r) => rec.onstop = r);
          rec.start(250);
          const t0 = performance.now();
          await new Promise((resolve) => {
            const tick = () => {
              const t = performance.now() - t0;
              ctx.fillStyle = `hsl(${(t / 10) % 360} 70% 50%)`; ctx.fillRect(0, 0, 320, 480);
              ctx.fillStyle = '#fff'; ctx.fillRect((t / 10) % 320, 200, 40, 40);
              if (t < 3200) requestAnimationFrame(tick); else resolve();
            };
            tick();
          });
          rec.stop(); await done;
          const buf = new Uint8Array(await new Blob(chunks).arrayBuffer());
          let s = ''; for (let i = 0; i < buf.length; i += 0x8000) s += String.fromCharCode(...buf.subarray(i, i + 0x8000));
          return btoa(s);
        }""")
        pg.close()
        path.write_bytes(base64.b64decode(b64))
    return path
