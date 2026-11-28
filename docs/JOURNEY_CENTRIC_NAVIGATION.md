# Navigation centrée sur le parcours

## Inventaire

| Zone | Changements |
| --- | --- |
| Connexion et barre supérieure | L’entrée par gouvernorat et centre, le formulaire de connexion et la recherche globale centrée sont conservés. Le profil ouvre le Tableau de bord, le Calendrier, les Tâches, le Forum et les fonctions autorisées de session et d’administration. |
| Accueil | Un champ enfant et un filtre par groupe remplacent les filtres d’étape et les boutons autour du parcours. Les résultats correspondants apparaissent sous les champs pendant une recherche. |
| Dossier | Le clic sur un résultat ouvre le dossier central autorisé. Le dossier actif est prioritaire. Les autres dossiers et les cycles sont accessibles dans l’historique. |
| Route et repères | Le tracé 3D s’affiche directement. Les cinq repères et les commandes de caméra sont intégrés à la carte. La géométrie en perspective sert à la vue des synthèses. Le repli SVG interactif s’active automatiquement si WebGL échoue. |
| Étape | Les fonctions du panneau latéral sont ouvertes dans une page dédiée. La page regroupe synthèse, sous-étapes, documents, objectifs, recommandations, suivi, groupes et présences. La Bibliothèque éducative est la première ressource de l’étape 3. |
| Enregistrement | L’étape collective 1 ouvre le formulaire à tous les rôles hormis l’administrateur national. Après inscription, le dossier s’ouvre dans la vue professionnelle ou dans la vue régionale par code. Le code en attente reste signalé. |
| Recommandations | Le moteur central fournit le contexte et les preuves. Le panneau affiche jusqu’à trois propositions au départ. Il se développe sur place et ouvre le studio existant pour la revue des ressources. Les autres espaces gardent leurs accès contextuels. |
| Aide et apparence | Aucun accès d’aide ni vidéo d’aide arabe appropriée n’a été trouvé. La tâche utilise le thème clair. Les anciennes variantes sombres multipliaient les couleurs locales et les surfaces claires fixes. |

## Routes

| Route | Vue |
| --- | --- |
| `/child-journey` | Accueil professionnel ou administratif après identification. |
| `/child-journey/stages/:stageId` | Repère collectif 1 à 5. L’étape 1 offre l’inscription aux professionnels habilités. |
| `/cases/:caseId` | Dossier autorisé avec le parcours horizontal et les actions d’accompagnement. |
| `/cases/:caseId/stages/:stageId` | Étape dédiée sous garde de dossier. |
| `/administration/cases/:childCode` | Dossier administratif par code et cycles ou dossiers dans le périmètre. |
| `/documents/:caseId/:formId` | Formulaire existant et versions autorisées. |
| `/child-journey/:caseId[?stage=N]` | Ancien lien redirigé sous la même garde vers le dossier ou l’étape. |
| `/cases?new=1` | Ancien lien d’inscription qui redirige vers l’étape collective 1. |

Le bouton Retour utilise l’historique interne visité pendant la session de navigation. En lien direct, une étape revient au dossier et un formulaire revient à son étape ou aux documents du dossier. Le retour depuis le choix de centre reprend la destination interne depuis le profil. Les saisies non enregistrées demandent une confirmation dans les formulaires, l’inscription, les revues d’étape, les observations, les notes du projet et l’éditeur d’identité.

## Fichiers principaux

| Domaine | Fichiers |
| --- | --- |
| Navigation | `src/app/App.tsx`, `src/components/layout/Shell.tsx`, `src/components/layout/WorkspaceBack.tsx`, `src/components/layout/journey-shell.css`, `src/features/authentication/AuthGuards.tsx`, `src/features/authentication/entryContext.ts` |
| Accueil et dossier | `src/features/child-journey/ChildJourneyPage.tsx`, `AssignedChildrenJourneyOverview.tsx`, `AdministrationJourneyOverview.tsx`, `CaseJourneyRoadmap.tsx`, `src/features/cases/CaseDetail.tsx`, `CaseContextActions.tsx`, `CaseList.tsx` |
| Étapes et rendu | `src/features/child-journey/JourneyStagePage.tsx`, `StageSummary.tsx`, `TunisiaMap3D.tsx`, `TunisiaScene.ts`, `TunisiaWebGL.tsx`, `JourneyPath3D.ts`, `mapGeometry.ts`, `journey-workspace.css`, `JourneyTimeline.tsx`, `RehabilitationCycleHistory.tsx` |
| Formulaires et recommandations | `src/features/documents/Documents.tsx`, `src/hooks/useUnsavedChanges.tsx`, `src/features/recommendations/StageContextualRecommendations.tsx`, `Recommendations.tsx` |
| Backend | `backend/api/app.py`, `backend/journey/__init__.py`, `backend/journey/catalogue.py`, `backend/privacy/__init__.py`, `backend/administration/routes.py`, `backend/administration/__init__.py`, `database/migrations/versions/028_admin_journey_cases.py` |
| Contrôles | `backend/tests/test_journey_centric_navigation.py`, `tests/child-journey.test.tsx`, `tests/journey-workflow.test.tsx`, `tests/stage-recommendations.test.tsx` et les scénarios sous `tests/e2e/` |

## Autorisations et état documentaire

- `POST /api/v1/journeys/assigned/search` applique les droits de dossier, groupe et identité. La saisie éphémère ne figure pas dans l’URL. Les résultats utilisent les codes enfants.
- `GET /api/v1/admin/journeys/cases` combine code et groupe à l’intérieur du périmètre serveur. `GET /api/v1/admin/cases/:childCode` expose l’historique administratif minimal.
- `GET /api/v1/cases/:caseId/journey/stages/:stageId` rassemble les documents et métadonnées autorisés. Les formulaires restreints sont indiqués par leur libellé de catalogue. La demande d’accès apparaît lorsque le service l’autorise. Les rendez-vous d’entretien autorisés renseignent la date ou l’échéance de la sous-étape correspondante.
- Les liens d’édition transmettent l’étape à l’éditeur existant et les brouillons sont enregistrés dans le cycle courant. Les ouvertures de versions par le parcours revérifient les droits et utilisent la lecture seule. L’historique conserve les versions autorisées des cycles précédents.
- `POST /api/v1/cases/:caseId/journey/stages/:stageId/review` enregistre la validation ou réouverture motivée de l’étape courante du cycle pour les étapes 1 à 3. La validation devient verte après lecture de la projection persistée. Les décisions et versions précédentes restent consultables.
- Les étapes 4 et 5 présentent les éléments historiques autorisés. Le workflow institutionnel des transitions et les pièces requises restent à confirmer.
