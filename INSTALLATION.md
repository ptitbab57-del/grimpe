# Installer Grimpe sur ton iPhone

Grimpe est une appli web : elle s'installe depuis Safari, sans App Store, et elle est gratuite.
Tes voies, photos et vidéos restent **uniquement sur ton téléphone**.

## 1. Mettre l'appli en ligne (une seule fois)

1. Crée un compte gratuit sur [github.com](https://github.com) (si tu n'en as pas).
2. Récupère le dépôt « appli-escalade » sur ton compte (Claude peut t'aider à l'envoyer).
3. Dans le dépôt : **Settings → Pages → Build and deployment → Source : GitHub Actions**.
4. Attends 1 à 2 minutes. L'adresse de ton appli s'affiche dans **Settings → Pages**.
   Elle ressemble à `https://ton-pseudo.github.io/appli-escalade/`.

> ⚠️ **Ne change jamais cette adresse** (ne renomme pas le dépôt, ne supprime pas le compte).
> Tes données sont liées à l'adresse : si elle change, il faudra restaurer une sauvegarde.

## 2. Installer l'appli sur l'iPhone

1. Ouvre l'adresse dans **Safari**.
2. Touche le bouton **Partager** (le carré avec une flèche).
3. Choisis **« Sur l'écran d'accueil »**, puis **Ajouter**.
4. Ouvre Grimpe depuis l'icône : elle marche ensuite même sans réseau dans la salle.

## 3. Activer les conseils de l'IA (facultatif)

1. Va sur [Google AI Studio](https://aistudio.google.com/apikey) avec ton compte Google.
2. Crée une clé API (gratuite) et copie-la.
3. Dans Grimpe : **Réglages → Clé Gemini**, colle la clé, puis **Enregistrer les réglages**.

Bon à savoir : dans l'offre gratuite, Google peut utiliser les photos envoyées pour améliorer
ses produits, et les limites d'utilisation peuvent changer. Sans réseau ou si la limite est
atteinte, Grimpe utilise automatiquement son propre calcul de chemin.

## 4. Sauvegarder (important)

Toutes les 2 ou 3 semaines : **Réglages → Sauvegarder**, puis **Enregistrer dans Fichiers → iCloud Drive**.
Pour récupérer tes données (nouveau téléphone, données effacées) : **Réglages → Restaurer**
et choisis le fichier `.grimpe`.
