# Nouveaux documents CDIS — audit d'intégration incrémentale (26/11/2026)

Source : dossier extrait fourni sous `document de referrence/`, conservé intact. Inventaire local : 7 DOCX et 16 PDF (45 pages). Texte et tableaux Word extraits, pages PDF rendues et inspectées, OCR arabe local utilisé comme aide ; une lecture visuelle n’est pas une validation exhaustive. Aucun ZIP original n’a été comparé.

Point de départ : `main` et `origin/main` concordaient sur `633ab24`. Le brouillon PR #1 (`a4d80af`, 12 commits en avance) a fourni des définitions, tests et une première matrice. Intégration sélective dans `work/cdis-local-integration` : le fichier API de la PR contenait des doublons de routes, donc seules les modifications requises ont été réappliquées sur l’API locale.

## Règle de migration

Ne pas recréer les formulaires F01 à F15. Conserver leurs identifiants et versions, leurs soumissions précédentes, le moteur de saisie, la pseudonymisation, les politiques RBAC/ABAC et la carte de parcours. Les ajouts F16 à F22 sont des **supports professionnels**, non des diagnostics automatiques. Le plan d'intervention et les décisions restent sous contrôle humain.

| Pièce                                                                     | Contenu                                                                                                                | Décision                                                                                                    |
| ------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| 01 Guide des procédures                                                   | Préparation de cycle, prospection, admission, équipes pluridisciplinaires, observation, plan, activités et intégration | **Référence métier** : rapprocher du workflow existant ; pas un nouveau formulaire                          |
| 02 Schéma des étapes                                                      | Organisation locale du CDIS                                                                                            | Référence de comparaison ; conserver les **5 étapes du défi officiel** visibles dans MASAR                  |
| 03 Convocation et contact                                                 | Convocation et liaison                                                                                                 | Déjà F03 / F04                                                                                              |
| 04 Dossier social                                                         | Données d'environnement et de famille                                                                                  | Déjà F15 ; contrôler champ par champ                                                                        |
| 05 Projet éducatif individualisé                                          | Objectifs, interventions et moyens                                                                                     | Déjà F13                                                                                                    |
| 06 Projet individuel de formation                                         | Objectifs et programmes formatifs                                                                                      | Déjà F14                                                                                                    |
| 07 Intervention éducative                                                 | Observations et suivi                                                                                                  | Déjà F02                                                                                                    |
| 08 Guide de l'entretien                                                   | Entretien individuel                                                                                                   | Déjà F01                                                                                                    |
| 09 Registre d'activités                                                   | Plan quotidien, entrée, évaluations, cadeaux et orientation                                                            | Réutiliser F06–F11 et les séances ; disposition imprimée exacte non intégrée                                |
| 10 Fiche de suivi                                                         | Entrées éducatives datées                                                                                              | Déjà F05                                                                                                    |
| 11 Dossier pédagogique de l'enfant                                        | Historique éducatif et évaluations                                                                                     | Dossier central, F02/F08/F13 : **vue agrégée**, éviter doublon                                              |
| 12 Projet de vie                                                          | Souhaits, acquis, cinq choix d’avenir et avis professionnels                                                           | **Nouveau F16** ; pas de routage ni de liaison automatique aux objectifs                                    |
| 13 Feuille de présence                                                    | Présences quotidiennes agrégées par mois                                                                               | Réutiliser le module séances/présences ; impression mensuelle dédiée à prévoir                              |
| 14 Tableaux de suivi                                                      | Dates, thème, public, effectif, lieu et encadrement                                                                    | Réutiliser les vues de sessions ; format collectif exact non reproduit                                      |
| 15 Emploi du temps                                                        | Planning hebdomadaire par créneau                                                                                      | Calendrier existant ; impression dédiée non reproduite                                                      |
| 16 Grille d'observation                                                   | Observation longitudinale à niveaux descriptifs                                                                        | **Nouveau F17**, adaptation éducative ; ne pas recopier les axes confidentiels du scan ni calculer de score |
| 17 Fiche d'évaluation psychologique                                       | Évaluation initiale et synthèse                                                                                        | Déjà F12                                                                                                    |
| 18 Dossier psychologique                                                  | Anamnèse, observations cliniques, évaluations et synthèse                                                              | **Nouveau F18**, réservé à un professionnel autorisé ; transcription structurée simplifiée et à vérifier    |
| 19 Situation psychologique                                                | Dimensions comportementale, affective et relationnelle                                                                 | **Nouveau F19**                                                                                             |
| 20 Projet individuel psychologique                                        | Objectifs, méthode, durée et obstacles                                                                                 | **Nouveau F20** ; méthodologie et moyens réunis dans une grille, à confirmer                                |
| 21 Programme individuel psychologique                                     | Programmation des interventions                                                                                        | **Nouveau F21**                                                                                             |
| 22 Plan d'accompagnement psychologique et de modification du comportement | ABC, objectifs, observations longitudinales et bilan                                                                   | **Nouveau F22**, saisie professionnelle et historique ; pas de risque calculé                               |
| 23 Invitation au concours                                                 | Annonce d'événement                                                                                                    | Hors du dossier individuel ; **référence**, pas un formulaire enfant                                        |

### Détails métier nouveaux (source 01)

Le guide de Siliana décrit notamment :

- des réunions de préparation après le cycle précédent, des actions de mobilisation/repérage en lien avec les partenaires, et une continuité de recrutement au cours de l'année ;
- un accueil après rendez-vous, un entretien individuel avec la commission, et des décisions humaines pouvant porter sur l'admission, un retour scolaire, une orientation en formation ou une consultation médicale ;
- l'ouverture des dossiers sociaux et psychologiques pour les enfants admis, avec présentation du règlement du centre ;
- une observation pluridisciplinaire dans les ateliers et les entretiens, le regroupement initial et sa révision selon les observations ;
- la construction de projets individuels complémentaires : éducatif, formatif, psychologique et social ;
- le suivi des activités et des évaluations du cycle puis les décisions d'orientation et d'intégration.

Ce découpage local n'impose pas une nouvelle numérotation globale des étapes officielles de MASAR. Des documents complémentaires de cycle, d'accueil et de commission pourront être ajoutés comme événements ou vues, sans imposer un passage obligatoire tant qu'il n'est pas validé pour les autres CDIS.

## Contrôles indispensables avant démo

1. **Autorisation backend** : F18–F22 doivent être catégorisés `psychological` dans le registre PostgreSQL ; la restriction frontend n'est pas une frontière de sécurité.
2. **Identité** : noms uniquement dans le dossier protégé ; les listes, historiques et cartes restent au code enfant.
3. **Provenance** : conserver les documents originaux inchangés et associer chaque modèle à son origine.
4. **Versioning** : les évaluations et projets ne doivent jamais effacer les versions validées.
5. **Validation humaine** : aucune inférence clinique, décision sur le mineur ou scoring comportemental automatique.
6. **Import seed** : exécuter `node scripts/export-seed.mjs` pour générer les 22 définitions de formulaires, puis synchroniser le registre de la base selon la procédure locale. Ne jamais réinitialiser les dossiers réels ou les données non synthétiques.
7. **Exclusions** : les F18–F22 sont exclus de l’index de recherche et du corpus des synthèses ; aucune suggestion ne traite leur contenu. Toute publication ou orientation reste humaine.

## À compléter après validation terrain

- Validation champ à champ des correspondances après inspection des scans ; les adaptations éducatives et cliniques ne sont pas des fac-similés.
- F18 : le PoC couvre l’orientation et l’entretien, l’histoire familiale et médicale, le développement, l’observation clinique, les épreuves et le plan du spécialiste. Faire valider le regroupement des grilles fines (développement, autonomie, vie quotidienne, résultats de tests) et des classifications cliniques. Les identifiants et les photos de la pièce ne sont pas repris.
- Grilles exactes de présence, de programme horaire et de suivi collectif : privilégier une vue métier puis une impression, plutôt qu'un doublon de stockage.
- Répartition des tâches par fonction et droits de lecture réels sur dossiers psychologiques.
- Intégration éventuelle du projet de vie dans les recommandations _uniquement à partir de souhaits exprimés et d'objectifs validés_.

Le catalogue décrit des supports de démonstration synthétiques, pas des formulaires certifiés pour traiter des dossiers réels.

## Vérifier en local

Depuis la racine, avec l’environnement Python existant et Docker Desktop. Si le port Windows 55432 est indisponible, choisir un port libre avant de lancer les commandes, par exemple `$env:POSTGRES_PORT = '55921'`. Le conteneur reste lié à `127.0.0.1`. N’utiliser qu’une base de démonstration synthétique.

```powershell
docker compose up -d --wait db
.\.venv\Scripts\python.exe -m backend.bootstrap
.\scripts\start-local.ps1 -AiMode demo
```

Contrôles : `npm run lint`, `npm test`, `npm run build`, puis `.\.venv\Scripts\python.exe -m pytest backend/tests -q` (le harnais crée sa propre base). Avec l’API de démonstration démarrée sur le même port d’API que celui configuré dans Vite : `npx playwright test tests/e2e/cdis-forms.spec.ts`. Ce test écrit un brouillon synthétique : exécuter Playwright sur une instance de démonstration jetable.

## Fichiers de l’incrément

- API et données : `backend/api/app.py`, `backend/case_management/__init__.py`, `backend/seed.py`, `database/migrations/versions/021_cdis_specialist_forms.py`, `database/seed_data/demo.json`, `docker-compose.yml`.
- Parcours et index : `backend/journey/__init__.py`, `backend/journey/summary_evidence.py`, `backend/workers/indexer.py`.
- Interface et services : `src/data/form-definitions/additional.ts`, `src/data/form-definitions/index.ts`, `src/features/cases/CaseDetail.tsx`, `src/features/documents/Documents.tsx`, `src/services/accessPolicy.ts`, `src/services/actions.ts`, `src/services/forms.ts`.
- Tests : `backend/tests/test_cdis_forms.py`, `tests/business.test.ts`, `tests/intelligence.test.ts`, `tests/cdis-documents.test.ts`, `tests/e2e/cdis-forms.spec.ts`.
- Documentation : `docs/CDIS_NEW_DOCUMENTS_AUDIT.md`, `docs/FORM_CATALOG.md`, `docs/IMPLEMENTATION_STATUS.md`, `docs/QUESTIONS_TO_VALIDATE.md`.
