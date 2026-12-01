"""Vidéos des essais."""
from conftest import add_gym, create_route

PROBE = """async () => {
  const { probeDuration } = await import('/app/src/media/video.js');
  const v = document.querySelector('video');
  const blob = await (await fetch(v.src)).blob();
  return probeDuration(blob);
}"""


def start_attempt(app, fixtures):
    add_gym(app)
    create_route(app, fixtures)
    app.get_by_role("button", name="Nouvel essai").click()
    app.get_by_role("button", name="Oui", exact=True).click()


def test_joindre_une_video_et_la_revoir(app, fixtures, video_file):
    start_attempt(app, fixtures)
    app.get_by_label("Joindre une vidéo").set_input_files(str(video_file))
    app.get_by_text("Vidéo prête").wait_for(timeout=20000)
    app.get_by_role("button", name="Enregistrer l'essai").click()
    app.locator("video").first.wait_for()
    assert app.evaluate(PROBE) > 2
    assert app.evaluate("async () => (await window.grimpe.store.all('videos')).length") == 1


def test_compression_reencode_en_720p_max(app, server, video_file):
    res = app.evaluate("""async (url) => {
      const { prepareVideo, probeDuration } = await import('/app/src/media/video.js');
      const blob = await (await fetch(url)).blob();
      const steps = [];
      const out = await prepareVideo(new File([blob], 'v.mp4', { type: 'video/mp4' }), (p) => steps.push(p), { skipBelowBytes: 0 });
      return { type: out.mimeType, dur: out.durationSec, real: await probeDuration(out.blob), size: out.blob.size,
               progressed: steps.length > 0 && steps[steps.length - 1] === 1 };
    }""", f"{server}/tests/fixtures/out/essai-3s.mp4")
    assert res["type"].startswith("video/")
    assert res["dur"] > 2 and res["real"] > 2
    assert res["size"] > 0
    assert res["progressed"]


def test_video_trop_longue_refusee(app, fixtures, video_file):
    app.add_init_script("Object.defineProperty(HTMLMediaElement.prototype, 'duration', { get() { return 90; } });")
    app.reload()
    app.wait_for_function("window.grimpe && window.grimpe.ready")
    start_attempt(app, fixtures)
    app.get_by_label("Joindre une vidéo").set_input_files(str(video_file))
    app.get_by_text("Vidéo trop longue").wait_for()
    app.get_by_role("button", name="Enregistrer l'essai").click()
    app.wait_for_function("!location.hash.endsWith('/essai')")
    assert app.evaluate("async () => (await window.grimpe.store.all('videos')).length") == 0
    assert app.evaluate("async () => (await window.grimpe.store.all('attempts'))[0].videoId") is None


def test_compression_bloquee_ne_reste_pas_coincee(app, server, video_file):
    """Écran verrouillé : la vidéo cachée ne joue plus. On garde l'original au lieu d'attendre sans fin."""
    res = app.evaluate("""async (url) => {
      const { prepareVideo } = await import('/app/src/media/video.js');
      HTMLMediaElement.prototype.play = function () { return Promise.resolve(); };  // ne joue jamais
      const blob = await (await fetch(url)).blob();
      const file = new File([blob], 'v.mp4', { type: 'video/mp4' });
      const out = await Promise.race([
        prepareVideo(file, null, { skipBelowBytes: 0, stallMs: 500 }),
        new Promise((r) => setTimeout(() => r('bloquée'), 6000)),
      ]);
      return out === 'bloquée' ? out : { same: out.blob === file, dur: out.durationSec };
    }""", f"{server}/tests/fixtures/out/essai-3s.mp4")
    assert res != "bloquée"
    assert res["same"] is True and res["dur"] > 2
