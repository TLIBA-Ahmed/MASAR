# MASAR | مسار

Version finale : voir les [notes de version](docs/RELEASE_NOTES_FINAL.md).

PoC Full Stack local pour les CDIS. La connexion de démonstration demande seulement le nom et le mot de passe. L’accueil professionnel présente les cinq étapes et la recherche intelligente. Une étape ouvre la liste des dossiers concernés ; choisir un dossier ouvre son parcours central, puis ses pages d’étape. Les formulaires sont regroupés dans les onglets de l’étape et l’assistant apparaît dans son contexte. Le menu du profil ouvre le Tableau de bord, le Calendrier, les Tâches et le Forum. Arabe RTL par défaut, français LTR et vingt-deux formulaires de référence F01–F22. Les données de démonstration sont synthétiques et e-Houwiya reste déconnecté.

PostgreSQL/pgvector fait autorité. FastAPI résout les sessions, affectations, scopes et permissions ; RLS complète l'autorisation métier. Le navigateur conserve les préférences d'interface. L'ancienne base IndexedDB reste préservée et n'est pas un fallback du backend.

## Démarrage sur Windows

Prévoir Node.js 22.12+, Python 3.13/3.14, `uv` et Docker Desktop en mode Linux. Les caches et fichiers temporaires sont placés dans le projet sur D:. Ne pas supprimer de fichiers personnels si C: est plein.

```powershell
npm ci
powershell -ExecutionPolicy Bypass -File scripts/setup-local.ps1
```

Ce script génère les secrets locaux sans les afficher, démarre PostgreSQL, applique les migrations et initialise le dataset sans réinitialiser les données existantes.

Les modèles ont été installés et testés sur cette machine. Pour une nouvelle installation :

```powershell
powershell -ExecutionPolicy Bypass -File scripts/install-models.ps1
```

Le script vérifie d'abord les tests d'autorisation, télécharge seulement les artefacts publics épinglés puis effectue les essais CPU bilingues. Il ne transmet aucune donnée métier. Pour lancer les services locaux :

```powershell
powershell -ExecutionPolicy Bypass -File scripts/start-local.ps1 -AiMode local
```

Ouvrir **http://127.0.0.1:5173/** et se connecter avec un nom de profil synthétique et son mot de passe de démonstration. Les processus sont masqués ; les journaux et PID lancés sont dans `.tmp/services`. Un service déjà présent sur un port n'est pas arrêté. Les commandes séparées sont dans [DEPLOYMENT.md](docs/DEPLOYMENT.md).

Le port API natif est configurable avec `MASAR_API_PORT` dans `.env` (8000 par défaut), partagé par le proxy Vite et `start-local.ps1`. L’option `-FrontendPort 5178` sélectionne un autre port Vite. Quand il démarre l’API, le script autorise `localhost` et `127.0.0.1` sur le port Vite choisi. Pour un démarrage manuel, renseigner `MASAR_LOCAL_FRONTEND_PORT` avant de lancer l’API.

`-AiMode demo` active un moteur déterministe clairement identifié. `-AiMode local` exige les modèles locaux ; une indisponibilité est signalée, sans relais cloud. Pour vérifier l'état des services locaux, exécuter `.\.venv\Scripts\python.exe scripts/status-local.py`.

## Essayer

Avec le profil éducateur de Siliana (`p3`), recherchez **Nour Démo** dans le parcours. Ce dossier fictif montre les cinq étapes validées, avec une orientation suivie d’une décision distincte de clôture. Les données de cet exemple sont chargées depuis `database/seed_data/completed_journey.json`.

L’administration de démonstration est accessible depuis **Siliana → CDIS de Siliana** avec les profils **Administration régionale fictive** et **Administration nationale fictive**. L’accueil présente les dossiers administratifs par code dans le périmètre autorisé. Ouvrir **Administration** dans le menu du profil pour gérer les comptes, groupes et modèles ou exporter un rapport agrégé.

Choisir le gouvernorat, le centre et un profil fictif, puis saisir le code de démonstration **`1234`**. Ce code est partagé par les profils éligibles en mode `IDENTITY_MODE=demo`. Le serveur vérifie le compte et ses affectations actives. La connexion e-Houwiya reste inactive.

Choisir **Khaled Jebali / p3** : son groupe A historique et le groupe « 100 enfants synthétiques » sont autorisés. Ce dernier réunit 100 nouveaux dossiers du CDIS de Siliana, répartis également entre les cinq étapes. Les étapes 4 et 5 sont des positions historiques de démonstration ; leur workflow reste futur. Ouvrir **CDIS-024** pour les objectifs confirmés, le plan et les documents. p2, psychologue, voit les groupes A/B et les documents psychologiques autorisés ; p6, éducateur limité, n'a pas accès au nouveau groupe ; p5 ne voit que son autre centre. Les identités sont fictives et accessibles uniquement en démonstration.

Les formulaires des 100 nouveaux dossiers contiennent des renseignements fictifs supplémentaires : F01 pour tous, F08 dès l'étape 2, F12 et F13 dès l'étape 3. Les anciennes versions validées restent consultables ; les nouvelles versions des dossiers avancés sont des brouillons à revoir.

La Topbar recherche après 300 ms. Le Browser répond à une question explicitement soumise ou à un calcul prédéfini. Recommandation propose uniquement des ressources éligibles liées aux objectifs. Qwen sélectionne des extraits exacts et cités ; la reformulation libre a été restreinte après un ajout factuel observé pendant les essais. **Accepter/adapter conserve un avis ; planifier est une commande humaine séparée dans le dossier.**

Le réseau professionnel est accessible sous **Forum / المنتدى** dans le menu du profil. Publications, commentaires, réactions, favoris et conversations sont conservés en PostgreSQL. Les étapes 4 et 5 présentent les sources historiques autorisées et les suggestions documentaires. Les décisions de fin de parcours restent hors du workflow actif du PoC.

## Suivi du parcours de l'enfant

Ouvrir **http://127.0.0.1:5173/child-journey** ou le nouvel élément de menu **متابعة مسار الطفل / Suivi du parcours de l'enfant**. Les accès depuis Assigned Children, un groupe affecté, le dossier central, le dashboard et les résultats autorisés du Browser sont raccordés.

La vue collective propose un champ nom, prénom ou code et un filtre par groupe autorisé. Les administrateurs utilisent le code enfant. Le parcours horizontal comporte cinq repères accessibles au clavier ; la carte interactive n’est plus affichée. L’enregistrement démarre au repère 1. Dans le dossier, chaque repère ouvre une page pour les synthèses, formulaires, objectifs, suggestions et échéances. Les présences et groupes restent accessibles depuis le dossier et ses étapes. [Navigation du parcours](docs/JOURNEY_CENTRIC_NAVIGATION.md).

Commencer avec p3 et **CDIS-024**. **CDIS-014** illustre une prolongation historique synthétique avec deux versions conservées du plan. Avec p2, **CDIS-006** montre une orientation historique sans clôture automatique ; les étapes avancées restent identifiées comme futures dans ce PoC. [Fonctionnement et scénarios détaillés](docs/CHILD_JOURNEY.md).

## Vérification

```powershell
npm run lint
npm test
npm run build
powershell -ExecutionPolicy Bypass -File scripts/test-backend.ps1
npm run test:e2e
.venv\Scripts\python.exe -X utf8 scripts/benchmark_cpu.py
.venv\Scripts\python.exe -X utf8 scripts/benchmark_pipelines.py
```

Les tests backend créent une base temporaire séparée et utilisent le compte PostgreSQL restreint. Les tests navigateur utilisent Chrome/Edge local et le port 5174 ; ils exigent l'API et, pour les parcours IA, la gateway CPU. Les références de `document de referrence/` ne sont pas modifiées.

Consulter [l'état réel](docs/IMPLEMENTATION_STATUS.md), [l'architecture](docs/ARCHITECTURE.md), [la politique d'accès](docs/AUTHORIZATION_POLICY.md), [le scénario de démonstration](docs/DEMO_SCENARIO.md) et [les mesures CPU](docs/CPU_BENCHMARK.md). Le PoC n'est pas une homologation pour des dossiers réels. Les anciennes documentations frontend sont archivées dans `docs/history/` ou identifiées comme historiques.
