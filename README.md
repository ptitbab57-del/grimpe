# Grimpe

Appli web installable (iPhone) pour suivre ses voies d'escalade : photo de la voie, prises
repérées par couleur, chemin tracé à la main, essais avec vidéo, propositions de chemin
(calcul local ou Gemini), statistiques. Tout est stocké sur le téléphone (IndexedDB).

- Conception : `docs/superpowers/specs/2026-12-01-appli-escalade-design.md`
- Plan : `docs/superpowers/plans/2026-12-01-appli-escalade.md`
- Installation (pour Pablo) : `INSTALLATION.md`

## Développement

Aucune dépendance npm : JavaScript pur, servi tel quel depuis `app/`.

```bash
python3 -m http.server 8000          # puis http://localhost:8000/app/
node --test 'tests/core/*.test.mjs'  # logique
python3 -m pytest tests/e2e -q       # parcours dans Chrome (Playwright, émulation iPhone)
python3 tools/make_icons.py          # régénérer les icônes
```

La publication sur GitHub Pages se fait à chaque push sur `main` (`.github/workflows/pages.yml`).
