"""Stockage IndexedDB (app/src/db/store.js), testé dans Chrome."""

SETUP = """
const { openStore, StoreError } = await import('/app/src/db/store.js');
const store = await openStore('test-' + Math.random());
const route = (id, extra = {}) => ({ id, gymId: 'g1', type: 'bloc', color: {h: 55, s: .9, v: .9}, colorName: 'jaune',
  grade: '6A', archived: false, createdAt: new Date().toISOString(), path: [], note: '', wallHeightM: 4.5,
  fingerprint: {points: []}, ...extra });
const photo = (id, routeId, order = 0) => ({ id, routeId, order, width: 10, height: 20, holds: [],
  blob: new Blob([new Uint8Array([1, 2, 3, order])], {type: 'image/jpeg'}) });
const attempt = (id, routeId, videoId = null) => ({ id, routeId, date: new Date().toISOString(), success: false,
  fallAt: null, note: '', videoId });
const video = (id) => ({ id, blob: new Blob([new Uint8Array(50)], {type: 'video/mp4'}), mimeType: 'video/mp4', durationSec: 3 });
"""


def run(page, body):
    return page.evaluate("async () => {" + SETUP + body + "}")


def test_save_route_bundle_puis_lecture(harness):
    res = run(harness, """
      await store.saveRouteBundle({ route: route('r1'), photos: [photo('p1', 'r1', 0), photo('p2', 'r1', 1)] });
      const r = await store.get('routes', 'r1');
      const ps = await store.byIndex('photos', 'routeId', 'r1');
      const bytes = new Uint8Array(await ps.find(p => p.id === 'p2').blob.arrayBuffer());
      return { grade: r.grade, n: ps.length, last: bytes[3] };
    """)
    assert res == {"grade": "6A", "n": 2, "last": 1}


def test_delete_route_en_cascade(harness):
    res = run(harness, """
      await store.saveRouteBundle({ route: route('r1'), photos: [photo('p1', 'r1')] });
      await store.saveRouteBundle({ route: route('r2'), photos: [photo('p2', 'r2')] });
      await store.saveAttempt({ attempt: attempt('a1', 'r1', 'v1'), video: video('v1') });
      await store.saveAttempt({ attempt: attempt('a2', 'r2') });
      await store.deleteRoute('r1');
      return { routes: (await store.all('routes')).map(r => r.id), photos: (await store.all('photos')).map(p => p.id),
               attempts: (await store.all('attempts')).map(a => a.id), videos: (await store.all('videos')).length };
    """)
    assert res == {"routes": ["r2"], "photos": ["p2"], "attempts": ["a2"], "videos": 0}


def test_reglages_par_defaut_et_mise_a_jour(harness):
    res = run(harness, """
      const d = await store.getSettings();
      await store.setSettings({ heightCm: 182 });
      const s = await store.getSettings();
      return { d, s };
    """)
    assert res["d"] == {"heightCm": 175, "armSpanCm": 175, "geminiKey": "", "geminiModel": "gemini-2.5-flash",
                        "geminiConsent": False, "currentGymId": None}
    assert res["s"]["heightCm"] == 182 and res["s"]["armSpanCm"] == 175


def test_export_sans_videos(harness):
    res = run(harness, """
      await store.put('gyms', { id: 'g1', name: 'Arkose' });
      await store.saveRouteBundle({ route: route('r1'), photos: [photo('p1', 'r1')] });
      await store.saveAttempt({ attempt: attempt('a1', 'r1', 'v1'), video: video('v1') });
      await store.setSettings({ geminiKey: 'SECRET' });
      const withV = await store.exportAll({ withVideos: true });
      const without = await store.exportAll({ withVideos: false });
      return { withKeys: [...withV.blobs.keys()].sort(), withoutKeys: [...without.blobs.keys()].sort(),
               videosMeta: without.data.videos.length, key: without.data.settings.geminiKey ?? null,
               photoHasBlob: 'blob' in without.data.photos[0], videoId: without.data.attempts[0].videoId };
    """)
    assert res["withKeys"] == ["photo:p1", "video:v1"]
    assert res["withoutKeys"] == ["photo:p1"]
    assert res["videosMeta"] == 0
    assert res["key"] is None
    assert res["photoHasBlob"] is False
    assert res["videoId"] == "v1"


def test_replace_all_remplace_tout_et_garde_la_cle(harness):
    res = run(harness, """
      await store.saveRouteBundle({ route: route('r1'), photos: [photo('p1', 'r1')] });
      await store.saveAttempt({ attempt: attempt('a1', 'r1', 'v1'), video: video('v1') });
      const dump = await store.exportAll({ withVideos: true });
      const other = await openStore('test-other-' + Math.random());
      await other.saveRouteBundle({ route: route('autre'), photos: [] });
      await other.setSettings({ geminiKey: 'MA-CLE', heightCm: 160 });
      await other.replaceAll(dump);
      const v = await other.get('videos', 'v1');
      const p = await other.get('photos', 'p1');
      const s = await other.getSettings();
      return { routes: (await other.all('routes')).map(r => r.id), videoSize: v.blob.size, videoType: v.blob.type,
               photoType: p.blob.type, key: s.geminiKey, height: s.heightCm };
    """)
    assert res == {"routes": ["r1"], "videoSize": 50, "videoType": "video/mp4", "photoType": "image/jpeg",
                   "key": "MA-CLE", "height": 175}


def test_stockage_plein_rien_a_moitie(harness):
    """Review Focus 3 : stockage plein pendant l'enregistrement d'un essai avec vidéo."""
    res = run(harness, """
      await store.saveRouteBundle({ route: route('r1'), photos: [] });
      store._putVideo = () => { throw new DOMException('plein', 'QuotaExceededError'); };
      let code = null;
      try { await store.saveAttempt({ attempt: attempt('a1', 'r1', 'v1'), video: video('v1') }); }
      catch (e) { code = (e instanceof StoreError) ? e.code : 'autre:' + e; }
      return { code, attempts: (await store.all('attempts')).length, videos: (await store.all('videos')).length };
    """)
    assert res == {"code": "plein", "attempts": 0, "videos": 0}
