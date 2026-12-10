# MASAR — version finale

Cette version regroupe les dernières mises à jour de l’accueil, de la recherche et de l’aide intégrée.

## Recherche

- La recherche de l’accueil est corrigée : elle trouve les enfants, les formulaires (F01–F22) et les pages autorisés.
- Recherche multilingue : un nom peut être saisi en arabe, en français ou en derja translittérée (par exemple « rasm » ou « 7ikaya »). La correspondance phonétique rapproche les écritures (`backend/retrieval/phonetic.py`, `src/services/phonetic.ts`).
- Les suggestions s’affichent pendant la saisie, groupées par type (enfants, pages et onglets).

## Accueil

- Titre « Parcours de l’enfant » centré, recherche, puis les cinq étapes avec le nombre d’enfants par étape.
- La page tient sur un seul écran, du téléphone (360 × 640) au grand écran (2560 × 1440), en arabe (RTL) et en français (LTR).
- Les cartes d’étape sont resserrées : « Voir les enfants » reste proche du titre et du nombre.

## Guide d’utilisation

- Section repliable en bas de l’accueil, fermée par défaut, avec le numéro de version de l’application.
- Une fois ouverte : vidéo de prise en main en arabe ou en français et six étapes d’utilisation. Les vidéos sont dans `public/guide/`.
- Le guide reste ouvert quand l’accueil se recharge après son premier chargement de données.

## Tests

- `backend/tests/test_phonetic.py` et `tests/phonetic.test.ts` : correspondance phonétique arabe, français et derja.
- `tests/landing-search.test.tsx` : recherche et suggestions de l’accueil.

## Points connus

- La saisie vocale fonctionne avec `-AiMode local` et le modèle vocal installé (`scripts/install-models.ps1`). En mode `demo`, elle est indiquée comme indisponible.
- Juste après le chargement de l’application, la première liste de suggestions peut afficher « Enfant · code » au lieu du nom ; les noms apparaissent à la recherche suivante.
