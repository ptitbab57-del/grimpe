# Appli d'escalade « Grimpe » — Plan d'implémentation

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Une appli web installable sur l'iPhone de Pablo pour enregistrer ses voies d'escalade à partir de photos : prises repérées par couleur, chemin tracé à la main, essais, vidéos, suggestions de chemin, stats. Tout est stocké sur le téléphone.

**Architecture:** Une PWA en JavaScript pur (modules ES, sans étape de build ni dépendance npm), servie en statique. La logique « pure » (couleurs, détection, chemin, suggestion, reconnaissance, stats, sauvegarde, client Gemini) est dans `app/src/core/` et testée avec le test runner intégré de Node. Le stockage passe par IndexedDB (`app/src/db/`), l'image et la vidéo par des API navigateur (`app/src/media/`), et les écrans par des modules de rendu DOM (`app/src/ui/`) testés de bout en bout avec Playwright (Python) dans Chrome, en émulant un iPhone.

**Tech Stack:** HTML/CSS/JS (ES2022, modules), IndexedDB, Canvas 2D, MediaRecorder, Service Worker, Web Share API ; tests : `node --test` (Node 22), `pytest` + Playwright Python + Google Chrome ; hébergement : GitHub Pages via GitHub Actions.

**Spec:** `docs/superpowers/specs/2026-12-01-appli-escalade-design.md`

## Global Constraints

- **Gratuit** : aucun service payant, aucune dépendance qui impose un compte payant.
- **Aucune dépendance npm ou CDN.** L'environnement de build n'a pas accès au réseau. Tout le code est écrit à la main dans le dépôt, OpenCV.js compris : il n'est pas utilisé.
- Cible : **iPhone 17 Pro, Safari, appli ajoutée à l'écran d'accueil**. Mise en page mobile, portrait.
- **Tout le texte visible est en français.**
- Boutons tactiles d'au moins **48 × 48 px** (doigts pleins de magnésie).
- **Marche hors ligne** après la première visite (service worker), sauf la suggestion par IA.
- Une seule personne, **pas de comptes**, aucune donnée envoyée en ligne sauf la photo annotée à Gemini, après consentement.
- Deux types de voie : `'bloc'` et `'voie'`. Stats et cotations séparées.
- Vidéos : environ 1 minute (`MAX_VIDEO_SECONDS = 75`), compressées à l'ajout.
- Sauvegarde : options **« avec vidéos » / « sans vidéos »**.
- Libellés exacts : « En cours », « Réussies », « Démontées », « Nouvelle voie », « Propose-moi un chemin », « Sauvegarder », « Restaurer ».
- Les IDs sont créés avec `crypto.randomUUID()`. Les coordonnées des prises sont **normalisées entre 0 et 1** (x vers la droite, y vers le bas).

## Review Focus

1. **Photo iPhone énorme ou tournée** (48 Mpx, orientation EXIF) : l'appli doit réduire la photo à 1600 px maximum et la redresser, sans planter ni ramer. Test dans la tâche 9.
2. **Pablo touche une prise blanche, grise ou noire** (couleur sans teinte) : la détection doit trouver les prises de même luminosité au lieu de tout le mur. Test dans la tâche 2.
3. **Stockage plein au moment d'enregistrer un essai avec vidéo** : message clair, et ni essai ni vidéo enregistrés à moitié. Test dans la tâche 8.
4. **Restaurer un fichier corrompu ou d'un autre format** : message d'erreur, données actuelles intactes. Test dans les tâches 6 et 15.
5. **Gemini répond en texte libre, avec un JSON invalide ou des numéros de prise inexistants** : les étapes invalides sont ignorées, les conseils sont gardés, sinon retour à la suggestion locale. Test dans la tâche 7.

---

## Structure des fichiers

```
app/
  index.html                 coquille, <main id="app">, enregistre le SW
  manifest.webmanifest       nom « Grimpe », display standalone, icônes
  sw.js                      cache hors ligne de tous les fichiers app/
  styles.css
  icons/icon-192.png, icon-512.png, apple-touch-icon.png
  src/
    app.js                   routeur par hash + démarrage
    core/   colors.js grades.js holds.js path.js suggest.js recognize.js stats.js backup.js gemini.js
    db/     store.js
    media/  image.js video.js
    ui/     home.js capture.js route.js attempt.js suggest-panel.js stats.js settings.js components.js
tests/
  core/*.test.mjs            node --test
  e2e/conftest.py            serveur http + page Playwright iPhone
  e2e/test_*.py
  fixtures/make_fixtures.py  génère les images de test (Pillow)
.github/workflows/pages.yml
INSTALLATION.md              guide pour Pablo, en français
```

Commandes : `node --test tests/core/` et `pytest tests/e2e -q`.

---

### Task 1: Squelette du dépôt, couleurs et cotations

**Files:**
- Create: `app/src/core/colors.js`, `app/src/core/grades.js`, `tests/core/colors.test.mjs`, `tests/core/grades.test.mjs`, `package.json` (seulement `{"type":"module","private":true,"scripts":{"test":"node --test tests/core/"}}`), `.gitignore`

**Interfaces:**
- Produces :
  - `rgbToHsv(r, g, b) -> {h: 0..360, s: 0..1, v: 0..1}`
  - `hueDistance(h1, h2) -> number` (0..180, circulaire)
  - `isAchromatic({h,s,v}) -> boolean` : `s < 0.2 || v < 0.15`
  - `sampleColor(img, x, y, radius = 3) -> {h,s,v}`, où `img = {width, height, data: Uint8ClampedArray RGBA}`. Moyenne circulaire de la teinte, médiane de s et v sur le carré `(2r+1)²`, borné à l'image.
  - `colorName({h,s,v}) -> 'noir'|'gris'|'blanc'|'rouge'|'orange'|'jaune'|'vert'|'bleu'|'violet'|'rose'`
  - `normalizeGrade(type, input) -> string|null` ; `gradeIndex(type, grade) -> number|null`

- [ ] **Step 1: Écrire les tests qui échouent**

```js
// colors.test.mjs
assert.deepEqual(round(rgbToHsv(255,0,0)), {h:0,s:1,v:1});
assert.equal(round(rgbToHsv(0,0,255)).h, 240);
assert.equal(hueDistance(350, 10), 20);
assert.equal(isAchromatic({h:0,s:0.1,v:0.9}), true);
assert.equal(colorName({h:55,s:0.9,v:0.9}), 'jaune');
assert.equal(colorName({h:0,s:0.05,v:0.95}), 'blanc');
assert.equal(colorName({h:0,s:0.05,v:0.5}), 'gris');
assert.equal(colorName({h:0,s:0.5,v:0.1}), 'noir');
// sampleColor : image 10x10 rouge avec un pixel vert en (5,5) → teinte ≈ 0
// grades.test.mjs
assert.equal(normalizeGrade('voie', ' 6A+ '), '6a+');
assert.equal(normalizeGrade('bloc', '6a+'), '6A+');
assert.equal(normalizeGrade('voie', 'abc'), null);
assert.ok(gradeIndex('voie','6a+') > gradeIndex('voie','6a'));
assert.ok(gradeIndex('voie','6b') > gradeIndex('voie','6a+'));
assert.ok(gradeIndex('bloc','6A') > gradeIndex('bloc','5+'));
assert.ok(gradeIndex('bloc','8C+') > gradeIndex('bloc','8C'));
assert.equal(gradeIndex('voie','10a'), null);
```

- [ ] **Step 2: Lancer `node --test tests/core/` → FAIL (modules absents)**

- [ ] **Step 3: Implémenter `colors.js` et `grades.js`**

Bornes de teinte de `colorName` (pour une couleur non achromatique) : rouge `<15 ou ≥345`, orange `<40`, jaune `<70`, vert `<165`, bleu `<255`, violet `<290`, rose `<345`. Pour les couleurs achromatiques : noir si `v < 0.2`, blanc si `v > 0.8`, sinon gris.
Échelle voie (française) : `3a`…`9c`, avec `+` facultatif, index `(n-3)*6 + {a:0,b:2,c:4}[l] + (plus?1:0)`. Échelle bloc (Fontainebleau) : `3, 3+, 4, 4+, 5, 5+, 6A, 6A+, 6B, …, 8C+`, index égal à la position dans cette liste.

- [ ] **Step 4: `node --test tests/core/` → PASS**
- [ ] **Step 5: Commit** `feat: couleurs et cotations`

---

### Task 2: Détection des prises par couleur

**Files:** Create `app/src/core/holds.js`, `tests/core/holds.test.mjs`

**Interfaces:**
- Consumes : `rgbToHsv`, `hueDistance`, `isAchromatic` (tâche 1)
- Produces :
  - `Hold = {id: string, x, y, w, h, cx, cy, area, manual: boolean}`. Boîte et centre normalisés entre 0 et 1, `area` = fraction de l'image.
  - `detectHolds(img, target:{h,s,v}) -> Hold[]` : ids `'h1'…'hn'` triés du bas vers le haut (`cy` décroissant)
  - `holdAt(holds, x, y) -> Hold|null` : le point est dans la boîte agrandie de 0,01 ; s'il en touche plusieurs, la plus petite `area` gagne
  - `addManualHold(holds, cx, cy, size = 0.03) -> Hold[]` (id `'m'+n`, `manual:true`) ; `removeHold(holds, id) -> Hold[]`

- [ ] **Step 1: Tests qui échouent.** Les images synthétiques sont construites en JS dans le test, avec un fond beige `(200,180,150)`.

```js
test('trouve 3 prises jaunes et ignore la bleue', ...) // 3 disques jaunes (230,200,30) r=8 et 1 bleu sur une image 200x300
  → detectHolds(img, rgbToHsv(230,200,30)).length === 3 ; ids ['h1','h2','h3'] avec cy décroissant
test('ignore le bruit de 1 pixel', ...)               // pixels jaunes isolés → 0 prise
test('prise blanche : mode luminosité', ...)          // fond gris foncé (60,60,60), 2 disques blancs (245,245,245), 1 disque gris moyen (140,140,140) → 2 prises
test('rien trouvé → tableau vide', ...)
test('holdAt choisit la plus petite boîte', ...)
test('addManualHold puis removeHold', ...)
```

- [ ] **Step 2: `node --test tests/core/holds.test.mjs` → FAIL**
- [ ] **Step 3: Implémenter `detectHolds`**

Masque des pixels. Si la cible est chromatique : `hueDistance ≤ 15`, `s ≥ max(0.25, 0.5*target.s)` et `v ≥ 0.15`. Si elle est achromatique (`isAchromatic(target)`) : `s < 0.2` et `|v - target.v| ≤ 0.15`.
Ouverture morphologique 3×3 (érosion puis dilatation), puis composantes connexes 8-voisins avec une pile itérative, pas de récursion. On garde les composantes dont `area` est entre `0.0004` et `0.05`, et on les trie par `cy` décroissant.

- [ ] **Step 4: → PASS**
- [ ] **Step 5: Commit** `feat: détection des prises par couleur`

---

### Task 3: Chemin et suggestion locale

**Files:** Create `app/src/core/path.js`, `app/src/core/suggest.js`, `tests/core/path.test.mjs`, `tests/core/suggest.test.mjs`

**Interfaces:**
- Consumes : `Hold` (tâche 2)
- Produces :
  - `Move = {photoId, holdId, limb: 'MG'|'MD'|'P'}`, `Path = Move[]` (l'ordre du tableau est l'ordre des mouvements)
  - `addMove(path, move) -> Path` (immuable) ; `undoMove(path) -> Path` ; `removeHoldFromPath(path, photoId, holdId) -> Path`
  - `progressAt(path, photos, fallAt:{photoId,x,y}|null) -> number`. Renvoie le numéro (à partir de 1) du mouvement dont la prise est la plus proche du point de chute, sur la même photo, ou `0` si `fallAt` est nul ou si le chemin est vide. `photos = [{id, order, holds}]`.
  - `suggestPath(photos, climber:{heightCm, armSpanCm}, wallHeightM) -> {moves: Move[], hardMoves: number[]}`. `photos = [{id, order, width, height, holds}]`, `hardMoves` = indices (à partir de 0) dans `moves`.
  - `DEFAULT_WALL_HEIGHT_M = {bloc: 4.5, voie: 15}`

- [ ] **Step 1: Tests qui échouent**

```js
// path
addMove / undoMove / removeHoldFromPath : contenu attendu, tableau d'origine inchangé
progressAt(path3moves, photos, {photoId:'p1', x: cx(h2)+0.01, y: cy(h2)}) === 2
progressAt([], photos, {...}) === 0 ; progressAt(path, photos, null) === 0
// suggest — une photo 1000x1500, wallHeightM 4.5, grimpeur 175/178
// 6 prises en échelle régulière, 0,5 m d'écart vertical, alternées gauche/droite
r.moves.length === 6 ; r.moves.map(m=>m.limb) alterne et commence par la main la plus basse ; r.hardMoves = []
// même mur avec un trou de 1,6 m entre la prise 4 et la 5 → hardMoves contient l'indice du mouvement vers la prise 5
// prise hors de portée (2,5 m au-dessus de tout) → quand même atteinte (on ne bloque jamais), et marquée hardMoves
// 2 photos (bas, haut) : les mouvements de la photo order 0 viennent avant ceux de la photo order 1
```

- [ ] **Step 2: → FAIL**
- [ ] **Step 3: Implémenter.** L'algorithme de `suggestPath` n'est pas fixé par les tests, voici celui à suivre :

```
coveredH = wallHeightM / photos.length                     // hauteur couverte par chaque photo
// repère commun en mètres, photos empilées (order 0 en bas) :
//   y_m = order*coveredH + (1 - cy)*coveredH      x_m = cx * coveredH * width / height
reach = armSpanCm/100 * 0.55
hands : les 2 prises les plus basses → MG = la plus à gauche, MD = l'autre (les 2 premiers mouvements)
restantes = prises triées par y_m croissant, moins celles déjà utilisées
tant que restantes non vide :
  main = celle des deux mains qui est la plus basse (à égalité : MG)
  autre = position de l'autre main
  candidates = restantes au-dessus de la main qui bouge (y_m > y_main - 0.1) et à distance ≤ reach de autre
  cible = si candidates : celle avec le y_m le plus bas ; sinon la plus basse des restantes
  move = {photoId, holdId: cible.id, limb: main} ; dist = distance(autre, cible)
  si dist > 0.8*reach → hardMoves.push(indice du move)
  déplacer la main sur cible ; retirer cible de restantes
```

Les pieds ne sont pas suggérés, l'interface le précise (tâche 12).

- [ ] **Step 4: → PASS**
- [ ] **Step 5: Commit** `feat: chemin et suggestion locale`

---

### Task 4: Reconnaissance d'une voie déjà enregistrée

**Files:** Create `app/src/core/recognize.js`, `tests/core/recognize.test.mjs`

**Interfaces:**
- Consumes : `Hold`, `hueDistance`, `isAchromatic`
- Produces :
  - `fingerprint(holds) -> {points: [number, number][]}`. Ce sont les centres des 40 plus grandes prises au maximum, recalés dans la boîte englobante des prises (origine au coin haut-gauche, échelle `max(bboxW, bboxH)`).
  - `layoutDistance(fpA, fpB) -> number` : distance moyenne au plus proche voisin, symétrique ; `Infinity` si l'un des deux est vide
  - `rankCandidates(probe:{gymId, type, color:{h,s,v}, fingerprint}, routes: Route[]) -> {route, score}[]`. Au maximum 3 résultats, `score` croissant. Filtres : même `gymId`, même `type`, `!route.archived`, couleur compatible (`hueDistance ≤ 25` si les deux sont chromatiques, ou les deux achromatiques avec `|Δv| ≤ 0.2`), et `score ≤ 0.12`. Pour une voie à plusieurs photos, la comparaison se fait avec l'empreinte de la photo `order 0` (`route.fingerprint`).

- [ ] **Step 1: Tests qui échouent**

```js
même disposition décalée de +0,1 et agrandie ×1,3 → layoutDistance < 0.02
même disposition + 1 prise en plus + 1 en moins → < 0.06
dispositions aléatoires différentes (graine fixe) → > 0.15
rankCandidates : ignore une autre salle, un autre type, une voie démontée, une autre couleur ; trie et coupe à 3
```

- [ ] **Step 2: → FAIL** · **Step 3: Implémenter** · **Step 4: → PASS**
- [ ] **Step 5: Commit** `feat: reconnaissance des voies`

---

### Task 5: Statistiques

**Files:** Create `app/src/core/stats.js`, `tests/core/stats.test.mjs`

**Interfaces:**
- Consumes : `gradeIndex` (tâche 1)
- Modèle (utilisé partout) :
  - `Route = {id, gymId, type, color:{h,s,v}, colorName, grade: string|null, archived: boolean, createdAt: ISO, path: Path, note: string, wallHeightM: number, fingerprint}`
  - `Attempt = {id, routeId, date: ISO, success: boolean, fallAt: {photoId,x,y}|null, note: string, videoId: string|null}`
- Produces :
  - `routeStatus(route, attempts) -> 'demontee'|'reussie'|'en_cours'` (dans cet ordre de priorité)
  - `computeStats(routes, attempts) -> { bloc: TypeStats, voie: TypeStats, dernieresSeances: {date:'YYYY-MM-DD', essais, reussites}[] }`
  - `TypeStats = {total, reussies, enCours, demontees, essais, meilleureCotation: string|null, progression: {mois:'YYYY-MM', meilleureCotation}[]}`. `progression` donne, pour chaque mois où une voie a été réussie pour la première fois, la meilleure cotation réussie ce mois-là, triée par mois.
  - `dernieresSeances` : les 5 derniers jours avec au moins un essai, du plus récent au plus ancien, en date locale.

- [ ] **Step 1: Tests qui échouent.** Un jeu de 4 voies (2 blocs, 2 voies, dont une démontée et une réussie au 2e essai) et 7 essais sur 3 jours. Tous les compteurs sont vérifiés, ainsi que `meilleureCotation`, `progression` et `dernieresSeances`. Une cotation nulle est ignorée pour `meilleureCotation`.
- [ ] **Step 2: → FAIL** · **Step 3: Implémenter** · **Step 4: → PASS**
- [ ] **Step 5: Commit** `feat: statistiques`

---

### Task 6: Format de sauvegarde

**Files:** Create `app/src/core/backup.js`, `tests/core/backup.test.mjs`

**Interfaces:**
- Produces :
  - `BACKUP_MAGIC = 'GRIMPE1\n'`, `BACKUP_VERSION = 1`, `class BackupError extends Error {constructor(code)}` avec `code ∈ 'format'|'version'|'tronque'`
  - `packBackup(data: object, blobs: Map<string, Uint8Array>) -> Uint8Array`
  - `unpackBackup(bytes: Uint8Array) -> {data, blobs: Map<string, Uint8Array>}`
- Format binaire : `MAGIC` (8 octets ASCII), puis la longueur du JSON en `uint32` little-endian, puis le JSON UTF-8 `{version, exportedAt, data, blobs:[{id, offset, size}]}`, puis les octets des blobs à la suite (`offset` compté depuis la fin du JSON).

- [ ] **Step 1: Tests qui échouent :** aller-retour avec 3 blobs dont un de 0 octet ; mauvais magic → `BackupError('format')` ; version 2 → `'version'` ; fichier coupé → `'tronque'` ; JSON illisible → `'format'`
- [ ] **Step 2: → FAIL** · **Step 3: Implémenter** · **Step 4: → PASS**
- [ ] **Step 5: Commit** `feat: format de sauvegarde`

---

### Task 7: Client Gemini

**Files:** Create `app/src/core/gemini.js`, `tests/core/gemini.test.mjs`

**Interfaces:**
- Produces :
  - `GEMINI_ENDPOINT = 'https://generativelanguage.googleapis.com/v1beta/models/'`, `DEFAULT_GEMINI_MODEL = 'gemini-2.5-flash'`. Le modèle peut être changé dans les réglages, car l'offre gratuite évolue.
  - `buildGeminiRequest({jpegBase64, holdCount, route:{type, grade}, climber:{heightCm, armSpanCm}}) -> object` : corps `generateContent` avec `inlineData` image/jpeg, consigne en français et `generationConfig.responseMimeType = 'application/json'`
  - `parseGeminiResponse(json, holdCount) -> {etapes: {prise:number, membre:'MG'|'MD'|'P', conseil:string}[], passageCle: string, conseils: string[]} | null`
  - `askGemini({apiKey, model, jpegBase64, holdCount, route, climber, fetchFn = fetch}) -> Promise<{ok:true, suggestion} | {ok:false, reason: 'hors_ligne'|'quota'|'cle_invalide'|'indisponible'|'reponse_invalide'}>`
- La requête est un `POST {ENDPOINT}{model}:generateContent` avec l'en-tête `x-goog-api-key`. Erreur réseau → `hors_ligne` ; 429 → `quota` ; 400/401/403 → `cle_invalide` ; autre statut → `indisponible` ; `parseGeminiResponse` nul → `reponse_invalide`.

Consigne à envoyer (texte exact) :

```
Tu es coach d'escalade. Sur la photo, les prises de la voie sont entourées et numérotées de 1 à {holdCount}, du bas vers le haut.
C'est une voie de type {bloc|voie}, cotation {grade ou "inconnue"}. Le grimpeur mesure {heightCm} cm pour {armSpanCm} cm d'envergure.
Propose un enchaînement. Réponds uniquement en JSON : {"etapes":[{"prise":numéro,"membre":"MG"|"MD"|"P","conseil":"…"}],"passageCle":"…","conseils":["…"]}
MG = main gauche, MD = main droite, P = pied. Conseils courts, en français.
```

- [ ] **Step 1: Tests qui échouent** (un faux `fetchFn` renvoie des réponses préparées)

```js
réponse valide → ok:true, 3 étapes
JSON entouré de ```json … ``` dans le texte → toujours parsé
étape avec prise 0, prise > holdCount ou membre 'X' → étape ignorée, les autres gardées
aucune étape valide mais des conseils → ok:true, etapes:[] (conseils gardés)
texte libre non JSON → reason 'reponse_invalide'
fetch qui lève TypeError → 'hors_ligne' ; 429 → 'quota' ; 403 → 'cle_invalide' ; 500 → 'indisponible'
la requête envoie bien l'en-tête x-goog-api-key et l'URL attendue
```

- [ ] **Step 2: → FAIL** · **Step 3: Implémenter** · **Step 4: → PASS**
- [ ] **Step 5: Commit** `feat: client Gemini`

---

### Task 8: Stockage IndexedDB + base des tests navigateur

**Files:** Create `app/src/db/store.js`, `tests/e2e/conftest.py`, `tests/e2e/test_store.py`, `tests/e2e/harness.html` (page vide qui importe les modules à tester)

**Interfaces:**
- Consumes : modèle `Route` / `Attempt` (tâche 5)
- Produces : `openStore(name = 'grimpe') -> Promise<Store>` ; base de version 1, magasins `gyms`, `routes`(index `gymId`), `photos`(index `routeId`), `attempts`(index `routeId`), `videos`, `settings`
  - `Gym = {id, name}` ; `Photo = {id, routeId, order, width, height, holds: Hold[], blob: Blob}` ; `Video = {id, blob, mimeType, durationSec}` ; réglages = `{heightCm:175, armSpanCm:175, geminiKey:'', geminiModel: DEFAULT_GEMINI_MODEL, geminiConsent:false, currentGymId:null}`
  - Méthodes de `Store` : `get(store, id)`, `all(store)`, `byIndex(store, index, value)`, `put(store, obj)`, `delete(store, id)`, `saveRouteBundle({route, photos})`, `saveAttempt({attempt, video = null})`, `deleteRoute(id)` (supprime aussi les photos, essais et vidéos de la voie), `getSettings()`, `setSettings(partial)`, `exportAll({withVideos}) -> {data, blobs: Map<string, Uint8Array>}`, `replaceAll({data, blobs})`, `requestPersistence() -> Promise<boolean>` (`navigator.storage.persist()`)
  - `saveRouteBundle`, `saveAttempt` et `replaceAll` s'exécutent **chacun dans une seule transaction**. En cas d'erreur (y compris `QuotaExceededError`), rien n'est écrit, et la promesse est rejetée avec `StoreError('plein'|'inconnu')`.
- `conftest.py` : un fixture `server` (`http.server` sur un port libre, racine du dépôt) et un fixture `page` (Playwright, `google-chrome` via `channel='chrome'`, `devices['iPhone 15 Pro']`, contexte neuf à chaque test).

- [ ] **Step 1: Tests qui échouent** (`page.evaluate` sur `harness.html`) : aller-retour `saveRouteBundle` puis lecture par index ; `deleteRoute` en cascade ; `exportAll({withVideos:false})` ne contient aucun blob vidéo ; `replaceAll` remplace tout. **Review Focus 3 :** `saveAttempt` avec un `put` de vidéo forcé à échouer (méthode du store remplacée dans le test pour lever `QuotaExceededError`) rejette `StoreError('plein')`, et ni l'essai ni la vidéo ne sont en base.
- [ ] **Step 2: `pytest tests/e2e/test_store.py -q` → FAIL** · **Step 3: Implémenter** · **Step 4: → PASS**
- [ ] **Step 5: Commit** `feat: stockage local IndexedDB`

---

### Task 9: Coquille de l'appli, hors ligne, accueil et réglages

**Files:** Create `app/index.html`, `app/styles.css`, `app/manifest.webmanifest`, `app/sw.js`, `app/icons/*` (générées par un script Pillow `tools/make_icons.py`, logo simple : une prise stylisée), `app/src/app.js`, `app/src/ui/components.js`, `app/src/ui/home.js`, `app/src/ui/settings.js`, `app/src/media/image.js`, `tests/fixtures/make_fixtures.py`, `tests/e2e/test_shell.py`

**Interfaces:**
- Consumes : `openStore` (tâche 8), `routeStatus` (tâche 5)
- Produces :
  - Routes : `#/` accueil, `#/nouvelle`, `#/voie/:id`, `#/voie/:id/essai`, `#/stats`, `#/reglages`. Chaque écran exporte `render(root: HTMLElement, ctx: {store, params, navigate(hash)}) -> Promise<void>`.
  - `components.js` : `button(label, onClick, {variant})`, `toast(message)`, `confirmDialog(message) -> Promise<boolean>`, `header(title, {back})`
  - `image.js` : `loadPhoto(file, maxSide = 1600) -> Promise<{blob, imageData, width, height}>` (`createImageBitmap(file, {imageOrientation:'from-image'})`, puis JPEG qualité 0,85) ; `drawHoldsOverlay(canvas, photo, holds, path, {highlight})` ; `annotatedJpegBase64(photo, holds) -> Promise<string>` (prises entourées et numérotées 1..n du bas vers le haut, pour Gemini)
- Accueil : choix de la salle (créer ou choisir), trois onglets « En cours » / « Réussies » / « Démontées » filtrés sur la salle courante, une carte par voie (vignette, couleur, type, cotation, nombre d'essais), un gros bouton « Nouvelle voie » et une barre de navigation Accueil / Stats / Réglages.
- Réglages : taille, envergure, clé Gemini (champ masqué, avec un lien vers la page de création de clé), modèle Gemini, salles (renommer), et emplacement des boutons « Sauvegarder » / « Restaurer » (branchés dans la tâche 15).
- Le service worker met en cache, à l'installation, la liste explicite des fichiers de `app/` (constante `ASSETS`, nom de cache `grimpe-v1`). Stratégie : le cache d'abord, puis le réseau.

- [ ] **Step 1: Tests qui échouent** : l'accueil affiche « Nouvelle voie » ; créer une salle la sélectionne ; les réglages sont enregistrés puis relus après rechargement ; **hors ligne** : visite, `context.set_offline(True)`, rechargement → l'accueil s'affiche. **Review Focus 1 :** `loadPhoto` sur une image fixture de 8000×6000 avec orientation EXIF 6 renvoie `width ≤ 1600 && height ≤ 1600` et une image en portrait (`height > width`).
- [ ] **Step 2: → FAIL** · **Step 3: Implémenter** · **Step 4: → PASS**
- [ ] **Step 5: Commit** `feat: coquille, hors ligne, accueil et réglages`

---

### Task 10: Nouvelle voie : photo, prises, reconnaissance

**Files:** Create `app/src/ui/capture.js`, `tests/e2e/test_capture.py`

**Interfaces:**
- Consumes : `loadPhoto`, `drawHoldsOverlay` (9), `sampleColor`, `colorName` (1), `detectHolds`, `holdAt`, `addManualHold`, `removeHold` (2), `fingerprint`, `rankCandidates` (4), `saveRouteBundle` (8), `DEFAULT_WALL_HEIGHT_M` (3)
- Parcours dans `#/nouvelle` :
  1. Choix du type (« Bloc » / « Voie »).
  2. « Prendre la photo » : `<input type="file" accept="image/*" capture="environment">`.
  3. « Touche une prise de ta voie » : `sampleColor` puis `detectHolds`, et les prises s'affichent entourées. Si aucune prise n'est trouvée, le message est « Aucune prise trouvée — touche une autre prise ou ajoute-les à la main ».
  4. Mode correction : toucher une prise entourée la retire, toucher ailleurs ajoute une prise manuelle.
  5. Pour une voie (corde) : « Ajouter une photo plus haut ». On recommence les étapes 2 à 4 avec la même couleur ; l'`order` augmente.
  6. Reconnaissance : `rankCandidates` sur la salle courante. S'il y a des candidats, l'écran « C'est une de ces voies ? » propose les vignettes et « Non, c'est une nouvelle voie ». Choisir une vignette ouvre `#/voie/:id/essai`.
  7. Sinon : cotation (champ texte normalisé par `normalizeGrade`, peut rester vide), puis enregistrement et passage à `#/voie/:id`.

- [ ] **Step 1: Tests qui échouent** (images générées par `make_fixtures.py` : mur beige avec 8 prises jaunes et 6 bleues) : un toucher sur une prise jaune donne 8 prises entourées ; retirer et ajouter une prise met le compteur à jour ; l'enregistrement crée la voie et la photo en base ; une deuxième capture de la même image (recadrée de 5 %) propose la voie existante ; la même image dans une autre salle ne propose rien ; une image sans prise de la couleur touchée affiche le message « Aucune prise trouvée ».
- [ ] **Step 2: → FAIL** · **Step 3: Implémenter** · **Step 4: → PASS**
- [ ] **Step 5: Commit** `feat: nouvelle voie par photo`

---

### Task 11: Écran d'une voie, tracé du chemin et essais

**Files:** Create `app/src/ui/route.js`, `app/src/ui/attempt.js`, `tests/e2e/test_route.py`

**Interfaces:**
- Consumes : `addMove`, `undoMove`, `progressAt` (3), `routeStatus` (5), `saveAttempt`, `put`, `deleteRoute` (8), `drawHoldsOverlay` (9)
- `#/voie/:id` : en-tête « Voie {couleur} · {cotation} · {EN COURS|RÉUSSIE|DÉMONTÉE} », puis les photos dans l'ordre avec les prises et les numéros du chemin. Viennent ensuite le sélecteur de membre « ✋G / ✋D / 🦶 », le mode « Tracer mon chemin » (toucher une prise ajoute un mouvement, avec « Annuler » et « Effacer le chemin »), la note éditable et la liste des essais (date, réussi ou non, « Meilleur : n° » via `progressAt`, ▶ vidéo). Les boutons sont « Nouvel essai », « Propose-moi un chemin » (tâche 12), « Marquer démontée / Remettre en cours » et « Supprimer la voie » (avec confirmation).
- `#/voie/:id/essai` : « Réussie ? » (Oui / Non). Si non : « Touche l'endroit où tu es tombé » sur la photo, ce qui donne `fallAt`. Ensuite la note, « Joindre une vidéo » (tâche 13) et « Enregistrer ».

- [ ] **Step 1: Tests qui échouent :** tracer 3 mouvements avec des membres différents, recharger, le chemin est conservé ; « Annuler » retire le dernier ; un essai raté avec chute près de la prise n°2 affiche « Meilleur : 2 » ; un essai réussi fait passer la voie dans « Réussies » à l'accueil ; « Marquer démontée » la déplace dans « Démontées » et l'exclut de la reconnaissance ; supprimer la voie l'enlève de partout.
- [ ] **Step 2: → FAIL** · **Step 3: Implémenter** · **Step 4: → PASS**
- [ ] **Step 5: Commit** `feat: écran voie, chemin et essais`

---

### Task 12: « Propose-moi un chemin »

**Files:** Create `app/src/ui/suggest-panel.js`, `tests/e2e/test_suggest.py`

**Interfaces:**
- Consumes : `suggestPath` (3), `askGemini` (7), `annotatedJpegBase64` (9), réglages (8)
- Le panneau a deux onglets.
  - **« Calcul de l'appli »** : il affiche `suggestPath(...)` en surimpression (numéros en pointillés, passages difficiles en rouge, avec le libellé « Passage clé probable »), et rappelle « Les pieds ne sont pas proposés — à toi de les placer. » Le bouton « Utiliser comme mon chemin » remplace le chemin, après confirmation si un chemin existe déjà.
  - **« Conseils de l'IA »** :
    - Sans clé : un texte explique comment créer une clé gratuite et renvoie aux Réglages.
    - Au premier usage, l'appli demande le consentement : « Ta photo sera envoyée à Google (Gemini). Dans l'offre gratuite, Google peut l'utiliser pour améliorer ses produits. Continuer ? » La réponse est enregistrée dans `geminiConsent`.
    - En cas de succès : les étapes s'affichent sur la photo, avec le passage clé et les conseils, et le bouton « Utiliser comme mon chemin ».
    - En cas d'échec, l'appli affiche un message selon `reason` (`hors_ligne` : « Pas de réseau », `quota` : « Limite gratuite atteinte pour aujourd'hui », `cle_invalide` : « Clé Gemini invalide — vérifie-la dans les Réglages », autres : « L'IA n'est pas disponible »), puis bascule automatiquement sur l'onglet « Calcul de l'appli ».

- [ ] **Step 1: Tests qui échouent** (Gemini simulé par `page.route('**/generativelanguage.googleapis.com/**', …)`) : la suggestion locale s'affiche et « Utiliser comme mon chemin » remplace le chemin ; sans clé, le texte d'aide s'affiche ; la boîte de consentement apparaît une seule fois ; une réponse simulée valide affiche les conseils ; une réponse 429 affiche « Limite gratuite atteinte » et passe sur l'onglet local ; hors ligne affiche « Pas de réseau ».
- [ ] **Step 2: → FAIL** · **Step 3: Implémenter** · **Step 4: → PASS**
- [ ] **Step 5: Commit** `feat: propositions de chemin`

---

### Task 13: Vidéos des essais

**Files:** Create `app/src/media/video.js`, `tests/e2e/test_video.py`, `tests/fixtures/` (petite vidéo WebM de 3 s générée par Chrome dans `make_fixtures.py`, avec un `<canvas>` + `MediaRecorder` lancé par Playwright)

**Interfaces:**
- Produces : `MAX_VIDEO_SECONDS = 75`, `TARGET_HEIGHT = 720`, `TARGET_BITRATE = 2_500_000`, `MAX_RAW_BYTES = 150 * 1024 * 1024`, `class VideoError(code: 'trop_longue'|'trop_lourde'|'illisible')`, `prepareVideo(file, onProgress?: (0..1) => void) -> Promise<{blob, mimeType, durationSec}>`
- Méthode : on lit la durée via `<video>` (`'illisible'` si les métadonnées n'arrivent pas en 10 s), et on refuse au-delà de `MAX_VIDEO_SECONDS`. On réencode par lecture dans un `<video>` muet, dessin sur un canvas de 720 px de haut (ou moins), puis `canvas.captureStream()` et `MediaRecorder` (`video/mp4` si `isTypeSupported`, sinon `video/webm`) à `TARGET_BITRATE`. Si `MediaRecorder` est absent ou échoue, on garde le fichier d'origine s'il fait au plus `MAX_RAW_BYTES`, sinon `'trop_lourde'`.
- UI (dans `attempt.js`) : « Joindre une vidéo » avec `accept="video/*"`, une barre de progression « Compression… », et les messages « Vidéo trop longue — coupe-la à environ 1 minute dans Photos » et « Vidéo trop lourde ». Lecture dans `route.js` via `URL.createObjectURL`.

- [ ] **Step 1: Tests qui échouent :** la vidéo de 3 s est jointe, l'essai enregistré, et la vidéo lisible depuis l'écran de la voie (`video.duration > 2`) ; une vidéo simulée de 90 s affiche « Vidéo trop longue » et rien n'est enregistré.
- [ ] **Step 2: → FAIL** · **Step 3: Implémenter** · **Step 4: → PASS**
- [ ] **Step 5: Commit** `feat: vidéos des essais`

---

### Task 14: Écran des statistiques

**Files:** Create `app/src/ui/stats.js`, `tests/e2e/test_stats.py`

**Interfaces:**
- Consumes : `computeStats` (5)
- `#/stats` : un sélecteur « Bloc / Voie », puis des tuiles (Réussies, En cours, Essais, Meilleure cotation), une courbe de progression (un SVG dessiné à la main : une ligne par mois, axe des cotations via `gradeIndex`, avec le message « Pas encore de voie réussie » si c'est vide) et la liste « Dernières séances ». Toutes salles confondues.

- [ ] **Step 1: Tests qui échouent :** avec des données injectées par `replaceAll`, les tuiles affichent les valeurs attendues du jeu de la tâche 5 ; la bascule Bloc/Voie change les valeurs ; sans données, l'écran affiche « Pas encore de voie réussie ».
- [ ] **Step 2: → FAIL** · **Step 3: Implémenter** · **Step 4: → PASS**
- [ ] **Step 5: Commit** `feat: écran des statistiques`

---

### Task 15: Sauvegarder / Restaurer

**Files:** Modify `app/src/ui/settings.js` ; Create `tests/e2e/test_backup.py`

**Interfaces:**
- Consumes : `packBackup`, `unpackBackup`, `BackupError` (6), `exportAll`, `replaceAll`, `requestPersistence` (8)
- « Sauvegarder » propose un choix « Avec vidéos » / « Sans vidéos », puis crée le fichier `grimpe-AAAA-MM-JJ.grimpe` et le partage via `navigator.share({files})` (sur iPhone, ça permet « Enregistrer dans Fichiers » puis iCloud Drive). Si le partage n'est pas disponible, l'appli déclenche un téléchargement. La clé Gemini **n'est pas** incluse.
- « Restaurer » ouvre un `<input type=file>`, demande « Remplacer toutes les données actuelles ? », puis appelle `unpackBackup` et `replaceAll`. En cas d'erreur, le message est « Ce fichier n'est pas une sauvegarde Grimpe valide » et les données actuelles ne sont pas touchées.
- Au démarrage, `app.js` appelle `requestPersistence()` une fois.

- [ ] **Step 1: Tests qui échouent :** sauvegarder « Avec vidéos », vider la base, restaurer → voies, photos, essais et vidéos identiques ; « Sans vidéos » → les essais n'ont plus de vidéo lisible, sans plantage, avec la mention « vidéo non sauvegardée ». **Review Focus 4 :** restaurer un fichier `.grimpe` coupé en deux affiche le message d'erreur, et les données existantes sont inchangées.
- [ ] **Step 2: → FAIL** · **Step 3: Implémenter** · **Step 4: → PASS**
- [ ] **Step 5: Commit** `feat: sauvegarde et restauration`

---

### Task 16: Mise en ligne et guide d'installation

**Files:** Create `.github/workflows/pages.yml`, `INSTALLATION.md`, `README.md` ; Modify `app/sw.js` (vérifier que `ASSETS` est complet)

**Interfaces:**
- `pages.yml` : sur un push sur `main`, d'abord `node --test tests/core/`, puis `actions/upload-pages-artifact` avec `path: app`, puis `actions/deploy-pages`. Tous les chemins de l'appli sont relatifs, pour marcher sous `https://<compte>.github.io/<depot>/`.
- `INSTALLATION.md` (en français, pour quelqu'un qui ne code pas) explique : créer un compte GitHub gratuit ; recevoir le dépôt ; activer Pages (Source : GitHub Actions) ; ouvrir l'adresse dans Safari, puis Partager → « Sur l'écran d'accueil » ; créer une clé Gemini gratuite dans Google AI Studio et la coller dans Réglages ; faire une sauvegarde régulière vers iCloud Drive ; **ne jamais changer l'adresse de l'appli**.

- [ ] **Step 1: Test qui échoue :** `tests/e2e/test_assets.py` vérifie que chaque fichier de `app/` (sauf les `.map`) figure dans `ASSETS`, et que l'appli servie depuis un sous-chemin `/grimpe/` charge l'accueil sans erreur 404.
- [ ] **Step 2: → FAIL** · **Step 3: Implémenter** · **Step 4: → PASS** (et toute la suite : `node --test tests/core/ && pytest tests/e2e -q`)
- [ ] **Step 5: Commit** `chore: mise en ligne GitHub Pages et guide d'installation`
