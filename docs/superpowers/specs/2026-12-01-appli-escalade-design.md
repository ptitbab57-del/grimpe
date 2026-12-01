# Appli d'escalade « type Strava » — Fiche de conception

*Date : 1er décembre 2026 · Pour : Pablo · Statut : à valider*

## 1. L'idée et pourquoi

Pablo grimpe en salle. Il veut une appli sur son iPhone, un genre de Strava pour l'escalade, qui garde une trace de chaque voie qu'il essaie.

Le besoin principal : **quand il ne finit pas une voie pendant la séance, il veut pouvoir l'étudier chez lui**. Il veut voir par où passer et repérer le passage clé, celui où il bloque, pour la réussir la fois suivante. Les statistiques et l'historique de ses dernières performances viennent en plus.

## 2. Comment ça se passe pour Pablo

1. **En salle, devant une voie** : il ouvre l'appli et prend la voie en photo.
2. L'appli **repère automatiquement les prises de la couleur de la voie** et les entoure sur la photo.
3. Pablo **touche les prises dans l'ordre** pour tracer son chemin. Pour chaque prise, il indique main gauche, main droite ou pied.
4. Il note la **cotation**, le **résultat de l'essai** (réussie ou non) et, s'il tombe, **l'endroit de la chute**, qui sert de repère pour le passage clé.
5. Il peut ajouter une **note** (ex. « pied haut avant la 5 ») et **joindre une vidéo** de son essai.
6. Une voie non finie reste dans **« En cours »**.
7. **Chez lui**, il rouvre la voie : photo annotée, chemin, passage clé, notes et vidéos. Il peut **modifier son chemin**.
8. **À la séance suivante**, il reprend la voie en photo. L'appli **reconnaît que c'est une voie déjà enregistrée** et lui propose d'y ajouter un nouvel essai.

### Écran d'une voie (esquisse)

```
┌─────────────────────────────┐
│  Voie jaune · 6a · EN COURS │
│  ┌───────────────────────┐  │
│  │   [photo du mur]      │  │
│  │      ⑤◯               │  │
│  │   ④◯     ◯⑥  ✕ chute  │  │
│  │      ③◯               │  │
│  │  ②◯                   │  │
│  │     ①◯ (départ)       │  │
│  └───────────────────────┘  │
│  ✋G ✋D 🦶 : main/pied     │
│  📝 « pied haut avant ⑤ »   │
│  🎥 Vidéo essai du 28/11    │
│  Essais : 4 · Meilleur : ⑤  │
└─────────────────────────────┘
```

## 3. Objectifs

- Enregistrer une voie à partir d'une photo, avec les prises repérées automatiquement selon la couleur.
- Tracer et modifier le chemin (ordre des prises, main gauche / main droite / pied).
- Noter chaque essai : date, réussi ou non, endroit de la chute, note, vidéo facultative.
- Retrouver une voie déjà enregistrée en la reprenant en photo.
- Afficher les stats et l'historique : voies finies et en cours, nombre d'essais par voie, progression en cotation, dernières séances.
- Fonctionner dans la salle même sans réseau.

## 4. Ce que l'appli ne fait pas (non-objectifs)

- **Pas de partage ni de comptes** : l'appli est uniquement pour Pablo. Pour les potes, ce serait une deuxième étape, avec comptes et serveur.
- **Pas de chemin imposé** : c'est Pablo qui décide de son chemin. L'appli peut lui *proposer* un chemin quand il bloque (voir section 8), mais ce n'est qu'une suggestion, qu'il peut modifier ou ignorer.
- **Pas de base de voies fournie par la salle** : la base se construit au fil des séances de Pablo.
- **Pas d'App Store** et pas de version Android dédiée.
- **Pas d'escalade en falaise** pour l'instant : l'appli est pensée pour la salle, avec des prises de couleur.

## 5. Ce qui ferait échouer le projet (anti-objectifs)

- Une appli **payante**, sous quelque forme que ce soit : abonnement, compte développeur, hébergement.
- Une appli **trop lente ou trop pénible à utiliser en salle**, entre deux essais. Enregistrer un essai sur une voie connue doit se faire en quelques touches.
- **Perdre les données** de Pablo sans moyen de les récupérer.
- Une détection de prises si mauvaise qu'il faut tout corriger à la main à chaque fois.

## 6. Contraintes

- **Gratuit.**
- **iPhone 17 Pro de Pablo, avec Safari.** Le téléphone est assez puissant pour repérer les prises directement sur l'appareil.
- **Bloc et voie avec corde** : Pablo pratique les deux. Les murs de voie font 12 à 15 m, ceux de bloc 4 à 5 m.
- **Dans sa salle, chaque voie a sa propre couleur** : toutes les prises d'une couleur sur un mur forment une seule voie. La détection par couleur suffit donc à isoler la voie.
- **Pablo ne code pas** : c'est Claude qui construit l'appli, et l'installation doit être simple pour lui (ouvrir un lien, puis « Ajouter à l'écran d'accueil »).
- **Tout est stocké sur le téléphone**, aucun serveur pour les données.
- Les salles d'escalade ont souvent un réseau faible, donc l'appli doit marcher hors connexion une fois installée.

## 7. Façons de la construire (approches)

| Approche | Avantages | Inconvénients |
|---|---|---|
| **1. Appli web installable (retenue)** | Gratuite, pas de Mac ni d'App Store, s'installe avec un lien, marche hors ligne, accès à la caméra et aux vidéos | Un peu moins fluide qu'une vraie appli |
| 2. Vraie appli iPhone (native) | La plus fluide, meilleure caméra | Il faut un Mac. Gratuitement, l'appli expire au bout de 7 jours, sinon il faut payer 99 €/an |
| 3. Vraie appli iPhone + Android | Présente dans les deux stores | Le plus long à faire, et payant |

**Choix de Pablo : approche 1**, parce que l'appli doit être gratuite. Comme elle n'est que pour lui, plus besoin de serveur ni de comptes.

## 8. Ce qui est décidé

- Appli web installable sur l'écran d'accueil de l'iPhone.
- Pour une seule personne, sans comptes.
- Données (photos, vidéos, essais) **stockées sur le téléphone**.
- Repérage automatique des prises par couleur, puis chemin tracé par Pablo.
- Chute ou passage clé marqué par Pablo, notes et vidéos jointes.
- Reconnaissance d'une voie déjà enregistrée à partir d'une nouvelle photo.
- **Bouton « Sauvegarder / Restaurer »** qui exporte toutes les données dans un fichier que Pablo garde sur iCloud Drive. C'est la protection contre la perte du téléphone ou l'effacement des données par iOS.

### Proposer un chemin quand Pablo bloque (choix de Pablo : les deux options)

Sur l'écran d'une voie, un bouton **« Propose-moi un chemin »** donne deux types de suggestion, toujours affichées comme des suggestions que Pablo peut transformer en son propre chemin ou ignorer :

1. **Suggestion calculée par l'appli (hors ligne, gratuite)** : à partir de la position des prises détectées, de la taille et de l'envergure de Pablo (saisies une fois dans les réglages), l'appli propose un enchaînement du bas vers le haut, en alternant main gauche et main droite, sans écart hors de portée. Elle signale les grands écarts comme passages clés probables.
2. **Suggestion par une IA qui analyse la photo (en ligne)** : l'appli envoie la photo annotée à une IA, qui répond avec un chemin et des conseils de technique en texte. Pour rester gratuit, elle utilise l'offre gratuite de l'API Gemini de Google, avec une clé personnelle créée par Pablo sur son compte Google et enregistrée dans les réglages de l'appli.
   - Cette offre gratuite a des quotas plus bas et peut changer. Quand l'IA n'est pas disponible (pas de réseau, quota dépassé, offre modifiée), l'appli le dit clairement et propose la suggestion n°1 à la place.
   - Dans l'offre gratuite, Google peut se servir des photos envoyées pour améliorer ses produits. L'appli l'indique à Pablo avant le premier envoi.
   - Le modèle d'IA précis reste au choix du constructeur, parmi ceux qui acceptent les images dans l'offre gratuite au moment de la construction.

### Choix faits par Claude (à vérifier par Pablo)

- **Bloc ou voie** : chaque voie est classée « bloc » ou « voie ». Les cotations et les stats sont séparées entre les deux, puisque les échelles de cotation diffèrent. Pablo saisit lui-même la cotation affichée par la salle.
- **Grands murs (voie avec corde)** : la photo est prise avec l'appareil photo de l'iPhone, ce qui permet d'utiliser l'ultra grand-angle et le zoom. Pour une voie, Pablo peut ajouter **plusieurs photos** (ex. bas, milieu, haut), chacune avec ses prises numérotées dans la suite de la précédente. Les photos ne sont pas assemblées automatiquement en une seule, c'est trop complexe et pas nécessaire.
- **Salles** : chaque voie est rattachée à une salle. Pablo peut en avoir plusieurs, et la reconnaissance ne compare qu'avec les voies de la salle où il se trouve.
- **Voies démontées** : les salles changent leurs voies régulièrement, donc une voie peut être marquée « démontée ». Elle sort alors de « En cours » et de la reconnaissance, mais reste dans l'historique et les stats.
- **Vidéos** : elles sont gardées dans l'appli, mais compressées à l'ajout et limitées à des extraits courts (environ 1 minute). Comme ça, le stockage et le fichier de sauvegarde restent raisonnables. La sauvegarde propose deux options, « avec vidéos » et « sans vidéos », pour qu'une sauvegarde légère reste toujours possible.
- **Hébergement** : l'appli est publiée sur un hébergement gratuit de site statique (ex. GitHub Pages), sur un compte au nom de Pablo, pour que son adresse ne change jamais. Si l'adresse changeait, les données ne seraient plus accessibles sans restaurer une sauvegarde. Claude se charge de la publication et des mises à jour.

## 9. Laissé au choix du constructeur

- Les technologies précises : framework web, bibliothèque de traitement d'image, base de données locale du navigateur.
- La méthode de repérage des prises : par exemple, Pablo touche une prise de la voie pour indiquer la couleur, puis l'appli trouve les zones de même couleur. L'utilisateur doit pouvoir **ajouter ou retirer une prise** si la détection se trompe.
- La méthode de reconnaissance d'une voie déjà enregistrée : par exemple, comparer la photo aux photos existantes de la même salle et de la même couleur, et proposer les 2 ou 3 voies les plus ressemblantes pour que Pablo confirme. Une confirmation de Pablo est acceptable, il n'est pas nécessaire que la reconnaissance soit automatique à 100 %.
- Le format du fichier de sauvegarde.
- Où héberger les fichiers de l'appli : n'importe quel hébergement gratuit de site statique, puisque l'appli elle-même ne stocke rien en ligne.
- Le design visuel : clair, lisible en salle, gros boutons utilisables avec les doigts pleins de magnésie.
